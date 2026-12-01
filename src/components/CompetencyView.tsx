import { InterviewSession, QuestionAttempt } from '../types/interview';
import { getScoreLabel } from '../utils/formatters';

interface CompetencyViewProps {
  sessions: InterviewSession[];
  attempts: QuestionAttempt[];
  onStartPractice: () => void;
}

export function CompetencyView({ sessions, attempts, onStartPractice }: CompetencyViewProps) {
  if (attempts.length === 0) {
    return (
      <div className="max-w-[960px] mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Skill Breakdown Unlocks After Your First Evaluated Question
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Once you complete a mock question, PrepBench aggregates your four rubric dimensions, tracks performance by role, and surfaces recurring technical gaps.
        </p>
        <button
          type="button"
          onClick={onStartPractice}
          className="inline-flex items-center px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
        >
          Open Interview Studio
        </button>
      </div>
    );
  }

  const avgDim = (key: keyof QuestionAttempt['rubric']) =>
    Math.round(attempts.reduce((sum, a) => sum + a.rubric[key], 0) / attempts.length);

  const dimensions = [
    {
      name: 'Technical Accuracy',
      score: avgDim('technicalAccuracy'),
      description: 'Correctness of algorithms, APIs, architecture invariants, and core fundamentals.',
    },
    {
      name: 'Clarity & Structure',
      score: avgDim('clarityAndStructure'),
      description: 'Logical pacing, upfront framing, and concise explanation flow.',
    },
    {
      name: 'Depth & Edge Cases',
      score: avgDim('depthAndEdgeCases'),
      description: 'Failure modes, complexity bounds, trade-offs, and production constraints.',
    },
    {
      name: 'Communication',
      score: avgDim('communication'),
      description: 'Precision of engineering vocabulary and justification of design choices.',
    },
  ];

  const sortedDims = [...dimensions].sort((a, b) => b.score - a.score);
  const strongest = sortedDims[0];
  const focusArea = sortedDims[sortedDims.length - 1];

  const trackMap = new Map<string, { total: number; count: number }>();
  sessions
    .filter((s) => s.answeredCount > 0)
    .forEach((s) => {
      const prev = trackMap.get(s.roleTrack) ?? { total: 0, count: 0 };
      trackMap.set(s.roleTrack, {
        total: prev.total + s.averageScore,
        count: prev.count + 1,
      });
    });

  const trackStats = Array.from(trackMap.entries()).map(([track, val]) => ({
    track,
    avg: Math.round(val.total / val.count),
    count: val.count,
  }));

  const recentGaps = attempts.flatMap((a) => a.gapsToAddress).slice(0, 8);
  const recentStrengths = attempts.flatMap((a) => a.strengths).slice(0, 8);

  return (
    <div className="max-w-[1200px] mx-auto space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-2">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Strongest Competency
          </p>
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {strongest.name}
            </h2>
            <span className="text-2xl font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
              {strongest.score}/100
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {strongest.description}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-2">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Highest-Leverage Improvement Area
          </p>
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {focusArea.name}
            </h2>
            <span className="text-2xl font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400">
              {focusArea.score}/100
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {focusArea.description}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Rubric Dimension Averages
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Aggregated across {attempts.length} evaluated {attempts.length === 1 ? 'answer' : 'answers'}
            </p>
          </div>
          <div className="space-y-4">
            {dimensions.map((d) => {
              const tier = getScoreLabel(d.score);
              return (
                <div key={d.name} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {d.name}
                    </span>
                    <div className="flex items-center gap-2 text-xs">
                      <span className={tier.textClass}>{tier.label}</span>
                      <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {d.score}/100
                      </span>
                    </div>
                  </div>
                  <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${tier.barClass}`}
                      style={{ width: `${d.score}%` }}
                    />
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{d.description}</p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Performance by Track
          </h2>
          {trackStats.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No completed track averages yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {trackStats.map((item) => {
                const tier = getScoreLabel(item.avg);
                return (
                  <div key={item.track} className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {item.track}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {item.count} {item.count === 1 ? 'session' : 'sessions'}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className={`text-sm font-mono tabular-nums font-semibold ${tier.textClass}`}>
                        {item.avg}/100
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Recurring Coaching Gaps
          </h3>
          <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed list-disc pl-4">
            {recentGaps.map((g, idx) => (
              <li key={idx}>{g}</li>
            ))}
          </ul>
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Verified Strengths
          </h3>
          <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed list-disc pl-4">
            {recentStrengths.map((s, idx) => (
              <li key={idx}>{s}</li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
