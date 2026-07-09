import { Injectable } from '@nestjs/common';
import { GoogleGenAI } from '@google/genai';
import { AppConfigService } from '../config/app-config.service';
import { AI_COACH_MODEL, AI_COACH_MAX_TOKENS } from './ai-coach.constants';

@Injectable()
export class GeminiGatewayService {
  private readonly client: GoogleGenAI;

  constructor(private readonly config: AppConfigService) {
    this.client = new GoogleGenAI({ apiKey: this.config.geminiApiKey ?? '' });
  }

  async generateAnalysis(prompt: { system: string; user: string }): Promise<string> {
    const response = await this.client.models.generateContent({
      model: AI_COACH_MODEL,
      contents: prompt.user,
      config: {
        systemInstruction: prompt.system,
        maxOutputTokens: AI_COACH_MAX_TOKENS,
        // Desabilita "thinking" (reasoning interno): a tarefa é gerar JSON
        // estruturado determinístico, não raciocínio aberto, e tokens de
        // thinking consomem o mesmo orçamento de maxOutputTokens, truncando
        // a resposta antes do JSON terminar.
        thinkingConfig: { thinkingBudget: 0 },
      },
    });

    const text = response.text;
    if (text === undefined || text === '') {
      throw new Error('Resposta da Gemini API sem texto');
    }

    return text;
  }
}
