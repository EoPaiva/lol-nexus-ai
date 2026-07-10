import { buildCoachAnalysisCustomId, parseCoachAnalysisCustomId } from './coach-analysis-button.util';

describe('coach-analysis-button.util', () => {
  it('buildCoachAnalysisCustomId monta o customId no formato prefix:matchId:riotAccountId', () => {
    expect(buildCoachAnalysisCustomId('BR1_123', 'account-1')).toBe('coach-analysis:BR1_123:account-1');
  });

  it('parseCoachAnalysisCustomId faz o round-trip exato do que buildCoachAnalysisCustomId gerou', () => {
    const customId = buildCoachAnalysisCustomId('BR1_999', 'account-abc');
    expect(parseCoachAnalysisCustomId(customId)).toEqual({ matchId: 'BR1_999', riotAccountId: 'account-abc' });
  });

  it('parseCoachAnalysisCustomId retorna null para customId de outro prefixo', () => {
    expect(parseCoachAnalysisCustomId('outro-botao:a:b')).toBeNull();
  });

  it('parseCoachAnalysisCustomId retorna null para customId com partes faltando', () => {
    expect(parseCoachAnalysisCustomId('coach-analysis:sozinho')).toBeNull();
    expect(parseCoachAnalysisCustomId('coach-analysis')).toBeNull();
  });

  it('parseCoachAnalysisCustomId retorna null se matchId ou riotAccountId forem vazios', () => {
    expect(parseCoachAnalysisCustomId('coach-analysis::account-1')).toBeNull();
    expect(parseCoachAnalysisCustomId('coach-analysis:BR1_123:')).toBeNull();
  });

  it('parseCoachAnalysisCustomId retorna null para customId com partes extras', () => {
    expect(parseCoachAnalysisCustomId('coach-analysis:BR1_123:account-1:extra')).toBeNull();
  });
});
