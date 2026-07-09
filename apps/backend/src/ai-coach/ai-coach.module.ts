import { Module } from '@nestjs/common';
import { ClaudeGatewayService } from './claude-gateway.service';

@Module({
  providers: [ClaudeGatewayService],
  exports: [ClaudeGatewayService],
})
export class AiCoachModule {}
