import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const VALID_ROLES = new Set([
  'Frontend Engineer',
  'Backend Engineer',
  'Full-Stack Engineer',
  'Systems & Architecture',
  'Data & ML Engineer',
  'Behavioral (STAR)',
]);

const VALID_DIFFICULTIES = new Set(['Entry', 'Mid-Level', 'Senior']);
const VALID_FOCUS_MODES = new Set(['Technical', 'Coding', 'System Design', 'Behavioral']);

function clampScore(value: unknown): number {
  const num = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : 0;
  return Math.max(0, Math.min(100, num));
}

function cleanString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function cleanStringArray(value: unknown, maxItems: number, maxItemLen: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .slice(0, maxItems)
    .map((item) => item.trim().slice(0, maxItemLen));
}

function mapGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  console.error('Gemini API raw error:', raw);
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('API key')) {
    return {
      status: 403,
      message: 'Gemini API key is missing or invalid. Please check GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'AI rate limit reached. Please wait a moment and try again.',
    };
  }
  if (raw.includes('UNAVAILABLE') || raw.includes('503')) {
    return {
      status: 503,
      message: 'The AI model is temporarily busy. Please try again in a few seconds.',
    };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return {
      status: 502,
      message: `Model lookup failed: ${raw.slice(0, 200)}`,
    };
  }
  return {
    status: 502,
    message: `Interview AI service error: ${raw.slice(0, 200)}`,
  };
}

async function callWithRetry<T>(fn: () => Promise<T>, maxRetries = 3): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('429') ||
        msg.includes('RESOURCE_EXHAUSTED');
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      const delayMs = 450 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastErr;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/interview/generate-question', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to generate questions.',
        });
        return;
      }

      const roleTrack = cleanString(req.body?.roleTrack, 60);
      const difficulty = cleanString(req.body?.difficulty, 30);
      const focusMode = cleanString(req.body?.focusMode, 40);
      const customContext = cleanString(req.body?.customContext, 500);
      const questionIndex =
        typeof req.body?.questionIndex === 'number' && Number.isInteger(req.body.questionIndex)
          ? Math.max(0, Math.min(20, req.body.questionIndex))
          : 0;
      const previousTitles = cleanStringArray(req.body?.previousTitles, 10, 200);

      if (!VALID_ROLES.has(roleTrack) || !VALID_DIFFICULTIES.has(difficulty) || !VALID_FOCUS_MODES.has(focusMode)) {
        res.status(400).json({ error: 'Invalid role track, difficulty, or focus mode.' });
        return;
      }

      const systemInstruction = `You are a seasoned Staff Engineer and technical interviewer conducting a realistic ${difficulty}-level interview for a ${roleTrack} candidate focusing on ${focusMode}.
Generate ONE clear, substantive, non-trivial interview question.
- Tailor depth strictly to ${difficulty} expectations.
- Avoid generic trivia; ask scenario-driven, architectural, debugging, coding, or STAR behavioral questions appropriate to ${focusMode}.
- Do NOT repeat topics from previousTitles.
- Provide 2 progressive hints that nudge the candidate without giving away the solution.
- Provide 3 to 5 concise expected concepts an interviewer looks for.`;

      const promptParts = [
        `Role Track: ${roleTrack}`,
        `Difficulty: ${difficulty}`,
        `Focus Mode: ${focusMode}`,
        `Question Number in Session: ${questionIndex + 1}`,
        customContext ? `Candidate Target Context / Stack: ${customContext}` : '',
        previousTitles.length > 0 ? `Already Asked (do not repeat): ${previousTitles.join(' | ')}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const response = await callWithRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: promptParts,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING, description: 'Short descriptive question title (under 100 chars).' },
                prompt: { type: Type.STRING, description: 'Full realistic interview question prompt.' },
                category: { type: Type.STRING, description: 'Specific sub-topic (e.g., Caching, Concurrency, React State, STAR Conflict).' },
                hints: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: '2 progressive interviewer hints.',
                },
                expectedConcepts: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: '3 to 5 key technical or behavioral signals expected in a strong answer.',
                },
              },
              required: ['title', 'prompt', 'category', 'hints', 'expectedConcepts'],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      const result = {
        title: cleanString(parsed.title, 200) || `${focusMode} Scenario #${questionIndex + 1}`,
        prompt: cleanString(parsed.prompt, 3000),
        category: cleanString(parsed.category, 80) || focusMode,
        hints: cleanStringArray(parsed.hints, 5, 400),
        expectedConcepts: cleanStringArray(parsed.expectedConcepts, 10, 200),
      };

      if (!result.prompt) {
        res.status(502).json({ error: 'Generated question was empty. Please retry.' });
        return;
      }

      res.json(result);
    } catch (error) {
      console.error('generate-question error:', error);
      const mapped = mapGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/interview/evaluate', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to evaluate answers.',
        });
        return;
      }

      const roleTrack = cleanString(req.body?.roleTrack, 60);
      const difficulty = cleanString(req.body?.difficulty, 30);
      const focusMode = cleanString(req.body?.focusMode, 40);
      const questionTitle = cleanString(req.body?.questionTitle, 200);
      const questionPrompt = cleanString(req.body?.questionPrompt, 3000);
      const expectedConcepts = cleanStringArray(req.body?.expectedConcepts, 10, 200);
      const userAnswer = cleanString(req.body?.userAnswer, 10000);
      const codeAnswer = cleanString(req.body?.codeAnswer, 15000);

      if (!VALID_ROLES.has(roleTrack) || !VALID_DIFFICULTIES.has(difficulty) || !VALID_FOCUS_MODES.has(focusMode)) {
        res.status(400).json({ error: 'Invalid session configuration.' });
        return;
      }
      if (!questionPrompt || !userAnswer) {
        res.status(400).json({ error: 'Question prompt and candidate answer are required.' });
        return;
      }

      const systemInstruction = `You are a calibrated, fair, and rigorous ${roleTrack} technical interviewer evaluating a ${difficulty}-level candidate.
Grade the candidate's response honestly across 4 dimensions (0-100):
1. technicalAccuracy: Correctness of concepts, complexity, APIs, or STAR execution.
2. clarityAndStructure: Logical flow, signposting, readability.
3. depthAndEdgeCases: Trade-offs, failure modes, scalability, constraints, or metrics.
4. communication: Conciseness, confidence, engineering vocabulary.

Be calibrated:
- Empty/off-topic/hand-wavy answers score 10-35.
- Partial answers missing key trade-offs score 45-68.
- Solid, accurate answers score 70-85.
- Exceptional, production-grade answers with edge cases & trade-offs score 86-98.
Always generate one sharp, natural follow-up question probing a gap or trade-off in what the candidate actually wrote.`;

      const evaluationPrompt = [
        `Role: ${roleTrack} (${difficulty} · ${focusMode})`,
        `Question Title: ${questionTitle}`,
        `Question Prompt:\n${questionPrompt}`,
        expectedConcepts.length > 0 ? `Target Concepts:\n- ${expectedConcepts.join('\n- ')}` : '',
        `Candidate Prose Explanation:\n${userAnswer}`,
        codeAnswer ? `Candidate Code / Scratchpad:\n${codeAnswer}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const response = await callWithRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: evaluationPrompt,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                overallScore: { type: Type.INTEGER, description: 'Calibrated overall score from 0 to 100.' },
                rubric: {
                  type: Type.OBJECT,
                  properties: {
                    technicalAccuracy: { type: Type.INTEGER },
                    clarityAndStructure: { type: Type.INTEGER },
                    depthAndEdgeCases: { type: Type.INTEGER },
                    communication: { type: Type.INTEGER },
                  },
                  required: ['technicalAccuracy', 'clarityAndStructure', 'depthAndEdgeCases', 'communication'],
                },
                strengths: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: '2 to 4 specific strengths observed in the answer.',
                },
                gapsToAddress: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: '2 to 4 specific technical gaps or improvements.',
                },
                idealApproachSummary: {
                  type: Type.STRING,
                  description: 'Concise model answer outlining the ideal engineering approach and trade-offs.',
                },
                followUpQuestion: {
                  type: Type.STRING,
                  description: 'One realistic interviewer follow-up probing a specific detail or gap in the candidate answer.',
                },
              },
              required: [
                'overallScore',
                'rubric',
                'strengths',
                'gapsToAddress',
                'idealApproachSummary',
                'followUpQuestion',
              ],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      const rubric = {
        technicalAccuracy: clampScore(parsed.rubric?.technicalAccuracy),
        clarityAndStructure: clampScore(parsed.rubric?.clarityAndStructure),
        depthAndEdgeCases: clampScore(parsed.rubric?.depthAndEdgeCases),
        communication: clampScore(parsed.rubric?.communication),
      };
      const overallScore = clampScore(
        parsed.overallScore ??
          Math.round(
            (rubric.technicalAccuracy +
              rubric.clarityAndStructure +
              rubric.depthAndEdgeCases +
              rubric.communication) /
              4
          )
      );

      res.json({
        overallScore,
        rubric,
        strengths: cleanStringArray(parsed.strengths, 6, 500),
        gapsToAddress: cleanStringArray(parsed.gapsToAddress, 6, 500),
        idealApproachSummary: cleanString(parsed.idealApproachSummary, 4000) || 'No summary returned.',
        followUpQuestion: cleanString(parsed.followUpQuestion, 1500),
      });
    } catch (error) {
      console.error('evaluate error:', error);
      const mapped = mapGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/interview/evaluate-followup', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets.',
        });
        return;
      }

      const roleTrack = cleanString(req.body?.roleTrack, 60);
      const difficulty = cleanString(req.body?.difficulty, 30);
      const questionPrompt = cleanString(req.body?.questionPrompt, 3000);
      const userAnswer = cleanString(req.body?.userAnswer, 10000);
      const followUpQuestion = cleanString(req.body?.followUpQuestion, 1500);
      const followUpAnswer = cleanString(req.body?.followUpAnswer, 8000);

      if (!followUpQuestion || !followUpAnswer) {
        res.status(400).json({ error: 'Follow-up question and answer are required.' });
        return;
      }

      const response = await callWithRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: [
            `Role: ${roleTrack} (${difficulty})`,
            `Original Question: ${questionPrompt}`,
            `Candidate Initial Answer: ${userAnswer}`,
            `Follow-Up Question: ${followUpQuestion}`,
            `Candidate Follow-Up Defense: ${followUpAnswer}`,
          ].join('\n\n'),
          config: {
            systemInstruction:
              'You are a calibrated technical interviewer evaluating a follow-up answer. Score 0-100 and give crisp, actionable 2-4 sentence feedback.',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                followUpScore: { type: Type.INTEGER, description: 'Score from 0 to 100.' },
                followUpFeedback: { type: Type.STRING, description: 'Concise evaluation of the follow-up defense.' },
              },
              required: ['followUpScore', 'followUpFeedback'],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        followUpScore: clampScore(parsed.followUpScore),
        followUpFeedback: cleanString(parsed.followUpFeedback, 3000) || 'Follow-up evaluated.',
      });
    } catch (error) {
      console.error('evaluate-followup error:', error);
      const mapped = mapGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`PrepBench server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
