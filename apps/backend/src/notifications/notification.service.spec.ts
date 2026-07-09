/* eslint-disable @typescript-eslint/unbound-method */
import { Client } from 'discord.js';
import { NotificationService } from './notification.service';
import { MatchParticipantRepository } from '../match-participants/match-participant.repository';
import { RiotAccountRepository } from '../riot-accounts/riot-account.repository';
import { UserRepository } from '../users/user.repository';
import { PostGameReportService } from '../post-game-report/post-game-report.service';
import { EmbedFactory } from '../discord/ui/embed-factory';
import { LoggerService } from '../logger/logger.service';
import { AiCoachService } from '../ai-coach/ai-coach.service';
import { GuildConfigRepository } from '../guild-config/guild-config.repository';
import type { MatchParticipant } from '@prisma/client';
import type { PostGameReportDto } from '../post-game-report/post-game-report.dto';
import type { CoachAnalysisDto } from '../ai-coach/coach-analysis.dto';

describe('NotificationService', () => {
  let service: NotificationService;
  let mockMatchParticipants: MatchParticipantRepository;
  let mockRiotAccounts: RiotAccountRepository;
  let mockUsers: UserRepository;
  let mockPostGameReport: PostGameReportService;
  let mockEmbeds: EmbedFactory;
  let mockClient: Client;
  let mockLogger: LoggerService;
  let mockAiCoach: AiCoachService;
  let mockGuildConfigs: GuildConfigRepository;

  const matchId = 'match-123';
  const riotAccountId1 = 'riot-acc-1';
  const riotAccountId2 = 'riot-acc-2';
  const userId1 = 'user-1';
  const userId2 = 'user-2';
  const discordId1 = '111111111111111111';
  const discordId2 = '222222222222222222';

  const createParticipant = (overrides: Partial<MatchParticipant> = {}): MatchParticipant => ({
    id: 'p1',
    matchId,
    riotAccountId: riotAccountId1,
    puuid: 'puuid1',
    championId: 103,
    championName: 'Ahri',
    kills: 5,
    deaths: 1,
    assists: 10,
    cs: 250,
    goldEarned: 12000,
    visionScore: 25,
    totalDamageToChampions: 15000,
    teamId: 1,
    lane: 'MID',
    win: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    ...overrides,
  });

  beforeEach(() => {
    mockMatchParticipants = {
      findByMatchId: jest.fn(),
    } as unknown as MatchParticipantRepository;

    mockRiotAccounts = {
      findActiveById: jest.fn(),
    } as unknown as RiotAccountRepository;

    mockUsers = {
      findById: jest.fn(),
    } as unknown as UserRepository;

    mockPostGameReport = {
      buildReport: jest.fn(),
    } as unknown as PostGameReportService;

    mockEmbeds = {
      postGameReport: jest.fn(),
      coachAnalysis: jest.fn(),
    } as unknown as EmbedFactory;

    mockClient = {
      users: {
        fetch: jest.fn(),
      },
      channels: {
        fetch: jest.fn(),
      },
    } as unknown as Client;

    mockLogger = {
      warn: jest.fn(),
    } as unknown as LoggerService;

    mockAiCoach = {
      analyzeMatch: jest.fn(),
    } as unknown as AiCoachService;

    mockGuildConfigs = {
      findByGuildId: jest.fn(),
    } as unknown as GuildConfigRepository;

    service = new NotificationService(
      mockMatchParticipants,
      mockRiotAccounts,
      mockUsers,
      mockPostGameReport,
      mockEmbeds,
      mockClient,
      mockLogger,
      mockAiCoach,
      mockGuildConfigs,
    );
  });

  describe('notifyNewMatch', () => {
    it('should notify 2 linked participants with embeds', async () => {
      // Arrange
      const participant1 = createParticipant({ riotAccountId: riotAccountId1 });
      const participant2 = createParticipant({
        id: 'p2',
        riotAccountId: riotAccountId2,
        puuid: 'puuid2',
      });

      (mockMatchParticipants.findByMatchId as jest.Mock).mockResolvedValue([
        participant1,
        participant2,
      ]);

      const riotAccount1 = { id: riotAccountId1, userId: userId1 };
      const riotAccount2 = { id: riotAccountId2, userId: userId2 };
      (mockRiotAccounts.findActiveById as jest.Mock)
        .mockResolvedValueOnce(riotAccount1)
        .mockResolvedValueOnce(riotAccount2);

      const user1 = { id: userId1, discordId: discordId1 };
      const user2 = { id: userId2, discordId: discordId2 };
      (mockUsers.findById as jest.Mock)
        .mockResolvedValueOnce(user1)
        .mockResolvedValueOnce(user2);

      const report1: PostGameReportDto = {
        matchId,
        win: true,
        championName: 'Ahri',
        kills: 5,
        deaths: 1,
        assists: 10,
        kda: 15,
        csPerMin: 5,
        goldPerMin: 1200,
        visionScore: 25,
        killParticipation: 0.8,
        comparison: null,
      };

      const report2: PostGameReportDto = { ...report1 };
      (mockPostGameReport.buildReport as jest.Mock)
        .mockResolvedValueOnce(report1)
        .mockResolvedValueOnce(report2);

      const embed1 = { title: 'Victory' };
      const embed2 = { title: 'Victory' };
      (mockEmbeds.postGameReport as jest.Mock)
        .mockReturnValueOnce(embed1)
        .mockReturnValueOnce(embed2);

      const mockUser1 = { send: jest.fn().mockResolvedValue({}) };
      const mockUser2 = { send: jest.fn().mockResolvedValue({}) };
      (mockClient.users.fetch as jest.Mock)
        .mockResolvedValueOnce(mockUser1)
        .mockResolvedValueOnce(mockUser2);

      // Act
      await service.notifyNewMatch(matchId);

      // Assert
      expect((mockMatchParticipants.findByMatchId as jest.Mock)).toHaveBeenCalledWith(matchId);
      expect((mockRiotAccounts.findActiveById as jest.Mock)).toHaveBeenCalledTimes(2);
      expect((mockUsers.findById as jest.Mock)).toHaveBeenCalledTimes(2);
      expect((mockPostGameReport.buildReport as jest.Mock)).toHaveBeenCalledTimes(2);
      expect((mockEmbeds.postGameReport as jest.Mock)).toHaveBeenCalledTimes(2);
      expect((mockClient.users.fetch as jest.Mock)).toHaveBeenCalledWith(discordId1);
      expect((mockClient.users.fetch as jest.Mock)).toHaveBeenCalledWith(discordId2);
      expect((mockUser1.send)).toHaveBeenCalledWith({ embeds: [embed1] });
      expect((mockUser2.send)).toHaveBeenCalledWith({ embeds: [embed2] });
    });

    it('should skip unlinked participant (riotAccountId is null)', async () => {
      // Arrange
      const linkedParticipant = createParticipant({ riotAccountId: riotAccountId1 });
      const unlinkedParticipant = createParticipant({
        id: 'p2',
        riotAccountId: null,
        puuid: 'puuid2',
      });

      (mockMatchParticipants.findByMatchId as jest.Mock).mockResolvedValue([
        linkedParticipant,
        unlinkedParticipant,
      ]);

      const riotAccount = { id: riotAccountId1, userId: userId1 };
      (mockRiotAccounts.findActiveById as jest.Mock).mockResolvedValue(riotAccount);

      const user = { id: userId1, discordId: discordId1 };
      (mockUsers.findById as jest.Mock).mockResolvedValue(user);

      const report: PostGameReportDto = {
        matchId,
        win: true,
        championName: 'Ahri',
        kills: 5,
        deaths: 1,
        assists: 10,
        kda: 15,
        csPerMin: 5,
        goldPerMin: 1200,
        visionScore: 25,
        killParticipation: 0.8,
        comparison: null,
      };

      (mockPostGameReport.buildReport as jest.Mock).mockResolvedValue(report);
      const embed = { title: 'Victory' };
      (mockEmbeds.postGameReport as jest.Mock).mockReturnValue(embed);

      const mockUser = { send: jest.fn().mockResolvedValue({}) };
      (mockClient.users.fetch as jest.Mock).mockResolvedValue(mockUser);

      // Act
      await service.notifyNewMatch(matchId);

      // Assert
      expect((mockRiotAccounts.findActiveById as jest.Mock)).toHaveBeenCalledTimes(1);
      expect((mockRiotAccounts.findActiveById as jest.Mock)).toHaveBeenCalledWith(riotAccountId1);
      expect((mockPostGameReport.buildReport as jest.Mock)).toHaveBeenCalledTimes(1);
      expect((mockClient.users.fetch as jest.Mock)).toHaveBeenCalledTimes(1);
    });

    it('should handle send failure for one participant and notify the other', async () => {
      // Arrange
      const participant1 = createParticipant({ riotAccountId: riotAccountId1 });
      const participant2 = createParticipant({
        id: 'p2',
        riotAccountId: riotAccountId2,
        puuid: 'puuid2',
      });

      (mockMatchParticipants.findByMatchId as jest.Mock).mockResolvedValue([
        participant1,
        participant2,
      ]);

      const riotAccount1 = { id: riotAccountId1, userId: userId1 };
      const riotAccount2 = { id: riotAccountId2, userId: userId2 };
      (mockRiotAccounts.findActiveById as jest.Mock)
        .mockResolvedValueOnce(riotAccount1)
        .mockResolvedValueOnce(riotAccount2);

      const user1 = { id: userId1, discordId: discordId1 };
      const user2 = { id: userId2, discordId: discordId2 };
      (mockUsers.findById as jest.Mock)
        .mockResolvedValueOnce(user1)
        .mockResolvedValueOnce(user2);

      const report: PostGameReportDto = {
        matchId,
        win: true,
        championName: 'Ahri',
        kills: 5,
        deaths: 1,
        assists: 10,
        kda: 15,
        csPerMin: 5,
        goldPerMin: 1200,
        visionScore: 25,
        killParticipation: 0.8,
        comparison: null,
      };

      (mockPostGameReport.buildReport as jest.Mock)
        .mockResolvedValueOnce(report)
        .mockResolvedValueOnce(report);

      const embed = { title: 'Victory' };
      (mockEmbeds.postGameReport as jest.Mock)
        .mockReturnValueOnce(embed)
        .mockReturnValueOnce(embed);

      const mockUser1 = { send: jest.fn().mockRejectedValue(new Error('DM closed')) };
      const mockUser2 = { send: jest.fn().mockResolvedValue({}) };
      (mockClient.users.fetch as jest.Mock)
        .mockResolvedValueOnce(mockUser1)
        .mockResolvedValueOnce(mockUser2);

      // Act
      await service.notifyNewMatch(matchId);

      // Assert - both should be attempted despite first one failing
      expect((mockClient.users.fetch as jest.Mock)).toHaveBeenCalledTimes(2);
      expect((mockUser1.send)).toHaveBeenCalled();
      expect((mockUser2.send)).toHaveBeenCalled();
      // Logger should warn about the failed notification
      expect((mockLogger.warn as jest.Mock)).toHaveBeenCalled();
    });

    it('should skip participant when findActiveById returns null', async () => {
      // Arrange
      const participant = createParticipant({ riotAccountId: riotAccountId1 });

      (mockMatchParticipants.findByMatchId as jest.Mock).mockResolvedValue([participant]);

      // Simulate account that was deleted between match import and notification
      (mockRiotAccounts.findActiveById as jest.Mock).mockResolvedValue(null);

      // Act
      await service.notifyNewMatch(matchId);

      // Assert
      expect((mockRiotAccounts.findActiveById as jest.Mock)).toHaveBeenCalledWith(riotAccountId1);
      expect((mockUsers.findById as jest.Mock)).not.toHaveBeenCalled();
      expect((mockPostGameReport.buildReport as jest.Mock)).not.toHaveBeenCalled();
      expect((mockLogger.warn as jest.Mock)).toHaveBeenCalled();
    });

    it('should send both stats and coach embeds when all succeed', async () => {
      // Arrange
      const participant = createParticipant({ riotAccountId: riotAccountId1 });
      (mockMatchParticipants.findByMatchId as jest.Mock).mockResolvedValue([participant]);

      const riotAccount = { id: riotAccountId1, userId: userId1 };
      (mockRiotAccounts.findActiveById as jest.Mock).mockResolvedValue(riotAccount);

      const user = { id: userId1, discordId: discordId1 };
      (mockUsers.findById as jest.Mock).mockResolvedValue(user);

      const report: PostGameReportDto = {
        matchId,
        win: true,
        championName: 'Ahri',
        kills: 5,
        deaths: 1,
        assists: 10,
        kda: 15,
        csPerMin: 5,
        goldPerMin: 1200,
        visionScore: 25,
        killParticipation: 0.8,
        comparison: null,
      };
      (mockPostGameReport.buildReport as jest.Mock).mockResolvedValue(report);

      const statsEmbed = { title: 'Victory' };
      (mockEmbeds.postGameReport as jest.Mock).mockReturnValue(statsEmbed);

      const coachAnalysis: CoachAnalysisDto = {
        matchId,
        summary: 'Boa partida',
        mistakes: ['Ser agressivo'],
        strengths: ['Bom farm'],
        nextSteps: ['Focar em vision'],
        promptVersion: 'v1',
      };
      (mockAiCoach.analyzeMatch as jest.Mock).mockResolvedValue(coachAnalysis);

      const coachEmbed = { title: 'Coach Analysis' };
      (mockEmbeds.coachAnalysis as jest.Mock).mockReturnValue(coachEmbed);

      const mockUser = { send: jest.fn().mockResolvedValue({}) };
      (mockClient.users.fetch as jest.Mock).mockResolvedValue(mockUser);

      // Act
      await service.notifyNewMatch(matchId);

      // Assert
      expect(mockUser.send).toHaveBeenCalledTimes(2);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      expect((mockUser.send as any).mock.calls[0][0]).toEqual({ embeds: [statsEmbed] });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      expect((mockUser.send as any).mock.calls[1][0]).toEqual({ embeds: [coachEmbed] });
      expect((mockAiCoach.analyzeMatch as jest.Mock)).toHaveBeenCalledWith(matchId, riotAccountId1);
      expect((mockEmbeds.coachAnalysis as jest.Mock)).toHaveBeenCalledWith(coachAnalysis);
    });

    it('should send stats embed even if aiCoach.analyzeMatch fails and log warning', async () => {
      // Arrange
      const participant = createParticipant({ riotAccountId: riotAccountId1 });
      (mockMatchParticipants.findByMatchId as jest.Mock).mockResolvedValue([participant]);

      const riotAccount = { id: riotAccountId1, userId: userId1 };
      (mockRiotAccounts.findActiveById as jest.Mock).mockResolvedValue(riotAccount);

      const user = { id: userId1, discordId: discordId1 };
      (mockUsers.findById as jest.Mock).mockResolvedValue(user);

      const report: PostGameReportDto = {
        matchId,
        win: true,
        championName: 'Ahri',
        kills: 5,
        deaths: 1,
        assists: 10,
        kda: 15,
        csPerMin: 5,
        goldPerMin: 1200,
        visionScore: 25,
        killParticipation: 0.8,
        comparison: null,
      };
      (mockPostGameReport.buildReport as jest.Mock).mockResolvedValue(report);

      const statsEmbed = { title: 'Victory' };
      (mockEmbeds.postGameReport as jest.Mock).mockReturnValue(statsEmbed);

      const coachError = new Error('LLM API failure');
      (mockAiCoach.analyzeMatch as jest.Mock).mockRejectedValue(coachError);

      const mockUser = { send: jest.fn().mockResolvedValue({}) };
      (mockClient.users.fetch as jest.Mock).mockResolvedValue(mockUser);

      // Act
      await service.notifyNewMatch(matchId);

      // Assert - stats embed was sent, coach was not attempted
      expect(mockUser.send).toHaveBeenCalledTimes(1);
      expect(mockUser.send).toHaveBeenCalledWith({ embeds: [statsEmbed] });

      // Verify that aiCoach.analyzeMatch was attempted but failed
      expect((mockAiCoach.analyzeMatch as jest.Mock)).toHaveBeenCalledWith(matchId, riotAccountId1);

      // Verify logger.warn was called for the IA failure
      expect((mockLogger.warn as jest.Mock)).toHaveBeenCalledWith(
        'Falha ao gerar/enviar análise de IA',
        'NotificationService',
        expect.objectContaining({
          riotAccountId: riotAccountId1,
          matchId,
        })
      );
    });

    it('should send stats embed even if coach embed send fails', async () => {
      // Arrange
      const participant = createParticipant({ riotAccountId: riotAccountId1 });
      (mockMatchParticipants.findByMatchId as jest.Mock).mockResolvedValue([participant]);

      const riotAccount = { id: riotAccountId1, userId: userId1 };
      (mockRiotAccounts.findActiveById as jest.Mock).mockResolvedValue(riotAccount);

      const user = { id: userId1, discordId: discordId1 };
      (mockUsers.findById as jest.Mock).mockResolvedValue(user);

      const report: PostGameReportDto = {
        matchId,
        win: true,
        championName: 'Ahri',
        kills: 5,
        deaths: 1,
        assists: 10,
        kda: 15,
        csPerMin: 5,
        goldPerMin: 1200,
        visionScore: 25,
        killParticipation: 0.8,
        comparison: null,
      };
      (mockPostGameReport.buildReport as jest.Mock).mockResolvedValue(report);

      const statsEmbed = { title: 'Victory' };
      (mockEmbeds.postGameReport as jest.Mock).mockReturnValue(statsEmbed);

      const coachAnalysis: CoachAnalysisDto = {
        matchId,
        summary: 'Boa partida',
        mistakes: ['Ser agressivo'],
        strengths: ['Bom farm'],
        nextSteps: ['Focar em vision'],
        promptVersion: 'v1',
      };
      (mockAiCoach.analyzeMatch as jest.Mock).mockResolvedValue(coachAnalysis);

      const coachEmbed = { title: 'Coach Analysis' };
      (mockEmbeds.coachAnalysis as jest.Mock).mockReturnValue(coachEmbed);

      const mockUser = {
        send: jest
          .fn()
          .mockResolvedValueOnce({}) // First send (stats) succeeds
          .mockRejectedValueOnce(new Error('DM channel closed')), // Second send (coach) fails
      };
      (mockClient.users.fetch as jest.Mock).mockResolvedValue(mockUser);

      // Act
      await service.notifyNewMatch(matchId);

      // Assert - both send attempts were made
      expect(mockUser.send).toHaveBeenCalledTimes(2);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      expect((mockUser.send as any).mock.calls[0][0]).toEqual({ embeds: [statsEmbed] });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      expect((mockUser.send as any).mock.calls[1][0]).toEqual({ embeds: [coachEmbed] });

      // Logger should warn about coach embed failure
      expect((mockLogger.warn as jest.Mock)).toHaveBeenCalledWith(
        'Falha ao gerar/enviar análise de IA',
        'NotificationService',
        expect.objectContaining({
          riotAccountId: riotAccountId1,
          matchId,
        })
      );
    });

    describe('resolveTarget - routing to channel vs. DM', () => {
      it('should send to DM when user has no guildId (regression guard)', async () => {
        // Arrange
        const participant = createParticipant({ riotAccountId: riotAccountId1 });
        (mockMatchParticipants.findByMatchId as jest.Mock).mockResolvedValue([participant]);

        const riotAccount = { id: riotAccountId1, userId: userId1 };
        (mockRiotAccounts.findActiveById as jest.Mock).mockResolvedValue(riotAccount);

        const user = { id: userId1, discordId: discordId1, guildId: null };
        (mockUsers.findById as jest.Mock).mockResolvedValue(user);

        const report: PostGameReportDto = {
          matchId,
          win: true,
          championName: 'Ahri',
          kills: 5,
          deaths: 1,
          assists: 10,
          kda: 15,
          csPerMin: 5,
          goldPerMin: 1200,
          visionScore: 25,
          killParticipation: 0.8,
          comparison: null,
        };
        (mockPostGameReport.buildReport as jest.Mock).mockResolvedValue(report);

        const statsEmbed = { title: 'Victory' };
        (mockEmbeds.postGameReport as jest.Mock).mockReturnValue(statsEmbed);

        const mockUser = { send: jest.fn().mockResolvedValue({}) };
        (mockClient.users.fetch as jest.Mock).mockResolvedValue(mockUser);

        // Act
        await service.notifyNewMatch(matchId);

        // Assert - guildConfigs.findByGuildId should NEVER be called (short-circuit optimization)
        expect((mockGuildConfigs.findByGuildId as jest.Mock)).not.toHaveBeenCalled();
        // DM path should be used
        expect((mockClient.users.fetch as jest.Mock)).toHaveBeenCalledWith(discordId1);
        expect(mockUser.send).toHaveBeenCalled();
      });

      it('should fall back to DM when guildId is set but guildConfig not found', async () => {
        // Arrange
        const participant = createParticipant({ riotAccountId: riotAccountId1 });
        (mockMatchParticipants.findByMatchId as jest.Mock).mockResolvedValue([participant]);

        const riotAccount = { id: riotAccountId1, userId: userId1 };
        (mockRiotAccounts.findActiveById as jest.Mock).mockResolvedValue(riotAccount);

        const user = { id: userId1, discordId: discordId1, guildId: 'guild-123' };
        (mockUsers.findById as jest.Mock).mockResolvedValue(user);

        // GuildConfig doesn't exist
        (mockGuildConfigs.findByGuildId as jest.Mock).mockResolvedValue(null);

        const report: PostGameReportDto = {
          matchId,
          win: true,
          championName: 'Ahri',
          kills: 5,
          deaths: 1,
          assists: 10,
          kda: 15,
          csPerMin: 5,
          goldPerMin: 1200,
          visionScore: 25,
          killParticipation: 0.8,
          comparison: null,
        };
        (mockPostGameReport.buildReport as jest.Mock).mockResolvedValue(report);

        const statsEmbed = { title: 'Victory' };
        (mockEmbeds.postGameReport as jest.Mock).mockReturnValue(statsEmbed);

        const mockUser = { send: jest.fn().mockResolvedValue({}) };
        (mockClient.users.fetch as jest.Mock).mockResolvedValue(mockUser);

        // Act
        await service.notifyNewMatch(matchId);

        // Assert
        expect((mockGuildConfigs.findByGuildId as jest.Mock)).toHaveBeenCalledWith('guild-123');
        expect((mockClient.users.fetch as jest.Mock)).toHaveBeenCalledWith(discordId1);
        expect(mockUser.send).toHaveBeenCalled();
      });

      it('should fall back to DM when guildId is set but notificationChannelId is null', async () => {
        // Arrange
        const participant = createParticipant({ riotAccountId: riotAccountId1 });
        (mockMatchParticipants.findByMatchId as jest.Mock).mockResolvedValue([participant]);

        const riotAccount = { id: riotAccountId1, userId: userId1 };
        (mockRiotAccounts.findActiveById as jest.Mock).mockResolvedValue(riotAccount);

        const user = { id: userId1, discordId: discordId1, guildId: 'guild-123' };
        (mockUsers.findById as jest.Mock).mockResolvedValue(user);

        // GuildConfig exists but notificationChannelId is null
        (mockGuildConfigs.findByGuildId as jest.Mock).mockResolvedValue({
          id: 'config-1',
          guildId: 'guild-123',
          notificationChannelId: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        });

        const report: PostGameReportDto = {
          matchId,
          win: true,
          championName: 'Ahri',
          kills: 5,
          deaths: 1,
          assists: 10,
          kda: 15,
          csPerMin: 5,
          goldPerMin: 1200,
          visionScore: 25,
          killParticipation: 0.8,
          comparison: null,
        };
        (mockPostGameReport.buildReport as jest.Mock).mockResolvedValue(report);

        const statsEmbed = { title: 'Victory' };
        (mockEmbeds.postGameReport as jest.Mock).mockReturnValue(statsEmbed);

        const mockUser = { send: jest.fn().mockResolvedValue({}) };
        (mockClient.users.fetch as jest.Mock).mockResolvedValue(mockUser);

        // Act
        await service.notifyNewMatch(matchId);

        // Assert
        expect((mockClient.users.fetch as jest.Mock)).toHaveBeenCalledWith(discordId1);
        expect(mockUser.send).toHaveBeenCalled();
      });

      it('should send to channel when guildId is set and channel is text-based', async () => {
        // Arrange
        const participant = createParticipant({ riotAccountId: riotAccountId1 });
        (mockMatchParticipants.findByMatchId as jest.Mock).mockResolvedValue([participant]);

        const riotAccount = { id: riotAccountId1, userId: userId1 };
        (mockRiotAccounts.findActiveById as jest.Mock).mockResolvedValue(riotAccount);

        const user = { id: userId1, discordId: discordId1, guildId: 'guild-123' };
        (mockUsers.findById as jest.Mock).mockResolvedValue(user);

        const channelId = 'channel-456';
        (mockGuildConfigs.findByGuildId as jest.Mock).mockResolvedValue({
          id: 'config-1',
          guildId: 'guild-123',
          notificationChannelId: channelId,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        });

        const mockChannel = {
          isTextBased: jest.fn().mockReturnValue(true),
          send: jest.fn().mockResolvedValue({}),
        };
        (mockClient.channels.fetch as jest.Mock).mockResolvedValue(mockChannel);

        const report: PostGameReportDto = {
          matchId,
          win: true,
          championName: 'Ahri',
          kills: 5,
          deaths: 1,
          assists: 10,
          kda: 15,
          csPerMin: 5,
          goldPerMin: 1200,
          visionScore: 25,
          killParticipation: 0.8,
          comparison: null,
        };
        (mockPostGameReport.buildReport as jest.Mock).mockResolvedValue(report);

        const statsEmbed = { title: 'Victory' };
        (mockEmbeds.postGameReport as jest.Mock).mockReturnValue(statsEmbed);

        const coachAnalysis: CoachAnalysisDto = {
          matchId,
          summary: 'Boa partida',
          mistakes: ['Ser agressivo'],
          strengths: ['Bom farm'],
          nextSteps: ['Focar em vision'],
          promptVersion: 'v1',
        };
        (mockAiCoach.analyzeMatch as jest.Mock).mockResolvedValue(coachAnalysis);

        const coachEmbed = { title: 'Coach Analysis' };
        (mockEmbeds.coachAnalysis as jest.Mock).mockReturnValue(coachEmbed);

        // Act
        await service.notifyNewMatch(matchId);

        // Assert - both embeds sent to channel, DM fetch never called
        expect((mockClient.users.fetch as jest.Mock)).not.toHaveBeenCalled();
        expect((mockClient.channels.fetch as jest.Mock)).toHaveBeenCalledWith(channelId);
        expect(mockChannel.send).toHaveBeenCalledTimes(2);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        expect((mockChannel.send as any).mock.calls[0][0]).toEqual({ embeds: [statsEmbed] });
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        expect((mockChannel.send as any).mock.calls[1][0]).toEqual({ embeds: [coachEmbed] });
      });

      it('should fall back to DM when channel exists but is not text-based', async () => {
        // Arrange
        const participant = createParticipant({ riotAccountId: riotAccountId1 });
        (mockMatchParticipants.findByMatchId as jest.Mock).mockResolvedValue([participant]);

        const riotAccount = { id: riotAccountId1, userId: userId1 };
        (mockRiotAccounts.findActiveById as jest.Mock).mockResolvedValue(riotAccount);

        const user = { id: userId1, discordId: discordId1, guildId: 'guild-123' };
        (mockUsers.findById as jest.Mock).mockResolvedValue(user);

        const channelId = 'channel-456';
        (mockGuildConfigs.findByGuildId as jest.Mock).mockResolvedValue({
          id: 'config-1',
          guildId: 'guild-123',
          notificationChannelId: channelId,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        });

        // Channel exists but is not text-based (e.g., voice channel)
        const mockVoiceChannel = {
          isTextBased: jest.fn().mockReturnValue(false),
        };
        (mockClient.channels.fetch as jest.Mock).mockResolvedValue(mockVoiceChannel);

        const report: PostGameReportDto = {
          matchId,
          win: true,
          championName: 'Ahri',
          kills: 5,
          deaths: 1,
          assists: 10,
          kda: 15,
          csPerMin: 5,
          goldPerMin: 1200,
          visionScore: 25,
          killParticipation: 0.8,
          comparison: null,
        };
        (mockPostGameReport.buildReport as jest.Mock).mockResolvedValue(report);

        const statsEmbed = { title: 'Victory' };
        (mockEmbeds.postGameReport as jest.Mock).mockReturnValue(statsEmbed);

        const mockUser = { send: jest.fn().mockResolvedValue({}) };
        (mockClient.users.fetch as jest.Mock).mockResolvedValue(mockUser);

        // Act
        await service.notifyNewMatch(matchId);

        // Assert
        expect((mockClient.users.fetch as jest.Mock)).toHaveBeenCalledWith(discordId1);
        expect(mockUser.send).toHaveBeenCalled();
      });

      it('should fall back to DM when channel fetch returns null', async () => {
        // Arrange
        const participant = createParticipant({ riotAccountId: riotAccountId1 });
        (mockMatchParticipants.findByMatchId as jest.Mock).mockResolvedValue([participant]);

        const riotAccount = { id: riotAccountId1, userId: userId1 };
        (mockRiotAccounts.findActiveById as jest.Mock).mockResolvedValue(riotAccount);

        const user = { id: userId1, discordId: discordId1, guildId: 'guild-123' };
        (mockUsers.findById as jest.Mock).mockResolvedValue(user);

        const channelId = 'channel-456';
        (mockGuildConfigs.findByGuildId as jest.Mock).mockResolvedValue({
          id: 'config-1',
          guildId: 'guild-123',
          notificationChannelId: channelId,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        });

        // Channel has been deleted
        (mockClient.channels.fetch as jest.Mock).mockResolvedValue(null);

        const report: PostGameReportDto = {
          matchId,
          win: true,
          championName: 'Ahri',
          kills: 5,
          deaths: 1,
          assists: 10,
          kda: 15,
          csPerMin: 5,
          goldPerMin: 1200,
          visionScore: 25,
          killParticipation: 0.8,
          comparison: null,
        };
        (mockPostGameReport.buildReport as jest.Mock).mockResolvedValue(report);

        const statsEmbed = { title: 'Victory' };
        (mockEmbeds.postGameReport as jest.Mock).mockReturnValue(statsEmbed);

        const mockUser = { send: jest.fn().mockResolvedValue({}) };
        (mockClient.users.fetch as jest.Mock).mockResolvedValue(mockUser);

        // Act
        await service.notifyNewMatch(matchId);

        // Assert
        expect((mockClient.users.fetch as jest.Mock)).toHaveBeenCalledWith(discordId1);
        expect(mockUser.send).toHaveBeenCalled();
      });
    });
  });
});
