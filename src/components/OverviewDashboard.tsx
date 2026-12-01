import { useState } from 'react';
import { ArrowRight, LogIn, Play } from 'lucide-react';
import { User } from 'firebase/auth';
import {
  DIFFICULTY_LEVELS,
  DifficultyLevel,
  FOCUS_MODES,
  FocusMode,
  InterviewSession,
  QuestionAttempt,
  ROLE_TRACKS,
  RoleTrack,
} from '../types/interview';
import { formatDateShort, formatDuration, getScoreLabel } from '../utils/formatters';

interface OverviewDashboardProps {
  user: User | null;
  sessions: InterviewSession[];
  attempts: QuestionAttempt[];
  loading: boolean;
  onSignIn: () => void;
  onQuickLaunch: (config: {
    roleTrack: RoleTrack;
    difficulty: DifficultyLevel;
    focusMode: FocusMode;
    customContext: string;
    questionCount: number;
  }) => void;
  onInspectSession: (sessionId: string) => void;
}

export function OverviewDashboard({
  user,
  sessions,
  attempts,
  loading,
  onSignIn,
  onQuickLaunch,
  onInspectSession,
}: OverviewDashboardProps) {
  const [roleTrack, setRoleTrack] = useState<RoleTrack>('Full-Stack Engineer');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('Mid-Level');
  const [focusMode, setFocusMode] = useState<FocusMode>('Technical');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const scoredSessions = sessions.filter((s) => s.answeredCount > 0);
  const completedCount = sessions.filter((s) => s.status === 'completed').length;
  const avgScore =
    scoredSessions.length > 0
      ? Math.round(
          scoredSessions.reduce((acc, s) => acc + s.averageScore, 0) / scoredSessions.length
        )
      : 0;
  const totalQuestions = attempts.length || sessions.reduce((acc, s) => acc + s.answeredCount, 0);
  const totalSeconds = sessions.reduce((acc, s) => acc + s.totalDurationSec, 0);

  const rubricAverages = {
    technicalAccuracy:
      attempts.length > 0
        ? Math.round(
            attempts.reduce((acc, a) => acc + a.rubric.technicalAccuracy, 0) / attempts.length
          )
        : 0,
    clarityAndStructure:
      attempts.length > 0
        ? Math.round(
            attempts.reduce((acc, a) => acc + a.rubric.clarityAndStructure, 0) / attempts.length
          )
        : 0,
    depthAndEdgeCases:
      attempts.length > 0
        ? Math.round(
            attempts.reduce((acc, a) => acc + a.rubric.depthAndEdgeCases, 0) / attempts.length
          )
        : 0,
    communication:
      attempts.length > 0
        ? Math.round(
            attempts.reduce((acc, a) => acc + a.rubric.communication, 0) / attempts.length
          )
        : 0,
  };

  const chartSessions = [...scoredSessions].slice(0, 10).reverse();

  return (
    <div className="max-w-[1200px] mx-auto space-y-8">
      {!user && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Sign in to save your interview history and skill trends
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              You can practice in the Interview Studio immediately, or connect Google to persist evaluations across sessions.
            </p>
          </div>
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 rounded-lg hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Sign In with Google</span>
          </button>
        </div>
      )}

      {/* 4-column metric strip */}
      <section
        aria-label="Practice summary metrics"
        className="grid grid-cols-2 lg:grid-cols-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800"
      >
        <div className="p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Sessions Completed
          </p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {loading ? '—' : completedCount}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {sessions.length} total recorded
          </p>
        </div>

        <div className="p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Average Rubric Score
          </p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {loading ? '—' : scoredSessions.length > 0 ? `${avgScore}/100` : 'N/A'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {scoredSessions.length > 0 ? getScoreLabel(avgScore).label : 'No scored rounds yet'}
          </p>
        </div>

        <div className="p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Questions Evaluated
          </p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {loading ? '—' : totalQuestions}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Includes follow-up defenses
          </p>
        </div>

        <div className="p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Practice Time
          </p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {loading ? '—' : formatDuration(totalSeconds)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Timed mock responses
          </p>
        </div>
      </section>

      {/* Main 2-column workspace: Score Trend + Quick Start */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Score Progression
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Last {Math.max(chartSessions.length, 1)} scored interview rounds
              </p>
            </div>
            {hoveredIdx !== null && chartSessions[hoveredIdx] && (
              <div className="text-right text-xs tabular-nums">
                <span className="font-semibold font-mono text-slate-900 dark:text-slate-100">
                  {Math.round(chartSessions[hoveredIdx].averageScore)}/100
                </span>
                <span className="text-slate-400 mx-1.5">·</span>
                <span className="text-slate-500 dark:text-slate-400">
                  {chartSessions[hoveredIdx].roleTrack}
                </span>
              </div>
            )}
          </div>

          {chartSessions.length === 0 ? (
            <div className="h-44 flex flex-col items-center justify-center text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-lg px-4">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No performance trend yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm">
                Complete your first mock interview question to plot rubric scores over time.
              </p>
            </div>
          ) : (
            <div className="h-44 w-full">
              <svg
                viewBox="0 0 560 160"
                className="w-full h-full overflow-visible"
                role="img"
                aria-label="Score progression chart"
              >
                {[0, 25, 50, 75, 100].map((tick) => {
                  const y = 136 - (tick / 100) * 116;
                  return (
                    <g key={tick}>
                      <line
                        x1="36"
                        y1={y}
                        x2="544"
                        y2={y}
                        className="stroke-slate-200 dark:stroke-slate-800"
                        strokeDasharray="3 3"
                      />
                      <text
                        x="28"
                        y={y + 4}
                        textAnchor="end"
                        className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
                      >
                        {tick}
                      </text>
                    </g>
                  );
                })}

                {chartSessions.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#2563EB"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={chartSessions
                      .map((s, i) => {
                        const x =
                          48 +
                          (i * (532 - 48)) / Math.max(1, chartSessions.length - 1);
                        const y = 136 - (Math.min(100, Math.max(0, s.averageScore)) / 100) * 116;
                        return `${x},${y}`;
                      })
                      .join(' ')}
                  />
                )}

                {chartSessions.map((s, i) => {
                  const x =
                    chartSessions.length === 1
                      ? 290
                      : 48 + (i * (532 - 48)) / (chartSessions.length - 1);
                  const y = 136 - (Math.min(100, Math.max(0, s.averageScore)) / 100) * 116;
                  const active = hoveredIdx === i;
                  return (
                    <g
                      key={s.id}
                      onMouseEnter={() => setHoveredIdx(i)}
                      onMouseLeave={() => setHoveredIdx(null)}
                      className="cursor-pointer"
                    >
                      <circle cx={x} cy={y} r="14" fill="transparent" />
                      <circle
                        cx={x}
                        cy={y}
                        r={active ? 5.5 : 4}
                        className="fill-blue-600 stroke-white dark:stroke-slate-900"
                        strokeWidth="2"
                      />
                      <text
                        x={x}
                        y="154"
                        textAnchor="middle"
                        className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
                      >
                        #{i + 1}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}

          {/* Rubric Dimension Bars */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { label: 'Technical', val: rubricAverages.technicalAccuracy },
              { label: 'Clarity', val: rubricAverages.clarityAndStructure },
              { label: 'Depth', val: rubricAverages.depthAndEdgeCases },
              { label: 'Communication', val: rubricAverages.communication },
            ].map((dim) => (
              <div key={dim.label} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600 dark:text-slate-400">{dim.label}</span>
                  <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                    {attempts.length > 0 ? dim.val : '—'}
                  </span>
                </div>
                <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      attempts.length > 0 ? getScoreLabel(dim.val).barClass : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                    style={{ width: `${attempts.length > 0 ? dim.val : 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Quick Launch Card */}
        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Quick Start Session
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Launch a calibrated 3-question mock round tailored to your target level.
            </p>
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="quick-role"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Role Track
              </label>
              <select
                id="quick-role"
                value={roleTrack}
                onChange={(e) => setRoleTrack(e.target.value as RoleTrack)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {ROLE_TRACKS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Target Level
              </span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {DIFFICULTY_LEVELS.map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setDifficulty(lvl)}
                    className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      difficulty === lvl
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Focus Mode
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {FOCUS_MODES.map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setFocusMode(mode)}
                    className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      focusMode === mode
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              onQuickLaunch({
                roleTrack,
                difficulty,
                focusMode,
                customContext: '',
                questionCount: 3,
              })
            }
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>Start 3-Question Mock</span>
          </button>
        </section>
      </div>

      {/* Recent Sessions Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Recent Sessions
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {sessions.length} {sessions.length === 1 ? 'session' : 'sessions'}
          </span>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((row) => (
              <div
                key={row}
                className="h-10 bg-slate-100 dark:bg-slate-800 rounded-lg animate-pulse"
              />
            ))}
          </div>
        ) : sessions.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              No interview sessions recorded yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Configure a track above or open the Interview Studio to run a timed mock session with live AI rubric grading.
            </p>
            <button
              type="button"
              onClick={() =>
                onQuickLaunch({
                  roleTrack,
                  difficulty,
                  focusMode,
                  customContext: '',
                  questionCount: 3,
                })
              }
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 rounded-lg hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors cursor-pointer"
            >
              <span>Start First Mock Interview</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-6">Track & Focus</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Progress</th>
                  <th className="py-3 px-4 text-right">Duration</th>
                  <th className="py-3 px-6 text-right">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {sessions.slice(0, 8).map((s) => {
                  const tier = getScoreLabel(s.averageScore);
                  return (
                    <tr
                      key={s.id}
                      onClick={() => onInspectSession(s.id)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-6">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {s.roleTrack}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                          <span>{s.difficulty}</span>
                          <span aria-hidden="true">·</span>
                          <span>{s.focusMode}</span>
                          <span aria-hidden="true">·</span>
                          <span>{s.status === 'completed' ? 'Completed' : 'In Progress'}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {formatDateShort(s.createdAtMs)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                        {s.answeredCount}/{s.questionCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                        {formatDuration(s.totalDurationSec)}
                      </td>
                      <td className="py-3 px-6 text-right whitespace-nowrap">
                        {s.answeredCount > 0 ? (
                          <span className={`font-mono tabular-nums font-semibold ${tier.textClass}`}>
                            {Math.round(s.averageScore)}/100
                          </span>
                        ) : (
                          <span className="font-mono text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
