import { CheckCircle2, Search } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { updatePageSeo } from '../lib/seo';
import type { Category } from '../types';

export function SubmitGamePage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [form, setForm] = useState({
    developer_name: '',
    developer_email: '',
    game_title: '',
    game_description: '',
    category_slug: 'arcade',
    tags: '',
    thumbnail_url: '',
    embed_url: '',
    permission_confirmation: false,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    tracking_code: string;
    game_title: string;
    origin_allowlisted: boolean;
  } | null>(null);

  const [lookupCode, setLookupCode] = useState('');
  const [lookupResult, setLookupResult] = useState<{
    tracking_code: string;
    game_title: string;
    developer_name: string;
    status: string;
    review_notes: string | null;
    submitted_at: string;
  } | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);

  useEffect(() => {
    updatePageSeo({
      title: 'Submit Your Browser Game – VEXPLAY',
      description:
        'Independent developers can submit authorized HTML5 browser games to VEXPLAY for editorial review and distribution.',
      path: '/submit',
    });
    api.getCategories().then((res) => setCategories(res.items)).catch(() => {});
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.submitGame(form);
      setReceipt({
        tracking_code: res.submission.tracking_code,
        game_title: res.submission.game_title,
        origin_allowlisted: res.submission.origin_allowlisted,
      });
      setForm({
        developer_name: '',
        developer_email: '',
        game_title: '',
        game_description: '',
        category_slug: categories[0]?.slug || 'arcade',
        tags: '',
        thumbnail_url: '',
        embed_url: '',
        permission_confirmation: false,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit game.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault();
    setLookupError(null);
    setLookupResult(null);
    if (!lookupCode.trim()) return;
    setLookupLoading(true);
    try {
      const res = await api.lookupSubmission(lookupCode.trim());
      setLookupResult(res);
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Submission not found.');
    } finally {
      setLookupLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1160px] px-4 py-10 sm:px-6 lg:px-8">
      <div className="border-b border-[#232833] pb-6">
        <h1 className="font-display text-3xl font-bold tracking-tight text-[#F5F7FA] sm:text-4xl">
          Submit a Game
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[#949BA8] sm:text-base">
          Share your authorized HTML5 browser game with VEXPLAY players. Every submission enters a
          pending review queue—nothing publishes until rights and embed origins are verified.
        </p>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className="lg:col-span-7">
          {receipt ? (
            <div className="rounded-xl border border-emerald-500/30 bg-[#13161C] p-6">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#F5F7FA]">
                    Submission Received
                  </h2>
                  <p className="mt-1 text-sm text-[#949BA8]">
                    &ldquo;{receipt.game_title}&rdquo; has been added to the moderation queue.
                  </p>
                  <div className="mt-4 rounded-md border border-[#232833] bg-[#0B0D10] p-4">
                    <div className="text-xs text-[#949BA8]">Your Tracking Code</div>
                    <div className="mt-1 font-mono text-xl font-semibold text-[#FF7338]">
                      {receipt.tracking_code}
                    </div>
                  </div>
                  {!receipt.origin_allowlisted && (
                    <p className="mt-3 text-xs text-amber-300">
                      Note: Your embed domain is new to our allowlist. An administrator will verify
                      it before approving publication.
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => setReceipt(null)}
                    className="mt-5 rounded-md bg-[#1A1E26] px-4 py-2 text-sm font-medium text-[#F5F7FA] hover:bg-[#232833]"
                  >
                    Submit another game
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {error && (
                <div className="rounded-md border border-red-500/40 bg-red-950/40 px-4 py-3 text-sm text-red-200">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="dev-name" className="block text-xs font-medium text-[#D0D5DF]">
                    Developer or Studio Name
                  </label>
                  <input
                    id="dev-name"
                    type="text"
                    required
                    value={form.developer_name}
                    onChange={(e) => setForm({ ...form, developer_name: e.target.value })}
                    className="mt-1.5 w-full rounded-md border border-[#232833] bg-[#13161C] px-3 py-2.5 text-sm text-[#F5F7FA] focus:border-[#FF5E1A] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="dev-email" className="block text-xs font-medium text-[#D0D5DF]">
                    Contact Email
                  </label>
                  <input
                    id="dev-email"
                    type="email"
                    required
                    value={form.developer_email}
                    onChange={(e) => setForm({ ...form, developer_email: e.target.value })}
                    className="mt-1.5 w-full rounded-md border border-[#232833] bg-[#13161C] px-3 py-2.5 text-sm text-[#F5F7FA] focus:border-[#FF5E1A] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="game-title" className="block text-xs font-medium text-[#D0D5DF]">
                    Game Title
                  </label>
                  <input
                    id="game-title"
                    type="text"
                    required
                    value={form.game_title}
                    onChange={(e) => setForm({ ...form, game_title: e.target.value })}
                    className="mt-1.5 w-full rounded-md border border-[#232833] bg-[#13161C] px-3 py-2.5 text-sm text-[#F5F7FA] focus:border-[#FF5E1A] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="game-category" className="block text-xs font-medium text-[#D0D5DF]">
                    Category
                  </label>
                  <select
                    id="game-category"
                    value={form.category_slug}
                    onChange={(e) => setForm({ ...form, category_slug: e.target.value })}
                    className="mt-1.5 w-full rounded-md border border-[#232833] bg-[#13161C] px-3 py-2.5 text-sm text-[#F5F7FA] focus:border-[#FF5E1A] focus:outline-none"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="game-desc" className="block text-xs font-medium text-[#D0D5DF]">
                  Game Description
                </label>
                <textarea
                  id="game-desc"
                  required
                  rows={4}
                  minLength={20}
                  value={form.game_description}
                  onChange={(e) => setForm({ ...form, game_description: e.target.value })}
                  placeholder="Describe gameplay, goals, and key features (at least 20 characters)."
                  className="mt-1.5 w-full rounded-md border border-[#232833] bg-[#13161C] px-3 py-2.5 text-sm text-[#F5F7FA] placeholder:text-[#737B8B] focus:border-[#FF5E1A] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="embed-url" className="block text-xs font-medium text-[#D0D5DF]">
                  Authorized HTTPS Embed URL
                </label>
                <input
                  id="embed-url"
                  type="url"
                  required
                  placeholder="https://your-game-host.example/embed/my-game"
                  value={form.embed_url}
                  onChange={(e) => setForm({ ...form, embed_url: e.target.value })}
                  className="mt-1.5 w-full rounded-md border border-[#232833] bg-[#13161C] px-3 py-2.5 font-mono text-sm text-[#F5F7FA] placeholder:font-sans placeholder:text-[#737B8B] focus:border-[#FF5E1A] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="thumb-url" className="block text-xs font-medium text-[#D0D5DF]">
                    Thumbnail URL (optional)
                  </label>
                  <input
                    id="thumb-url"
                    type="url"
                    placeholder="https://..."
                    value={form.thumbnail_url}
                    onChange={(e) => setForm({ ...form, thumbnail_url: e.target.value })}
                    className="mt-1.5 w-full rounded-md border border-[#232833] bg-[#13161C] px-3 py-2.5 text-sm text-[#F5F7FA] placeholder:text-[#737B8B] focus:border-[#FF5E1A] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="tags" className="block text-xs font-medium text-[#D0D5DF]">
                    Tags (comma-separated)
                  </label>
                  <input
                    id="tags"
                    type="text"
                    placeholder="puzzle, minimalist, keyboard"
                    value={form.tags}
                    onChange={(e) => setForm({ ...form, tags: e.target.value })}
                    className="mt-1.5 w-full rounded-md border border-[#232833] bg-[#13161C] px-3 py-2.5 text-sm text-[#F5F7FA] placeholder:text-[#737B8B] focus:border-[#FF5E1A] focus:outline-none"
                  />
                </div>
              </div>

              <label className="flex items-start gap-3 rounded-lg border border-[#232833] bg-[#13161C] p-4 text-sm text-[#D0D5DF]">
                <input
                  type="checkbox"
                  required
                  checked={form.permission_confirmation}
                  onChange={(e) => setForm({ ...form, permission_confirmation: e.target.checked })}
                  className="mt-0.5 h-4 w-4 rounded border-[#3A4254] accent-[#FF5E1A]"
                />
                <span>
                  I confirm that I own this game or hold explicit permission to embed and distribute
                  it on VEXPLAY.
                </span>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="rounded-md bg-[#FF5E1A] px-6 py-2.5 text-sm font-semibold text-[#0B0D10] transition-colors hover:bg-[#FF7338] disabled:opacity-50"
              >
                {submitting ? 'Submitting...' : 'Submit for Review'}
              </button>
            </form>
          )}
        </div>

        {/* Status Lookup Sidebar */}
        <aside className="lg:col-span-5">
          <div className="rounded-xl border border-[#232833] bg-[#13161C] p-6">
            <h2 className="font-display text-lg font-semibold text-[#F5F7FA]">
              Check Submission Status
            </h2>
            <p className="mt-1 text-xs text-[#949BA8]">
              Enter your tracking code to view current moderation status.
            </p>

            <form onSubmit={handleLookup} className="mt-4 flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#949BA8]" />
                <input
                  type="text"
                  value={lookupCode}
                  onChange={(e) => setLookupCode(e.target.value)}
                  placeholder="VP-1A2B3C4D"
                  aria-label="Tracking code"
                  className="w-full rounded-md border border-[#232833] bg-[#0B0D10] py-2 pr-3 pl-9 font-mono text-sm text-[#F5F7FA] placeholder:text-[#737B8B] focus:border-[#FF5E1A] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={lookupLoading}
                className="rounded-md bg-[#1A1E26] px-4 py-2 text-sm font-medium text-[#F5F7FA] hover:bg-[#232833]"
              >
                Check
              </button>
            </form>

            {lookupError && (
              <p className="mt-3 text-xs text-red-300">{lookupError}</p>
            )}

            {lookupResult && (
              <dl className="mt-4 divide-y divide-[#232833] rounded-md border border-[#232833] bg-[#0B0D10] text-sm">
                <div className="flex justify-between gap-3 px-3.5 py-2.5">
                  <dt className="text-[#949BA8]">Game</dt>
                  <dd className="font-medium text-[#F5F7FA]">{lookupResult.game_title}</dd>
                </div>
                <div className="flex justify-between gap-3 px-3.5 py-2.5">
                  <dt className="text-[#949BA8]">Status</dt>
                  <dd className="font-medium capitalize text-[#FF7338]">
                    {lookupResult.status.replace('_', ' ')}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 px-3.5 py-2.5">
                  <dt className="text-[#949BA8]">Submitted</dt>
                  <dd className="font-mono text-xs text-[#D0D5DF]">
                    {new Date(lookupResult.submitted_at).toLocaleDateString()}
                  </dd>
                </div>
                {lookupResult.review_notes && (
                  <div className="px-3.5 py-2.5">
                    <dt className="text-xs text-[#949BA8]">Reviewer Notes</dt>
                    <dd className="mt-1 text-xs text-[#D0D5DF]">{lookupResult.review_notes}</dd>
                  </div>
                )}
              </dl>
            )}
          </div>

          <div className="mt-5 rounded-xl border border-[#232833] bg-[#13161C] p-6 text-xs leading-relaxed text-[#949BA8]">
            <h3 className="font-display text-sm font-semibold text-[#F5F7FA]">
              Review Guidelines
            </h3>
            <ul className="mt-2.5 space-y-2 list-disc pl-4">
              <li>Embed URLs must use HTTPS and load cleanly inside a sandboxed iframe.</li>
              <li>Games must be playable without forced downloads or intrusive redirects.</li>
              <li>We verify publisher authorization before any title appears on VEXPLAY.</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
