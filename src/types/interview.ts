export const ROLE_TRACKS = [
  'Frontend Engineer',
  'Backend Engineer',
  'Full-Stack Engineer',
  'Systems & Architecture',
  'Data & ML Engineer',
  'Behavioral (STAR)',
] as const;

export type RoleTrack = (typeof ROLE_TRACKS)[number];

export const DIFFICULTY_LEVELS = ['Entry', 'Mid-Level', 'Senior'] as const;
export type DifficultyLevel = (typeof DIFFICULTY_LEVELS)[number];

export const FOCUS_MODES = ['Technical', 'Coding', 'System Design', 'Behavioral'] as const;
export type FocusMode = (typeof FOCUS_MODES)[number];

export interface RubricScores {
  technicalAccuracy: number;
  clarityAndStructure: number;
  depthAndEdgeCases: number;
  communication: number;
}

export interface UserProfile {
  userId: string;
  displayName: string;
  targetRole: RoleTrack;
  targetLevel: DifficultyLevel;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface InterviewSession {
  id: string;
  userId: string;
  roleTrack: RoleTrack;
  difficulty: DifficultyLevel;
  focusMode: FocusMode;
  customContext: string;
  status: 'in_progress' | 'completed';
  questionCount: number;
  answeredCount: number;
  averageScore: number;
  totalDurationSec: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface QuestionAttempt {
  id: string;
  userId: string;
  sessionId: string;
  questionIndex: number;
  questionTitle: string;
  questionPrompt: string;
  category: string;
  hints: string[];
  expectedConcepts: string[];
  userAnswer: string;
  codeAnswer: string;
  durationSec: number;
  overallScore: number;
  rubric: RubricScores;
  strengths: string[];
  gapsToAddress: string[];
  idealApproachSummary: string;
  followUpQuestion: string;
  followUpAnswer: string;
  followUpFeedback: string;
  followUpScore: number;
  status: 'evaluated' | 'follow_up_completed';
  createdAtMs: number;
  updatedAtMs: number;
}

export interface GeneratedQuestion {
  title: string;
  prompt: string;
  category: string;
  hints: string[];
  expectedConcepts: string[];
}

export interface EvaluationResult {
  overallScore: number;
  rubric: RubricScores;
  strengths: string[];
  gapsToAddress: string[];
  idealApproachSummary: string;
  followUpQuestion: string;
}

export interface FollowUpEvaluation {
  followUpScore: number;
  followUpFeedback: string;
}

export type AppView = 'overview' | 'studio' | 'history' | 'competencies';

export const BLUEPRINT_LIMITS = {
  idMax: 128,
  displayNameMax: 120,
  customContextMax: 500,
  questionTitleMax: 200,
  questionPromptMax: 3000,
  categoryMax: 80,
  hintsMaxItems: 5,
  hintItemMax: 400,
  expectedConceptsMaxItems: 10,
  expectedConceptItemMax: 200,
  userAnswerMax: 10000,
  codeAnswerMax: 15000,
  strengthsMaxItems: 6,
  strengthItemMax: 500,
  gapsMaxItems: 6,
  gapItemMax: 500,
  idealSummaryMax: 4000,
  followUpQuestionMax: 1500,
  followUpAnswerMax: 8000,
  followUpFeedbackMax: 3000,
} as const;

export function sanitizeText(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function sanitizeList(items: string[], maxItems: number, maxLen: number): string[] {
  return items
    .map((item) => item.trim().slice(0, maxLen))
    .filter((item) => item.length > 0)
    .slice(0, maxItems);
}

export function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}
