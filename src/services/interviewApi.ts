import {
  DifficultyLevel,
  EvaluationResult,
  FocusMode,
  FollowUpEvaluation,
  GeneratedQuestion,
  RoleTrack,
} from '../types/interview';

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      typeof data?.error === 'string' && data.error.length > 0
        ? data.error
        : `Request failed with status ${res.status}`;
    throw new Error(message);
  }
  return data as T;
}

export async function generateInterviewQuestion(params: {
  roleTrack: RoleTrack;
  difficulty: DifficultyLevel;
  focusMode: FocusMode;
  customContext: string;
  questionIndex: number;
  previousTitles: string[];
}): Promise<GeneratedQuestion> {
  const data = await postJson<Partial<GeneratedQuestion>>('/api/interview/generate-question', params);
  return {
    title: typeof data.title === 'string' && data.title ? data.title : 'Interview Question',
    prompt: typeof data.prompt === 'string' ? data.prompt : '',
    category: typeof data.category === 'string' && data.category ? data.category : params.focusMode,
    hints: Array.isArray(data.hints) ? data.hints.map(String) : [],
    expectedConcepts: Array.isArray(data.expectedConcepts) ? data.expectedConcepts.map(String) : [],
  };
}

export async function evaluateInterviewAnswer(params: {
  roleTrack: RoleTrack;
  difficulty: DifficultyLevel;
  focusMode: FocusMode;
  questionTitle: string;
  questionPrompt: string;
  expectedConcepts: string[];
  userAnswer: string;
  codeAnswer: string;
}): Promise<EvaluationResult> {
  const data = await postJson<Partial<EvaluationResult>>('/api/interview/evaluate', params);
  return {
    overallScore: typeof data.overallScore === 'number' ? data.overallScore : 0,
    rubric: {
      technicalAccuracy: typeof data.rubric?.technicalAccuracy === 'number' ? data.rubric.technicalAccuracy : 0,
      clarityAndStructure: typeof data.rubric?.clarityAndStructure === 'number' ? data.rubric.clarityAndStructure : 0,
      depthAndEdgeCases: typeof data.rubric?.depthAndEdgeCases === 'number' ? data.rubric.depthAndEdgeCases : 0,
      communication: typeof data.rubric?.communication === 'number' ? data.rubric.communication : 0,
    },
    strengths: Array.isArray(data.strengths) ? data.strengths.map(String) : [],
    gapsToAddress: Array.isArray(data.gapsToAddress) ? data.gapsToAddress.map(String) : [],
    idealApproachSummary: typeof data.idealApproachSummary === 'string' ? data.idealApproachSummary : '',
    followUpQuestion: typeof data.followUpQuestion === 'string' ? data.followUpQuestion : '',
  };
}

export async function evaluateFollowUpAnswer(params: {
  roleTrack: RoleTrack;
  difficulty: DifficultyLevel;
  questionPrompt: string;
  userAnswer: string;
  followUpQuestion: string;
  followUpAnswer: string;
}): Promise<FollowUpEvaluation> {
  const data = await postJson<Partial<FollowUpEvaluation>>('/api/interview/evaluate-followup', params);
  return {
    followUpScore: typeof data.followUpScore === 'number' ? data.followUpScore : 0,
    followUpFeedback: typeof data.followUpFeedback === 'string' ? data.followUpFeedback : '',
  };
}
