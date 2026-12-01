import { InterviewSession, QuestionAttempt } from '../types/interview';

export function formatDuration(totalSec: number): string {
  const safe = Math.max(0, Math.round(totalSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hrs}h ${String(remMins).padStart(2, '0')}m`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDateShort(ms: number): string {
  return new Date(ms).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function getScoreLabel(score: number): {
  label: string;
  textClass: string;
  barClass: string;
} {
  if (score >= 85) {
    return {
      label: 'Strong Signal',
      textClass: 'text-emerald-700 dark:text-emerald-400',
      barClass: 'bg-emerald-600 dark:bg-emerald-500',
    };
  }
  if (score >= 70) {
    return {
      label: 'Solid Pass',
      textClass: 'text-blue-700 dark:text-blue-400',
      barClass: 'bg-blue-600 dark:bg-blue-500',
    };
  }
  if (score >= 50) {
    return {
      label: 'Developing',
      textClass: 'text-amber-700 dark:text-amber-400',
      barClass: 'bg-amber-600 dark:bg-amber-500',
    };
  }
  return {
    label: 'Needs Review',
    textClass: 'text-rose-700 dark:text-rose-400',
    barClass: 'bg-rose-600 dark:bg-rose-500',
  };
}

export function downloadMarkdownReport(
  session: InterviewSession,
  attempts: QuestionAttempt[]
): void {
  const lines: string[] = [
    `# PrepBench Interview Report`,
    ``,
    `- **Role Track:** ${session.roleTrack}`,
    `- **Difficulty:** ${session.difficulty}`,
    `- **Focus Mode:** ${session.focusMode}`,
    `- **Date:** ${formatDateShort(session.createdAtMs)}`,
    `- **Average Score:** ${Math.round(session.averageScore)}/100`,
    `- **Total Duration:** ${formatDuration(session.totalDurationSec)}`,
    session.customContext ? `- **Context:** ${session.customContext}` : '',
    ``,
    `---`,
    ``,
  ].filter((l) => l !== '');

  attempts.forEach((a, idx) => {
    lines.push(`## Q${idx + 1}: ${a.questionTitle} (${a.overallScore}/100)`);
    lines.push(`*Category: ${a.category} · Duration: ${formatDuration(a.durationSec)}*`);
    lines.push(``);
    lines.push(`**Prompt:**`);
    lines.push(a.questionPrompt);
    lines.push(``);
    lines.push(`**Your Answer:**`);
    lines.push(a.userAnswer);
    if (a.codeAnswer.trim()) {
      lines.push(``);
      lines.push('```');
      lines.push(a.codeAnswer);
      lines.push('```');
    }
    lines.push(``);
    lines.push(
      `**Rubric:** Technical Accuracy ${a.rubric.technicalAccuracy} · Clarity ${a.rubric.clarityAndStructure} · Depth & Edge Cases ${a.rubric.depthAndEdgeCases} · Communication ${a.rubric.communication}`
    );
    if (a.strengths.length > 0) {
      lines.push(``);
      lines.push(`**Strengths:**`);
      a.strengths.forEach((s) => lines.push(`- ${s}`));
    }
    if (a.gapsToAddress.length > 0) {
      lines.push(``);
      lines.push(`**Gaps to Address:**`);
      a.gapsToAddress.forEach((g) => lines.push(`- ${g}`));
    }
    lines.push(``);
    lines.push(`**Ideal Approach:**`);
    lines.push(a.idealApproachSummary);
    if (a.followUpQuestion) {
      lines.push(``);
      lines.push(`**Follow-Up Question:** ${a.followUpQuestion}`);
      if (a.followUpAnswer) {
        lines.push(`**Follow-Up Answer:** ${a.followUpAnswer}`);
        lines.push(`**Follow-Up Score:** ${a.followUpScore}/100`);
        lines.push(`**Follow-Up Feedback:** ${a.followUpFeedback}`);
      }
    }
    lines.push(``);
    lines.push(`---`);
    lines.push(``);
  });

  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `prepbench-${session.roleTrack.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${session.id.slice(0, 6)}.md`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
