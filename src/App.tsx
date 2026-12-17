import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { CreateDrawView } from './components/CreateDrawView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ParticipantRevealView } from './components/ParticipantRevealView';
import { ShareDashboardView } from './components/ShareDashboardView';
import { TopBar } from './components/TopBar';
import {
  fetchDrawById,
  getSavedOrganizerDraws,
  type DrawRecord,
  type SavedOrganizerDraw,
} from './lib/drawService';

type RouteState =
  | { view: 'home' }
  | { view: 'draw'; drawId: string }
  | { view: 'invite'; token: string };

function parseLocation(): RouteState {
  const hashRoute = window.location.hash.replace(/^#/, '');
  const candidate = hashRoute || window.location.pathname;

  const inviteMatch = candidate.match(/\/convite\/([^/?#]+)\/?$/);
  if (inviteMatch?.[1]) {
    return { view: 'invite', token: decodeURIComponent(inviteMatch[1]) };
  }

  const drawMatch = candidate.match(/\/sorteio\/([^/?#]+)\/?$/);
  if (drawMatch?.[1]) {
    return { view: 'draw', drawId: decodeURIComponent(drawMatch[1]) };
  }

  return { view: 'home' };
}

function AppContent() {
  const [route, setRoute] = useState<RouteState>(() => parseLocation());
  const [savedDraws, setSavedDraws] = useState<SavedOrganizerDraw[]>(() =>
    getSavedOrganizerDraws(),
  );
  const [activeDraw, setActiveDraw] = useState<DrawRecord | null>(null);
  const [loadingDraw, setLoadingDraw] = useState(false);
  const [drawNotFound, setDrawNotFound] = useState(false);

  const navigate = useCallback((hashPath: string, nextRoute: RouteState) => {
    const nextHash = hashPath === '/' ? '' : `#${hashPath}`;
    if (window.location.hash !== nextHash) {
      if (nextHash) {
        window.location.hash = nextHash;
      } else {
        window.history.pushState({}, '', window.location.pathname);
      }
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onRouteChange = () => {
      setRoute(parseLocation());
    };
    window.addEventListener('hashchange', onRouteChange);
    window.addEventListener('popstate', onRouteChange);
    return () => {
      window.removeEventListener('hashchange', onRouteChange);
      window.removeEventListener('popstate', onRouteChange);
    };
  }, []);

  // Load draw metadata when navigating to /sorteio/:drawId directly
  useEffect(() => {
    if (route.view !== 'draw') return;
    if (activeDraw?.drawId === route.drawId) {
      setDrawNotFound(false);
      return;
    }

    let cancelled = false;
    setLoadingDraw(true);
    setDrawNotFound(false);

    fetchDrawById(route.drawId)
      .then((record) => {
        if (cancelled) return;
        if (!record) {
          setDrawNotFound(true);
          setActiveDraw(null);
        } else {
          setActiveDraw(record);
        }
        setLoadingDraw(false);
      })
      .catch(() => {
        if (cancelled) return;
        setDrawNotFound(true);
        setLoadingDraw(false);
      });

    return () => {
      cancelled = true;
    };
  }, [route, activeDraw?.drawId]);

  const handleNavigateHome = () => {
    setSavedDraws(getSavedOrganizerDraws());
    navigate('/', { view: 'home' });
  };

  const handleScrollToForm = () => {
    if (route.view !== 'home') {
      handleNavigateHome();
      return;
    }
    document.getElementById('criar-sorteio')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleDrawCreated = (draw: DrawRecord) => {
    setActiveDraw(draw);
    setSavedDraws(getSavedOrganizerDraws());
    navigate(`/sorteio/${encodeURIComponent(draw.drawId)}`, {
      view: 'draw',
      drawId: draw.drawId,
    });
  };

  const handleOpenSavedDraw = (drawId: string) => {
    navigate(`/sorteio/${encodeURIComponent(drawId)}`, {
      view: 'draw',
      drawId,
    });
  };

  const handleOpenOwnInvite = (token: string) => {
    navigate(`/convite/${encodeURIComponent(token)}`, {
      view: 'invite',
      token,
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F4EE] text-[#1A211D]">
      <TopBar
        mode={route.view === 'invite' ? 'participant' : 'organizer'}
        hasSavedDraws={savedDraws.length > 0}
        onNavigateHome={handleNavigateHome}
        onScrollToForm={handleScrollToForm}
      />

      <div className="flex-1">
        {route.view === 'home' && (
          <CreateDrawView
            savedDraws={savedDraws}
            onDrawCreated={handleDrawCreated}
            onOpenSavedDraw={handleOpenSavedDraw}
          />
        )}

        {route.view === 'draw' && (
          <>
            {loadingDraw ? (
              <main className="max-w-3xl mx-auto px-5 py-20 text-center">
                <Loader2 className="w-6 h-6 text-[#1B3B2B] animate-spin mx-auto mb-3" />
                <p className="text-sm text-[#57605A]">Carregando painel do sorteio...</p>
              </main>
            ) : drawNotFound || !activeDraw ? (
              <main className="max-w-lg mx-auto px-5 py-20 text-center">
                <div className="paper-sheet border border-[#DDD5C7] rounded-2xl p-8">
                  <p className="text-xs tracking-widest uppercase text-[#8B2635] mb-2">
                    Painel não encontrado
                  </p>
                  <h1 className="text-2xl font-semibold text-[#1A211D] mb-3">
                    Este sorteio não foi localizado
                  </h1>
                  <p className="text-sm text-[#57605A] leading-relaxed mb-6">
                    Verifique se o link do painel está completo ou crie um novo sorteio de
                    Amigo Secreto agora.
                  </p>
                  <button
                    type="button"
                    onClick={handleNavigateHome}
                    className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-xl bg-[#1B3B2B] text-[#FBF9F5] text-sm font-medium hover:bg-[#132B1F] transition-colors cursor-pointer"
                  >
                    Voltar ao início
                  </button>
                </div>
              </main>
            ) : (
              <ShareDashboardView
                draw={activeDraw}
                onCreateNew={handleNavigateHome}
                onOpenOwnInvite={handleOpenOwnInvite}
              />
            )}
          </>
        )}

        {route.view === 'invite' && (
          <ParticipantRevealView
            token={route.token}
            onNavigateHome={handleNavigateHome}
          />
        )}
      </div>

      <footer className="border-t border-[#E4DDD0] mt-16">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-7 flex flex-wrap items-center justify-between gap-4 text-xs text-[#57605A]">
          <span className="font-display text-sm text-[#1B3B2B]">
            Papelzinho de Natal
          </span>
          <span>
            Sorteio cego com papelzinho dobrado e lista de desejos sincronizada
          </span>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
