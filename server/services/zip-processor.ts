import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import yauzl from 'yauzl';
import { appConfig } from '../config.ts';
import { getStore } from '../db/store.ts';
import { invalidateCatalogCache } from './game-catalog.ts';
import { deriveSandboxPolicy } from './game-validation.ts';
import {
  buildGameHostUrl,
  buildVersionStoragePrefix,
  deleteStoragePrefix,
  uploadDirectoryToSupabaseStorage,
} from './supabase-storage.ts';

// Executable server-side & dangerous extensions strictly rejected inside game ZIPs
const BLOCKED_EXTENSIONS = new Set([
  '.php',
  '.php3',
  '.php4',
  '.php5',
  '.phtml',
  '.phar',
  '.exe',
  '.dll',
  '.so',
  '.dylib',
  '.bin-exec',
  '.sh',
  '.bash',
  '.zsh',
  '.bat',
  '.cmd',
  '.ps1',
  '.psm1',
  '.vbs',
  '.msi',
  '.py',
  '.pyc',
  '.rb',
  '.pl',
  '.cgi',
  '.jsp',
  '.jspx',
  '.asp',
  '.aspx',
  '.cfm',
  '.jar',
  '.war',
  '.htaccess',
  '.htpasswd',
]);

const ALLOWED_EXTENSIONS = new Set([
  '.html',
  '.htm',
  '.js',
  '.mjs',
  '.css',
  '.json',
  '.wasm',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.svg',
  '.ico',
  '.mp3',
  '.ogg',
  '.wav',
  '.m4a',
  '.mp4',
  '.webm',
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.xml',
  '.txt',
  '.atlas',
  '.bin',
  '.data',
  '.pck',
  '.unityweb',
  '.br',
  '.gz',
  '.mem',
  '.symbols',
  '.map',
  '.glsl',
  '.vert',
  '.frag',
  '.obj',
  '.mtl',
  '.glb',
  '.gltf',
]);

const IGNORED_BASENAMES = new Set(['.ds_store', 'thumbs.db', 'desktop.ini']);

function isZipMagicBytes(filePath: string): boolean {
  const fd = fs.openSync(filePath, 'r');
  try {
    const header = Buffer.alloc(4);
    const bytesRead = fs.readSync(fd, header, 0, 4, 0);
    if (bytesRead < 4) return false;
    // PK\x03\x04 (local header), PK\x05\x06 (empty archive), PK\x07\x08 (spanned)
    return (
      header[0] === 0x50 &&
      header[1] === 0x4b &&
      (header[2] === 0x03 || header[2] === 0x05 || header[2] === 0x07) &&
      (header[3] === 0x04 || header[3] === 0x06 || header[3] === 0x08)
    );
  } finally {
    fs.closeSync(fd);
  }
}

function sanitizeArchiveEntryPath(rawName: string): string | null {
  if (!rawName || rawName.includes('\0')) return null;
  const normalized = rawName.replace(/\\/g, '/');

  // Block absolute paths, drive letters, and macOS metadata folders
  if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) return null;
  if (normalized.startsWith('__MACOSX/')) return null;

  const segments = normalized.split('/').filter((s) => s.length > 0);
  if (segments.length === 0) return null;

  for (const seg of segments) {
    if (seg === '.' || seg === '..' || seg.includes('\0')) return null;
  }

  const base = segments[segments.length - 1].toLowerCase();
  if (IGNORED_BASENAMES.has(base)) return null;

  return segments.join('/');
}

function isSymlinkEntry(externalFileAttributes: number): boolean {
  const unixMode = (externalFileAttributes >>> 16) & 0o170000;
  return unixMode === 0o120000; // S_IFLNK
}

async function computeSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const rs = fs.createReadStream(filePath);
    rs.on('error', reject);
    rs.on('data', (chunk) => hash.update(chunk));
    rs.on('end', () => resolve(hash.digest('hex')));
  });
}

function isDisallowedFile(safeRelPath: string): string | null {
  const base = path.posix.basename(safeRelPath).toLowerCase();
  if (base === '.env' || base.startsWith('.env.') || base === '.htaccess') {
    return `Forbidden configuration file "${base}".`;
  }
  const ext = path.posix.extname(safeRelPath).toLowerCase();
  if (BLOCKED_EXTENSIONS.has(ext)) {
    return `Blocked executable or server-side file type "${ext}" (${safeRelPath}).`;
  }
  if (ext && !ALLOWED_EXTENSIONS.has(ext)) {
    return `Unsupported file extension "${ext}" (${safeRelPath}).`;
  }
  return null;
}

/**
 * Finds the HTML5 game entry point inside extracted files.
 * Prefers root index.html, otherwise checks single wrapper folder (e.g., my-game/index.html),
 * otherwise picks the shallowest .html file.
 */
function detectEntryPointAndRoot(
  extractDir: string,
  extractedFiles: string[]
): { contentDir: string; entryPoint: string } {
  const lowerMatch = (rel: string) => rel.toLowerCase();

  if (extractedFiles.some((f) => lowerMatch(f) === 'index.html')) {
    const exact = extractedFiles.find((f) => lowerMatch(f) === 'index.html')!;
    return { contentDir: extractDir, entryPoint: exact };
  }

  // Detect single top-level wrapper folder (very common when zipping a folder from Finder/Explorer)
  const topSegments = new Set(extractedFiles.map((f) => f.split('/')[0]));
  if (topSegments.size === 1) {
    const wrapper = Array.from(topSegments)[0];
    const wrapperDir = path.resolve(extractDir, wrapper);
    if (
      wrapperDir.startsWith(extractDir + path.sep) &&
      fs.existsSync(wrapperDir) &&
      fs.statSync(wrapperDir).isDirectory()
    ) {
      const innerFiles = extractedFiles
        .filter((f) => f.startsWith(`${wrapper}/`))
        .map((f) => f.slice(wrapper.length + 1));
      const innerIndex = innerFiles.find((f) => lowerMatch(f) === 'index.html');
      if (innerIndex) {
        return { contentDir: wrapperDir, entryPoint: innerIndex };
      }
    }
  }

  // Fallback: shallowest index.htm or .html file
  const htmlFiles = extractedFiles
    .filter((f) => /\.html?$/i.test(f))
    .sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b));

  if (htmlFiles.length > 0) {
    return { contentDir: extractDir, entryPoint: htmlFiles[0] };
  }

  throw new Error('Archive does not contain an HTML5 entry point (index.html).');
}

export async function extractAndValidateZip(
  zipFilePath: string,
  extractDir: string,
  onExtractProgress?: (percent: number, fileCount: number, totalBytes: number) => void
): Promise<{ contentDir: string; entryPoint: string; fileCount: number; totalSize: number }> {
  if (!isZipMagicBytes(zipFilePath)) {
    throw new Error('Uploaded file is not a valid ZIP archive.');
  }

  const stat = await fs.promises.stat(zipFilePath);
  if (stat.size > appConfig.uploadMaxZipBytes) {
    throw new Error(
      `ZIP archive exceeds maximum allowed size (${Math.round(appConfig.uploadMaxZipBytes / (1024 * 1024))} MB).`
    );
  }

  await fs.promises.mkdir(extractDir, { recursive: true });

  return new Promise((resolve, reject) => {
    yauzl.open(zipFilePath, { lazyEntries: true, autoClose: true, validateEntrySizes: true }, (openErr, zipfile) => {
      if (openErr || !zipfile) {
        reject(new Error('Malformed or unreadable ZIP archive.'));
        return;
      }

      let failed = false;
      let fileCount = 0;
      let totalExtractedBytes = 0;
      const extractedFiles: string[] = [];

      const fail = (err: Error) => {
        if (failed) return;
        failed = true;
        try {
          zipfile.close();
        } catch {
          // ignore close error
        }
        reject(err);
      };

      zipfile.on('error', () => fail(new Error('ZIP archive appears corrupted.')));

      zipfile.on('entry', (entry: yauzl.Entry) => {
        if (failed) return;

        // Block symlinks (prevents archive symlink attacks)
        if (isSymlinkEntry(entry.externalFileAttributes)) {
          fail(new Error(`Rejected symbolic link inside archive: "${entry.fileName}".`));
          return;
        }

        // Skip directory entries safely
        if (entry.fileName.endsWith('/')) {
          zipfile.readEntry();
          return;
        }

        const safeRel = sanitizeArchiveEntryPath(entry.fileName);
        if (!safeRel) {
          if (entry.fileName.includes('..') || entry.fileName.startsWith('/') || /^[a-zA-Z]:/.test(entry.fileName)) {
            fail(new Error(`Rejected unsafe path traversal entry: "${entry.fileName}".`));
            return;
          }
          // Skip ignored OS junk like __MACOSX or .DS_Store
          zipfile.readEntry();
          return;
        }

        const blockedReason = isDisallowedFile(safeRel);
        if (blockedReason) {
          fail(new Error(blockedReason));
          return;
        }

        fileCount++;
        if (fileCount > appConfig.uploadMaxFiles) {
          fail(new Error(`Archive exceeds maximum file count limit (${appConfig.uploadMaxFiles} files).`));
          return;
        }

        const declaredSize = Number(entry.uncompressedSize || 0);
        if (totalExtractedBytes + declaredSize > appConfig.uploadMaxExtractedBytes) {
          fail(
            new Error(
              `Extracted archive exceeds maximum allowed size (${Math.round(appConfig.uploadMaxExtractedBytes / (1024 * 1024))} MB).`
            )
          );
          return;
        }

        const targetPath = path.resolve(extractDir, safeRel);
        if (!targetPath.startsWith(extractDir + path.sep)) {
          fail(new Error(`Rejected path escaping extraction directory: "${entry.fileName}".`));
          return;
        }

        fs.promises
          .mkdir(path.dirname(targetPath), { recursive: true })
          .then(() => {
            zipfile.openReadStream(entry, (streamErr, readStream) => {
              if (failed) return;
              if (streamErr || !readStream) {
                fail(new Error(`Failed to extract entry "${safeRel}".`));
                return;
              }

              const writeStream = fs.createWriteStream(targetPath, { flags: 'w' });
              let entryBytes = 0;

              readStream.on('data', (chunk: Buffer) => {
                if (failed) return;
                entryBytes += chunk.length;
                totalExtractedBytes += chunk.length;
                // True streaming ZIP bomb defense regardless of declared header size
                if (totalExtractedBytes > appConfig.uploadMaxExtractedBytes) {
                  readStream.destroy();
                  writeStream.destroy();
                  fail(
                    new Error(
                      `ZIP bomb protection triggered: extracted data exceeded ${Math.round(appConfig.uploadMaxExtractedBytes / (1024 * 1024))} MB.`
                    )
                  );
                }
              });

              readStream.on('error', () => fail(new Error(`Error reading archive entry "${safeRel}".`)));
              writeStream.on('error', () => fail(new Error(`Error writing archive entry "${safeRel}".`)));

              writeStream.on('finish', () => {
                if (failed) return;
                extractedFiles.push(safeRel);
                const approxPct = Math.min(
                  100,
                  Math.round((fileCount / Math.max(1, zipfile.entryCount || fileCount)) * 100)
                );
                onExtractProgress?.(approxPct, fileCount, totalExtractedBytes);
                zipfile.readEntry();
              });

              readStream.pipe(writeStream);
            });
          })
          .catch(() => fail(new Error('Failed to create isolated extraction directory.')));
      });

      zipfile.on('end', () => {
        if (failed) return;
        if (extractedFiles.length === 0) {
          reject(new Error('Archive contains no valid game files.'));
          return;
        }
        try {
          const { contentDir, entryPoint } = detectEntryPointAndRoot(extractDir, extractedFiles);
          resolve({
            contentDir,
            entryPoint,
            fileCount: extractedFiles.length,
            totalSize: totalExtractedBytes,
          });
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Failed to detect game entry point.'));
        }
      });

      zipfile.readEntry();
    });
  });
}

// Bounded concurrency job queue so parallel uploads never starve the Express event loop
let runningWorkers = 0;
const jobQueue: Array<() => Promise<void>> = [];

function enqueueUploadTask(task: () => Promise<void>): void {
  jobQueue.push(task);
  drainQueue();
}

function drainQueue(): void {
  while (runningWorkers < appConfig.uploadMaxConcurrency && jobQueue.length > 0) {
    const task = jobQueue.shift()!;
    runningWorkers++;
    task()
      .catch((err) => console.error('[UploadWorker]', err))
      .finally(() => {
        runningWorkers--;
        drainQueue();
      });
  }
}

export interface ProcessGameZipJobInput {
  jobId: string;
  gameId: string;
  versionNumber: number;
  zipFilePath: string;
  publishImmediately: boolean;
  notes: string;
  actor: string;
  cleanupGameOnFailure?: boolean;
}

export function scheduleGameZipProcessing(input: ProcessGameZipJobInput): void {
  enqueueUploadTask(async () => {
    const store = getStore();
    const tempExtractDir = path.resolve(os.tmpdir(), `vexplay-extract-${input.jobId}`);
    const versionId = crypto.randomUUID();
    const storagePrefix = buildVersionStoragePrefix(input.gameId, versionId);
    let uploadStarted = false;

    try {
      await store.updateUploadJob(input.jobId, {
        status: 'validating',
        progress: 10,
      });

      const checksumSha256 = await computeSha256(input.zipFilePath);

      await store.updateUploadJob(input.jobId, {
        status: 'extracting',
        progress: 25,
      });

      const extracted = await extractAndValidateZip(input.zipFilePath, tempExtractDir, (pct, files, bytes) => {
        const mapped = 25 + Math.round(pct * 0.3);
        void store.updateUploadJob(input.jobId, {
          progress: Math.min(55, mapped),
          total_files: files,
          extracted_size: bytes,
        });
      });

      await store.updateUploadJob(input.jobId, {
        status: 'uploading',
        progress: 60,
        total_files: extracted.fileCount,
        extracted_size: extracted.totalSize,
      });

      uploadStarted = true;
      await uploadDirectoryToSupabaseStorage(extracted.contentDir, storagePrefix, (uploaded, total) => {
        const mapped = 60 + Math.round((uploaded / Math.max(1, total)) * 35);
        if (uploaded === total || uploaded % 5 === 0) {
          void store.updateUploadJob(input.jobId, {
            progress: Math.min(95, mapped),
          });
        }
      });

      // Persist immutable game_versions record using the exact versionId folder
      const version = await store.createGameVersion({
        id: versionId,
        game_id: input.gameId,
        version_number: input.versionNumber,
        storage_prefix: storagePrefix,
        entry_file: extracted.entryPoint,
        total_files: extracted.fileCount,
        extracted_size: extracted.totalSize,
        notes: input.notes || `Uploaded archive (${extracted.fileCount} files)`,
        checksum_sha256: checksumSha256,
        created_by: input.actor,
      });

      const playbackUrl = buildGameHostUrl(input.gameId, version.id, extracted.entryPoint);
      const nextStatus = input.publishImmediately ? 'approved' : 'pending';

      await store.updateGame(input.gameId, {
        storage_prefix: storagePrefix,
        entry_file: extracted.entryPoint,
        current_version_id: version.id,
        current_version: input.versionNumber,
        embed_url: playbackUrl,
        sandbox_policy: deriveSandboxPolicy(playbackUrl),
        status: nextStatus,
        is_approved: input.publishImmediately,
        is_active: true,
        is_available: true,
      });

      await store.updateUploadJob(input.jobId, {
        version_id: version.id,
        status: 'completed',
        progress: 100,
        total_files: extracted.fileCount,
        extracted_size: extracted.totalSize,
        error_message: null,
        completed_at: new Date().toISOString(),
      });

      await store.addAuditLog({
        actor: input.actor,
        action: input.versionNumber === 1 ? 'game_zip_uploaded' : 'game_version_uploaded',
        target_type: 'game',
        target_id: input.gameId,
        details: {
          versionId: version.id,
          versionNumber: input.versionNumber,
          storagePrefix,
          entryFile: extracted.entryPoint,
          totalFiles: extracted.fileCount,
          extractedSize: extracted.totalSize,
          status: nextStatus,
        },
      });

      invalidateCatalogCache();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'ZIP processing failed.';

      // Clean up partial uploaded files in Supabase Storage
      if (uploadStarted) {
        await deleteStoragePrefix(storagePrefix).catch(() => {});
      }

      // Avoid leaving a broken empty game record behind for a failed initial upload
      if (input.cleanupGameOnFailure) {
        await store.deleteGame(input.gameId).catch(() => {});
      }

      await store.updateUploadJob(input.jobId, {
        status: 'failed',
        error_message: message,
        completed_at: new Date().toISOString(),
      });

      await store.addAuditLog({
        actor: input.actor,
        action: 'game_zip_upload_failed',
        target_type: 'game_upload',
        target_id: input.jobId,
        details: { gameId: input.gameId, error: message },
      });
    } finally {
      await fs.promises.rm(tempExtractDir, { recursive: true, force: true }).catch(() => {});
      await fs.promises.rm(input.zipFilePath, { force: true }).catch(() => {});
    }
  });
}
