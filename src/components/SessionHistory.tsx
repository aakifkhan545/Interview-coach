import { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { Download, Loader2, Search, Trash2 } from 'lucide-react';
import { deleteSessionWithAttempts, fetchSessionAttempts } from '../services/firestoreService';
import {
  DIFFICULTY_LEVELS,
  InterviewSession,
  QuestionAttempt,
  ROLE_TRACKS,
} from '../types/interview';
import { downloadMarkdownReport, formatDateShort, formatDuration, getScoreLabel } from '../utils/formatters';

interface SessionHistoryProps {
  user: User | null;
  sessions: InterviewSession[];
  initialSelectedSessionId: string | null;
  onStartNewSession: () => void;
  onSignIn: () => void;
}

export function SessionHistory({
  user,
  sessions,
  initialSelectedSessionId,
  onStartNewSession,
  onSignIn,
}: SessionHistoryProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [difficultyFilter, setDifficultyFilter] = useState<string>('ALL');
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(
    initialSelectedSessionId
  );
  const [attempts, setAttempts] = useState<QuestionAttempt[]>([]);
  const [loadingAttempts, setLoadingAttempts] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (initialSelectedSessionId) {
      setSelectedSessionId(initialSelectedSessionId);
    } else if (!selectedSessionId && sessions.length > 0) {
      setSelectedSessionId(sessions[0].id);
    }
  }, [initialSelectedSessionId, sessions, selectedSessionId]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!user || !selectedSessionId) {
        setAttempts([]);
        return;
      }
      setLoadingAttempts(true);
      try {
        const list = await fetchSessionAttempts(user.uid, selectedSessionId);
        if (!cancelled) {
          setAttempts(list);
        }
      } finally {
        if (!cancelled) {
          setLoadingAttempts(false);
        }
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [user, selectedSessionId]);

  if (!user) {
    return (
      <div className="max-w-[820px] mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Sign In to View Saved Session Transcripts
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Your completed interview sessions, code answers, rubric scores, and follow-up evaluations are stored securely under your Google account.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 rounded-lg hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors cursor-pointer"
        >
          Sign In with Google
        </button>
      </div>
    );
  }

  const filtered = sessions.filter((s) => {
    if (roleFilter !== 'ALL' && s.roleTrack !== roleFilter) return false;
    if (difficultyFilter !== 'ALL' && s.difficulty !== difficultyFilter) return false;
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      return (
        s.roleTrack.toLowerCase().includes(q) ||
        s.focusMode.toLowerCase().includes(q) ||
        s.customContext.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const selectedSession = sessions.find((s) => s.id === selectedSessionId) || null;

  async function handleDeleteSession(id: string) {
    if (!user) return;
    setDeletingId(id);
    try {
      await deleteSessionWithAttempts(user.uid, id);
      if (selectedSessionId === id) {
        setSelectedSessionId(null);
        setAttempts([]);
      }
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="max-w-[1200px] mx-auto space-y-6">
      {/* Filter Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter by track, focus mode, or stack..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          aria-label="Filter by role track"
          className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-200"
        >
          <option value="ALL">All Tracks</option>
          {ROLE_TRACKS.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>

        <select
          value={difficultyFilter}
          onChange={(e) => setDifficultyFilter(e.target.value)}
          aria-label="Filter by difficulty"
          className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-200"
        >
          <option value="ALL">All Levels</option>
          {DIFFICULTY_LEVELS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </div>

      {sessions.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            No saved sessions yet
          </p>
          <button
            type="button"
            onClick={onStartNewSession}
            className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
          >
            Start Your First Interview
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Session List */}
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
            {filtered.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                No sessions match your current filters.
              </div>
            ) : (
              filtered.map((s) => {
                const active = s.id === selectedSessionId;
                const tier = getScoreLabel(s.averageScore);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelectedSessionId(s.id)}
                    className={`w-full text-left p-4 transition-colors cursor-pointer ${
                      active
                        ? 'bg-blue-50/70 dark:bg-blue-950/40'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {s.roleTrack}
                      </p>
                      <span
                        className={`text-xs font-mono tabular-nums font-semibold shrink-0 ${
                          s.answeredCount > 0 ? tier.textClass : 'text-slate-400'
                        }`}
                      >
                        {s.answeredCount > 0 ? `${Math.round(s.averageScore)}/100` : '—'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-1.5">
                      <span>{s.difficulty}</span>
                      <span aria-hidden="true">·</span>
                      <span>{s.focusMode}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDateShort(s.createdAtMs)}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Transcript Drilldown */}
          <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
            {!selectedSession ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Select a session from the left to inspect questions, rubric breakdowns, and your answers.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
                  <div className="space-y-1">
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                      {selectedSession.roleTrack}
                    </h2>
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                      <span>{selectedSession.difficulty}</span>
                      <span aria-hidden="true">·</span>
                      <span>{selectedSession.focusMode}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDateShort(selectedSession.createdAtMs)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatDuration(selectedSession.totalDurationSec)}
                      </span>
                    </div>
                    {selectedSession.customContext && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 pt-1">
                        Focus: {selectedSession.customContext}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {attempts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => downloadMarkdownReport(selectedSession, attempts)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Export Report</span>
                      </button>
                    )}

                    {confirmDeleteId === selectedSession.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={deletingId === selectedSession.id}
                          onClick={() => void handleDeleteSession(selectedSession.id)}
                          className="px-3 py-1.5 text-xs font-medium text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer"
                        >
                          {deletingId === selectedSession.id ? 'Deleting...' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(selectedSession.id)}
                        aria-label="Delete session"
                        className="p-2 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {loadingAttempts ? (
                  <div className="py-8 flex items-center gap-2 text-xs text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Loading session transcript...</span>
                  </div>
                ) : attempts.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No evaluated question attempts recorded in this session.
                  </p>
                ) : (
                  <div className="space-y-8 divide-y divide-slate-200 dark:divide-slate-800">
                    {attempts.map((a, idx) => {
                      const tier = getScoreLabel(a.overallScore);
                      return (
                        <article key={a.id} className={idx > 0 ? 'pt-6 space-y-4' : 'space-y-4'}>
                          <div className="flex items-start justify-between gap-4">
                            <div>
                              <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
                                Question {idx + 1} · {a.category}
                              </p>
                              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                                {a.questionTitle}
                              </h3>
                            </div>
                            <span
                              className={`text-sm font-mono tabular-nums font-semibold shrink-0 ${tier.textClass}`}
                            >
                              {a.overallScore}/100
                            </span>
                          </div>

                          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                            {a.questionPrompt}
                          </p>

                          <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg space-y-2">
                            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              Your Response
                            </p>
                            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                              {a.userAnswer}
                            </p>
                            {a.codeAnswer && (
                              <pre className="mt-2 p-3 bg-slate-900 text-slate-100 rounded-md text-[11px] font-mono overflow-x-auto">
                                {a.codeAnswer}
                              </pre>
                            )}
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            <div>Tech: {a.rubric.technicalAccuracy}</div>
                            <div>Clarity: {a.rubric.clarityAndStructure}</div>
                            <div>Depth: {a.rubric.depthAndEdgeCases}</div>
                            <div>Comm: {a.rubric.communication}</div>
                          </div>

                          <div className="space-y-1.5">
                            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              Ideal Approach
                            </p>
                            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                              {a.idealApproachSummary}
                            </p>
                          </div>

                          {a.followUpQuestion && a.followUpAnswer && (
                            <div className="p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg space-y-1.5 text-xs">
                              <p className="font-semibold text-slate-900 dark:text-slate-100">
                                Follow-Up ({a.followUpScore}/100): {a.followUpQuestion}
                              </p>
                              <p className="text-slate-600 dark:text-slate-300">
                                <span className="font-medium">Defense:</span> {a.followUpAnswer}
                              </p>
                              <p className="text-slate-600 dark:text-slate-400">
                                <span className="font-medium">Feedback:</span> {a.followUpFeedback}
                              </p>
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
