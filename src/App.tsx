import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import {
  fetchAttemptsAcrossSessions,
  getOrCreateUserProfile,
  subscribeToUserSessions,
} from './services/firestoreService';
import { AppView, InterviewSession, QuestionAttempt } from './types/interview';
import { CompetencyView } from './components/CompetencyView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InterviewStudio, StudioLaunchConfig } from './components/InterviewStudio';
import { OverviewDashboard } from './components/OverviewDashboard';
import { SessionHistory } from './components/SessionHistory';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('overview');
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const [sessions, setSessions] = useState<InterviewSession[]>([]);
  const [attempts, setAttempts] = useState<QuestionAttempt[]>([]);
  const [dataLoading, setDataLoading] = useState(false);

  const [pendingLaunchConfig, setPendingLaunchConfig] = useState<StudioLaunchConfig | null>(null);
  const [inspectSessionId, setInspectSessionId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('prepbench_theme') === 'dark';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('prepbench_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('prepbench_theme', 'light');
    }
  }, [darkMode]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthLoading(false);
      if (nextUser) {
        try {
          await getOrCreateUserProfile(nextUser.uid, nextUser.displayName || 'Candidate');
        } catch (err) {
          console.error('Failed to sync profile:', err);
        }
      } else {
        setSessions([]);
        setAttempts([]);
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;
    setDataLoading(true);
    const unsub = subscribeToUserSessions(
      user.uid,
      (nextSessions) => {
        setSessions(nextSessions);
        setDataLoading(false);
        const ids = nextSessions.map((s) => s.id);
        void fetchAttemptsAcrossSessions(user.uid, ids)
          .then((list) => setAttempts(list))
          .catch((err) => console.error('Failed loading attempts:', err));
      },
      (err) => {
        console.error('Session subscription error:', err);
        setDataLoading(false);
      }
    );
    return () => unsub();
  }, [user]);

  async function handleSignIn() {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in could not be completed.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    }
  }

  async function handleSignOut() {
    await signOut(auth);
  }

  function handleQuickLaunch(config: StudioLaunchConfig) {
    setPendingLaunchConfig(config);
    setActiveView('studio');
  }

  function handleInspectSession(sessionId: string) {
    setInspectSessionId(sessionId);
    setActiveView('history');
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        <Sidebar
          activeView={activeView}
          onSelectView={setActiveView}
          user={user}
          authLoading={authLoading}
          onSignIn={() => void handleSignIn()}
          onSignOut={() => void handleSignOut()}
          darkMode={darkMode}
          onToggleTheme={() => setDarkMode((prev) => !prev)}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <div className="flex-1 flex flex-col min-w-0">
          <TopBar
            activeView={activeView}
            onStartNewSession={() => {
              setPendingLaunchConfig(null);
              setActiveView('studio');
            }}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
          />

          <main className="flex-1 p-4 sm:p-8 overflow-y-auto">
            {authError && (
              <div className="max-w-[1200px] mx-auto mb-6 p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-lg text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-4">
                <span>{authError}</span>
                <button
                  type="button"
                  onClick={() => setAuthError(null)}
                  className="font-medium underline cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            {activeView === 'overview' && (
              <OverviewDashboard
                user={user}
                sessions={sessions}
                attempts={attempts}
                loading={dataLoading}
                onSignIn={() => void handleSignIn()}
                onQuickLaunch={handleQuickLaunch}
                onInspectSession={handleInspectSession}
              />
            )}

            {activeView === 'studio' && (
              <InterviewStudio
                user={user}
                pendingConfig={pendingLaunchConfig}
                onConsumePendingConfig={() => setPendingLaunchConfig(null)}
                onSignIn={() => void handleSignIn()}
                onFinishToHistory={(sid) => {
                  if (sid) setInspectSessionId(sid);
                  setActiveView('history');
                }}
              />
            )}

            {activeView === 'history' && (
              <SessionHistory
                user={user}
                sessions={sessions}
                initialSelectedSessionId={inspectSessionId}
                onStartNewSession={() => setActiveView('studio')}
                onSignIn={() => void handleSignIn()}
              />
            )}

            {activeView === 'competencies' && (
              <CompetencyView
                sessions={sessions}
                attempts={attempts}
                onStartPractice={() => setActiveView('studio')}
              />
            )}
          </main>
        </div>
      </div>
    </ErrorBoundary>
  );
}
