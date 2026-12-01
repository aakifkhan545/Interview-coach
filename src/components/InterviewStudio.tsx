import { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Download,
  Lightbulb,
  Loader2,
  Mic,
  MicOff,
  Play,
  Send,
} from 'lucide-react';
import {
  createInterviewSession,
  saveAttemptFollowUp,
  saveQuestionAttempt,
  updateSessionProgress,
} from '../services/firestoreService';
import {
  evaluateFollowUpAnswer,
  evaluateInterviewAnswer,
  generateInterviewQuestion,
} from '../services/interviewApi';
import {
  BLUEPRINT_LIMITS,
  DIFFICULTY_LEVELS,
  DifficultyLevel,
  EvaluationResult,
  FOCUS_MODES,
  FocusMode,
  GeneratedQuestion,
  InterviewSession,
  QuestionAttempt,
  ROLE_TRACKS,
  RoleTrack,
} from '../types/interview';
import { downloadMarkdownReport, formatDuration, getScoreLabel } from '../utils/formatters';

export interface StudioLaunchConfig {
  roleTrack: RoleTrack;
  difficulty: DifficultyLevel;
  focusMode: FocusMode;
  customContext: string;
  questionCount: number;
}

interface InterviewStudioProps {
  user: User | null;
  pendingConfig: StudioLaunchConfig | null;
  onConsumePendingConfig: () => void;
  onSignIn: () => void;
  onFinishToHistory: (sessionId?: string) => void;
}

const CONTEXT_PRESETS = [
  'React 19, TypeScript & web performance optimization',
  'Distributed systems, Redis caching, PostgreSQL & queues',
  'REST/GraphQL API design, auth & rate limiting',
  'Cross-team conflict, ownership & incident leadership',
];

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function InterviewStudio({
  user,
  pendingConfig,
  onConsumePendingConfig,
  onSignIn,
  onFinishToHistory,
}: InterviewStudioProps) {
  // Setup state
  const [roleTrack, setRoleTrack] = useState<RoleTrack>('Full-Stack Engineer');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('Mid-Level');
  const [focusMode, setFocusMode] = useState<FocusMode>('Technical');
  const [questionCount, setQuestionCount] = useState<number>(3);
  const [customContext, setCustomContext] = useState<string>('');

  // Active session state
  const [stage, setStage] = useState<'setup' | 'active' | 'summary'>('setup');
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [currentIdx, setCurrentIdx] = useState<number>(0);
  const [question, setQuestion] = useState<GeneratedQuestion | null>(null);
  const [loadingQuestion, setLoadingQuestion] = useState<boolean>(false);
  const [questionError, setQuestionError] = useState<string | null>(null);

  // Answer state
  const [userAnswer, setUserAnswer] = useState<string>('');
  const [showScratchpad, setShowScratchpad] = useState<boolean>(false);
  const [codeAnswer, setCodeAnswer] = useState<string>('');
  const [revealedHints, setRevealedHints] = useState<number>(0);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [evaluating, setEvaluating] = useState<boolean>(false);
  const [evalError, setEvalError] = useState<string | null>(null);

  // Evaluation & follow-up state
  const [evaluation, setEvaluation] = useState<EvaluationResult | null>(null);
  const [currentAttemptId, setCurrentAttemptId] = useState<string | null>(null);
  const [showIdealApproach, setShowIdealApproach] = useState<boolean>(false);
  const [followUpAnswer, setFollowUpAnswer] = useState<string>('');
  const [evaluatingFollowUp, setEvaluatingFollowUp] = useState<boolean>(false);
  const [followUpResult, setFollowUpResult] = useState<{
    followUpScore: number;
    followUpFeedback: string;
  } | null>(null);

  const [completedAttempts, setCompletedAttempts] = useState<QuestionAttempt[]>([]);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const speechSupported =
    typeof window !== 'undefined' &&
    ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);

  // Question timer
  useEffect(() => {
    if (stage !== 'active' || loadingQuestion || evaluation !== null) {
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [stage, loadingQuestion, evaluation]);

  // Cleanup speech recognition on unmount
  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  async function loadQuestionForIndex(
    idx: number,
    config: StudioLaunchConfig,
    prevTitles: string[]
  ) {
    setLoadingQuestion(true);
    setQuestionError(null);
    setEvalError(null);
    setQuestion(null);
    setEvaluation(null);
    setCurrentAttemptId(null);
    setUserAnswer('');
    setCodeAnswer('');
    setRevealedHints(0);
    setElapsedSec(0);
    setShowIdealApproach(false);
    setFollowUpAnswer('');
    setFollowUpResult(null);
    setShowScratchpad(config.focusMode === 'Coding' || config.focusMode === 'System Design');

    try {
      const q = await generateInterviewQuestion({
        roleTrack: config.roleTrack,
        difficulty: config.difficulty,
        focusMode: config.focusMode,
        customContext: config.customContext,
        questionIndex: idx,
        previousTitles: prevTitles,
      });
      setQuestion(q);
    } catch (err) {
      setQuestionError(err instanceof Error ? err.message : 'Failed to load question.');
    } finally {
      setLoadingQuestion(false);
    }
  }

  async function startSessionWithConfig(config: StudioLaunchConfig) {
    setRoleTrack(config.roleTrack);
    setDifficulty(config.difficulty);
    setFocusMode(config.focusMode);
    setCustomContext(config.customContext);
    setQuestionCount(config.questionCount);
    setCompletedAttempts([]);
    setCurrentIdx(0);
    setStage('active');

    let newSid: string | null = null;
    if (user) {
      try {
        newSid = await createInterviewSession(user.uid, config);
      } catch (err) {
        setQuestionError(err instanceof Error ? err.message : 'Unable to start interview session.');
        return;
      }
    } else {
      newSid = `guest_${Date.now()}`;
    }
    setSessionId(newSid);
    await loadQuestionForIndex(0, config, []);
  }

  // Handle quick-launch from OverviewDashboard
  useEffect(() => {
    if (pendingConfig) {
      onConsumePendingConfig();
      void startSessionWithConfig(pendingConfig);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingConfig]);

  function toggleVoiceDictation() {
    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;

    const rec = new SpeechRec();
    rec.continuous = true;
    rec.interimResults = false;
    rec.lang = 'en-US';
    rec.onresult = (event) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript + ' ';
      }
      if (transcript.trim()) {
        setUserAnswer((prev) => (prev ? `${prev.trim()} ${transcript.trim()}` : transcript.trim()));
      }
    };
    rec.onerror = () => setIsRecording(false);
    rec.onend = () => setIsRecording(false);

    recognitionRef.current = rec;
    rec.start();
    setIsRecording(true);
  }

  async function handleSubmitAnswer() {
    if (!question || !userAnswer.trim()) return;
    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
    }

    setEvaluating(true);
    setEvalError(null);

    try {
      const result = await evaluateInterviewAnswer({
        roleTrack,
        difficulty,
        focusMode,
        questionTitle: question.title,
        questionPrompt: question.prompt,
        expectedConcepts: question.expectedConcepts,
        userAnswer,
        codeAnswer,
      });

      setEvaluation(result);

      const newAttempt: QuestionAttempt = {
        id: `local_${Date.now()}`,
        userId: user?.uid || 'guest',
        sessionId: sessionId || 'guest',
        questionIndex: currentIdx,
        questionTitle: question.title,
        questionPrompt: question.prompt,
        category: question.category,
        hints: question.hints,
        expectedConcepts: question.expectedConcepts,
        userAnswer: userAnswer.trim(),
        codeAnswer: codeAnswer.trim(),
        durationSec: elapsedSec,
        overallScore: result.overallScore,
        rubric: result.rubric,
        strengths: result.strengths,
        gapsToAddress: result.gapsToAddress,
        idealApproachSummary: result.idealApproachSummary,
        followUpQuestion: result.followUpQuestion,
        followUpAnswer: '',
        followUpFeedback: '',
        followUpScore: 0,
        status: 'evaluated',
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      };

      const updatedList = [...completedAttempts, newAttempt];

      if (user && sessionId && !sessionId.startsWith('guest_')) {
        const persistedId = await saveQuestionAttempt(user.uid, sessionId, {
          questionIndex: currentIdx,
          questionTitle: question.title,
          questionPrompt: question.prompt,
          category: question.category,
          hints: question.hints,
          expectedConcepts: question.expectedConcepts,
          userAnswer: userAnswer.trim(),
          codeAnswer: codeAnswer.trim(),
          durationSec: elapsedSec,
          overallScore: result.overallScore,
          rubric: result.rubric,
          strengths: result.strengths,
          gapsToAddress: result.gapsToAddress,
          idealApproachSummary: result.idealApproachSummary,
          followUpQuestion: result.followUpQuestion,
        });
        newAttempt.id = persistedId;
        setCurrentAttemptId(persistedId);

        const avg = Math.round(
          updatedList.reduce((acc, item) => acc + item.overallScore, 0) / updatedList.length
        );
        const totalDur = updatedList.reduce((acc, item) => acc + item.durationSec, 0);
        await updateSessionProgress(sessionId, {
          answeredCount: updatedList.length,
          averageScore: avg,
          totalDurationSec: totalDur,
          complete: currentIdx + 1 >= questionCount,
        });
      }

      setCompletedAttempts(updatedList);
    } catch (err) {
      setEvalError(err instanceof Error ? err.message : 'Evaluation failed.');
    } finally {
      setEvaluating(false);
    }
  }

  async function handleSubmitFollowUp() {
    if (!question || !evaluation || !followUpAnswer.trim()) return;
    setEvaluatingFollowUp(true);
    setEvalError(null);
    try {
      const res = await evaluateFollowUpAnswer({
        roleTrack,
        difficulty,
        questionPrompt: question.prompt,
        userAnswer,
        followUpQuestion: evaluation.followUpQuestion,
        followUpAnswer: followUpAnswer.trim(),
      });
      setFollowUpResult(res);

      setCompletedAttempts((prev) =>
        prev.map((a, idx) =>
          idx === prev.length - 1
            ? {
                ...a,
                followUpAnswer: followUpAnswer.trim(),
                followUpFeedback: res.followUpFeedback,
                followUpScore: res.followUpScore,
                status: 'follow_up_completed',
              }
            : a
        )
      );

      if (user && sessionId && currentAttemptId && !sessionId.startsWith('guest_')) {
        await saveAttemptFollowUp(sessionId, currentAttemptId, {
          followUpAnswer: followUpAnswer.trim(),
          followUpFeedback: res.followUpFeedback,
          followUpScore: res.followUpScore,
        });
      }
    } catch (err) {
      setEvalError(err instanceof Error ? err.message : 'Follow-up evaluation failed.');
    } finally {
      setEvaluatingFollowUp(false);
    }
  }

  async function handleNextQuestion() {
    const nextIdx = currentIdx + 1;
    if (nextIdx >= questionCount) {
      setStage('summary');
      return;
    }
    setCurrentIdx(nextIdx);
    const prevTitles = completedAttempts.map((a) => a.questionTitle);
    await loadQuestionForIndex(
      nextIdx,
      { roleTrack, difficulty, focusMode, customContext, questionCount },
      prevTitles
    );
  }

  async function handleFinishEarly() {
    if (user && sessionId && !sessionId.startsWith('guest_') && completedAttempts.length > 0) {
      const avg = Math.round(
        completedAttempts.reduce((acc, item) => acc + item.overallScore, 0) /
          completedAttempts.length
      );
      const totalDur = completedAttempts.reduce((acc, item) => acc + item.durationSec, 0);
      await updateSessionProgress(sessionId, {
        answeredCount: completedAttempts.length,
        averageScore: avg,
        totalDurationSec: totalDur,
        complete: true,
      });
    }
    setStage('summary');
  }

  if (stage === 'setup') {
    return (
      <div className="max-w-[900px] mx-auto space-y-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="space-y-1">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
              Configure Mock Interview
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Choose your target engineering track, level, and round focus. Questions adapt dynamically and include follow-up probing.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="space-y-1.5">
              <label
                htmlFor="studio-role"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Role Track
              </label>
              <select
                id="studio-role"
                value={roleTrack}
                onChange={(e) => setRoleTrack(e.target.value as RoleTrack)}
                className="w-full px-3 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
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
                Difficulty Level
              </span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {DIFFICULTY_LEVELS.map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setDifficulty(lvl)}
                    className={`py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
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
                Interview Focus
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {FOCUS_MODES.map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setFocusMode(mode)}
                    className={`py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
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

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Session Length
              </span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {[3, 5, 7].map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setQuestionCount(count)}
                    className={`py-2 text-xs font-medium font-mono tabular-nums rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      questionCount === count
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {count} Questions
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="custom-context"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Target Stack or Job Context (Optional)
              </label>
              <span className="text-[11px] font-mono tabular-nums text-slate-400">
                {customContext.length}/{BLUEPRINT_LIMITS.customContextMax}
              </span>
            </div>
            <textarea
              id="custom-context"
              rows={2}
              maxLength={BLUEPRINT_LIMITS.customContextMax}
              value={customContext}
              onChange={(e) => setCustomContext(e.target.value)}
              placeholder="e.g., Node.js microservices, PostgreSQL indexing, high-throughput event pipelines..."
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <div className="flex flex-wrap gap-2 pt-1">
              {CONTEXT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCustomContext(preset)}
                  className="px-2.5 py-1 text-xs text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-slate-100 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {user
                ? 'Responses and rubric evaluations save automatically to your account.'
                : 'Guest mode active. Sign in anytime to persist session history.'}
            </p>
            <button
              type="button"
              onClick={() =>
                void startSessionWithConfig({
                  roleTrack,
                  difficulty,
                  focusMode,
                  customContext,
                  questionCount,
                })
              }
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-4 h-4" />
              <span>Begin Mock Interview</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (stage === 'summary') {
    const avg =
      completedAttempts.length > 0
        ? Math.round(
            completedAttempts.reduce((sum, a) => sum + a.overallScore, 0) /
              completedAttempts.length
          )
        : 0;
    const totalDur = completedAttempts.reduce((sum, a) => sum + a.durationSec, 0);
    const tier = getScoreLabel(avg);

    const syntheticSession: InterviewSession = {
      id: sessionId || 'session',
      userId: user?.uid || 'guest',
      roleTrack,
      difficulty,
      focusMode,
      customContext,
      status: 'completed',
      questionCount,
      answeredCount: completedAttempts.length,
      averageScore: avg,
      totalDurationSec: totalDur,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };

    return (
      <div className="max-w-[960px] mx-auto space-y-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
            <div className="space-y-1">
              <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
                Session Complete
              </h2>
              <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                <span>{roleTrack}</span>
                <span aria-hidden="true">·</span>
                <span>{difficulty}</span>
                <span aria-hidden="true">·</span>
                <span>{focusMode}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{formatDuration(totalDur)}</span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {completedAttempts.length > 0 && (
                <button
                  type="button"
                  onClick={() => downloadMarkdownReport(syntheticSession, completedAttempts)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Markdown</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setStage('setup')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>New Session</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 py-2">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Session Average</p>
              <p className={`text-2xl font-mono tabular-nums font-semibold mt-1 ${tier.textClass}`}>
                {completedAttempts.length > 0 ? `${avg}/100` : 'N/A'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{tier.label}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Questions Answered</p>
              <p className="text-2xl font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-1">
                {completedAttempts.length}/{questionCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Total Time</p>
              <p className="text-2xl font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-1">
                {formatDuration(totalDur)}
              </p>
            </div>
          </div>

          {!user && (
            <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Sign in with Google to save future sessions and track long-term skill progression.
              </p>
              <button
                type="button"
                onClick={onSignIn}
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign In with Google
              </button>
            </div>
          )}

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {completedAttempts.map((a, i) => {
              const qTier = getScoreLabel(a.overallScore);
              return (
                <div key={a.id} className="py-4 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {i + 1}. {a.questionTitle}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {a.category} · {formatDuration(a.durationSec)}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className={`text-sm font-mono tabular-nums font-semibold ${qTier.textClass}`}>
                      {a.overallScore}/100
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {user && sessionId && !sessionId.startsWith('guest_') && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => onFinishToHistory(sessionId)}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                View full transcript in Session History
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Active Interview Stage
  return (
    <div className="max-w-[980px] mx-auto space-y-6">
      {/* Session Header Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <span className="font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            Question {currentIdx + 1} of {questionCount}
          </span>
          <span aria-hidden="true">·</span>
          <span>{roleTrack}</span>
          <span aria-hidden="true">·</span>
          <span>{difficulty}</span>
          <span aria-hidden="true">·</span>
          <span>{focusMode}</span>
        </div>

        <div className="flex items-center gap-4">
          <span className="font-mono tabular-nums text-sm font-medium text-slate-900 dark:text-slate-100">
            {formatDuration(elapsedSec)}
          </span>
          <button
            type="button"
            onClick={() => void handleFinishEarly()}
            className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
          >
            End Session
          </button>
        </div>
      </div>

      {/* Question Card */}
      {loadingQuestion ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 flex items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
          <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
          <span>Generating calibrated {difficulty} question for {roleTrack}...</span>
        </div>
      ) : questionError ? (
        <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 rounded-xl p-6 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-rose-700 dark:text-rose-400">
            <AlertCircle className="w-4 h-4" />
            <span>Could not generate question</span>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300">{questionError}</p>
          <button
            type="button"
            onClick={() =>
              void loadQuestionForIndex(
                currentIdx,
                { roleTrack, difficulty, focusMode, customContext, questionCount },
                completedAttempts.map((a) => a.questionTitle)
              )
            }
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 rounded-lg cursor-pointer"
          >
            Retry Question Generation
          </button>
        </div>
      ) : question ? (
        <div className="space-y-6">
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
                {question.category}
              </p>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                {question.title}
              </h2>
            </div>

            <p className="text-sm sm:text-[15px] text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
              {question.prompt}
            </p>

            {question.hints.length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() =>
                      setRevealedHints((prev) => Math.min(question.hints.length, prev + 1))
                    }
                    disabled={revealedHints >= question.hints.length}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 disabled:opacity-50 cursor-pointer"
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                    <span>
                      {revealedHints === 0
                        ? 'Need a nudge? Reveal Hint 1'
                        : revealedHints < question.hints.length
                        ? `Reveal Hint ${revealedHints + 1} of ${question.hints.length}`
                        : `All ${question.hints.length} hints shown`}
                    </span>
                  </button>
                </div>

                {revealedHints > 0 && (
                  <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
                    {question.hints.slice(0, revealedHints).map((hint, idx) => (
                      <li key={idx}>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          Hint {idx + 1}:
                        </span>{' '}
                        {hint}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>

          {/* Answer Input Area */}
          {!evaluation && (
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label
                  htmlFor="candidate-answer"
                  className="text-sm font-semibold text-slate-900 dark:text-slate-100"
                >
                  Your Response
                </label>
                <div className="flex items-center gap-2">
                  {speechSupported && (
                    <button
                      type="button"
                      onClick={toggleVoiceDictation}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        isRecording
                          ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {isRecording ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                      <span>{isRecording ? 'Stop Dictation' : 'Voice Dictation'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowScratchpad((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                      showScratchpad
                        ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    <span>{showScratchpad ? 'Hide Code Scratchpad' : 'Add Code / Diagram'}</span>
                  </button>
                </div>
              </div>

              <textarea
                id="candidate-answer"
                rows={6}
                maxLength={BLUEPRINT_LIMITS.userAnswerMax}
                value={userAnswer}
                onChange={(e) => setUserAnswer(e.target.value)}
                placeholder="Walk through your reasoning, trade-offs, edge cases, and concrete implementation choices..."
                className="w-full px-4 py-3 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-600"
              />

              {showScratchpad && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="code-scratchpad"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                  >
                    Code / Pseudocode / Architecture Scratchpad
                  </label>
                  <textarea
                    id="code-scratchpad"
                    rows={7}
                    maxLength={BLUEPRINT_LIMITS.codeAnswerMax}
                    value={codeAnswer}
                    onChange={(e) => setCodeAnswer(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Tab') {
                        e.preventDefault();
                        const target = e.currentTarget;
                        const start = target.selectionStart;
                        const end = target.selectionEnd;
                        const updated =
                          codeAnswer.substring(0, start) + '  ' + codeAnswer.substring(end);
                        setCodeAnswer(updated);
                        requestAnimationFrame(() => {
                          target.selectionStart = target.selectionEnd = start + 2;
                        });
                      }
                    }}
                    placeholder="// Write TypeScript, SQL, pseudocode, or component flow..."
                    className="w-full px-4 py-3 text-xs font-mono bg-slate-950 text-slate-100 border border-slate-800 rounded-lg placeholder:text-slate-500 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              )}

              {evalError && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-lg text-xs text-rose-700 dark:text-rose-300">
                  {evalError}
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                <span className="text-xs font-mono tabular-nums text-slate-400">
                  {userAnswer.trim().length} chars
                </span>
                <button
                  type="button"
                  disabled={evaluating || !userAnswer.trim()}
                  onClick={() => void handleSubmitAnswer()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                >
                  {evaluating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Evaluating Answer...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Submit for Rubric Review</span>
                    </>
                  )}
                </button>
              </div>
            </section>
          )}

          {/* Evaluation & Follow-up View */}
          {evaluation && (
            <div className="space-y-6">
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Rubric Evaluation
                    </p>
                    <div className="flex items-baseline gap-3 mt-1">
                      <span
                        className={`text-3xl font-mono tabular-nums font-bold ${
                          getScoreLabel(evaluation.overallScore).textClass
                        }`}
                      >
                        {evaluation.overallScore}/100
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          getScoreLabel(evaluation.overallScore).textClass
                        }`}
                      >
                        {getScoreLabel(evaluation.overallScore).label}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => void handleNextQuestion()}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <span>
                        {currentIdx + 1 >= questionCount
                          ? 'Finish & View Summary'
                          : 'Next Question'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* 4 Rubric Bars */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    { label: 'Technical Accuracy', score: evaluation.rubric.technicalAccuracy },
                    { label: 'Clarity & Structure', score: evaluation.rubric.clarityAndStructure },
                    { label: 'Depth & Edge Cases', score: evaluation.rubric.depthAndEdgeCases },
                    { label: 'Communication', score: evaluation.rubric.communication },
                  ].map((item) => {
                    const tier = getScoreLabel(item.score);
                    return (
                      <div
                        key={item.label}
                        className="p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg space-y-2"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-600 dark:text-slate-400">{item.label}</span>
                          <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                            {item.score}
                          </span>
                        </div>
                        <div className="h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${tier.barClass}`}
                            style={{ width: `${item.score}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                      Strengths
                    </h3>
                    <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300 list-disc pl-4 leading-relaxed">
                      {evaluation.strengths.map((s, idx) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-amber-700 dark:text-amber-400">
                      Gaps to Address
                    </h3>
                    <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300 list-disc pl-4 leading-relaxed">
                      {evaluation.gapsToAddress.map((g, idx) => (
                        <li key={idx}>{g}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Ideal Approach Collapsible */}
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <button
                    type="button"
                    onClick={() => setShowIdealApproach((prev) => !prev)}
                    className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
                  >
                    {showIdealApproach ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                    <span>
                      {showIdealApproach
                        ? 'Hide Model Approach & Expected Signals'
                        : 'Reveal Model Approach & Expected Signals'}
                    </span>
                  </button>

                  {showIdealApproach && (
                    <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      <p className="whitespace-pre-line">{evaluation.idealApproachSummary}</p>
                      {question.expectedConcepts.length > 0 && (
                        <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                            Key Signals Evaluated
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-400">
                            {question.expectedConcepts.join(' · ')}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </section>

              {/* Follow-Up Probe Card */}
              {evaluation.followUpQuestion && (
                <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
                      Interviewer Follow-Up Probe
                    </p>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                      {evaluation.followUpQuestion}
                    </p>
                  </div>

                  {!followUpResult ? (
                    <div className="space-y-3">
                      <textarea
                        rows={3}
                        maxLength={BLUEPRINT_LIMITS.followUpAnswerMax}
                        value={followUpAnswer}
                        onChange={(e) => setFollowUpAnswer(e.target.value)}
                        placeholder="Defend your design choice or address the trade-off raised above..."
                        className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={evaluatingFollowUp || !followUpAnswer.trim()}
                          onClick={() => void handleSubmitFollowUp()}
                          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                        >
                          {evaluatingFollowUp ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Scoring Follow-Up...</span>
                            </>
                          ) : (
                            <span>Submit Follow-Up</span>
                          )}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Follow-Up Evaluated</span>
                        </div>
                        <span
                          className={`text-sm font-mono tabular-nums font-semibold ${
                            getScoreLabel(followUpResult.followUpScore).textClass
                          }`}
                        >
                          {followUpResult.followUpScore}/100
                        </span>
                      </div>
                      <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                        {followUpResult.followUpFeedback}
                      </p>
                    </div>
                  )}
                </section>
              )}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
