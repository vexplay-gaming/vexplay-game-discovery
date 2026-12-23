import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Gamepad2,
  HardDrive,
  Inbox,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { AdminStoragePanel } from '../components/AdminStoragePanel';
import { api, getAdminToken, setAdminToken } from '../lib/api';
import { updatePageSeo } from '../lib/seo';
import type {
  AdminOverview,
  AuthStatus,
  Category,
  Game,
  GameSubmission,
  ImportLog,
  ProviderConfig,
} from '../types';

type AdminTab = 'overview' | 'games' | 'storage' | 'providers' | 'submissions' | 'audit';

interface AdminPageProps {
  initialTab?: AdminTab;
  onNavigate: (path: string) => void;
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

export function AdminPage({ initialTab = 'overview', onNavigate }: AdminPageProps) {
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [actor, setActor] = useState<string | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  // Auth form state
  const [setupEmail, setSetupEmail] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Dashboard state
  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [games, setGames] = useState<Game[]>([]);
  const [gamesTotal, setGamesTotal] = useState(0);
  const [gamesPage, setGamesPage] = useState(1);
  const [gamesQuery, setGamesQuery] = useState('');
  const [gamesStatus, setGamesStatus] = useState('all');
  const [providers, setProviders] = useState<ProviderConfig[]>([]);
  const [syncLimitByProvider, setSyncLimitByProvider] = useState<Record<string, number>>({});
  const [importLogs, setImportLogs] = useState<ImportLog[]>([]);
  const [submissions, setSubmissions] = useState<GameSubmission[]>([]);
  const [subFilter, setSubFilter] = useState('all');
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [dashError, setDashError] = useState<string | null>(null);
  const [dashNotice, setDashNotice] = useState<string | null>(null);
  const [editingGame, setEditingGame] = useState<Game | null>(null);
  const [editForm, setEditForm] = useState({
    title: '',
    description: '',
    developer_name: '',
    category_id: '',
    thumbnail_url: '',
  });
  const [reviewNotesById, setReviewNotesById] = useState<Record<string, string>>({});

  useEffect(() => {
    updatePageSeo({
      title: 'Admin Console – VEXPLAY',
      description: 'Manage VEXPLAY games, Supabase Storage hosting, provider syncs, developer submissions, and analytics.',
      path: '/admin',
    });
  }, []);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const status = await api.getAuthStatus();
        if (cancelled) return;
        setAuthStatus(status);
        if (getAdminToken()) {
          const me = await api.getAdminMe();
          if (!cancelled) setActor(me.actor);
        }
      } catch {
        setAdminToken(null);
      } finally {
        if (!cancelled) setCheckingAuth(false);
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  const loadAll = useCallback(async () => {
    if (!actor) return;
    setDashError(null);
    try {
      const [ov, cats, prov, subs] = await Promise.all([
        api.getAdminOverview(),
        api.getCategories(),
        api.getAdminProviders(),
        api.getAdminSubmissions(subFilter),
      ]);
      setOverview(ov);
      setCategories(cats.items);
      setProviders(prov.providers);
      setImportLogs(prov.importLogs);
      setSubmissions(subs.items);
    } catch (err) {
      setDashError(err instanceof Error ? err.message : 'Failed to load admin data.');
    }
  }, [actor, subFilter]);

  const loadGames = useCallback(async () => {
    if (!actor) return;
    try {
      const res = await api.getAdminGames({
        q: gamesQuery.trim() || undefined,
        status: gamesStatus,
        page: gamesPage,
        limit: 15,
      });
      setGames(res.items);
      setGamesTotal(res.total);
    } catch (err) {
      setDashError(err instanceof Error ? err.message : 'Failed to load games list.');
    }
  }, [actor, gamesQuery, gamesStatus, gamesPage]);

  useEffect(() => {
    if (actor) {
      void loadAll();
    }
  }, [actor, loadAll]);

  useEffect(() => {
    if (actor && tab === 'games') {
      void loadGames();
    }
  }, [actor, tab, loadGames]);

  const handleSetup = async (e: FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError(null);
    try {
      const res = await api.setupAdmin(setupEmail.trim(), passwordInput);
      setAdminToken(res.token);
      setActor(res.actor);
      setPasswordInput('');
      setAuthStatus((prev) => (prev ? { ...prev, requiresSetup: false } : prev));
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Admin setup failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError(null);
    try {
      const res = await api.loginAdmin(passwordInput);
      setAdminToken(res.token);
      setActor(res.actor);
      setPasswordInput('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Invalid password.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = () => {
    setAdminToken(null);
    setActor(null);
    setOverview(null);
  };

  const handleQuickToggle = async (game: Game, field: 'is_approved' | 'is_active' | 'is_featured') => {
    setDashError(null);
    try {
      await api.updateAdminGame(game.id, { [field]: !game[field] });
      setDashNotice(`Updated "${game.title}".`);
      await Promise.all([loadGames(), loadAll()]);
    } catch (err) {
      setDashError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingGame) return;
    setDashError(null);
    try {
      await api.updateAdminGame(editingGame.id, {
        title: editForm.title,
        description: editForm.description,
        developer_name: editForm.developer_name,
        category_id: editForm.category_id || null,
        thumbnail_url: editForm.thumbnail_url,
      });
      setEditingGame(null);
      setDashNotice(`Saved changes to "${editForm.title}".`);
      await Promise.all([loadGames(), loadAll()]);
    } catch (err) {
      setDashError(err instanceof Error ? err.message : 'Failed to save changes.');
    }
  };

  const handleDeleteGame = async (game: Game) => {
    setDashError(null);
    try {
      await api.deleteAdminGame(game.id);
      setDashNotice(`Deleted "${game.title}".`);
      await Promise.all([loadGames(), loadAll()]);
    } catch (err) {
      setDashError(err instanceof Error ? err.message : 'Failed to delete game.');
    }
  };

  const handleSyncProvider = async (provider: string, simulated: boolean) => {
    const limit = syncLimitByProvider[provider] || 45;
    setBusyMessage(`Synchronizing ${provider} (next ${limit} games)...`);
    setDashError(null);
    try {
      // Omit offset so the backend automatically fetches and advances from config.nextOffset
      const res = await api.triggerProviderSync(provider, { simulated, limit });
      const firstReason = res.importLog.errors?.[0]?.reason;
      const skipNote =
        res.importLog.games_skipped > 0 && !firstReason
          ? ' (already imported / unchanged)'
          : firstReason
          ? ` First reason: ${firstReason}`
          : '';
      setDashNotice(
        `Sync ${res.importLog.status}: ${res.importLog.games_added} added, ${res.importLog.games_updated} updated, ${res.importLog.games_skipped} skipped.${skipNote}`
      );
      await loadAll();
    } catch (err) {
      setDashError(err instanceof Error ? err.message : 'Sync failed.');
    } finally {
      setBusyMessage(null);
    }
  };

  const handleResetProviderOffset = async (provider: string) => {
    setDashError(null);
    try {
      await api.updateProvider(provider, { reset_offset: true });
      setDashNotice(`Reset ${provider} sync pointer back to #0.`);
      await loadAll();
    } catch (err) {
      setDashError(err instanceof Error ? err.message : 'Failed to reset sync offset.');
    }
  };

  const handleReviewSubmission = async (
    id: string,
    decision: 'approved' | 'rejected' | 'needs_changes',
    overrideAllowlist = false
  ) => {
    setDashError(null);
    try {
      await api.reviewSubmission(id, decision, reviewNotesById[id] || '', overrideAllowlist);
      setDashNotice(`Submission marked as ${decision}.`);
      await loadAll();
    } catch (err) {
      setDashError(err instanceof Error ? err.message : 'Review action failed.');
    }
  };

  if (checkingAuth) {
    return (
      <div className="mx-auto max-w-md px-4 py-24 text-center text-sm text-[#949BA8]">
        Checking administrator access...
      </div>
    );
  }

  // First-run setup OR Sign-in Gate
  if (!actor) {
    const needsSetup = authStatus?.requiresSetup;
    return (
      <div className="mx-auto max-w-md px-4 py-20">
        <div className="rounded-xl border border-[#232833] bg-[#13161C] p-8">
          <div className="flex items-center gap-2.5 text-[#FF7338]">
            <ShieldCheck className="h-5 w-5" />
            <span className="text-xs font-medium">Protected Area</span>
          </div>
          <h1 className="mt-3 font-display text-2xl font-bold text-[#F5F7FA]">
            {needsSetup ? 'Claim Admin Access' : 'Administrator Sign In'}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#949BA8]">
            {needsSetup
              ? 'No ADMIN_PASSCODE is configured in the environment yet. Set an initial administrator password below (hashed securely with scrypt on the server).'
              : 'Enter your administrator password to manage games, Supabase Storage hosting, providers, and submissions.'}
          </p>

          {authError && (
            <div className="mt-4 rounded-md border border-red-500/30 bg-red-950/40 px-3 py-2 text-xs text-red-200">
              {authError}
            </div>
          )}

          <form onSubmit={needsSetup ? handleSetup : handleLogin} className="mt-6 space-y-4">
            {needsSetup && (
              <div>
                <label className="block text-xs font-medium text-[#D0D5DF]">Admin Email</label>
                <input
                  type="email"
                  required
                  value={setupEmail}
                  onChange={(e) => setSetupEmail(e.target.value)}
                  placeholder="admin@vexplay.org"
                  className="mt-1.5 w-full rounded-md border border-[#232833] bg-[#0B0D10] px-3 py-2.5 text-sm text-[#F5F7FA] focus:border-[#FF5E1A] focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#D0D5DF]">
                {needsSetup ? 'Choose Admin Password (min 8 chars)' : 'Password / Passcode'}
              </label>
              <input
                type="password"
                required
                minLength={needsSetup ? 8 : 1}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="••••••••••••"
                className="mt-1.5 w-full rounded-md border border-[#232833] bg-[#0B0D10] px-3 py-2.5 text-sm text-[#F5F7FA] focus:border-[#FF5E1A] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={authBusy}
              className="w-full rounded-md bg-[#FF5E1A] px-4 py-2.5 text-sm font-semibold text-[#0B0D10] transition-colors hover:bg-[#FF7338] disabled:opacity-60"
            >
              {authBusy
                ? 'Verifying...'
                : needsSetup
                ? 'Set Password & Enter Console'
                : 'Sign In'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof BarChart3 }> = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'storage', label: 'Game Storage', icon: HardDrive },
    { id: 'games', label: 'Games', icon: Gamepad2 },
    { id: 'providers', label: 'Providers', icon: RefreshCw },
    { id: 'submissions', label: 'Submissions', icon: Inbox },
    { id: 'audit', label: 'Audit Logs', icon: ClipboardList },
  ];

  const switchTab = (next: AdminTab) => {
    setTab(next);
    setDashError(null);
    setDashNotice(null);
    onNavigate(next === 'storage' ? '/admin/storage' : '/admin');
  };

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Sidebar Navigation */}
        <aside className="lg:col-span-3 xl:col-span-2">
          <div className="sticky top-24 space-y-6">
            <div>
              <div className="font-display text-lg font-bold text-[#F5F7FA]">Admin Console</div>
              <div className="mt-0.5 truncate text-xs text-[#949BA8]">{actor}</div>
            </div>

            <nav className="flex flex-wrap gap-1 lg:flex-col" aria-label="Admin sections">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => switchTab(item.id)}
                    className={`flex items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#1A1E26] text-[#F5F7FA]'
                        : 'text-[#949BA8] hover:bg-[#13161C] hover:text-[#F5F7FA]'
                    }`}
                  >
                    <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#FF7338]' : ''}`} />
                    {item.label}
                  </button>
                );
              })}
            </nav>

            <div className="border-t border-[#232833] pt-4">
              <button
                type="button"
                onClick={handleSignOut}
                className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-[#949BA8] transition-colors hover:bg-[#13161C] hover:text-[#F5F7FA]"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </div>
          </div>
        </aside>

        {/* Main Workspace */}
        <main className="min-w-0 space-y-6 lg:col-span-9 xl:col-span-10">
          {dashError && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-red-500/30 bg-red-950/30 px-4 py-3 text-sm text-red-100">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
                <span>{dashError}</span>
              </div>
              <button type="button" onClick={() => setDashError(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {dashNotice && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-500/30 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-100">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>{dashNotice}</span>
              </div>
              <button type="button" onClick={() => setDashNotice(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* OVERVIEW */}
          {tab === 'overview' && overview && (
            <div className="space-y-8">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#232833] pb-5">
                <div>
                  <h1 className="font-display text-2xl font-bold text-[#F5F7FA]">Overview</h1>
                  <p className="mt-1 text-sm text-[#949BA8]">
                    Catalog health, remote storage quick actions, and privacy-preserving play analytics.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => switchTab('storage')}
                  className="rounded-md bg-[#FF5E1A] px-4 py-2 text-sm font-semibold text-[#0B0D10] hover:bg-[#FF7338] whitespace-nowrap"
                >
                  Upload Game ZIP
                </button>
              </div>

              <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-[#232833] bg-[#232833] sm:grid-cols-3 lg:grid-cols-6">
                {[
                  { label: 'Total Games', value: overview.counts.totalGames },
                  { label: 'Approved', value: overview.counts.approvedGames },
                  { label: 'Pending Queue', value: overview.counts.pendingGames },
                  { label: 'Submissions', value: overview.counts.pendingSubmissions },
                  { label: 'Active Providers', value: overview.counts.activeProviders },
                  { label: 'Import Failures', value: overview.counts.recentImportFailures },
                ].map((s) => (
                  <div key={s.label} className="bg-[#13161C] px-4 py-4">
                    <div className="text-xs text-[#949BA8]">{s.label}</div>
                    <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#F5F7FA]">
                      {s.value}
                    </div>
                  </div>
                ))}
              </div>

              {/* Analytics Snapshot */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="rounded-lg border border-[#232833] bg-[#13161C] p-5">
                  <h2 className="font-display text-base font-semibold text-[#F5F7FA]">
                    Top Games by Real Usage
                  </h2>
                  <div className="mt-4 divide-y divide-[#232833] text-xs">
                    {overview.analytics.topGames.slice(0, 6).map((g) => (
                      <div key={g.id} className="flex items-center justify-between py-2.5">
                        <div>
                          <div className="font-medium text-[#F5F7FA]">{g.title}</div>
                          <div className="text-[#949BA8]">{g.categoryName}</div>
                        </div>
                        <div className="font-mono tabular-nums text-[#D0D5DF]">
                          {g.game_launches} launches · {g.page_views} views
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border border-[#232833] bg-[#13161C] p-5">
                  <h2 className="font-display text-base font-semibold text-[#F5F7FA]">
                    Authorized Embed Origins
                  </h2>
                  <ul className="mt-4 space-y-2 text-xs font-mono text-[#D0D5DF]">
                    {overview.environment.allowedEmbedOrigins.map((o) => (
                      <li key={o} className="truncate border-b border-[#232833] pb-2 last:border-0">
                        {o}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 text-xs text-[#949BA8]">
                    Storage mode: {overview.environment.storageMode} · Scheduled sync:{' '}
                    {overview.environment.cronEnabled ? 'Enabled' : 'Disabled'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* REMOTE GAME STORAGE (CLOUDFLARE R2 + ZIP UPLOAD) */}
          {tab === 'storage' && (
            <AdminStoragePanel
              categories={categories}
              onCatalogChanged={() => {
                void loadAll();
                void loadGames();
              }}
            />
          )}

          {/* GAME MANAGEMENT */}
          {tab === 'games' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#232833] pb-5">
                <h1 className="font-display text-2xl font-bold text-[#F5F7FA]">
                  Games ({gamesTotal})
                </h1>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#949BA8]" />
                    <input
                      type="text"
                      value={gamesQuery}
                      onChange={(e) => {
                        setGamesQuery(e.target.value);
                        setGamesPage(1);
                      }}
                      placeholder="Search games..."
                      className="w-56 rounded-md border border-[#232833] bg-[#13161C] py-2 pl-9 pr-3 text-sm text-[#F5F7FA] placeholder-[#5F6777] focus:border-[#FF5E1A] focus:outline-none"
                    />
                  </div>
                  <select
                    value={gamesStatus}
                    onChange={(e) => {
                      setGamesStatus(e.target.value);
                      setGamesPage(1);
                    }}
                    className="rounded-md border border-[#232833] bg-[#13161C] px-3 py-2 text-sm text-[#F5F7FA] focus:border-[#FF5E1A] focus:outline-none"
                  >
                    <option value="all">All statuses</option>
                    <option value="approved">Approved</option>
                    <option value="pending">Pending</option>
                    <option value="disabled">Disabled</option>
                    <option value="featured">Featured</option>
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-[#232833] bg-[#13161C]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#232833] bg-[#0F1218] text-[#949BA8]">
                    <tr>
                      <th className="px-4 py-3 font-medium">Title</th>
                      <th className="px-4 py-3 font-medium">Provider</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#232833]">
                    {games.map((g) => (
                      <tr key={g.id} className="hover:bg-[#171B23]">
                        <td className="px-4 py-3">
                          <div className="font-medium text-[#F5F7FA]">{g.title}</div>
                          <div className="text-[#949BA8]">
                            {g.category?.name || 'Uncategorized'} · {g.developer_name}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-[#D0D5DF]">
                          {g.provider}
                          {g.current_version ? ` (v${g.current_version})` : ''}
                        </td>
                        <td className="px-4 py-3 text-[#D0D5DF]">
                          {g.is_approved ? 'Approved' : 'Pending'} · {g.is_active ? 'Active' : 'Disabled'}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => void handleQuickToggle(g, 'is_featured')}
                              className={`rounded p-1.5 hover:bg-[#232833] ${
                                g.is_featured ? 'text-[#FF7338]' : 'text-[#949BA8]'
                              }`}
                              title="Toggle featured"
                            >
                              <Star className={`h-3.5 w-3.5 ${g.is_featured ? 'fill-current' : ''}`} />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleQuickToggle(g, 'is_approved')}
                              className="rounded px-2 py-1 text-[#FF7338] hover:bg-[#232833]"
                            >
                              {g.is_approved ? 'Unapprove' : 'Approve'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingGame(g);
                                setEditForm({
                                  title: g.title,
                                  description: g.description,
                                  developer_name: g.developer_name,
                                  category_id: g.category_id || '',
                                  thumbnail_url: g.thumbnail_url || '',
                                });
                              }}
                              className="rounded px-2 py-1 text-[#D0D5DF] hover:bg-[#232833]"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteGame(g)}
                              className="rounded p-1.5 text-[#949BA8] hover:bg-[#232833] hover:text-red-400"
                              aria-label={`Delete ${g.title}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {gamesTotal > 15 && (
                <div className="flex items-center justify-end gap-2 text-xs text-[#949BA8]">
                  <button
                    type="button"
                    disabled={gamesPage <= 1}
                    onClick={() => setGamesPage((p) => Math.max(1, p - 1))}
                    className="rounded border border-[#232833] px-3 py-1.5 hover:bg-[#1A1E26] disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <span className="font-mono tabular-nums">Page {gamesPage}</span>
                  <button
                    type="button"
                    disabled={gamesPage * 15 >= gamesTotal}
                    onClick={() => setGamesPage((p) => p + 1)}
                    className="rounded border border-[#232833] px-3 py-1.5 hover:bg-[#1A1E26] disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          )}

          {/* PROVIDERS & IMPORT HISTORY */}
          {tab === 'providers' && (
            <div className="space-y-8">
              <div className="border-b border-[#232833] pb-5">
                <h1 className="font-display text-2xl font-bold text-[#F5F7FA]">
                  Catalog Providers & Sync History
                </h1>
                <p className="mt-1 text-sm text-[#949BA8]">
                  Synchronize authorized external catalogs with deduplication, origin validation, and rate limiting.
                </p>
              </div>

              {busyMessage && (
                <div className="rounded-md border border-[#232833] bg-[#13161C] px-4 py-3 text-sm text-[#D0D5DF]">
                  {busyMessage}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {providers.map((p) => {
                  const nextOffset = Number(p.config?.nextOffset || 0) || 0;
                  const batchLimit = syncLimitByProvider[p.provider] || 45;
                  return (
                    <div key={p.provider} className="rounded-lg border border-[#232833] bg-[#13161C] p-5">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <h2 className="font-display text-base font-semibold text-[#F5F7FA]">
                            {p.display_name}
                          </h2>
                          <div className="mt-1 text-xs text-[#949BA8]">
                            {p.game_count ?? 0} games · Last sync: {formatDate(p.last_synced_at)}
                            {p.provider !== 'developer_submission' && (
                              <> · Next batch starts at #{nextOffset}</>
                            )}
                          </div>
                        </div>
                        <span className="text-xs font-medium text-[#D0D5DF]">
                          {p.is_enabled ? 'Enabled' : 'Paused'}
                        </span>
                      </div>
                      {p.last_error && (
                        <p className="mt-3 text-xs text-red-300">{p.last_error}</p>
                      )}
                      {p.provider !== 'developer_submission' && (
                        <div className="mt-4 flex flex-wrap items-center gap-2">
                          <select
                            aria-label={`Batch size for ${p.display_name}`}
                            value={batchLimit}
                            onChange={(e) =>
                              setSyncLimitByProvider((prev) => ({
                                ...prev,
                                [p.provider]: Number(e.target.value),
                              }))
                            }
                            className="rounded-md border border-[#232833] bg-[#0B0D10] px-2.5 py-1.5 text-xs text-[#D0D5DF] focus:border-[#FF5E1A] focus:outline-none"
                          >
                            <option value={15}>15 / batch</option>
                            <option value={24}>24 / batch</option>
                            <option value={45}>45 / batch</option>
                            <option value={96}>96 / batch</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => void handleSyncProvider(p.provider, false)}
                            disabled={Boolean(busyMessage)}
                            className="rounded-md bg-[#FF5E1A] px-3 py-1.5 text-xs font-semibold text-[#0B0D10] hover:bg-[#FF7338] disabled:opacity-50"
                          >
                            Sync Next Batch
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSyncProvider(p.provider, true)}
                            disabled={Boolean(busyMessage)}
                            className="rounded-md border border-[#232833] px-3 py-1.5 text-xs font-medium text-[#D0D5DF] hover:bg-[#1A1E26] disabled:opacity-50"
                          >
                            Test Simulated
                          </button>
                          {nextOffset > 0 && (
                            <button
                              type="button"
                              onClick={() => void handleResetProviderOffset(p.provider)}
                              disabled={Boolean(busyMessage)}
                              className="rounded-md border border-[#232833] px-3 py-1.5 text-xs font-medium text-[#949BA8] hover:bg-[#1A1E26] hover:text-[#F5F7FA] disabled:opacity-50"
                            >
                              Reset to #0
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="overflow-x-auto rounded-lg border border-[#232833] bg-[#13161C]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#232833] bg-[#0F1218] text-[#949BA8]">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Provider</th>
                      <th className="px-4 py-2.5 font-medium">Mode</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                      <th className="px-4 py-2.5 font-medium">Found / Added / Updated / Skipped</th>
                      <th className="px-4 py-2.5 font-medium">Reason / Errors</th>
                      <th className="px-4 py-2.5 font-medium">Started</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#232833]">
                    {importLogs.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-[#949BA8]">
                          No import runs recorded yet.
                        </td>
                      </tr>
                    ) : (
                      importLogs.map((l) => (
                        <tr key={l.id}>
                          <td className="px-4 py-2.5 font-mono text-[#F5F7FA]">{l.provider}</td>
                          <td className="px-4 py-2.5 text-[#D0D5DF]">{l.mode}</td>
                          <td className="px-4 py-2.5 text-[#D0D5DF]">{l.status}</td>
                          <td className="px-4 py-2.5 font-mono tabular-nums text-[#D0D5DF]">
                            {l.games_found} / {l.games_added} / {l.games_updated} / {l.games_skipped}
                          </td>
                          <td className="max-w-[320px] truncate px-4 py-2.5 text-amber-300" title={l.errors?.map((e) => `${e.title || e.provider_game_id || ''}: ${e.reason}`).join('\n') || ''}>
                            {l.errors && l.errors.length > 0
                              ? `${l.errors[0].reason}${l.errors.length > 1 ? ` (+${l.errors.length - 1} more)` : ''}`
                              : '—'}
                          </td>
                          <td className="px-4 py-2.5 font-mono tabular-nums text-[#949BA8]">
                            {formatDate(l.started_at)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SUBMISSIONS */}
          {tab === 'submissions' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#232833] pb-5">
                <h1 className="font-display text-2xl font-bold text-[#F5F7FA]">
                  Developer Submissions
                </h1>
                <select
                  value={subFilter}
                  onChange={(e) => setSubFilter(e.target.value)}
                  className="rounded-md border border-[#232833] bg-[#13161C] px-3 py-2 text-sm text-[#F5F7FA]"
                >
                  <option value="all">All</option>
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>

              <div className="space-y-4">
                {submissions.length === 0 ? (
                  <div className="rounded-lg border border-[#232833] bg-[#13161C] p-10 text-center text-sm text-[#949BA8]">
                    No developer submissions match this filter.
                  </div>
                ) : (
                  submissions.map((s) => (
                    <div key={s.id} className="rounded-lg border border-[#232833] bg-[#13161C] p-5">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <div className="text-xs text-[#949BA8]">
                            {s.tracking_code} · {s.status} · {s.developer_name} ({s.developer_email})
                          </div>
                          <h2 className="mt-1 font-display text-lg font-semibold text-[#F5F7FA]">
                            {s.game_title}
                          </h2>
                          <p className="mt-1 text-sm text-[#D0D5DF]">{s.game_description}</p>
                          <div className="mt-2 font-mono text-xs text-[#949BA8]">
                            Embed: {s.embed_url}
                          </div>
                        </div>
                      </div>

                      {s.status === 'pending' && (
                        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#232833] pt-4">
                          <input
                            type="text"
                            value={reviewNotesById[s.id] || ''}
                            onChange={(e) =>
                              setReviewNotesById((p) => ({ ...p, [s.id]: e.target.value }))
                            }
                            placeholder="Optional review note..."
                            className="min-w-[200px] flex-1 rounded-md border border-[#232833] bg-[#0B0D10] px-3 py-1.5 text-xs text-[#F5F7FA]"
                          />
                          <button
                            type="button"
                            onClick={() => void handleReviewSubmission(s.id, 'approved', false)}
                            className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleReviewSubmission(s.id, 'rejected', false)}
                            className="rounded-md border border-red-500/40 px-3 py-1.5 text-xs font-medium text-red-300 hover:bg-red-950/40"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* AUDIT LOGS */}
          {tab === 'audit' && overview && (
            <div className="space-y-5">
              <div className="border-b border-[#232833] pb-5">
                <h1 className="font-display text-2xl font-bold text-[#F5F7FA]">Audit Logs</h1>
                <p className="mt-1 text-sm text-[#949BA8]">
                  Recent administrative changes, ZIP uploads, version rollbacks, and deletions.
                </p>
              </div>
              <div className="overflow-x-auto rounded-lg border border-[#232833] bg-[#13161C]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#232833] bg-[#0F1218] text-[#949BA8]">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Action</th>
                      <th className="px-4 py-2.5 font-medium">Actor</th>
                      <th className="px-4 py-2.5 font-medium">Target</th>
                      <th className="px-4 py-2.5 font-medium">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#232833]">
                    {overview.auditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-8 text-center text-[#949BA8]">
                          No audit events recorded yet.
                        </td>
                      </tr>
                    ) : (
                      overview.auditLogs.map((a) => (
                        <tr key={a.id}>
                          <td className="px-4 py-2.5 font-mono text-[#F5F7FA]">{a.action}</td>
                          <td className="px-4 py-2.5 text-[#D0D5DF]">{a.actor}</td>
                          <td className="px-4 py-2.5 font-mono text-[#949BA8]">
                            {a.target_type}:{a.target_id || '—'}
                          </td>
                          <td className="px-4 py-2.5 font-mono tabular-nums text-[#949BA8]">
                            {formatDate(a.created_at)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Edit Game Metadata Modal */}
      {editingGame && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-xl border border-[#232833] bg-[#13161C] p-6">
            <div className="flex items-center justify-between border-b border-[#232833] pb-3">
              <h2 className="font-display text-lg font-semibold text-[#F5F7FA]">
                Edit Game Metadata
              </h2>
              <button type="button" onClick={() => setEditingGame(null)}>
                <X className="h-4 w-4 text-[#949BA8]" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#D0D5DF]">Title</label>
                <input
                  type="text"
                  required
                  value={editForm.title}
                  onChange={(e) => setEditForm((p) => ({ ...p, title: e.target.value }))}
                  className="mt-1 w-full rounded-md border border-[#232833] bg-[#0B0D10] px-3 py-2 text-sm text-[#F5F7FA]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#D0D5DF]">Developer</label>
                <input
                  type="text"
                  required
                  value={editForm.developer_name}
                  onChange={(e) => setEditForm((p) => ({ ...p, developer_name: e.target.value }))}
                  className="mt-1 w-full rounded-md border border-[#232833] bg-[#0B0D10] px-3 py-2 text-sm text-[#F5F7FA]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#D0D5DF]">Category</label>
                <select
                  value={editForm.category_id}
                  onChange={(e) => setEditForm((p) => ({ ...p, category_id: e.target.value }))}
                  className="mt-1 w-full rounded-md border border-[#232833] bg-[#0B0D10] px-3 py-2 text-sm text-[#F5F7FA]"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#D0D5DF]">Thumbnail URL</label>
                <input
                  type="text"
                  value={editForm.thumbnail_url}
                  onChange={(e) => setEditForm((p) => ({ ...p, thumbnail_url: e.target.value }))}
                  className="mt-1 w-full rounded-md border border-[#232833] bg-[#0B0D10] px-3 py-2 text-sm text-[#F5F7FA]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#D0D5DF]">Description</label>
                <textarea
                  rows={3}
                  required
                  value={editForm.description}
                  onChange={(e) => setEditForm((p) => ({ ...p, description: e.target.value }))}
                  className="mt-1 w-full rounded-md border border-[#232833] bg-[#0B0D10] px-3 py-2 text-sm text-[#F5F7FA]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingGame(null)}
                  className="rounded-md border border-[#232833] px-4 py-2 text-xs font-medium text-[#D0D5DF]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-[#FF5E1A] px-4 py-2 text-xs font-semibold text-[#0B0D10] hover:bg-[#FF7338]"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
