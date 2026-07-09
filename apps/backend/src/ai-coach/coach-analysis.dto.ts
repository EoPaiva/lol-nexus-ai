export interface CoachAnalysisDto {
  matchId: string;
  summary: string;
  mistakes: string[];
  strengths: string[];
  nextSteps: string[];
  promptVersion: string;
}
