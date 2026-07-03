import { Module } from '@nestjs/common';
import { RiotAccountRepository } from './riot-account.repository';

@Module({
  providers: [RiotAccountRepository],
  exports: [RiotAccountRepository],
})
export class RiotAccountsModule {}
