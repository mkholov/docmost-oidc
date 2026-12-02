import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { QueueJob, QueueName } from '../../integrations/queue/constants';
import { sql } from 'kysely';

const SCHEDULER_ID = 'community-page-verification-reconcile';
const RECONCILE_INTERVAL_MS = 60 * 60 * 1000; // hourly
const BATCH = 500;

/**
 * Periodically queues "expiring soon" and "expired" notices for
 * time-based page verifications. The notification processor runs the
 * VERIFICATION_RECONCILE job and calls reconcile(); the notification
 * service itself dedupes, so re-queueing every hour is harmless.
 */
@Injectable()
export class CommunityPageVerificationSchedulerService implements OnApplicationBootstrap {
  private readonly logger = new Logger(
    CommunityPageVerificationSchedulerService.name,
  );

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    @InjectQueue(QueueName.NOTIFICATION_QUEUE)
    private readonly notificationQueue: Queue,
  ) {}

  async onApplicationBootstrap() {
    try {
      await this.notificationQueue.upsertJobScheduler(
        SCHEDULER_ID,
        { every: RECONCILE_INTERVAL_MS },
        { name: QueueJob.VERIFICATION_RECONCILE, data: {} },
      );
    } catch (err) {
      this.logger.error({ err }, 'Failed to schedule verification reconcile');
    }
  }

  async reconcile(): Promise<void> {
    const now = new Date();
    // look back a day so a missed run still catches fresh expiries
    const recent = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const base = () =>
      this.db
        .selectFrom('pageVerifications')
        .select('id')
        .where('type', '=', 'expiring')
        .where('invalidatedAt', 'is', null)
        .where('verifiedAt', 'is not', null)
        .limit(BATCH);

    const expiring = await base()
      .where('expiresAt', '>', now)
      .where(
        sql<Date>`expires_at - least(interval '7 days', (expires_at - verified_at) / 4)`,
        '<=',
        now,
      )
      .execute();
    const expired = await base()
      .where('expiresAt', '<=', now)
      .where('expiresAt', '>', recent)
      .execute();

    for (const { id } of expiring) {
      await this.notificationQueue.add(
        QueueJob.PAGE_VERIFICATION_EXPIRING,
        { verificationId: id },
        { removeOnComplete: true },
      );
    }
    for (const { id } of expired) {
      await this.notificationQueue.add(
        QueueJob.PAGE_VERIFICATION_EXPIRED,
        { verificationId: id },
        { removeOnComplete: true },
      );
    }
    if (expiring.length || expired.length) {
      this.logger.debug(
        `Queued ${expiring.length} expiring and ${expired.length} expired verification notices`,
      );
    }
  }
}
