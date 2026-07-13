import type {
  DashboardAccountDto,
  DashboardSummaryDto,
  DashboardMatchesPageDto,
  DashboardMatchDetailDto,
  MatchesQuery,
} from './api-types';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000';

/**
 * Custom error class for API responses with status code
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * Fetch all dashboard accounts
 * GET /api/dashboard/accounts
 */
export async function fetchAccounts(): Promise<DashboardAccountDto[]> {
  const response = await fetch(`${API_BASE}/api/dashboard/accounts`);

  if (!response.ok) {
    throw new ApiError(response.status, `Failed to fetch accounts: ${response.statusText}`);
  }

  return response.json();
}

/**
 * Fetch account summary
 * GET /api/dashboard/accounts/:id/summary
 */
export async function fetchSummary(accountId: string): Promise<DashboardSummaryDto> {
  const response = await fetch(`${API_BASE}/api/dashboard/accounts/${accountId}/summary`);

  if (!response.ok) {
    throw new ApiError(response.status, `Failed to fetch summary: ${response.statusText}`);
  }

  return response.json();
}

/**
 * Fetch paginated matches for an account
 * GET /api/dashboard/accounts/:id/matches
 * Query params are optional and omitted when undefined
 */
export async function fetchMatches(
  accountId: string,
  params: MatchesQuery
): Promise<DashboardMatchesPageDto> {
  const url = new URL(`${API_BASE}/api/dashboard/accounts/${accountId}/matches`);

  if (params.queueId !== undefined) {
    url.searchParams.append('queueId', String(params.queueId));
  }
  if (params.result !== undefined) {
    url.searchParams.append('result', params.result);
  }
  if (params.champion !== undefined) {
    url.searchParams.append('champion', params.champion);
  }
  if (params.page !== undefined) {
    url.searchParams.append('page', String(params.page));
  }
  if (params.pageSize !== undefined) {
    url.searchParams.append('pageSize', String(params.pageSize));
  }

  const response = await fetch(url.toString());

  if (!response.ok) {
    throw new ApiError(response.status, `Failed to fetch matches: ${response.statusText}`);
  }

  return response.json();
}

/**
 * Fetch detailed match information
 * GET /api/dashboard/matches/:matchId?riotAccountId=...
 */
export async function fetchMatchDetail(
  matchId: string,
  accountId: string
): Promise<DashboardMatchDetailDto> {
  const url = new URL(`${API_BASE}/api/dashboard/matches/${matchId}`);
  url.searchParams.append('riotAccountId', accountId);

  const response = await fetch(url.toString());

  if (!response.ok) {
    throw new ApiError(
      response.status,
      `Failed to fetch match detail: ${response.statusText}`
    );
  }

  return response.json();
}
