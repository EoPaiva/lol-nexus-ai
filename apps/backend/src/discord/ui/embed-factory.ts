import { Injectable } from '@nestjs/common';
import { EmbedBuilder } from 'discord.js';

export enum EmbedTone {
  Brand = 0x0ac8b9,
  Success = 0x57f287,
  Error = 0xed4245,
  Warning = 0xfee75c,
  Info = 0x5865f2,
}

@Injectable()
export class EmbedFactory {
  base(tone: EmbedTone = EmbedTone.Brand): EmbedBuilder {
    return new EmbedBuilder().setColor(tone).setFooter({ text: 'LoL Nexus AI' }).setTimestamp();
  }

  success(title: string, description?: string): EmbedBuilder {
    return this.titled(EmbedTone.Success, title, description);
  }

  error(title: string, description?: string): EmbedBuilder {
    return this.titled(EmbedTone.Error, title, description);
  }

  info(title: string, description?: string): EmbedBuilder {
    return this.titled(EmbedTone.Info, title, description);
  }

  private titled(tone: EmbedTone, title: string, description?: string): EmbedBuilder {
    const embed = this.base(tone).setTitle(title);
    if (description !== undefined) {
      embed.setDescription(description);
    }
    return embed;
  }
}
