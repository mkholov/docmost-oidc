import { Module } from '@nestjs/common';
import { TokenModule } from '../auth/token.module';
import { ApiKeyController } from './api-key.controller';
import { CommunityApiKeyService } from './api-key.service';

/** Community API keys (used when the EE module is not bundled). */
@Module({
  imports: [TokenModule],
  controllers: [ApiKeyController],
  providers: [CommunityApiKeyService],
  exports: [CommunityApiKeyService],
})
export class CommunityApiKeyModule {}
