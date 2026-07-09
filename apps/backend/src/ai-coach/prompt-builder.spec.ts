import { buildCoachPrompt, COACH_PROMPT_VERSION } from './prompt-builder';
import { CoachContext } from './context-builder';

describe('prompt-builder', () => {
  describe('buildCoachPrompt', () => {
    const mockContext: CoachContext = {
      championName: 'Ahri',
      gameVersion: '14.10',
      win: true,
      kills: 12,
      deaths: 3,
      assists: 8,
      kda: 6.67,
      csPerMin: 7.5,
      goldPerMin: 450.5,
      visionScore: 45,
      killParticipation: 0.85,
      comparison: null,
      recentSummaries: ['Previous game went well'],
    };

    it('should return an object with system and user properties', () => {
      const result = buildCoachPrompt(mockContext);

      expect(result).toHaveProperty('system');
      expect(result).toHaveProperty('user');
      expect(typeof result.system).toBe('string');
      expect(typeof result.user).toBe('string');
    });

    it('should include strict JSON requirement in system prompt', () => {
      const result = buildCoachPrompt(mockContext);

      expect(result.system).toContain('ESTRITAMENTE em JSON válido');
      expect(result.system).toContain('sem markdown');
      expect(result.system).toContain('sem texto fora do JSON');
    });

    it('should specify exact JSON format with all 4 required fields in system prompt', () => {
      const result = buildCoachPrompt(mockContext);

      expect(result.system).toContain('summary');
      expect(result.system).toContain('mistakes');
      expect(result.system).toContain('strengths');
      expect(result.system).toContain('nextSteps');
    });

    it('should include coaching instructions in system prompt', () => {
      const result = buildCoachPrompt(mockContext);

      expect(result.system).toContain('coach de League of Legends');
      expect(result.system).toContain('objetivo');
      expect(result.system).toContain('números concretos');
    });

    it('should serialize context as JSON in user message', () => {
      const result = buildCoachPrompt(mockContext);

      const parsed = JSON.parse(result.user) as CoachContext;
      expect(parsed).toEqual(mockContext);
    });

    it('should preserve all context fields when serialized', () => {
      const result = buildCoachPrompt(mockContext);

      const parsed = JSON.parse(result.user) as Record<string, unknown>;
      expect(parsed.championName).toBe('Ahri');
      expect(parsed.gameVersion).toBe('14.10');
      expect(parsed.win).toBe(true);
      expect(parsed.kills).toBe(12);
      expect(parsed.deaths).toBe(3);
      expect(parsed.assists).toBe(8);
      expect(parsed.kda).toBe(6.67);
      expect(parsed.csPerMin).toBe(7.5);
      expect(parsed.goldPerMin).toBe(450.5);
      expect(parsed.visionScore).toBe(45);
      expect(parsed.killParticipation).toBe(0.85);
      expect(parsed.comparison).toBeNull();
      expect(parsed.recentSummaries).toEqual(['Previous game went well']);
    });

    it('should handle context with comparison result', () => {
      const contextWithComparison: CoachContext = {
        ...mockContext,
        comparison: {
          sampleSize: 10,
          kda: { average: 5.5, trend: 'up' },
          csPerMin: { average: 7.2, trend: 'up' },
          goldPerMin: { average: 420, trend: 'down' },
          visionScore: { average: 42, trend: 'up' },
        },
      };

      const result = buildCoachPrompt(contextWithComparison);
      const parsed = JSON.parse(result.user) as CoachContext;

      expect(parsed.comparison).toBeDefined();
      expect(parsed.comparison?.sampleSize).toBe(10);
    });

    it('should handle context with multiple recent summaries', () => {
      const contextWithSummaries: CoachContext = {
        ...mockContext,
        recentSummaries: [
          'First game: Good positioning',
          'Second game: Work on wave management',
          'Third game: Map awareness improved',
        ],
      };

      const result = buildCoachPrompt(contextWithSummaries);
      const parsed = JSON.parse(result.user) as CoachContext;

      expect(parsed.recentSummaries).toHaveLength(3);
      expect(parsed.recentSummaries).toEqual([
        'First game: Good positioning',
        'Second game: Work on wave management',
        'Third game: Map awareness improved',
      ]);
    });

    it('should handle context with empty recent summaries', () => {
      const contextWithoutSummaries: CoachContext = {
        ...mockContext,
        recentSummaries: [],
      };

      const result = buildCoachPrompt(contextWithoutSummaries);
      const parsed = JSON.parse(result.user) as CoachContext;

      expect(parsed.recentSummaries).toEqual([]);
    });

    it('should produce consistent output for the same input', () => {
      const result1 = buildCoachPrompt(mockContext);
      const result2 = buildCoachPrompt(mockContext);

      expect(result1.system).toBe(result2.system);
      expect(result1.user).toBe(result2.user);
    });
  });

  describe('COACH_PROMPT_VERSION', () => {
    it('should be defined', () => {
      expect(COACH_PROMPT_VERSION).toBeDefined();
    });

    it('should equal "v1"', () => {
      expect(COACH_PROMPT_VERSION).toBe('v1');
    });

    it('should be a string', () => {
      expect(typeof COACH_PROMPT_VERSION).toBe('string');
    });
  });
});
