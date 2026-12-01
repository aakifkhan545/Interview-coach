import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BLUEPRINT_LIMITS,
  clampInt,
  DifficultyLevel,
  FocusMode,
  InterviewSession,
  QuestionAttempt,
  RoleTrack,
  sanitizeList,
  sanitizeText,
  UserProfile,
} from '../types/interview';

function timestampToMs(ts: unknown): number {
  if (ts instanceof Timestamp) {
    return ts.toMillis();
  }
  if (ts && typeof ts === 'object' && 'seconds' in ts) {
    const sec = (ts as { seconds: number }).seconds;
    return sec * 1000;
  }
  return Date.now();
}

export async function getOrCreateUserProfile(
  uid: string,
  displayName: string
): Promise<UserProfile> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        userId: String(data.userId),
        displayName: String(data.displayName),
        targetRole: data.targetRole as RoleTrack,
        targetLevel: data.targetLevel as DifficultyLevel,
        createdAtMs: timestampToMs(data.createdAt),
        updatedAtMs: timestampToMs(data.updatedAt),
      };
    }

    const safeName = sanitizeText(displayName || 'Candidate', BLUEPRINT_LIMITS.displayNameMax) || 'Candidate';
    await setDoc(ref, {
      userId: uid,
      displayName: safeName,
      targetRole: 'Full-Stack Engineer',
      targetLevel: 'Mid-Level',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      userId: uid,
      displayName: safeName,
      targetRole: 'Full-Stack Engineer',
      targetLevel: 'Mid-Level',
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserPreferences(
  uid: string,
  targetRole: RoleTrack,
  targetLevel: DifficultyLevel
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      targetRole,
      targetLevel,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeToUserSessions(
  uid: string,
  onData: (sessions: InterviewSession[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'sessions';
  const q = query(collection(db, path), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: InterviewSession[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: String(data.userId),
          roleTrack: data.roleTrack as RoleTrack,
          difficulty: data.difficulty as DifficultyLevel,
          focusMode: data.focusMode as FocusMode,
          customContext: String(data.customContext ?? ''),
          status: data.status === 'completed' ? 'completed' : 'in_progress',
          questionCount: Number(data.questionCount ?? 3),
          answeredCount: Number(data.answeredCount ?? 0),
          averageScore: Number(data.averageScore ?? 0),
          totalDurationSec: Number(data.totalDurationSec ?? 0),
          createdAtMs: timestampToMs(data.createdAt),
          updatedAtMs: timestampToMs(data.updatedAt),
        };
      });
      items.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

export async function createInterviewSession(
  uid: string,
  config: {
    roleTrack: RoleTrack;
    difficulty: DifficultyLevel;
    focusMode: FocusMode;
    customContext: string;
    questionCount: number;
  }
): Promise<string> {
  const newRef = doc(collection(db, 'sessions'));
  const path = `sessions/${newRef.id}`;
  try {
    await setDoc(newRef, {
      userId: uid,
      roleTrack: config.roleTrack,
      difficulty: config.difficulty,
      focusMode: config.focusMode,
      customContext: sanitizeText(config.customContext, BLUEPRINT_LIMITS.customContextMax),
      status: 'in_progress',
      questionCount: clampInt(config.questionCount, 1, 10),
      answeredCount: 0,
      averageScore: 0,
      totalDurationSec: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return newRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSessionProgress(
  sessionId: string,
  updates: {
    answeredCount: number;
    averageScore: number;
    totalDurationSec: number;
    complete?: boolean;
  }
): Promise<void> {
  const path = `sessions/${sessionId}`;
  try {
    const payload: Record<string, unknown> = {
      answeredCount: clampInt(updates.answeredCount, 0, 10),
      averageScore: clampInt(updates.averageScore, 0, 100),
      totalDurationSec: clampInt(updates.totalDurationSec, 0, 86400),
      updatedAt: serverTimestamp(),
    };
    if (updates.complete) {
      payload.status = 'completed';
    }
    await updateDoc(doc(db, 'sessions', sessionId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveQuestionAttempt(
  uid: string,
  sessionId: string,
  payload: Omit<QuestionAttempt, 'id' | 'userId' | 'sessionId' | 'followUpAnswer' | 'followUpFeedback' | 'followUpScore' | 'status' | 'createdAtMs' | 'updatedAtMs'>
): Promise<string> {
  const newRef = doc(collection(db, 'sessions', sessionId, 'attempts'));
  const path = `sessions/${sessionId}/attempts/${newRef.id}`;
  try {
    await setDoc(newRef, {
      userId: uid,
      sessionId,
      questionIndex: clampInt(payload.questionIndex, 0, 20),
      questionTitle: sanitizeText(payload.questionTitle, BLUEPRINT_LIMITS.questionTitleMax) || 'Interview Question',
      questionPrompt: sanitizeText(payload.questionPrompt, BLUEPRINT_LIMITS.questionPromptMax) || 'Prompt',
      category: sanitizeText(payload.category, BLUEPRINT_LIMITS.categoryMax) || 'General',
      hints: sanitizeList(payload.hints, BLUEPRINT_LIMITS.hintsMaxItems, BLUEPRINT_LIMITS.hintItemMax),
      expectedConcepts: sanitizeList(
        payload.expectedConcepts,
        BLUEPRINT_LIMITS.expectedConceptsMaxItems,
        BLUEPRINT_LIMITS.expectedConceptItemMax
      ),
      userAnswer: sanitizeText(payload.userAnswer, BLUEPRINT_LIMITS.userAnswerMax) || 'No text provided.',
      codeAnswer: sanitizeText(payload.codeAnswer, BLUEPRINT_LIMITS.codeAnswerMax),
      durationSec: clampInt(payload.durationSec, 0, 7200),
      overallScore: clampInt(payload.overallScore, 0, 100),
      rubric: {
        technicalAccuracy: clampInt(payload.rubric.technicalAccuracy, 0, 100),
        clarityAndStructure: clampInt(payload.rubric.clarityAndStructure, 0, 100),
        depthAndEdgeCases: clampInt(payload.rubric.depthAndEdgeCases, 0, 100),
        communication: clampInt(payload.rubric.communication, 0, 100),
      },
      strengths: sanitizeList(payload.strengths, BLUEPRINT_LIMITS.strengthsMaxItems, BLUEPRINT_LIMITS.strengthItemMax),
      gapsToAddress: sanitizeList(payload.gapsToAddress, BLUEPRINT_LIMITS.gapsMaxItems, BLUEPRINT_LIMITS.gapItemMax),
      idealApproachSummary:
        sanitizeText(payload.idealApproachSummary, BLUEPRINT_LIMITS.idealSummaryMax) || 'See key concepts.',
      followUpQuestion: sanitizeText(payload.followUpQuestion, BLUEPRINT_LIMITS.followUpQuestionMax),
      followUpAnswer: '',
      followUpFeedback: '',
      followUpScore: 0,
      status: 'evaluated',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return newRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveAttemptFollowUp(
  sessionId: string,
  attemptId: string,
  data: {
    followUpAnswer: string;
    followUpFeedback: string;
    followUpScore: number;
  }
): Promise<void> {
  const path = `sessions/${sessionId}/attempts/${attemptId}`;
  try {
    await updateDoc(doc(db, 'sessions', sessionId, 'attempts', attemptId), {
      followUpAnswer: sanitizeText(data.followUpAnswer, BLUEPRINT_LIMITS.followUpAnswerMax) || 'Answered.',
      followUpFeedback: sanitizeText(data.followUpFeedback, BLUEPRINT_LIMITS.followUpFeedbackMax),
      followUpScore: clampInt(data.followUpScore, 0, 100),
      status: 'follow_up_completed',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchSessionAttempts(
  uid: string,
  sessionId: string
): Promise<QuestionAttempt[]> {
  const path = `sessions/${sessionId}/attempts`;
  try {
    const q = query(collection(db, 'sessions', sessionId, 'attempts'), where('userId', '==', uid));
    const snap = await getDocs(q);
    const items: QuestionAttempt[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: String(data.userId),
        sessionId: String(data.sessionId),
        questionIndex: Number(data.questionIndex ?? 0),
        questionTitle: String(data.questionTitle ?? ''),
        questionPrompt: String(data.questionPrompt ?? ''),
        category: String(data.category ?? ''),
        hints: Array.isArray(data.hints) ? data.hints.map(String) : [],
        expectedConcepts: Array.isArray(data.expectedConcepts) ? data.expectedConcepts.map(String) : [],
        userAnswer: String(data.userAnswer ?? ''),
        codeAnswer: String(data.codeAnswer ?? ''),
        durationSec: Number(data.durationSec ?? 0),
        overallScore: Number(data.overallScore ?? 0),
        rubric: {
          technicalAccuracy: Number(data.rubric?.technicalAccuracy ?? 0),
          clarityAndStructure: Number(data.rubric?.clarityAndStructure ?? 0),
          depthAndEdgeCases: Number(data.rubric?.depthAndEdgeCases ?? 0),
          communication: Number(data.rubric?.communication ?? 0),
        },
        strengths: Array.isArray(data.strengths) ? data.strengths.map(String) : [],
        gapsToAddress: Array.isArray(data.gapsToAddress) ? data.gapsToAddress.map(String) : [],
        idealApproachSummary: String(data.idealApproachSummary ?? ''),
        followUpQuestion: String(data.followUpQuestion ?? ''),
        followUpAnswer: String(data.followUpAnswer ?? ''),
        followUpFeedback: String(data.followUpFeedback ?? ''),
        followUpScore: Number(data.followUpScore ?? 0),
        status: data.status === 'follow_up_completed' ? 'follow_up_completed' : 'evaluated',
        createdAtMs: timestampToMs(data.createdAt),
        updatedAtMs: timestampToMs(data.updatedAt),
      };
    });
    items.sort((a, b) => a.questionIndex - b.questionIndex);
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAttemptsAcrossSessions(
  uid: string,
  sessionIds: string[]
): Promise<QuestionAttempt[]> {
  if (sessionIds.length === 0) return [];
  const subset = sessionIds.slice(0, 15);
  const lists = await Promise.all(subset.map((sid) => fetchSessionAttempts(uid, sid)));
  return lists.flat().sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export async function deleteSessionWithAttempts(uid: string, sessionId: string): Promise<void> {
  const attemptsPath = `sessions/${sessionId}/attempts`;
  try {
    const q = query(collection(db, 'sessions', sessionId, 'attempts'), where('userId', '==', uid));
    const snap = await getDocs(q);
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, attemptsPath);
  }

  const sessionPath = `sessions/${sessionId}`;
  try {
    await deleteDoc(doc(db, 'sessions', sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, sessionPath);
  }
}
