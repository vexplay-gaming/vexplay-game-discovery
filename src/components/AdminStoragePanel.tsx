import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Eye,
  FolderArchive,
  History,
  ImagePlus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { ChangeEvent, DragEvent, FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { resolveBackendUrl } from '../lib/config';
import type {
  Category,
  Game,
  GameVersion,
  StorageDiagnostics,
  StorageOverview,
  UploadJob,
} from '../types';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

interface AdminStoragePanelProps {
  categories: Category[];
  onCatalogChanged: () => void;
}

export function AdminStoragePanel({ categories, onCatalogChanged }: AdminStoragePanelProps) {
  const [overview, setOverview] = useState<StorageOverview | null>(null);
  const [diagnostics, setDiagnostics] = useState<StorageDiagnostics | null>(null);
  const [runningDiagnostics, setRunningDiagnostics] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Upload form
  const fileInputRef = useRef<HTMLInputElement>(null);
  const thumbInputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedThumb, setSelectedThumb] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    category_slug: 'arcade',
    developer_name: '',
    controls: '',
    thumbnail_url: '',
    tags: '',
    notes: '',
    publish: false,
  });

  // Active polling job
  const [activeJob, setActiveJob] = useState<UploadJob | null>(null);

  // Versions panel
  const [selectedGame, setSelectedGame] = useState<Game | null>(null);
  const [versions, setVersions] = useState<GameVersion[]>([]);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [newVersionFile, setNewVersionFile] = useState<File | null>(null);
  const [newVersionNotes, setNewVersionNotes] = useState('');
  const [uploadingVersion, setUploadingVersion] = useState(false);
  const [previewGame, setPreviewGame] = useState<{ title: string; url: string; sandbox: string } | null>(null);
  const [pendingDeleteGameId, setPendingDeleteGameId] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setError(null);
    try {
      const data = await api.getStorageOverview();
      setOverview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load storage overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  // Poll active upload job
  useEffect(() => {
    if (!activeJob || activeJob.status === 'completed' || activeJob.status === 'failed') {
      return;
    }
    const timer = window.setInterval(async () => {
      try {
        const { job } = await api.getUploadJob(activeJob.id);
        setActiveJob(job);
        if (job.status === 'completed' || job.status === 'failed') {
          void loadOverview();
          onCatalogChanged();
          if (selectedGame && job.game_id === selectedGame.id) {
            void openVersions(selectedGame);
          }
          if (job.status === 'completed') {
            setNotice(
              `Uploaded "${job.original_filename}" (${job.total_files} files, ${formatBytes(job.extracted_size)}).`
            );
          }
        }
      } catch {
        // leave last visible state
      }
    }, 900);
    return () => window.clearInterval(timer);
  }, [activeJob, loadOverview, onCatalogChanged, selectedGame]);

  const runDiagnostics = async () => {
    setRunningDiagnostics(true);
    setError(null);
    try {
      const result = await api.runStorageDiagnostics();
      setDiagnostics(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Diagnostics check failed.');
    } finally {
      setRunningDiagnostics(false);
    }
  };

  const openVersions = async (game: Game) => {
    setSelectedGame(game);
    setVersionsLoading(true);
    setNewVersionFile(null);
    setNewVersionNotes('');
    try {
      const res = await api.getGameVersions(game.id);
      setSelectedGame(res.game);
      setVersions(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load version history.');
    } finally {
      setVersionsLoading(false);
    }
  };

  const openSignedPreview = async (gameId: string, versionId: string, title: string) => {
    setError(null);
    try {
      const res = await api.getSignedPreviewUrl(gameId, versionId);
      setPreviewGame({ title, url: resolveBackendUrl(res.previewUrl), sandbox: res.sandbox });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open sandbox preview.');
    }
  };

  const pickZipFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.zip')) {
      setError('Only .zip HTML5 game archives are accepted.');
      return;
    }
    setError(null);
    setSelectedFile(file);
    if (!form.title) {
      const inferred = file.name.replace(/\.zip$/i, '').replace(/[-_]+/g, ' ').trim();
      setForm((prev) => ({ ...prev, title: inferred.charAt(0).toUpperCase() + inferred.slice(1) }));
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    pickZipFile(e.dataTransfer.files?.[0]);
  };

  const handleUploadSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setError('Select an HTML5 game ZIP archive first.');
      return;
    }
    setUploading(true);
    setError(null);
    setNotice(null);

    try {
      const fd = new FormData();
      fd.append('archive', selectedFile);
      if (selectedThumb) fd.append('thumbnail', selectedThumb);
      fd.append('title', form.title.trim());
      fd.append('description', form.description.trim());
      fd.append('category_slug', form.category_slug);
      fd.append('developer_name', form.developer_name.trim() || 'Independent Studio');
      fd.append('controls', form.controls.trim());
      fd.append('thumbnail_url', form.thumbnail_url.trim());
      fd.append('tags', form.tags.trim());
      fd.append('notes', form.notes.trim() || 'Initial ZIP upload');
      fd.append('publish', String(form.publish));

      const res = await api.uploadGameZip(fd);
      setActiveJob(res.job);
      setSelectedFile(null);
      setSelectedThumb(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (thumbInputRef.current) thumbInputRef.current.value = '';
      setForm({
        title: '',
        description: '',
        category_slug: form.category_slug,
        developer_name: '',
        controls: '',
        thumbnail_url: '',
        tags: '',
        notes: '',
        publish: false,
      });
      void loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ZIP upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleUploadNewVersion = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedGame || !newVersionFile) return;
    setUploadingVersion(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('archive', newVersionFile);
      fd.append('notes', newVersionNotes.trim() || `Update for ${selectedGame.title}`);
      fd.append('publish', String(selectedGame.is_approved));
      const res = await api.uploadGameVersionZip(selectedGame.id, fd);
      setActiveJob(res.job);
      setNewVersionFile(null);
      setNewVersionNotes('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload new version.');
    } finally {
      setUploadingVersion(false);
    }
  };

  const handleSetGameStatus = async (game: Game, next: 'approved' | 'rejected' | 'disabled') => {
    setError(null);
    try {
      await api.updateAdminGame(game.id, {
        status: next,
        is_approved: next === 'approved',
        is_active: next !== 'disabled',
        is_available: next === 'approved' && Boolean(game.storage_prefix),
      });
      setNotice(`Marked "${game.title}" as ${next}.`);
      void loadOverview();
      onCatalogChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update game status.');
    }
  };

  const handleRollback = async (gameId: string, version: GameVersion) => {
    setError(null);
    try {
      const res = await api.rollbackGameVersion(gameId, version.id);
      setSelectedGame(res.game);
      setNotice(`Rolled back "${res.game.title}" to v${version.version_number}.`);
      await openVersions(res.game);
      void loadOverview();
      onCatalogChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rollback failed.');
    }
  };

  const handleDeleteVersion = async (gameId: string, version: GameVersion) => {
    setError(null);
    try {
      await api.deleteGameVersion(gameId, version.id);
      setNotice(`Deleted version v${version.version_number} from Supabase Storage.`);
      if (selectedGame) await openVersions(selectedGame);
      void loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete version.');
    }
  };

  const handleDeleteGame = async (game: Game) => {
    setError(null);
    try {
      const res = await api.deleteHostedGame(game.id);
      setPendingDeleteGameId(null);
      if (selectedGame?.id === game.id) setSelectedGame(null);
      setNotice(`Deleted "${game.title}" (${res.deletedObjects} storage files removed).`);
      void loadOverview();
      onCatalogChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete game.');
    }
  };

  const hostedGames = overview?.hostedGames || [];
  const recentJobs = overview?.recentJobs || [];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#232833] pb-5">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#F5F7FA]">
            Supabase Game Storage
          </h2>
          <p className="mt-1 text-sm text-[#949BA8]">
            Store HTML5 ZIP builds immutably in Supabase Storage with version history, isolated sandbox playback, and diagnostics.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void runDiagnostics()}
            disabled={runningDiagnostics}
            className="inline-flex items-center gap-2 rounded-md border border-[#232833] bg-[#13161C] px-3.5 py-2 text-xs font-medium text-[#F5F7FA] transition-colors hover:bg-[#1A1E26] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Activity className="h-3.5 w-3.5 text-[#FF7338]" />
            {runningDiagnostics ? 'Running checks...' : 'Run Diagnostics'}
          </button>
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="inline-flex items-center gap-2 rounded-md border border-[#232833] bg-[#13161C] px-3 py-2 text-xs font-medium text-[#949BA8] transition-colors hover:bg-[#1A1E26] hover:text-[#F5F7FA] whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* Honest setup warning when Supabase Storage credentials are missing */}
      {overview && !overview.supabaseConfigured && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-500/35 bg-amber-950/25 px-4 py-3.5 text-sm text-amber-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <div className="space-y-1">
            <div className="font-semibold">Supabase Storage not configured on this server</div>
            <p className="text-xs leading-relaxed text-amber-100/85">
              This check ran against the current server environment (not{' '}
              <span className="font-mono">{overview.noconfigBackendUrl || 'https://vexplay.noconfig.online'}</span>).
              If you added <span className="font-mono">SUPABASE_URL</span> and{' '}
              <span className="font-mono">SUPABASE_SERVICE_ROLE_KEY</span> in noconfig, click{' '}
              <strong>Diagnostics</strong> above to probe your live noconfig backend. Uploads stay
              blocked here until credentials are present on the server handling uploads and{' '}
              <span className="font-mono">supabase/migrations/20261222_supabase_storage_games.sql</span>{' '}
              has been run.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="flex items-start justify-between gap-3 rounded-lg border border-red-500/30 bg-red-950/30 px-4 py-3 text-sm text-red-100">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss error">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {notice && (
        <div className="flex items-start justify-between gap-3 rounded-lg border border-emerald-500/30 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-100">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <span>{notice}</span>
          </div>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss notice">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Storage Diagnostics Panel */}
      {diagnostics && (
        <section className="rounded-lg border border-[#232833] bg-[#13161C] p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#232833] pb-3">
            <div>
              <h3 className="font-display text-base font-semibold text-[#F5F7FA]">
                Storage Diagnostics
              </h3>
              <div className="text-xs text-[#949BA8]">
                Checked {formatDate(diagnostics.checkedAt)} · Bucket: {diagnostics.bucketName}
              </div>
            </div>
            <button type="button" onClick={() => setDiagnostics(null)} className="text-[#949BA8] hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Database', ok: diagnostics.databaseConnected, msg: diagnostics.databaseMessage },
              { label: 'Storage Bucket', ok: diagnostics.bucketAvailable, msg: diagnostics.bucketMessage },
              { label: 'Upload Test', ok: diagnostics.uploadTestPassed, msg: diagnostics.uploadTestMessage },
              { label: 'Download Test', ok: diagnostics.downloadTestPassed, msg: diagnostics.downloadTestMessage },
            ].map((check) => (
              <div key={check.label} className="border border-[#232833] rounded-md bg-[#0F1218] p-3">
                <div className="flex items-center gap-1.5 text-xs font-medium text-[#F5F7FA]">
                  {check.ok ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5 text-red-400" />
                  )}
                  {check.label}
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-[#949BA8]">{check.msg}</p>
              </div>
            ))}
          </div>

          {diagnostics.remoteBackend && (
            <div className="rounded-md border border-[#232833] bg-[#0F1218] p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-[#F5F7FA]">
                  {diagnostics.remoteBackend.reachable &&
                  diagnostics.remoteBackend.storageRoutesDeployed &&
                  diagnostics.remoteBackend.supabaseStorageConfigured === true ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                  )}
                  Live noconfig Backend ({diagnostics.remoteBackend.checkedUrl})
                </div>
                <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-[#949BA8]">
                  <span>
                    /health: {diagnostics.remoteBackend.healthOk ? 'OK' : 'offline'}
                  </span>
                  <span>
                    /api/health: {diagnostics.remoteBackend.apiHealthStatus ?? '—'}
                  </span>
                  <span>
                    /api/admin/storage/overview:{' '}
                    {diagnostics.remoteBackend.storageOverviewStatus ?? '—'}
                  </span>
                </div>
              </div>
              <p className="text-[11px] leading-relaxed text-[#949BA8]">
                {diagnostics.remoteBackend.message}
              </p>
            </div>
          )}

          <p className="text-xs leading-relaxed text-[#949BA8]">{diagnostics.gameHostNote}</p>

          {diagnostics.recentErrors.length > 0 && (
            <div className="border-t border-[#232833] pt-3">
              <div className="text-xs font-medium text-[#F5F7FA]">Recent Upload Errors</div>
              <ul className="mt-2 space-y-1 text-xs text-red-300">
                {diagnostics.recentErrors.map((e) => (
                  <li key={e.id} className="font-mono">
                    {e.original_filename}: {e.error_message}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-[#232833] bg-[#232833] sm:grid-cols-5">
        {[
          { label: 'Hosted Games', value: loading ? '—' : overview?.totalHostedGames ?? 0 },
          { label: 'Stored Files', value: loading ? '—' : overview?.totalStoredFiles ?? 0 },
          { label: 'Extracted Size', value: loading ? '—' : formatBytes(overview?.totalStorageBytes ?? 0) },
          { label: 'Versions', value: loading ? '—' : overview?.totalVersions ?? 0 },
          { label: 'Failed Uploads', value: loading ? '—' : overview?.failedUploads ?? 0 },
        ].map((stat) => (
          <div key={stat.label} className="bg-[#13161C] px-4 py-4">
            <div className="text-xs text-[#949BA8]">{stat.label}</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#F5F7FA]">
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      {/* Configured limits */}
      {overview && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#949BA8]">
          <span>
            Bucket: <span className="font-mono text-[#D0D5DF]">{overview.bucketName}</span>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Playback relay: <span className="font-mono text-[#D0D5DF]">{overview.gamesHostOrigin}</span>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Limits: {Math.round(overview.limits.maxZipBytes / (1024 * 1024))} MB zip /{' '}
            {Math.round(overview.limits.maxExtractedBytes / (1024 * 1024))} MB extracted /{' '}
            {overview.limits.maxFiles} files / {overview.limits.maxConcurrency} concurrent
          </span>
        </div>
      )}

      {/* Active Upload Progress */}
      {activeJob && (
        <div className="rounded-lg border border-[#232833] bg-[#13161C] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <div className="font-medium text-[#F5F7FA]">
              {activeJob.original_filename}{' '}
              <span className="text-xs font-normal text-[#949BA8]">
                · {activeJob.status} · {activeJob.total_files} files ({formatBytes(activeJob.extracted_size)})
              </span>
            </div>
            <span className="font-mono text-xs tabular-nums text-[#F5F7FA]">
              {activeJob.progress}%
            </span>
          </div>
          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#232833]">
            <div
              className={`h-full transition-all duration-300 ${
                activeJob.status === 'failed'
                  ? 'bg-red-500'
                  : activeJob.status === 'completed'
                  ? 'bg-emerald-500'
                  : 'bg-[#FF5E1A]'
              }`}
              style={{ width: `${activeJob.progress}%` }}
            />
          </div>
          {activeJob.error_message && (
            <p className="mt-2 text-xs text-red-300">{activeJob.error_message}</p>
          )}
        </div>
      )}

      {/* ZIP Uploader */}
      <section className="rounded-lg border border-[#232833] bg-[#13161C] p-6">
        <div className="border-b border-[#232833] pb-4">
          <h3 className="font-display text-lg font-semibold text-[#F5F7FA]">
            Upload HTML5 Game ZIP
          </h3>
          <p className="mt-0.5 text-xs text-[#949BA8]">
            Archives are checked for path traversal, symlinks, ZIP bombs, and executables before uploading into immutable Supabase Storage version folders.
          </p>
        </div>

        <form onSubmit={handleUploadSubmit} className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`flex min-h-[190px] cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed p-6 text-center transition-colors ${
                dragActive
                  ? 'border-[#FF5E1A] bg-[#FF5E1A]/10'
                  : 'border-[#333B4B] bg-[#0F1218] hover:border-[#4B5568]'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".zip,application/zip"
                onChange={(e: ChangeEvent<HTMLInputElement>) => pickZipFile(e.target.files?.[0])}
                className="sr-only"
              />
              <FolderArchive className="h-8 w-8 text-[#FF7338]" />
              {selectedFile ? (
                <div className="mt-3 space-y-1">
                  <div className="text-sm font-medium text-[#F5F7FA]">{selectedFile.name}</div>
                  <div className="font-mono text-xs tabular-nums text-[#949BA8]">
                    {formatBytes(selectedFile.size)}
                  </div>
                </div>
              ) : (
                <div className="mt-3 space-y-1">
                  <div className="text-sm font-medium text-[#F5F7FA]">
                    Drop HTML5 game ZIP here
                  </div>
                  <div className="text-xs text-[#949BA8]">
                    Requires an <span className="font-mono">index.html</span> entry point
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between rounded-md border border-[#232833] bg-[#0F1218] px-3 py-2.5">
              <div className="flex items-center gap-2 text-xs text-[#D0D5DF]">
                <ImagePlus className="h-4 w-4 text-[#949BA8]" />
                <span>{selectedThumb ? selectedThumb.name : 'Optional thumbnail image'}</span>
              </div>
              <button
                type="button"
                onClick={() => thumbInputRef.current?.click()}
                className="text-xs font-medium text-[#FF7338] hover:underline"
              >
                Choose
              </button>
              <input
                ref={thumbInputRef}
                type="file"
                accept=".png,.jpg,.jpeg,.webp,.gif"
                onChange={(e) => setSelectedThumb(e.target.files?.[0] || null)}
                className="sr-only"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
            <div>
              <label className="block text-xs font-medium text-[#D0D5DF]">Game Title *</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="Cloud Runner"
                className="mt-1.5 w-full rounded-md border border-[#232833] bg-[#0B0D10] px-3 py-2 text-sm text-[#F5F7FA] focus:border-[#FF5E1A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#D0D5DF]">Developer *</label>
              <input
                type="text"
                required
                value={form.developer_name}
                onChange={(e) => setForm((p) => ({ ...p, developer_name: e.target.value }))}
                placeholder="Studio Name"
                className="mt-1.5 w-full rounded-md border border-[#232833] bg-[#0B0D10] px-3 py-2 text-sm text-[#F5F7FA] focus:border-[#FF5E1A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#D0D5DF]">Category</label>
              <select
                value={form.category_slug}
                onChange={(e) => setForm((p) => ({ ...p, category_slug: e.target.value }))}
                className="mt-1.5 w-full rounded-md border border-[#232833] bg-[#0B0D10] px-3 py-2 text-sm text-[#F5F7FA] focus:border-[#FF5E1A] focus:outline-none"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#D0D5DF]">Thumbnail URL (optional)</label>
              <input
                type="text"
                value={form.thumbnail_url}
                onChange={(e) => setForm((p) => ({ ...p, thumbnail_url: e.target.value }))}
                placeholder="https://..."
                className="mt-1.5 w-full rounded-md border border-[#232833] bg-[#0B0D10] px-3 py-2 text-sm text-[#F5F7FA] focus:border-[#FF5E1A] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#D0D5DF]">Description *</label>
              <textarea
                required
                rows={2}
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Describe gameplay, goals, and features..."
                className="mt-1.5 w-full rounded-md border border-[#232833] bg-[#0B0D10] px-3 py-2 text-sm text-[#F5F7FA] focus:border-[#FF5E1A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#D0D5DF]">Controls</label>
              <input
                type="text"
                value={form.controls}
                onChange={(e) => setForm((p) => ({ ...p, controls: e.target.value }))}
                placeholder="WASD / Arrows"
                className="mt-1.5 w-full rounded-md border border-[#232833] bg-[#0B0D10] px-3 py-2 text-sm text-[#F5F7FA] focus:border-[#FF5E1A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#D0D5DF]">Tags</label>
              <input
                type="text"
                value={form.tags}
                onChange={(e) => setForm((p) => ({ ...p, tags: e.target.value }))}
                placeholder="arcade, puzzle, html5"
                className="mt-1.5 w-full rounded-md border border-[#232833] bg-[#0B0D10] px-3 py-2 text-sm text-[#F5F7FA] focus:border-[#FF5E1A] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-1 sm:col-span-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#D0D5DF]">
                <input
                  type="checkbox"
                  checked={form.publish}
                  onChange={(e) => setForm((p) => ({ ...p, publish: e.target.checked }))}
                  className="h-4 w-4 rounded border-[#333B4B] bg-[#0B0D10] accent-[#FF5E1A]"
                />
                Approve and publish immediately (otherwise queues as pending for preview)
              </label>

              <button
                type="submit"
                disabled={uploading || !selectedFile || !overview?.supabaseConfigured}
                className="inline-flex items-center gap-2 rounded-md bg-[#FF5E1A] px-5 py-2.5 text-sm font-semibold text-[#0B0D10] transition-colors hover:bg-[#FF7338] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
              >
                <Upload className="h-4 w-4" />
                {uploading ? 'Uploading...' : 'Upload Game ZIP'}
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* Hosted Games Table */}
      <section>
        <h3 className="mb-3 font-display text-lg font-semibold text-[#F5F7FA]">
          Hosted Games ({hostedGames.length})
        </h3>
        <div className="overflow-x-auto rounded-lg border border-[#232833] bg-[#13161C]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#232833] bg-[#0F1218] text-xs font-medium text-[#949BA8]">
              <tr>
                <th className="px-4 py-3">Game</th>
                <th className="px-4 py-3">Entry File</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#232833]">
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-sm text-[#949BA8]">
                    Loading hosted games...
                  </td>
                </tr>
              ) : hostedGames.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-10 text-center text-sm text-[#949BA8]">
                    No Supabase-hosted HTML5 games yet. Upload a validated ZIP archive above after running Diagnostics.
                  </td>
                </tr>
              ) : (
                hostedGames.map((game) => (
                  <tr key={game.id} className="hover:bg-[#171B23]">
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#F5F7FA]">{game.title}</div>
                      <div className="text-xs text-[#949BA8]">
                        {game.developer_name} · {game.category?.name || 'Arcade'}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#949BA8]">
                      {game.entry_file || 'index.html'}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#D0D5DF]">
                      {game.status || (game.is_approved ? 'approved' : 'pending')}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {game.current_version_id && (
                          <button
                            type="button"
                            onClick={() =>
                              void openSignedPreview(game.id, game.current_version_id!, game.title)
                            }
                            className="inline-flex items-center gap-1 rounded px-2 py-1.5 text-xs text-[#D0D5DF] hover:bg-[#232833]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Preview
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void openVersions(game)}
                          className="inline-flex items-center gap-1 rounded px-2 py-1.5 text-xs text-[#D0D5DF] hover:bg-[#232833]"
                        >
                          <History className="h-3.5 w-3.5" />
                          Versions
                        </button>
                        {game.status !== 'approved' && game.storage_prefix && (
                          <button
                            type="button"
                            onClick={() => void handleSetGameStatus(game, 'approved')}
                            className="rounded px-2 py-1.5 text-xs font-medium text-emerald-400 hover:bg-[#232833]"
                          >
                            Approve
                          </button>
                        )}
                        {game.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => void handleSetGameStatus(game, 'rejected')}
                            className="rounded px-2 py-1.5 text-xs text-red-300 hover:bg-[#232833]"
                          >
                            Reject
                          </button>
                        )}
                        {game.status === 'approved' && (
                          <button
                            type="button"
                            onClick={() => void handleSetGameStatus(game, 'disabled')}
                            className="rounded px-2 py-1.5 text-xs text-amber-300 hover:bg-[#232833]"
                          >
                            Disable
                          </button>
                        )}
                        {pendingDeleteGameId === game.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleDeleteGame(game)}
                              className="rounded bg-red-600 px-2.5 py-1.5 text-xs font-medium text-white"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteGameId(null)}
                              className="rounded px-2 py-1.5 text-xs text-[#949BA8]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPendingDeleteGameId(game.id)}
                            className="rounded p-1.5 text-[#949BA8] hover:bg-[#232833] hover:text-red-400"
                            aria-label={`Delete ${game.title}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Version Management Panel */}
      {selectedGame && (
        <section className="rounded-lg border border-[#232833] bg-[#13161C] p-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#232833] pb-4">
            <div>
              <h3 className="font-display text-lg font-semibold text-[#F5F7FA]">
                Versions — {selectedGame.title}
              </h3>
              <p className="mt-0.5 text-xs text-[#949BA8]">
                Immutable directories inside bucket <span className="font-mono">{overview?.bucketName}</span>.
              </p>
            </div>
            <button type="button" onClick={() => setSelectedGame(null)} className="text-[#949BA8] hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleUploadNewVersion} className="mt-4 flex flex-wrap items-end gap-3 border-b border-[#232833] pb-5">
            <div className="min-w-[220px] flex-1">
              <label className="block text-xs font-medium text-[#D0D5DF]">New Version ZIP</label>
              <input
                type="file"
                accept=".zip,application/zip"
                onChange={(e) => setNewVersionFile(e.target.files?.[0] || null)}
                className="mt-1.5 block w-full text-xs text-[#949BA8] file:mr-3 file:rounded file:border-0 file:bg-[#232833] file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-[#F5F7FA]"
              />
            </div>
            <div className="min-w-[220px] flex-1">
              <label className="block text-xs font-medium text-[#D0D5DF]">Release Notes</label>
              <input
                type="text"
                value={newVersionNotes}
                onChange={(e) => setNewVersionNotes(e.target.value)}
                placeholder="Patch notes..."
                className="mt-1.5 w-full rounded-md border border-[#232833] bg-[#0B0D10] px-3 py-1.5 text-sm text-[#F5F7FA]"
              />
            </div>
            <button
              type="submit"
              disabled={!newVersionFile || uploadingVersion || !overview?.supabaseConfigured}
              className="inline-flex items-center gap-2 rounded-md bg-[#FF5E1A] px-4 py-2 text-xs font-semibold text-[#0B0D10] hover:bg-[#FF7338] disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              {uploadingVersion ? 'Uploading...' : 'Upload New Version'}
            </button>
          </form>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#232833] text-[#949BA8]">
                <tr>
                  <th className="py-2 pr-4 font-medium">Version</th>
                  <th className="py-2 pr-4 font-medium">Files</th>
                  <th className="py-2 pr-4 font-medium">Extracted Size</th>
                  <th className="py-2 pr-4 font-medium">Notes</th>
                  <th className="py-2 pr-4 font-medium">Created</th>
                  <th className="py-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#232833]">
                {versionsLoading ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-[#949BA8]">
                      Loading versions...
                    </td>
                  </tr>
                ) : versions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-[#949BA8]">
                      No versions recorded yet.
                    </td>
                  </tr>
                ) : (
                  versions.map((v) => {
                    const isCurrent = v.id === selectedGame.current_version_id;
                    return (
                      <tr key={v.id}>
                        <td className="py-3 pr-4 font-mono tabular-nums text-[#F5F7FA]">
                          v{v.version_number} {isCurrent && <span className="font-sans text-emerald-400">· Active</span>}
                        </td>
                        <td className="py-3 pr-4 font-mono tabular-nums text-[#D0D5DF]">{v.total_files}</td>
                        <td className="py-3 pr-4 font-mono tabular-nums text-[#D0D5DF]">
                          {formatBytes(v.extracted_size)}
                        </td>
                        <td className="py-3 pr-4 text-[#949BA8]">{v.notes || '—'}</td>
                        <td className="py-3 pr-4 font-mono tabular-nums text-[#949BA8]">
                          {formatDate(v.created_at)}
                        </td>
                        <td className="py-3 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                void openSignedPreview(selectedGame.id, v.id, `${selectedGame.title} (v${v.version_number})`)
                              }
                              className="text-[#D0D5DF] hover:text-white hover:underline"
                            >
                              Preview
                            </button>
                            {!isCurrent && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void handleRollback(selectedGame.id, v)}
                                  className="inline-flex items-center gap-1 text-[#FF7338] hover:underline"
                                >
                                  <RotateCcw className="h-3 w-3" />
                                  Roll back
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteVersion(selectedGame.id, v)}
                                  className="text-[#949BA8] hover:text-red-400"
                                >
                                  Delete
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Upload History */}
      <section>
        <h3 className="mb-3 font-display text-lg font-semibold text-[#F5F7FA]">
          Game Uploads Log
        </h3>
        <div className="overflow-x-auto rounded-lg border border-[#232833] bg-[#13161C]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#232833] bg-[#0F1218] text-[#949BA8]">
              <tr>
                <th className="px-4 py-2.5 font-medium">Archive</th>
                <th className="px-4 py-2.5 font-medium">Game</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Files</th>
                <th className="px-4 py-2.5 font-medium">Extracted</th>
                <th className="px-4 py-2.5 font-medium">Uploaded</th>
                <th className="px-4 py-2.5 font-medium">Error</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#232833]">
              {recentJobs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[#949BA8]">
                    No upload records yet.
                  </td>
                </tr>
              ) : (
                recentJobs.map((job) => (
                  <tr key={job.id}>
                    <td className="px-4 py-2.5 font-mono text-[#F5F7FA]">{job.original_filename}</td>
                    <td className="px-4 py-2.5 text-[#D0D5DF]">{job.game_title || '—'}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className={
                          job.status === 'completed'
                            ? 'text-emerald-400'
                            : job.status === 'failed'
                            ? 'text-red-400'
                            : 'text-[#FF7338]'
                        }
                      >
                        {job.status} · {job.progress}%
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-[#D0D5DF]">{job.total_files}</td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-[#D0D5DF]">
                      {formatBytes(job.extracted_size || job.compressed_size)}
                    </td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-[#949BA8]">
                      {formatDate(job.created_at)}
                    </td>
                    <td className="max-w-[260px] truncate px-4 py-2.5 text-red-300" title={job.error_message || ''}>
                      {job.error_message || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Isolated Sandbox Preview Modal */}
      {previewGame && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="flex w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#232833] bg-[#0F1218]">
            <div className="flex items-center justify-between gap-4 border-b border-[#232833] px-4 py-3">
              <div className="truncate text-sm font-semibold text-[#F5F7FA]">
                Preview: {previewGame.title}
                <span className="ml-2 font-mono text-xs font-normal text-[#949BA8]">
                  sandbox=&quot;{previewGame.sandbox}&quot;
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewGame(null)}
                className="rounded p-1.5 text-[#949BA8] hover:bg-[#232833] hover:text-[#F5F7FA]"
                aria-label="Close preview"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="aspect-[16/9] w-full bg-[#0B0D10]">
              <iframe
                src={previewGame.url}
                title={previewGame.title}
                sandbox={previewGame.sandbox}
                allow="fullscreen; gamepad"
                referrerPolicy="no-referrer"
                className="h-full w-full border-0"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
