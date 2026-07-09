import { CoachAnalysisDto } from './coach-analysis.dto';
import { COACH_PROMPT_VERSION } from './prompt-builder';

export function parseCoachAnalysis(matchId: string, rawText: string): CoachAnalysisDto {
  try {
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    const toStringArray = (value: unknown): string[] =>
      Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];

    return {
      matchId,
      summary: typeof parsed.summary === 'string' ? parsed.summary : rawText,
      mistakes: toStringArray(parsed.mistakes),
      strengths: toStringArray(parsed.strengths),
      nextSteps: toStringArray(parsed.nextSteps),
      promptVersion: COACH_PROMPT_VERSION,
    };
  } catch {
    return {
      matchId,
      summary: rawText,
      mistakes: [],
      strengths: [],
      nextSteps: [],
      promptVersion: COACH_PROMPT_VERSION,
    };
  }
}
