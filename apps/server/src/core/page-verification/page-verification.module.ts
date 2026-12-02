import { Module } from '@nestjs/common';
import { PageVerificationController } from './page-verification.controller';
import { PageVerificationService } from './page-verification.service';
import { CommunityPageVerificationSchedulerService } from './page-verification-scheduler.service';

/** Community page verification (time-based "page is up to date"). */
@Module({
  controllers: [PageVerificationController],
  providers: [
    PageVerificationService,
    CommunityPageVerificationSchedulerService,
  ],
  exports: [CommunityPageVerificationSchedulerService],
})
export class PageVerificationModule {}
