import { useCallback, useEffect, useState } from 'react';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { api } from './lib/api';
import { AdminPage } from './pages/AdminPage';
import { CategoriesPage } from './pages/CategoriesPage';
import { GameDetailPage } from './pages/GameDetailPage';
import { HomePage } from './pages/HomePage';
import { SubmitGamePage } from './pages/SubmitGamePage';

export default function App() {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname || '/');
  const [tagFilter, setTagFilter] = useState('');
  const [featuredSlug, setFeaturedSlug] = useState<string | null>(null);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname || '/');
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    api
      .getHomeShowcase()
      .then((res) => {
        if (res.featured.length > 0) {
          setFeaturedSlug(res.featured[0].slug);
        } else if (res.recent.length > 0) {
          setFeaturedSlug(res.recent[0].slug);
        }
      })
      .catch(() => {
        // fallback gracefully
      });
  }, []);

  const navigate = useCallback((nextPath: string) => {
    if (nextPath !== window.location.pathname) {
      window.history.pushState({}, '', nextPath);
    }
    setPathname(nextPath);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSelectGame = useCallback(
    (slug: string) => {
      navigate(`/games/${slug}`);
    },
    [navigate]
  );

  const handlePlayFeatured = useCallback(() => {
    if (featuredSlug) {
      navigate(`/games/${featuredSlug}`);
    } else {
      navigate('/');
    }
  }, [featuredSlug, navigate]);

  const handleFilterTag = useCallback(
    (tag: string) => {
      setTagFilter(tag);
      navigate('/');
    },
    [navigate]
  );

  const gameMatch = pathname.match(/^\/games\/([a-z0-9-]+)\/?$/i);
  const categoryMatch = pathname.match(/^\/categories\/([a-z0-9-]+)\/?$/i);

  let content = (
    <HomePage
      initialTag={tagFilter}
      onSelectGame={handleSelectGame}
      onNavigate={navigate}
    />
  );

  if (gameMatch) {
    content = (
      <GameDetailPage
        slug={gameMatch[1].toLowerCase()}
        onSelectGame={handleSelectGame}
        onNavigate={navigate}
        onFilterTag={handleFilterTag}
      />
    );
  } else if (categoryMatch) {
    content = (
      <CategoriesPage
        selectedSlug={categoryMatch[1].toLowerCase()}
        onNavigate={navigate}
        onSelectGame={handleSelectGame}
      />
    );
  } else if (pathname === '/categories') {
    content = <CategoriesPage onNavigate={navigate} onSelectGame={handleSelectGame} />;
  } else if (pathname === '/submit') {
    content = <SubmitGamePage />;
  } else if (pathname === '/admin/storage') {
    content = <AdminPage initialTab="storage" onNavigate={navigate} />;
  } else if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    content = <AdminPage initialTab="overview" onNavigate={navigate} />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#0B0D10] text-[#F5F7FA]">
      <Header
        currentPath={pathname}
        onNavigate={navigate}
        onPlayFeatured={handlePlayFeatured}
      />
      <div className="flex-1">{content}</div>
      <Footer onNavigate={navigate} />
    </div>
  );
}
