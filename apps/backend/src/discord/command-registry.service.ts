import { Inject, Injectable } from '@nestjs/common';
import { RESTPostAPIChatInputApplicationCommandsJSONBody } from 'discord.js';
import { SLASH_COMMANDS, SlashCommand } from './commands/slash-command.interface';

@Injectable()
export class CommandRegistryService {
  private readonly commands = new Map<string, SlashCommand>();

  constructor(@Inject(SLASH_COMMANDS) commands: SlashCommand[]) {
    for (const command of commands) {
      this.commands.set(command.definition.name, command);
    }
  }

  get(name: string): SlashCommand | undefined {
    return this.commands.get(name);
  }

  get definitions(): RESTPostAPIChatInputApplicationCommandsJSONBody[] {
    return [...this.commands.values()].map((command) => command.definition);
  }
}
