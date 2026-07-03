import { Module } from '@nestjs/common';
import { RiotAccountsModule } from '../riot-accounts/riot-accounts.module';
import { UsersModule } from '../users/users.module';
import { AccountLinkingService } from './account-linking.service';

@Module({
  imports: [UsersModule, RiotAccountsModule],
  providers: [AccountLinkingService],
  exports: [AccountLinkingService],
})
export class AccountLinkingModule {}
