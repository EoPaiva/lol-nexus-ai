import { CoachContext } from './context-builder';

export const COACH_PROMPT_VERSION = 'v1';

export function buildCoachPrompt(context: CoachContext): { system: string; user: string } {
  const system =
    'Você é um coach de League of Legends. Responda ESTRITAMENTE em JSON válido, ' +
    'sem markdown e sem texto fora do JSON, no formato exato: ' +
    '{"summary": string, "mistakes": string[], "strengths": string[], "nextSteps": string[]}. ' +
    'Seja objetivo, cite números concretos do contexto quando fizer sentido, e evite ' +
    'repetir literalmente os últimos resumos do jogador — construa em cima deles.';

  const user = JSON.stringify(context);

  return { system, user };
}
