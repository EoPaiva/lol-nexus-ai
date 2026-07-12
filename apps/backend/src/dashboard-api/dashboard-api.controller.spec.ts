import { BadRequestException } from '@nestjs/common';
import { DashboardApiController } from './dashboard-api.controller';
import type { DashboardService } from './dashboard.service';
import type { DashboardAccountDto, DashboardMatchDetailDto, DashboardMatchesPageDto, DashboardSummaryDto } from './dashboard.dto';

describe('DashboardApiController', () => {
  const makeDashboardService = (
    getAccounts?: jest.Mock,
    getSummary?: jest.Mock,
    getMatches?: jest.Mock,
    getMatchDetail?: jest.Mock,
  ): DashboardService =>
    ({
      getAccounts: getAccounts ?? jest.fn(),
      getSummary: getSummary ?? jest.fn(),
      getMatches: getMatches ?? jest.fn(),
      getMatchDetail: getMatchDetail ?? jest.fn(),
    }) as unknown as DashboardService;

  describe('getAccounts', () => {
    it('delegua para service.getAccounts', async () => {
      const mockAccounts: DashboardAccountDto[] = [
        {
          id: 'acc1',
          gameName: 'Player',
          tagLine: 'NA1',
          region: 'NA1',
          profileIconUrl: 'http://example.com/icon.png',
        },
      ];

      const getAccounts = jest.fn().mockResolvedValue(mockAccounts);
      const service = makeDashboardService(getAccounts);
      const controller = new DashboardApiController(service);

      const result = await controller.getAccounts();

      expect(result).toEqual(mockAccounts);
      expect(getAccounts).toHaveBeenCalledWith();
    });
  });

  describe('getSummary', () => {
    it('delegua para service.getSummary com riotAccountId', async () => {
      const mockSummary: DashboardSummaryDto = {
        account: {
          id: 'acc1',
          gameName: 'Player',
          tagLine: 'NA1',
          region: 'NA1',
          profileIconUrl: null,
        },
        matchesPlayed: 10,
        winratePct: 55,
        ranked: [],
        performance: null,
        lastMatch: null,
      };

      const getSummary = jest.fn().mockResolvedValue(mockSummary);
      const service = makeDashboardService(undefined, getSummary);
      const controller = new DashboardApiController(service);

      const result = await controller.getSummary('acc1');

      expect(result).toEqual(mockSummary);
      expect(getSummary).toHaveBeenCalledWith('acc1');
    });
  });

  describe('getMatches', () => {
    it('normaliza page padrao 1, pageSize padrao 10, sem filtros', async () => {
      const mockResult: DashboardMatchesPageDto = {
        items: [],
        total: 0,
        page: 1,
        pageSize: 10,
      };

      const getMatches = jest.fn().mockResolvedValue(mockResult);
      const service = makeDashboardService(undefined, undefined, getMatches);
      const controller = new DashboardApiController(service);

      await controller.getMatches('acc1');

      expect(getMatches).toHaveBeenCalledWith('acc1', expect.objectContaining({
        page: 1,
        pageSize: 10,
        queueId: undefined,
        result: undefined,
        champion: undefined,
      }));
    });

    it('parse page string valida', async () => {
      const mockResult: DashboardMatchesPageDto = {
        items: [],
        total: 0,
        page: 3,
        pageSize: 10,
      };

      const getMatches = jest.fn().mockResolvedValue(mockResult);
      const service = makeDashboardService(undefined, undefined, getMatches);
      const controller = new DashboardApiController(service);

      await controller.getMatches('acc1', '3');

      expect(getMatches).toHaveBeenCalledWith('acc1', expect.objectContaining({
        page: 3,
      }));
    });

    it('page invalida ou < 1 volta para default 1', async () => {
      const mockResult: DashboardMatchesPageDto = {
        items: [],
        total: 0,
        page: 1,
        pageSize: 10,
      };

      const getMatches = jest.fn().mockResolvedValue(mockResult);
      const service = makeDashboardService(undefined, undefined, getMatches);
      const controller = new DashboardApiController(service);

      // page '0'
      await controller.getMatches('acc1', '0');
      expect(getMatches).toHaveBeenLastCalledWith('acc1', expect.objectContaining({ page: 1 }));

      // page '-5'
      await controller.getMatches('acc1', '-5');
      expect(getMatches).toHaveBeenLastCalledWith('acc1', expect.objectContaining({ page: 1 }));

      // page 'abc'
      await controller.getMatches('acc1', 'abc');
      expect(getMatches).toHaveBeenLastCalledWith('acc1', expect.objectContaining({ page: 1 }));
    });

    it('parse pageSize string valida', async () => {
      const mockResult: DashboardMatchesPageDto = {
        items: [],
        total: 0,
        page: 1,
        pageSize: 25,
      };

      const getMatches = jest.fn().mockResolvedValue(mockResult);
      const service = makeDashboardService(undefined, undefined, getMatches);
      const controller = new DashboardApiController(service);

      await controller.getMatches('acc1', undefined, '25');

      expect(getMatches).toHaveBeenCalledWith('acc1', expect.objectContaining({
        pageSize: 25,
      }));
    });

    it('pageSize clamped a 50 quando > 50', async () => {
      const mockResult: DashboardMatchesPageDto = {
        items: [],
        total: 0,
        page: 1,
        pageSize: 50,
      };

      const getMatches = jest.fn().mockResolvedValue(mockResult);
      const service = makeDashboardService(undefined, undefined, getMatches);
      const controller = new DashboardApiController(service);

      await controller.getMatches('acc1', undefined, '999');

      expect(getMatches).toHaveBeenCalledWith('acc1', expect.objectContaining({
        pageSize: 50,
      }));
    });

    it('pageSize clamped a 1 quando < 1', async () => {
      const mockResult: DashboardMatchesPageDto = {
        items: [],
        total: 0,
        page: 1,
        pageSize: 1,
      };

      const getMatches = jest.fn().mockResolvedValue(mockResult);
      const service = makeDashboardService(undefined, undefined, getMatches);
      const controller = new DashboardApiController(service);

      await controller.getMatches('acc1', undefined, '0');

      expect(getMatches).toHaveBeenCalledWith('acc1', expect.objectContaining({
        pageSize: 1,
      }));
    });

    it('result=win delegua com result win', async () => {
      const mockResult: DashboardMatchesPageDto = {
        items: [],
        total: 0,
        page: 1,
        pageSize: 10,
      };

      const getMatches = jest.fn().mockResolvedValue(mockResult);
      const service = makeDashboardService(undefined, undefined, getMatches);
      const controller = new DashboardApiController(service);

      await controller.getMatches('acc1', undefined, undefined, undefined, 'win');

      expect(getMatches).toHaveBeenCalledWith('acc1', expect.objectContaining({
        result: 'win',
      }));
    });

    it('result=loss delegua com result loss', async () => {
      const mockResult: DashboardMatchesPageDto = {
        items: [],
        total: 0,
        page: 1,
        pageSize: 10,
      };

      const getMatches = jest.fn().mockResolvedValue(mockResult);
      const service = makeDashboardService(undefined, undefined, getMatches);
      const controller = new DashboardApiController(service);

      await controller.getMatches('acc1', undefined, undefined, undefined, 'loss');

      expect(getMatches).toHaveBeenCalledWith('acc1', expect.objectContaining({
        result: 'loss',
      }));
    });

    it('result invalido lanca BadRequestException', async () => {
      const getMatches = jest.fn();
      const service = makeDashboardService(undefined, undefined, getMatches);
      const controller = new DashboardApiController(service);

      await expect(controller.getMatches('acc1', undefined, undefined, undefined, 'invalid')).rejects.toThrow(
        BadRequestException,
      );

      expect(getMatches).not.toHaveBeenCalled();
    });

    it('queueId numerico delegua com queueId numero', async () => {
      const mockResult: DashboardMatchesPageDto = {
        items: [],
        total: 0,
        page: 1,
        pageSize: 10,
      };

      const getMatches = jest.fn().mockResolvedValue(mockResult);
      const service = makeDashboardService(undefined, undefined, getMatches);
      const controller = new DashboardApiController(service);

      await controller.getMatches('acc1', undefined, undefined, '420');

      expect(getMatches).toHaveBeenCalledWith('acc1', expect.objectContaining({
        queueId: 420,
      }));
    });

    it('queueId nao-numerico lanca BadRequestException', async () => {
      const getMatches = jest.fn();
      const service = makeDashboardService(undefined, undefined, getMatches);
      const controller = new DashboardApiController(service);

      await expect(controller.getMatches('acc1', undefined, undefined, 'abc')).rejects.toThrow(
        BadRequestException,
      );

      expect(getMatches).not.toHaveBeenCalled();
    });

    it('champion delegua com champion string', async () => {
      const mockResult: DashboardMatchesPageDto = {
        items: [],
        total: 0,
        page: 1,
        pageSize: 10,
      };

      const getMatches = jest.fn().mockResolvedValue(mockResult);
      const service = makeDashboardService(undefined, undefined, getMatches);
      const controller = new DashboardApiController(service);

      await controller.getMatches('acc1', undefined, undefined, undefined, undefined, 'annie');

      expect(getMatches).toHaveBeenCalledWith('acc1', expect.objectContaining({
        champion: 'annie',
      }));
    });

    it('combina multiplos parametros normalizados', async () => {
      const mockResult: DashboardMatchesPageDto = {
        items: [],
        total: 0,
        page: 2,
        pageSize: 20,
      };

      const getMatches = jest.fn().mockResolvedValue(mockResult);
      const service = makeDashboardService(undefined, undefined, getMatches);
      const controller = new DashboardApiController(service);

      await controller.getMatches('acc1', '2', '20', '420', 'win', 'annie');

      expect(getMatches).toHaveBeenCalledWith('acc1', expect.objectContaining({
        page: 2,
        pageSize: 20,
        queueId: 420,
        result: 'win',
        champion: 'annie',
      }));
    });
  });

  describe('getMatchDetail', () => {
    it('delegua para service.getMatchDetail com matchId e riotAccountId', async () => {
      const mockDetail: DashboardMatchDetailDto = {
        report: {
          matchId: 'match1',
          win: true,
          championName: 'Annie',
          summonerName: 'Player#NA1',
          profileIconUrl: 'http://example.com/icon.png',
          kills: 5,
          deaths: 2,
          assists: 10,
          kda: 7.5,
          csPerMin: 10,
          goldPerMin: 500,
          visionScore: 20,
          killParticipation: 0.8,
          largestKillingSpree: 5,
          comparison: null,
        },
        gameCreation: '2024-01-15T10:30:00Z',
        gameDurationSeconds: 1800,
        queueLabel: 'Ranked Solo/Duo',
        timeline: null,
        coachAnalysis: null,
      };

      const getMatchDetail = jest.fn().mockResolvedValue(mockDetail);
      const service = makeDashboardService(undefined, undefined, undefined, getMatchDetail);
      const controller = new DashboardApiController(service);

      const result = await controller.getMatchDetail('match1', 'acc1');

      expect(result).toEqual(mockDetail);
      expect(getMatchDetail).toHaveBeenCalledWith('match1', 'acc1');
    });

    it('lanca BadRequestException se riotAccountId ausente', async () => {
      const getMatchDetail = jest.fn();
      const service = makeDashboardService(undefined, undefined, undefined, getMatchDetail);
      const controller = new DashboardApiController(service);

      await expect(controller.getMatchDetail('match1')).rejects.toThrow(BadRequestException);

      expect(getMatchDetail).not.toHaveBeenCalled();
    });

    it('lanca BadRequestException se riotAccountId undefined', async () => {
      const getMatchDetail = jest.fn();
      const service = makeDashboardService(undefined, undefined, undefined, getMatchDetail);
      const controller = new DashboardApiController(service);

      await expect(controller.getMatchDetail('match1', undefined)).rejects.toThrow(BadRequestException);

      expect(getMatchDetail).not.toHaveBeenCalled();
    });
  });
});
