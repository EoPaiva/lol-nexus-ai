import { CoachAdviceRepository } from '../coach-advice/coach-advice.repository';
import { PostGameReportService } from '../post-game-report/post-game-report.service';
import { MatchRepository } from '../matches/match.repository';
import { GeminiGatewayService } from './gemini-gateway.service';
import { AiCoachService } from './ai-coach.service';
import { CoachAnalysisDto } from './coach-analysis.dto';
import { MAX_SUMMARY_LENGTH, RECENT_SUMMARIES_LIMIT } from './ai-coach.constants';

describe('AiCoachService', () => {
  const makeCoachAdviceRepository = (
    findByMatchAndAccount?: jest.Mock,
    findRecentSummaries?: jest.Mock,
    create?: jest.Mock,
  ): CoachAdviceRepository =>
    ({
      findByMatchAndAccount: findByMatchAndAccount ?? jest.fn(),
      findRecentSummaries: findRecentSummaries ?? jest.fn(),
      create: create ?? jest.fn(),
    }) as unknown as CoachAdviceRepository;

  const makePostGameReportService = (buildReport?: jest.Mock): PostGameReportService =>
    ({
      buildReport: buildReport ?? jest.fn(),
    }) as unknown as PostGameReportService;

  const makeMatchRepository = (findById?: jest.Mock): MatchRepository =>
    ({
      findById: findById ?? jest.fn(),
    }) as unknown as MatchRepository;

  const makeGeminiGatewayService = (generateAnalysis?: jest.Mock): GeminiGatewayService =>
    ({
      generateAnalysis: generateAnalysis ?? jest.fn(),
    }) as unknown as GeminiGatewayService;

  const mockMatch = {
    id: 'BR1_123',
    queueId: 420,
    gameCreation: new Date('2026-07-03T10:00:00Z'),
    gameDuration: 1800,
    gameVersion: '14.13.1',
    rawData: { test: true },
    createdAt: new Date('2026-07-03T10:30:00Z'),
    updatedAt: new Date('2026-07-03T10:30:00Z'),
    deletedAt: null,
  };

  const mockReport = {
    matchId: 'BR1_123',
    win: true,
    championName: 'Annie',
    summonerName: 'uPaiva#BR1',
    profileIconUrl: 'https://ddragon.leagueoflegends.com/cdn/14.13.1/img/profileicon/588.png',
    kills: 5,
    deaths: 2,
    assists: 10,
    kda: 7.5,
    csPerMin: 8.33,
    goldPerMin: 500,
    visionScore: 25,
    killParticipation: 1.875,
    largestKillingSpree: 4,
    comparison: null,
  };

  const mockAnalysis: CoachAnalysisDto = {
    matchId: 'BR1_123',
    summary: 'Ótima partida com bom positioning.',
    mistakes: ['Algumas overextends no late game.'],
    strengths: ['Excelente damage output.'],
    nextSteps: ['Trabalhe a map awareness.'],
    promptVersion: 'v1',
  };

  describe('analyzeMatch', () => {
    it('retorna análise em cache sem chamar a LLM quando cached existe', async () => {
      const mockCachedRow = {
        id: 'coach_1',
        riotAccountId: 'acc_target',
        matchId: 'BR1_123',
        summary: 'Cached summary',
        analysis: mockAnalysis,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const findByMatchAndAccount = jest.fn().mockResolvedValue(mockCachedRow);
      const findRecentSummaries = jest.fn();
      const create = jest.fn();
      const buildReport = jest.fn();
      const findById = jest.fn();
      const generateAnalysis = jest.fn();

      const coachAdviceRepo = makeCoachAdviceRepository(
        findByMatchAndAccount,
        findRecentSummaries,
        create,
      );
      const reportService = makePostGameReportService(buildReport);
      const matchRepo = makeMatchRepository(findById);
      const geminiGateway = makeGeminiGatewayService(generateAnalysis);

      const service = new AiCoachService(coachAdviceRepo, reportService, matchRepo, geminiGateway);

      const result = await service.analyzeMatch('BR1_123', 'acc_target');

      expect(result).toEqual(mockAnalysis);
      expect(findByMatchAndAccount).toHaveBeenCalledWith('BR1_123', 'acc_target');
      expect(buildReport).not.toHaveBeenCalled();
      expect(findById).not.toHaveBeenCalled();
      expect(generateAnalysis).not.toHaveBeenCalled();
      expect(create).not.toHaveBeenCalled();
      expect(findRecentSummaries).not.toHaveBeenCalled();
    });

    it('percorre a cadeia completa em cache miss (happy path)', async () => {
      const findByMatchAndAccount = jest.fn().mockResolvedValue(null);
      const findRecentSummaries = jest.fn().mockResolvedValue([
        'Resumo anterior 1',
        'Resumo anterior 2',
      ]);
      const create = jest.fn().mockResolvedValue({});
      const buildReport = jest.fn().mockResolvedValue(mockReport);
      const findById = jest.fn().mockResolvedValue(mockMatch);
      const generateAnalysis = jest
        .fn()
        .mockResolvedValue(JSON.stringify(mockAnalysis));

      const coachAdviceRepo = makeCoachAdviceRepository(
        findByMatchAndAccount,
        findRecentSummaries,
        create,
      );
      const reportService = makePostGameReportService(buildReport);
      const matchRepo = makeMatchRepository(findById);
      const geminiGateway = makeGeminiGatewayService(generateAnalysis);

      const service = new AiCoachService(coachAdviceRepo, reportService, matchRepo, geminiGateway);

      const result = await service.analyzeMatch('BR1_123', 'acc_target');

      expect(result).toEqual(mockAnalysis);
      expect(findByMatchAndAccount).toHaveBeenCalledWith('BR1_123', 'acc_target');
      expect(buildReport).toHaveBeenCalledWith('BR1_123', 'acc_target');
      expect(findById).toHaveBeenCalledWith('BR1_123');
      expect(findRecentSummaries).toHaveBeenCalledWith(
        'acc_target',
        'BR1_123',
        RECENT_SUMMARIES_LIMIT,
      );
      expect(generateAnalysis).toHaveBeenCalled();
      expect(create).toHaveBeenCalledWith({
        riotAccountId: 'acc_target',
        matchId: 'BR1_123',
        summary: mockAnalysis.summary,
        analysis: mockAnalysis,
      });
    });

    it('lança erro quando match não é encontrado', async () => {
      const findByMatchAndAccount = jest.fn().mockResolvedValue(null);
      const findRecentSummaries = jest.fn().mockResolvedValue([]);
      const create = jest.fn();
      const buildReport = jest.fn().mockResolvedValue(mockReport);
      const findById = jest.fn().mockResolvedValue(null);
      const generateAnalysis = jest.fn();

      const coachAdviceRepo = makeCoachAdviceRepository(
        findByMatchAndAccount,
        findRecentSummaries,
        create,
      );
      const reportService = makePostGameReportService(buildReport);
      const matchRepo = makeMatchRepository(findById);
      const geminiGateway = makeGeminiGatewayService(generateAnalysis);

      const service = new AiCoachService(coachAdviceRepo, reportService, matchRepo, geminiGateway);

      await expect(service.analyzeMatch('BR1_999', 'acc_target')).rejects.toThrow(
        'Match not found: BR1_999',
      );

      expect(findById).toHaveBeenCalledWith('BR1_999');
      expect(generateAnalysis).not.toHaveBeenCalled();
      expect(create).not.toHaveBeenCalled();
    });

    it('trunca summary à MAX_SUMMARY_LENGTH antes de persistir, mas retorna analysis completo', async () => {
      const longSummary = 'X'.repeat(MAX_SUMMARY_LENGTH + 100);
      const analysisWithLongSummary: CoachAnalysisDto = {
        ...mockAnalysis,
        summary: longSummary,
      };

      const findByMatchAndAccount = jest.fn().mockResolvedValue(null);
      const findRecentSummaries = jest.fn().mockResolvedValue([]);
      const create = jest.fn().mockResolvedValue({});
      const buildReport = jest.fn().mockResolvedValue(mockReport);
      const findById = jest.fn().mockResolvedValue(mockMatch);
      const generateAnalysis = jest
        .fn()
        .mockResolvedValue(JSON.stringify(analysisWithLongSummary));

      const coachAdviceRepo = makeCoachAdviceRepository(
        findByMatchAndAccount,
        findRecentSummaries,
        create,
      );
      const reportService = makePostGameReportService(buildReport);
      const matchRepo = makeMatchRepository(findById);
      const geminiGateway = makeGeminiGatewayService(generateAnalysis);

      const service = new AiCoachService(coachAdviceRepo, reportService, matchRepo, geminiGateway);

      const result = await service.analyzeMatch('BR1_123', 'acc_target');

      // Retorna a análise completa com summary longo
      expect(result.summary).toBe(longSummary);
      expect(result.summary.length).toBe(MAX_SUMMARY_LENGTH + 100);

      // Mas persiste com summary truncado
      expect(create).toHaveBeenCalledWith({
        riotAccountId: 'acc_target',
        matchId: 'BR1_123',
        summary: longSummary.slice(0, MAX_SUMMARY_LENGTH),
        analysis: analysisWithLongSummary,
      });

      const persistedData = create.mock.calls[0][0] as {
        riotAccountId: string;
        matchId: string;
        summary: string;
        analysis: unknown;
      };
      expect(persistedData.summary.length).toBe(MAX_SUMMARY_LENGTH);
    });

    it('passa recentSummaries para buildCoachContext e incluye no prompt', async () => {
      const recentSummaries = ['Summary 1', 'Summary 2', 'Summary 3'];
      const findByMatchAndAccount = jest.fn().mockResolvedValue(null);
      const findRecentSummaries = jest.fn().mockResolvedValue(recentSummaries);
      const create = jest.fn().mockResolvedValue({});
      const buildReport = jest.fn().mockResolvedValue(mockReport);
      const findById = jest.fn().mockResolvedValue(mockMatch);
      const generateAnalysis = jest
        .fn()
        .mockResolvedValue(JSON.stringify(mockAnalysis));

      const coachAdviceRepo = makeCoachAdviceRepository(
        findByMatchAndAccount,
        findRecentSummaries,
        create,
      );
      const reportService = makePostGameReportService(buildReport);
      const matchRepo = makeMatchRepository(findById);
      const geminiGateway = makeGeminiGatewayService(generateAnalysis);

      const service = new AiCoachService(coachAdviceRepo, reportService, matchRepo, geminiGateway);

      await service.analyzeMatch('BR1_123', 'acc_target');

      // Verifica que generateAnalysis foi chamado (que faz uso de buildCoachContext)
      expect(generateAnalysis).toHaveBeenCalled();

      // Verifica que a chamada contém um prompt com as recentSummaries
      const promptArg = generateAnalysis.mock.calls[0][0];
      const userContext = JSON.parse(promptArg.user);
      expect(userContext.recentSummaries).toEqual(recentSummaries);
    });

    it('respeita limit ao chamar findRecentSummaries', async () => {
      const findByMatchAndAccount = jest.fn().mockResolvedValue(null);
      const findRecentSummaries = jest.fn().mockResolvedValue([]);
      const create = jest.fn().mockResolvedValue({});
      const buildReport = jest.fn().mockResolvedValue(mockReport);
      const findById = jest.fn().mockResolvedValue(mockMatch);
      const generateAnalysis = jest
        .fn()
        .mockResolvedValue(JSON.stringify(mockAnalysis));

      const coachAdviceRepo = makeCoachAdviceRepository(
        findByMatchAndAccount,
        findRecentSummaries,
        create,
      );
      const reportService = makePostGameReportService(buildReport);
      const matchRepo = makeMatchRepository(findById);
      const geminiGateway = makeGeminiGatewayService(generateAnalysis);

      const service = new AiCoachService(coachAdviceRepo, reportService, matchRepo, geminiGateway);

      await service.analyzeMatch('BR1_123', 'acc_target');

      expect(findRecentSummaries).toHaveBeenCalledWith(
        'acc_target',
        'BR1_123',
        RECENT_SUMMARIES_LIMIT,
      );
    });

    it('exclui a partida atual dos recentSummaries', async () => {
      const findByMatchAndAccount = jest.fn().mockResolvedValue(null);
      const findRecentSummaries = jest.fn().mockResolvedValue(['Summary 1']);
      const create = jest.fn().mockResolvedValue({});
      const buildReport = jest.fn().mockResolvedValue(mockReport);
      const findById = jest.fn().mockResolvedValue(mockMatch);
      const generateAnalysis = jest
        .fn()
        .mockResolvedValue(JSON.stringify(mockAnalysis));

      const coachAdviceRepo = makeCoachAdviceRepository(
        findByMatchAndAccount,
        findRecentSummaries,
        create,
      );
      const reportService = makePostGameReportService(buildReport);
      const matchRepo = makeMatchRepository(findById);
      const geminiGateway = makeGeminiGatewayService(generateAnalysis);

      const service = new AiCoachService(coachAdviceRepo, reportService, matchRepo, geminiGateway);

      await service.analyzeMatch('BR1_123', 'acc_target');

      // Verifica que excludeMatchId é o matchId atual
      const callArgs = findRecentSummaries.mock.calls[0];
      expect(callArgs[1]).toBe('BR1_123');
    });
  });
});
