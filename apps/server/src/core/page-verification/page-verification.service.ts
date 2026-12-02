import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { executeTx } from '@docmost/db/utils';
import { Page, User, Workspace } from '@docmost/db/types/entity.types';
import { PageRepo } from '@docmost/db/repos/page/page.repo';
import { PagePermissionRepo } from '@docmost/db/repos/page/page-permission.repo';
import { SpaceMemberRepo } from '@docmost/db/repos/space/space-member.repo';
import { PageAccessService } from '../page/page-access/page-access.service';
import SpaceAbilityFactory from '../casl/abilities/space-ability.factory';
import {
  SpaceCaslAction,
  SpaceCaslSubject,
} from '../casl/interfaces/space-ability.type';
import { UserRole } from '../../common/helpers/types/permission';
import { AuditEvent, AuditResource } from '../../common/events/audit-events';
import {
  AUDIT_SERVICE,
  IAuditService,
} from '../../integrations/audit/audit.service';
import { QueueJob, QueueName } from '../../integrations/queue/constants';
import { IPageVerifiedNotificationJob } from '../../integrations/queue/constants/queue.interface';
import {
  UpsertVerificationDto,
  VerificationListDto,
} from './page-verification.dto';
import { sql } from 'kysely';
import { addPeriod, computeStatus } from './page-verification.utils';

// start of the expiring window, see expiringWindowMs()
const expiringFrom = sql<Date>`pv.expires_at - least(interval '7 days', (pv.expires_at - pv.verified_at) / 4)`;

/**
 * Community page verification ("this page is up to date").
 *
 * Only the time-based flavour is implemented: a page is verified by one of
 * its verifiers and stays verified for a period (or forever). Editing the
 * page afterwards invalidates it; that part already lives in the core
 * (PageVerificationInvalidationService), as do the expiry notifications.
 *
 * - set up / change / remove: anyone who can edit the page, or a space admin;
 * - verify: a listed verifier or a space admin who can view the page.
 */
@Injectable()
export class PageVerificationService {
  private readonly logger = new Logger(PageVerificationService.name);

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly pageRepo: PageRepo,
    private readonly pagePermissionRepo: PagePermissionRepo,
    private readonly spaceMemberRepo: SpaceMemberRepo,
    private readonly pageAccessService: PageAccessService,
    private readonly spaceAbility: SpaceAbilityFactory,
    @InjectQueue(QueueName.NOTIFICATION_QUEUE)
    private readonly notificationQueue: Queue,
    @Inject(AUDIT_SERVICE) private readonly auditService: IAuditService,
  ) {}

  async info(pageId: string, user: User, workspace: Workspace) {
    const page = await this.getPage(pageId, workspace);
    const access = await this.getAccess(page, user);
    if (!access.canView) throw new NotFoundException('Page not found');

    const verification = await this.findByPageId(page.id);
    const verifiers = verification
      ? await this.getVerifiers(verification.id)
      : [];
    const isVerifier = verifiers.some((v) => v.id === user.id);

    return {
      pageId: page.id,
      verification: verification
        ? {
            id: verification.id,
            status: computeStatus(verification),
            periodAmount: verification.periodAmount,
            periodUnit: verification.periodUnit,
            verifiedAt: verification.verifiedAt,
            expiresAt: verification.expiresAt,
            invalidatedAt: verification.invalidatedAt,
            verifiedBy: verification.verifiedById
              ? await this.getUserSummary(verification.verifiedById)
              : null,
          }
        : null,
      verifiers,
      canManage: access.canEdit || access.isSpaceAdmin,
      canVerify: !!verification && (isVerifier || access.isSpaceAdmin),
    };
  }

  async create(dto: UpsertVerificationDto, user: User, workspace: Workspace) {
    const page = await this.getPage(dto.pageId, workspace);
    await this.assertCanManage(page, user);
    if (await this.findByPageId(page.id)) {
      throw new BadRequestException('Page verification already exists');
    }
    const verifierIds = await this.validateVerifiers(dto.verifierIds, page);
    const { periodAmount, periodUnit } = this.normalizePeriod(dto);

    const now = new Date();
    // the person setting it up vouches for the page right away when they
    // are one of the verifiers
    const verifyNow = verifierIds.includes(user.id);

    await executeTx(this.db, async (trx) => {
      const row = await trx
        .insertInto('pageVerifications')
        .values({
          pageId: page.id,
          spaceId: page.spaceId,
          workspaceId: workspace.id,
          type: 'expiring',
          periodAmount,
          periodUnit,
          verifiedAt: verifyNow ? now : null,
          verifiedById: verifyNow ? user.id : null,
          expiresAt: verifyNow
            ? addPeriod(now, periodAmount, periodUnit)
            : null,
          creatorId: user.id,
        })
        .returning('id')
        .executeTakeFirstOrThrow();

      await trx
        .insertInto('pageVerifiers')
        .values(
          verifierIds.map((userId, i) => ({
            pageVerificationId: row.id,
            userId,
            isPrimary: i === 0,
            addedById: user.id,
          })),
        )
        .execute();
    });

    this.audit(AuditEvent.PAGE_VERIFICATION_CREATED, page, {
      periodAmount,
      periodUnit,
      verifierIds,
    });
    return this.info(page.id, user, workspace);
  }

  async update(dto: UpsertVerificationDto, user: User, workspace: Workspace) {
    const page = await this.getPage(dto.pageId, workspace);
    await this.assertCanManage(page, user);
    const verification = await this.getVerificationOrThrow(page.id);
    const verifierIds = await this.validateVerifiers(dto.verifierIds, page);
    const { periodAmount, periodUnit } = this.normalizePeriod(dto);

    const previous = (await this.getVerifiers(verification.id)).map(
      (v) => v.id,
    );
    const added = verifierIds.filter((id) => !previous.includes(id));
    const removed = previous.filter((id) => !verifierIds.includes(id));

    await executeTx(this.db, async (trx) => {
      await trx
        .updateTable('pageVerifications')
        .set({
          periodAmount,
          periodUnit,
          // the expiry follows the new period from the last verification
          expiresAt: verification.verifiedAt
            ? addPeriod(
                new Date(verification.verifiedAt),
                periodAmount,
                periodUnit,
              )
            : null,
          updatedAt: new Date(),
        })
        .where('id', '=', verification.id)
        .execute();

      if (removed.length) {
        await trx
          .deleteFrom('pageVerifiers')
          .where('pageVerificationId', '=', verification.id)
          .where('userId', 'in', removed)
          .execute();
      }
      if (added.length) {
        await trx
          .insertInto('pageVerifiers')
          .values(
            added.map((userId) => ({
              pageVerificationId: verification.id,
              userId,
              isPrimary: false,
              addedById: user.id,
            })),
          )
          .execute();
      }
    });

    this.audit(AuditEvent.PAGE_VERIFICATION_UPDATED, page, {
      periodAmount,
      periodUnit,
    });
    for (const id of added) {
      this.audit(AuditEvent.PAGE_VERIFIER_ADDED, page, { userId: id });
    }
    for (const id of removed) {
      this.audit(AuditEvent.PAGE_VERIFIER_REMOVED, page, { userId: id });
    }
    return this.info(page.id, user, workspace);
  }

  async remove(pageId: string, user: User, workspace: Workspace) {
    const page = await this.getPage(pageId, workspace);
    await this.assertCanManage(page, user);
    const verification = await this.getVerificationOrThrow(page.id);
    await this.db
      .deleteFrom('pageVerifications')
      .where('id', '=', verification.id)
      .execute();
    this.audit(AuditEvent.PAGE_VERIFICATION_REMOVED, page);
  }

  async verify(pageId: string, user: User, workspace: Workspace) {
    const page = await this.getPage(pageId, workspace);
    const access = await this.getAccess(page, user);
    if (!access.canView) throw new NotFoundException('Page not found');

    const verification = await this.getVerificationOrThrow(page.id);
    const verifiers = await this.getVerifiers(verification.id);
    const isVerifier = verifiers.some((v) => v.id === user.id);
    if (!isVerifier && !access.isSpaceAdmin) {
      throw new ForbiddenException('Only verifiers can verify this page');
    }

    const now = new Date();
    await this.db
      .updateTable('pageVerifications')
      .set({
        verifiedAt: now,
        verifiedById: user.id,
        expiresAt: addPeriod(
          now,
          verification.periodAmount,
          verification.periodUnit,
        ),
        invalidatedAt: null,
        invalidatedById: null,
        // the next edit records a fresh baseline in the page history
        verifiedHistoryId: null,
        updatedAt: now,
      })
      .where('id', '=', verification.id)
      .execute();

    this.audit(AuditEvent.PAGE_VERIFIED, page);

    const others = verifiers.map((v) => v.id).filter((id) => id !== user.id);
    if (others.length) {
      const job: IPageVerifiedNotificationJob = {
        pageId: page.id,
        spaceId: page.spaceId,
        workspaceId: workspace.id,
        actorId: user.id,
        verifierIds: others,
      };
      await this.notificationQueue
        .add(QueueJob.PAGE_VERIFIED_NOTIFICATION, job, {
          removeOnComplete: true,
        })
        .catch((err) =>
          this.logger.error({ err }, 'Failed to queue page verified notice'),
        );
    }
    return this.info(page.id, user, workspace);
  }

  /** verifications on pages the user can see, newest first */
  async list(dto: VerificationListDto, user: User, workspace: Workspace) {
    const limit = dto.limit ?? 50;
    const page = dto.page ?? 1;
    const isWorkspaceAdmin =
      user.role === UserRole.OWNER || user.role === UserRole.ADMIN;
    const now = new Date();

    let query = this.db
      .selectFrom('pageVerifications as pv')
      .innerJoin('pages as p', 'p.id', 'pv.pageId')
      .innerJoin('spaces as s', 's.id', 'pv.spaceId')
      .leftJoin('users as vb', 'vb.id', 'pv.verifiedById')
      .select([
        'pv.id',
        'pv.pageId',
        'pv.spaceId',
        'pv.verifiedAt',
        'pv.expiresAt',
        'pv.invalidatedAt',
        'pv.periodAmount',
        'pv.periodUnit',
        'p.title',
        'p.slugId',
        'p.icon',
        's.name as spaceName',
        's.slug as spaceSlug',
        'vb.name as verifiedByName',
      ])
      .where('pv.workspaceId', '=', workspace.id)
      .where('p.deletedAt', 'is', null);

    if (!isWorkspaceAdmin) {
      query = query.where(
        'pv.spaceId',
        'in',
        this.spaceMemberRepo.getUserSpaceIdsQuery(user.id),
      );
    }
    if (dto.spaceId) query = query.where('pv.spaceId', '=', dto.spaceId);
    if (dto.query?.trim()) {
      query = query.where('p.title', 'ilike', `%${dto.query.trim()}%`);
    }
    switch (dto.status) {
      case 'invalidated':
        query = query.where((eb) =>
          eb.or([
            eb('pv.invalidatedAt', 'is not', null),
            eb('pv.verifiedAt', 'is', null),
          ]),
        );
        break;
      case 'expired':
        query = query
          .where('pv.invalidatedAt', 'is', null)
          .where('pv.verifiedAt', 'is not', null)
          .where('pv.expiresAt', '<=', now);
        break;
      case 'expiring':
        query = query
          .where('pv.invalidatedAt', 'is', null)
          .where('pv.verifiedAt', 'is not', null)
          .where('pv.expiresAt', '>', now)
          .where(expiringFrom, '<=', now);
        break;
      case 'verified':
        query = query
          .where('pv.invalidatedAt', 'is', null)
          .where('pv.verifiedAt', 'is not', null)
          .where((eb) =>
            eb.or([eb('pv.expiresAt', 'is', null), eb(expiringFrom, '>', now)]),
          );
        break;
    }

    const rows = await query
      .orderBy('pv.updatedAt', 'desc')
      .orderBy('pv.id', 'desc')
      .limit(limit + 1)
      .offset((page - 1) * limit)
      .execute();

    const hasMore = rows.length > limit;
    const pageRows = rows.slice(0, limit);

    // drop pages hidden from this user by page-level restrictions
    const visible = new Set(
      await this.pagePermissionRepo.filterAccessiblePageIds({
        pageIds: pageRows.map((r) => r.pageId),
        userId: user.id,
      }),
    );

    return {
      items: pageRows
        .filter((r) => visible.has(r.pageId))
        .map((r) => ({ ...r, status: computeStatus(r, now) })),
      page,
      hasMore,
    };
  }

  private normalizePeriod(dto: UpsertVerificationDto) {
    if (dto.periodAmount && dto.periodUnit) {
      return { periodAmount: dto.periodAmount, periodUnit: dto.periodUnit };
    }
    if (dto.periodAmount || dto.periodUnit) {
      throw new BadRequestException(
        'periodAmount and periodUnit must be set together',
      );
    }
    return { periodAmount: null, periodUnit: null };
  }

  private async validateVerifiers(ids: string[], page: Page) {
    const unique = [...new Set(ids)];
    if (unique.length === 0) {
      throw new BadRequestException('At least one verifier is required');
    }
    const users = await this.db
      .selectFrom('users')
      .select('id')
      .where('id', 'in', unique)
      .where('workspaceId', '=', page.workspaceId)
      .where('deletedAt', 'is', null)
      .where('deactivatedAt', 'is', null)
      .execute();
    if (users.length !== unique.length) {
      throw new BadRequestException('Some verifiers were not found');
    }
    const inSpace = await this.spaceMemberRepo.getUserIdsWithSpaceAccess(
      unique,
      page.spaceId,
    );
    const withAccess = new Set(
      await this.pagePermissionRepo.getUserIdsWithPageAccess(
        page.id,
        unique.filter((id) => inSpace.has(id)),
      ),
    );
    const missing = unique.filter((id) => !withAccess.has(id));
    if (missing.length) {
      throw new BadRequestException('Verifiers must have access to the page');
    }
    return unique;
  }

  private findByPageId(pageId: string) {
    return this.db
      .selectFrom('pageVerifications')
      .selectAll()
      .where('pageId', '=', pageId)
      .executeTakeFirst();
  }

  private async getVerificationOrThrow(pageId: string) {
    const v = await this.findByPageId(pageId);
    if (!v) throw new NotFoundException('Page verification not found');
    return v;
  }

  private getVerifiers(verificationId: string) {
    return this.db
      .selectFrom('pageVerifiers as pvr')
      .innerJoin('users as u', 'u.id', 'pvr.userId')
      .select(['u.id', 'u.name', 'u.email', 'u.avatarUrl'])
      .where('pvr.pageVerificationId', '=', verificationId)
      .orderBy('pvr.isPrimary', 'desc')
      .orderBy('pvr.createdAt', 'asc')
      .execute();
  }

  private getUserSummary(userId: string) {
    return this.db
      .selectFrom('users')
      .select(['id', 'name', 'avatarUrl'])
      .where('id', '=', userId)
      .executeTakeFirst();
  }

  private async getPage(pageId: string, workspace: Workspace): Promise<Page> {
    const page = await this.pageRepo.findById(pageId);
    if (!page || page.deletedAt || page.workspaceId !== workspace.id) {
      throw new NotFoundException('Page not found');
    }
    return page;
  }

  private async getAccess(page: Page, user: User) {
    let isSpaceAdmin = false;
    try {
      const ability = await this.spaceAbility.createForUser(user, page.spaceId);
      isSpaceAdmin = ability.can(
        SpaceCaslAction.Manage,
        SpaceCaslSubject.Settings,
      );
    } catch {
      isSpaceAdmin = false;
    }

    let canView = true;
    let canEdit = false;
    try {
      const result =
        await this.pageAccessService.validateCanViewWithPermissions(page, user);
      canEdit = result.canEdit;
    } catch {
      canView = false;
    }
    return { canView, canEdit, isSpaceAdmin };
  }

  private async assertCanManage(page: Page, user: User) {
    const { canView, canEdit, isSpaceAdmin } = await this.getAccess(page, user);
    if (!canView) throw new NotFoundException('Page not found');
    if (!canEdit && !isSpaceAdmin) {
      throw new ForbiddenException(
        'You cannot manage verification of this page',
      );
    }
  }

  private audit(event: string, page: Page, metadata?: Record<string, unknown>) {
    this.auditService.log({
      event: event as any,
      resourceType: AuditResource.PAGE,
      resourceId: page.id,
      spaceId: page.spaceId,
      metadata: { title: page.title, ...metadata },
    });
  }
}
