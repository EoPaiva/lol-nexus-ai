import { BadRequestException, Controller, Get, Param, Query } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import type { DashboardAccountDto, DashboardMatchDetailDto, DashboardMatchesPageDto, DashboardSummaryDto, MatchesFilter } from './dashboard.dto';

@Controller('api/dashboard')
export class DashboardApiController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('accounts')
  async getAccounts(): Promise<DashboardAccountDto[]> {
    return this.dashboardService.getAccounts();
  }

  @Get('accounts/:id/summary')
  async getSummary(@Param('id') riotAccountId: string): Promise<DashboardSummaryDto> {
    return this.dashboardService.getSummary(riotAccountId);
  }

  @Get('accounts/:id/matches')
  async getMatches(
    @Param('id') riotAccountId: string,
    @Query('page') pageStr?: string,
    @Query('pageSize') pageSizeStr?: string,
    @Query('queueId') queueIdStr?: string,
    @Query('result') result?: string,
    @Query('champion') champion?: string,
  ): Promise<DashboardMatchesPageDto> {
    // Normalize and validate page
    let page = 1;
    if (pageStr !== undefined) {
      const parsed = parseInt(pageStr, 10);
      if (!Number.isNaN(parsed) && parsed >= 1) {
        page = parsed;
      }
    }

    // Normalize and validate pageSize (1-50, default 10)
    let pageSize = 10;
    if (pageSizeStr !== undefined) {
      const parsed = parseInt(pageSizeStr, 10);
      if (!Number.isNaN(parsed)) {
        pageSize = Math.max(1, Math.min(50, parsed));
      }
    }

    // Validate queueId if present (must be numeric)
    let queueId: number | undefined;
    if (queueIdStr !== undefined) {
      const parsed = parseInt(queueIdStr, 10);
      if (Number.isNaN(parsed)) {
        throw new BadRequestException('queueId deve ser um número');
      }
      queueId = parsed;
    }

    // Validate result if present (must be 'win' or 'loss')
    if (result !== undefined && result !== 'win' && result !== 'loss') {
      throw new BadRequestException(`result deve ser 'win' ou 'loss', recebido: ${result}`);
    }

    const filter: MatchesFilter = {
      page,
      pageSize,
      queueId,
      result: result as 'win' | 'loss' | undefined,
      champion,
    };

    return this.dashboardService.getMatches(riotAccountId, filter);
  }

  @Get('matches/:matchId')
  async getMatchDetail(
    @Param('matchId') matchId: string,
    @Query('riotAccountId') riotAccountId?: string,
  ): Promise<DashboardMatchDetailDto> {
    if (!riotAccountId) {
      throw new BadRequestException('riotAccountId é obrigatório');
    }

    return this.dashboardService.getMatchDetail(matchId, riotAccountId);
  }
}
