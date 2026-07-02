import { CommandRegistryService } from './command-registry.service';
import { EmbedFactory } from './ui/embed-factory';
import { PingCommand } from './commands/ping.command';

describe('CommandRegistryService', () => {
  it('indexa comandos por nome e expõe definições', () => {
    const ping = new PingCommand(new EmbedFactory());
    const registry = new CommandRegistryService([ping]);
    expect(registry.get('ping')).toBe(ping);
    expect(registry.get('inexistente')).toBeUndefined();
    expect(registry.definitions).toEqual([ping.definition]);
  });
});
