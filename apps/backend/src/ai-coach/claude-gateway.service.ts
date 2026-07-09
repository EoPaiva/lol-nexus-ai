import { Injectable } from '@nestjs/common';
import Anthropic from '@anthropic-ai/sdk';
import { AppConfigService } from '../config/app-config.service';
import { AI_COACH_MODEL, AI_COACH_MAX_TOKENS } from './ai-coach.constants';

@Injectable()
export class ClaudeGatewayService {
  private readonly client: Anthropic;

  constructor(private readonly config: AppConfigService) {
    this.client = new Anthropic({ apiKey: this.config.anthropicApiKey ?? '' });
  }

  async generateAnalysis(prompt: { system: string; user: string }): Promise<string> {
    const response = await this.client.messages.create({
      model: AI_COACH_MODEL,
      max_tokens: AI_COACH_MAX_TOKENS,
      system: prompt.system,
      messages: [{ role: 'user', content: prompt.user }],
    });

    const block = response.content[0];
    if (block === undefined || block.type !== 'text') {
      throw new Error('Resposta da Claude API sem bloco de texto');
    }

    return block.text;
  }
}
