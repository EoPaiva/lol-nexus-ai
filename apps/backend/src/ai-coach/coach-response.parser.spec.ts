import { parseCoachAnalysis } from './coach-response.parser';
import { COACH_PROMPT_VERSION } from './prompt-builder';

describe('coach-response.parser', () => {
  const matchId = 'match-123';

  describe('parseCoachAnalysis', () => {
    describe('Valid, complete JSON', () => {
      it('should parse valid JSON with all 4 fields correctly typed', () => {
        const rawText = JSON.stringify({
          summary: 'Excelente jogo com bom posicionamento',
          mistakes: ['Gastar muito mana cedo', 'Ficar muito perto de towers'],
          strengths: ['Bom CS', 'Participação em kills alta'],
          nextSteps: ['Trabalhar na rotação', 'Melhorar vision control'],
        });

        const result = parseCoachAnalysis(matchId, rawText);

        expect(result.matchId).toBe(matchId);
        expect(result.summary).toBe('Excelente jogo com bom posicionamento');
        expect(result.mistakes).toEqual(['Gastar muito mana cedo', 'Ficar muito perto de towers']);
        expect(result.strengths).toEqual(['Bom CS', 'Participação em kills alta']);
        expect(result.nextSteps).toEqual(['Trabalhar na rotação', 'Melhorar vision control']);
        expect(result.promptVersion).toBe(COACH_PROMPT_VERSION);
      });

      it('should handle empty arrays in valid JSON', () => {
        const rawText = JSON.stringify({
          summary: 'Perfect game',
          mistakes: [],
          strengths: ['Perfect play'],
          nextSteps: [],
        });

        const result = parseCoachAnalysis(matchId, rawText);

        expect(result.summary).toBe('Perfect game');
        expect(result.mistakes).toEqual([]);
        expect(result.strengths).toEqual(['Perfect play']);
        expect(result.nextSteps).toEqual([]);
      });

      it('should preserve special characters in strings', () => {
        const rawText = JSON.stringify({
          summary: 'Jogo bom! Ótimo desempenho: 15 kills',
          mistakes: ['Erro #1', 'Problema "crítico"'],
          strengths: ["Excelente, 100%"],
          nextSteps: ['Fazer & testar'],
        });

        const result = parseCoachAnalysis(matchId, rawText);

        expect(result.summary).toBe('Jogo bom! Ótimo desempenho: 15 kills');
        expect(result.mistakes[0]).toBe('Erro #1');
        expect(result.strengths[0]).toBe('Excelente, 100%');
      });
    });

    describe('Valid JSON with missing or wrong-type fields', () => {
      it('should use rawText as summary when summary field is missing', () => {
        const rawText = JSON.stringify({
          mistakes: ['Some mistake'],
          strengths: ['Some strength'],
          nextSteps: ['Next step'],
        });

        const result = parseCoachAnalysis(matchId, rawText);

        expect(result.summary).toBe(rawText);
        expect(result.mistakes).toEqual(['Some mistake']);
      });

      it('should use rawText as summary when summary is not a string', () => {
        const rawText = JSON.stringify({
          summary: 123,
          mistakes: ['Mistake'],
          strengths: [],
          nextSteps: [],
        });

        const result = parseCoachAnalysis(matchId, rawText);

        expect(result.summary).toBe(rawText);
      });

      it('should use empty array when mistakes field is missing', () => {
        const rawText = JSON.stringify({
          summary: 'Good game',
          strengths: ['Strength'],
          nextSteps: ['Next step'],
        });

        const result = parseCoachAnalysis(matchId, rawText);

        expect(result.mistakes).toEqual([]);
      });

      it('should use empty array when mistakes is not an array', () => {
        const rawText = JSON.stringify({
          summary: 'Good game',
          mistakes: 'Not an array',
          strengths: [],
          nextSteps: [],
        });

        const result = parseCoachAnalysis(matchId, rawText);

        expect(result.mistakes).toEqual([]);
      });

      it('should use empty array when strengths is missing', () => {
        const rawText = JSON.stringify({
          summary: 'Good game',
          mistakes: [],
          nextSteps: [],
        });

        const result = parseCoachAnalysis(matchId, rawText);

        expect(result.strengths).toEqual([]);
      });

      it('should use empty array when strengths is not an array', () => {
        const rawText = JSON.stringify({
          summary: 'Good game',
          mistakes: [],
          strengths: 42,
          nextSteps: [],
        });

        const result = parseCoachAnalysis(matchId, rawText);

        expect(result.strengths).toEqual([]);
      });

      it('should use empty array when nextSteps is missing', () => {
        const rawText = JSON.stringify({
          summary: 'Good game',
          mistakes: [],
          strengths: [],
        });

        const result = parseCoachAnalysis(matchId, rawText);

        expect(result.nextSteps).toEqual([]);
      });

      it('should use empty array when nextSteps is not an array', () => {
        const rawText = JSON.stringify({
          summary: 'Good game',
          mistakes: [],
          strengths: [],
          nextSteps: { something: 'wrong' },
        });

        const result = parseCoachAnalysis(matchId, rawText);

        expect(result.nextSteps).toEqual([]);
      });

      it('should handle all fields missing except summary', () => {
        const rawText = JSON.stringify({
          summary: 'Partial data',
        });

        const result = parseCoachAnalysis(matchId, rawText);

        expect(result.summary).toBe('Partial data');
        expect(result.mistakes).toEqual([]);
        expect(result.strengths).toEqual([]);
        expect(result.nextSteps).toEqual([]);
      });

      it('should handle all fields wrong type', () => {
        const rawText = JSON.stringify({
          summary: { object: 'not string' },
          mistakes: 'string not array',
          strengths: 123,
          nextSteps: null,
        });

        const result = parseCoachAnalysis(matchId, rawText);

        expect(result.summary).toBe(rawText);
        expect(result.mistakes).toEqual([]);
        expect(result.strengths).toEqual([]);
        expect(result.nextSteps).toEqual([]);
      });
    });

    describe('Mixed-type array fields', () => {
      it('should filter non-string entries from mistakes array', () => {
        const rawText = JSON.stringify({
          summary: 'Mixed types',
          mistakes: ['Valid mistake', 123, null, 'Another mistake', undefined],
          strengths: [],
          nextSteps: [],
        });

        const result = parseCoachAnalysis(matchId, rawText);

        expect(result.mistakes).toEqual(['Valid mistake', 'Another mistake']);
      });

      it('should filter non-string entries from strengths array', () => {
        const rawText = JSON.stringify({
          summary: 'Mixed types',
          mistakes: [],
          strengths: [true, 'Good CS', false, 'Good vision', { obj: 'ect' }, 'Good macro'],
          nextSteps: [],
        });

        const result = parseCoachAnalysis(matchId, rawText);

        expect(result.strengths).toEqual(['Good CS', 'Good vision', 'Good macro']);
      });

      it('should filter non-string entries from nextSteps array', () => {
        const rawText = JSON.stringify({
          summary: 'Mixed types',
          mistakes: [],
          strengths: [],
          nextSteps: ['Step 1', [], 'Step 2', 3.14, 'Step 3'],
        });

        const result = parseCoachAnalysis(matchId, rawText);

        expect(result.nextSteps).toEqual(['Step 1', 'Step 2', 'Step 3']);
      });

      it('should handle array with all non-string entries', () => {
        const rawText = JSON.stringify({
          summary: 'All wrong types',
          mistakes: [123, true, null, { a: 1 }, []],
          strengths: [],
          nextSteps: [],
        });

        const result = parseCoachAnalysis(matchId, rawText);

        expect(result.mistakes).toEqual([]);
      });

      it('should handle array with only null entries', () => {
        const rawText = JSON.stringify({
          summary: 'Nulls',
          mistakes: [null, null, null],
          strengths: [],
          nextSteps: [],
        });

        const result = parseCoachAnalysis(matchId, rawText);

        expect(result.mistakes).toEqual([]);
      });
    });

    describe('Invalid JSON text', () => {
      it('should catch plain prose and return it as summary with empty arrays', () => {
        const rawText = 'Você jogou bem nesta partida. Tente melhorar seu posicionamento.';

        const result = parseCoachAnalysis(matchId, rawText);

        expect(result.matchId).toBe(matchId);
        expect(result.summary).toBe(rawText);
        expect(result.mistakes).toEqual([]);
        expect(result.strengths).toEqual([]);
        expect(result.nextSteps).toEqual([]);
        expect(result.promptVersion).toBe(COACH_PROMPT_VERSION);
      });

      it('should catch JSON with trailing comma', () => {
        const rawText = '{"summary": "test", "mistakes": [],}';

        const result = parseCoachAnalysis(matchId, rawText);

        expect(result.summary).toBe(rawText);
        expect(result.mistakes).toEqual([]);
      });

      it('should catch incomplete JSON', () => {
        const rawText = '{"summary": "incomplete"';

        const result = parseCoachAnalysis(matchId, rawText);

        expect(result.summary).toBe(rawText);
        expect(result.promptVersion).toBe(COACH_PROMPT_VERSION);
      });

      it('should catch JSON with single quotes instead of double quotes', () => {
        const rawText = "{'summary': 'test', 'mistakes': []}";

        const result = parseCoachAnalysis(matchId, rawText);

        expect(result.summary).toBe(rawText);
      });

      it('should catch empty string', () => {
        const rawText = '';

        const result = parseCoachAnalysis(matchId, rawText);

        expect(result.summary).toBe(rawText);
        expect(result.mistakes).toEqual([]);
      });

      it('should catch whitespace only', () => {
        const rawText = '   \n\t  ';

        const result = parseCoachAnalysis(matchId, rawText);

        expect(result.summary).toBe(rawText);
      });

      it('should never throw an exception', () => {
        const invalidInputs = [
          'not json',
          '{"incomplete": ',
          '{invalid json}',
          'null',
          'undefined',
          '123',
          'true',
          'false',
        ];

        expect(() => {
          for (const input of invalidInputs) {
            parseCoachAnalysis(matchId, input);
          }
        }).not.toThrow();
      });
    });

    describe('Edge cases', () => {
      it('should handle very long summary string', () => {
        const longSummary = 'A'.repeat(10000);
        const rawText = JSON.stringify({
          summary: longSummary,
          mistakes: [],
          strengths: [],
          nextSteps: [],
        });

        const result = parseCoachAnalysis(matchId, rawText);

        expect(result.summary).toBe(longSummary);
        expect(result.summary.length).toBe(10000);
      });

      it('should handle very large array', () => {
        const largeArray = Array.from({ length: 1000 }, (_, i) => `Mistake ${i}`);
        const rawText = JSON.stringify({
          summary: 'Many mistakes',
          mistakes: largeArray,
          strengths: [],
          nextSteps: [],
        });

        const result = parseCoachAnalysis(matchId, rawText);

        expect(result.mistakes.length).toBe(1000);
        expect(result.mistakes[0]).toBe('Mistake 0');
        expect(result.mistakes[999]).toBe('Mistake 999');
      });

      it('should handle unicode and special characters', () => {
        const rawText = JSON.stringify({
          summary: '🎮 Jogo com emojis e acentuação: çãõ',
          mistakes: ['Erro com (parênteses)', 'Bug com [colchetes]'],
          strengths: ['Bom! Ótimo: 100%'],
          nextSteps: ['Fazer & testar → melhorias'],
        });

        const result = parseCoachAnalysis(matchId, rawText);

        expect(result.summary).toContain('🎮');
        expect(result.summary).toContain('çãõ');
        expect(result.mistakes[0]).toContain('(');
        expect(result.nextSteps[0]).toContain('→');
      });

      it('should set promptVersion to COACH_PROMPT_VERSION regardless of input', () => {
        const validJson = JSON.stringify({
          summary: 'test',
          mistakes: [],
          strengths: [],
          nextSteps: [],
        });
        const invalidJson = 'not json';

        const resultValid = parseCoachAnalysis(matchId, validJson);
        const resultInvalid = parseCoachAnalysis(matchId, invalidJson);

        expect(resultValid.promptVersion).toBe(COACH_PROMPT_VERSION);
        expect(resultInvalid.promptVersion).toBe(COACH_PROMPT_VERSION);
      });

      it('should preserve matchId exactly as passed', () => {
        const testMatchIds = ['match-1', 'match-with-special-chars-!@#', 'uuid-123-456', ''];

        for (const testId of testMatchIds) {
          const result = parseCoachAnalysis(testId, '{"summary": "test"}');
          expect(result.matchId).toBe(testId);
        }
      });

      it('should handle JSON with extra fields', () => {
        const rawText = JSON.stringify({
          summary: 'test',
          mistakes: [],
          strengths: [],
          nextSteps: [],
          extraField: 'should be ignored',
          anotherExtra: 123,
        });

        const result = parseCoachAnalysis(matchId, rawText);

        expect(result.summary).toBe('test');
        expect(result.mistakes).toEqual([]);
        // Extra fields should be ignored
        expect((result as unknown as Record<string, unknown>).extraField).toBeUndefined();
      });

      it('should handle nested objects in summary when it parses successfully', () => {
        // If summary accidentally contains an object as JSON, it should use rawText
        const rawText = JSON.stringify({
          summary: { nested: 'object' },
          mistakes: [],
          strengths: [],
          nextSteps: [],
        });

        const result = parseCoachAnalysis(matchId, rawText);

        // Since summary is not a string, should use rawText
        expect(result.summary).toBe(rawText);
      });
    });

    describe('Return type invariants', () => {
      it('should always return CoachAnalysisDto with correct types', () => {
        const rawText = JSON.stringify({
          summary: 'test',
          mistakes: ['m1'],
          strengths: ['s1'],
          nextSteps: ['n1'],
        });

        const result = parseCoachAnalysis(matchId, rawText);

        expect(typeof result.matchId).toBe('string');
        expect(typeof result.summary).toBe('string');
        expect(Array.isArray(result.mistakes)).toBe(true);
        expect(Array.isArray(result.strengths)).toBe(true);
        expect(Array.isArray(result.nextSteps)).toBe(true);
        expect(typeof result.promptVersion).toBe('string');
      });

      it('should always have non-null values', () => {
        const rawText = 'invalid json';

        const result = parseCoachAnalysis(matchId, rawText);

        expect(result.matchId).not.toBeNull();
        expect(result.summary).not.toBeNull();
        expect(result.mistakes).not.toBeNull();
        expect(result.strengths).not.toBeNull();
        expect(result.nextSteps).not.toBeNull();
        expect(result.promptVersion).not.toBeNull();
      });

      it('should always return arrays, never undefined or null', () => {
        const testInputs = ['invalid', '{}', '{"summary": "test"}', null, undefined];

        for (const input of testInputs) {
          const result = parseCoachAnalysis(matchId, input as string);
          expect(result.mistakes).toEqual(expect.any(Array));
          expect(result.strengths).toEqual(expect.any(Array));
          expect(result.nextSteps).toEqual(expect.any(Array));
        }
      });
    });
  });
});
