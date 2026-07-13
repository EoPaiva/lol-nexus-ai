import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  fetchAccounts,
  fetchSummary,
  fetchMatches,
  fetchMatchDetail,
  ApiError,
} from './api';
import type {
  DashboardAccountDto,
  DashboardSummaryDto,
  DashboardMatchesPageDto,
  DashboardMatchDetailDto,
} from './api-types';

// Mock fetch globally with proper type
interface MockFetchType {
  (input: string | Request, init?: RequestInit): Promise<Response>;
  mockResolvedValueOnce(value: Response): MockFetchType;
  mock: { calls: Array<[string]> };
}

const mockFetch = vi.fn() as unknown as MockFetchType;
global.fetch = mockFetch as unknown as typeof fetch;

describe('api', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('ApiError', () => {
    it('should create error with status and message', () => {
      const error = new ApiError(404, 'Not found');
      expect(error.status).toBe(404);
      expect(error.message).toBe('Not found');
      expect(error.name).toBe('ApiError');
    });

    it('should be instanceof Error', () => {
      const error = new ApiError(500, 'Server error');
      expect(error).toBeInstanceOf(Error);
    });
  });

  describe('fetchAccounts', () => {
    it('should fetch accounts from correct endpoint', async () => {
      const mockAccounts: DashboardAccountDto[] = [
        {
          id: '1',
          gameName: 'Player1',
          tagLine: 'NA1',
          region: 'na1',
          profileIconUrl: 'https://example.com/icon.png',
        },
      ];

      const mockResponse = new Response(JSON.stringify(mockAccounts), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });

      mockFetch.mockResolvedValueOnce(mockResponse);

      const result = await fetchAccounts();

      expect(result).toEqual(mockAccounts);
      expect(mockFetch).toHaveBeenCalledWith('http://localhost:3000/api/dashboard/accounts');
    });

    it('should throw ApiError on non-2xx response', async () => {
      const mockResponse = new Response(null, { status: 500, statusText: 'Internal Server Error' });
      mockFetch.mockResolvedValueOnce(mockResponse);

      await expect(fetchAccounts()).rejects.toMatchObject({
        status: 500,
        message: expect.stringContaining('Internal Server Error'),
      });
    });

    it('should throw ApiError on 404', async () => {
      const mockResponse = new Response(null, { status: 404, statusText: 'Not Found' });
      mockFetch.mockResolvedValueOnce(mockResponse);

      await expect(fetchAccounts()).rejects.toMatchObject({
        status: 404,
      });
    });
  });

  describe('fetchSummary', () => {
    it('should fetch summary from correct endpoint', async () => {
      const mockSummary: DashboardSummaryDto = {
        account: {
          id: '1',
          gameName: 'Player1',
          tagLine: 'NA1',
          region: 'na1',
          profileIconUrl: 'https://example.com/icon.png',
        },
        matchesPlayed: 10,
        winratePct: 55.5,
        ranked: [],
        performance: null,
        lastMatch: null,
      };

      const mockResponse = new Response(JSON.stringify(mockSummary), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });

      mockFetch.mockResolvedValueOnce(mockResponse);

      const result = await fetchSummary('acc123');

      expect(result).toEqual(mockSummary);
      expect(mockFetch).toHaveBeenCalledWith(
        'http://localhost:3000/api/dashboard/accounts/acc123/summary'
      );
    });

    it('should throw ApiError on 403', async () => {
      const mockResponse = new Response(null, { status: 403, statusText: 'Forbidden' });
      mockFetch.mockResolvedValueOnce(mockResponse);

      await expect(fetchSummary('acc123')).rejects.toMatchObject({
        status: 403,
      });
    });
  });

  describe('fetchMatches', () => {
    it('should fetch matches with all query params', async () => {
      const mockMatches: DashboardMatchesPageDto = {
        items: [],
        total: 0,
        page: 0,
        pageSize: 20,
      };

      const mockResponse = new Response(JSON.stringify(mockMatches), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });

      mockFetch.mockResolvedValueOnce(mockResponse);

      const result = await fetchMatches('acc123', {
        queueId: 420,
        result: 'win',
        champion: 'Katarina',
        page: 0,
        pageSize: 20,
      });

      expect(result).toEqual(mockMatches);

      const callUrl = mockFetch.mock.calls[0][0];
      expect(callUrl).toContain('http://localhost:3000/api/dashboard/accounts/acc123/matches');
      expect(callUrl).toContain('queueId=420');
      expect(callUrl).toContain('result=win');
      expect(callUrl).toContain('champion=Katarina');
      expect(callUrl).toContain('page=0');
      expect(callUrl).toContain('pageSize=20');
    });

    it('should omit undefined query params', async () => {
      const mockMatches: DashboardMatchesPageDto = {
        items: [],
        total: 0,
        page: 0,
        pageSize: 20,
      };

      const mockResponse = new Response(JSON.stringify(mockMatches), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });

      mockFetch.mockResolvedValueOnce(mockResponse);

      await fetchMatches('acc123', {
        result: 'loss',
      });

      const callUrl = mockFetch.mock.calls[0][0];
      expect(callUrl).toContain('result=loss');
      expect(callUrl).not.toContain('queueId=');
      expect(callUrl).not.toContain('champion=');
      expect(callUrl).not.toContain('page=');
      expect(callUrl).not.toContain('pageSize=');
    });

    it('should handle empty params', async () => {
      const mockMatches: DashboardMatchesPageDto = {
        items: [],
        total: 0,
        page: 0,
        pageSize: 20,
      };

      const mockResponse = new Response(JSON.stringify(mockMatches), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });

      mockFetch.mockResolvedValueOnce(mockResponse);

      await fetchMatches('acc123', {});

      const callUrl = mockFetch.mock.calls[0][0];
      expect(callUrl).toBe('http://localhost:3000/api/dashboard/accounts/acc123/matches');
    });

    it('should throw ApiError on non-2xx response', async () => {
      const mockResponse = new Response(null, { status: 401, statusText: 'Unauthorized' });
      mockFetch.mockResolvedValueOnce(mockResponse);

      await expect(
        fetchMatches('acc123', { queueId: 420 })
      ).rejects.toMatchObject({
        status: 401,
      });
    });
  });

  describe('fetchMatchDetail', () => {
    it('should fetch match detail with riotAccountId param', async () => {
      const mockDetail: DashboardMatchDetailDto = {
        report: {
          matchId: 'match123',
          win: true,
          championName: 'Katarina',
          summonerName: 'Player1',
          profileIconUrl: 'https://example.com/icon.png',
          kills: 5,
          deaths: 2,
          assists: 10,
          kda: 7.5,
          csPerMin: 5.5,
          goldPerMin: 450,
          visionScore: 25,
          killParticipation: 75,
          largestKillingSpree: 5,
          comparison: null,
        },
        gameCreation: '2024-07-12T10:00:00Z',
        gameDurationSeconds: 1927,
        queueLabel: 'Ranked Solo',
        timeline: null,
        coachAnalysis: null,
      };

      const mockResponse = new Response(JSON.stringify(mockDetail), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });

      mockFetch.mockResolvedValueOnce(mockResponse);

      const result = await fetchMatchDetail('match123', 'acc123');

      expect(result).toEqual(mockDetail);

      const callUrl = mockFetch.mock.calls[0][0];
      expect(callUrl).toContain('http://localhost:3000/api/dashboard/matches/match123');
      expect(callUrl).toContain('riotAccountId=acc123');
    });

    it('should throw ApiError on non-2xx response', async () => {
      const mockResponse = new Response(null, { status: 404, statusText: 'Not Found' });
      mockFetch.mockResolvedValueOnce(mockResponse);

      await expect(fetchMatchDetail('match123', 'acc123')).rejects.toMatchObject({
        status: 404,
      });
    });

    it('should throw ApiError on 503', async () => {
      const mockResponse = new Response(null, { status: 503, statusText: 'Service Unavailable' });
      mockFetch.mockResolvedValueOnce(mockResponse);

      await expect(fetchMatchDetail('match123', 'acc123')).rejects.toMatchObject({
        status: 503,
      });
    });
  });
});
