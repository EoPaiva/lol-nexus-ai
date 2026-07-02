import { EmbedFactory, EmbedTone } from './embed-factory';

describe('EmbedFactory', () => {
  const factory = new EmbedFactory();

  it('cria embed base com cor da marca, footer e timestamp', () => {
    const json = factory.base().toJSON();
    expect(json.color).toBe(EmbedTone.Brand);
    expect(json.footer?.text).toBe('LoL Nexus AI');
    expect(json.timestamp).toBeDefined();
  });

  it('aplica o tom informado', () => {
    expect(factory.base(EmbedTone.Error).toJSON().color).toBe(EmbedTone.Error);
  });

  it('success/error/info definem título, descrição e tom', () => {
    const json = factory.success('Deu certo', 'Detalhes').toJSON();
    expect(json.title).toBe('Deu certo');
    expect(json.description).toBe('Detalhes');
    expect(json.color).toBe(EmbedTone.Success);
    expect(factory.error('Falhou').toJSON().color).toBe(EmbedTone.Error);
    expect(factory.info('Info').toJSON().color).toBe(EmbedTone.Info);
  });
});
