import { Inject, Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { AuditEvent, AuditResource } from '../../common/events/audit-events';
import {
  AUDIT_SERVICE,
  IAuditService,
} from '../../integrations/audit/audit.service';
import { AuditLogListDto, RetentionSettingsDto } from './audit-log.dto';

/** escape LIKE wildcards (Postgres default escape character is \) */
const escapeLike = (v: string) => v.replace(/[\\%_]/g, (c) => '\\' + c);

export const DEFAULT_AUDIT_RETENTION_DAYS = 365;
export const DEFAULT_TRASH_RETENTION_DAYS = 30;

@Injectable()
export class AuditLogService {
  private readonly logger = new Logger(AuditLogService.name);

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    @Inject(AUDIT_SERVICE) private readonly auditService: IAuditService,
  ) {}

  async list(dto: AuditLogListDto, workspace: Workspace) {
    const limit = dto.limit ?? 50;
    let q = this.db
      .selectFrom('audit as a')
      .leftJoin('users as u', 'u.id', 'a.actorId')
      .leftJoin('spaces as s', 's.id', 'a.spaceId')
      .select([
        'a.id',
        'a.event',
        'a.resourceType',
        'a.resourceId',
        'a.spaceId',
        'a.actorId',
        'a.actorType',
        'a.changes',
        'a.metadata',
        'a.ipAddress',
        'a.userAgent',
        'a.createdAt',
        'u.name as actorName',
        'u.email as actorEmail',
        'u.avatarUrl as actorAvatarUrl',
        's.name as spaceName',
      ])
      .where('a.workspaceId', '=', workspace.id);

    if (dto.event) {
      // "page." matches the whole group
      q = dto.event.endsWith('.')
        ? q.where('a.event', 'like', `${escapeLike(dto.event)}%`)
        : q.where('a.event', '=', dto.event);
    }
    if (dto.resourceType) q = q.where('a.resourceType', '=', dto.resourceType);
    if (dto.actorId) q = q.where('a.actorId', '=', dto.actorId);
    if (dto.spaceId) q = q.where('a.spaceId', '=', dto.spaceId);
    if (dto.resourceId) q = q.where('a.resourceId', '=', dto.resourceId);
    if (dto.from) q = q.where('a.createdAt', '>=', new Date(dto.from));
    if (dto.to) q = q.where('a.createdAt', '<=', new Date(dto.to));
    // ids are UUIDv7, so id order is time order
    if (dto.cursor) q = q.where('a.id', '<', dto.cursor);

    const rows = await q
      .orderBy('a.id', 'desc')
      .limit(limit + 1)
      .execute();
    const items = rows.slice(0, limit);
    return {
      items,
      nextCursor: rows.length > limit ? items[items.length - 1].id : null,
    };
  }

  async eventTypes(workspace: Workspace) {
    const rows = await this.db
      .selectFrom('audit')
      .select('event')
      .distinct()
      .where('workspaceId', '=', workspace.id)
      .orderBy('event')
      .execute();
    return rows.map((r) => r.event);
  }

  async getSettings(workspace: Workspace) {
    const ws = await this.db
      .selectFrom('workspaces')
      .select(['auditRetentionDays', 'trashRetentionDays'])
      .where('id', '=', workspace.id)
      .executeTakeFirst();
    return {
      auditRetentionDays: ws?.auditRetentionDays ?? null,
      trashRetentionDays: ws?.trashRetentionDays ?? null,
      defaultAuditRetentionDays: DEFAULT_AUDIT_RETENTION_DAYS,
      defaultTrashRetentionDays: DEFAULT_TRASH_RETENTION_DAYS,
    };
  }

  async updateSettings(
    dto: RetentionSettingsDto,
    user: User,
    workspace: Workspace,
  ) {
    const before = await this.getSettings(workspace);
    const set: Record<string, number | null> = {};
    if (dto.auditRetentionDays !== undefined) {
      set.auditRetentionDays = dto.auditRetentionDays;
    }
    if (dto.trashRetentionDays !== undefined) {
      set.trashRetentionDays = dto.trashRetentionDays;
    }
    if (Object.keys(set).length) {
      await this.db
        .updateTable('workspaces')
        .set(set as any)
        .where('id', '=', workspace.id)
        .execute();
      this.auditService.log({
        event: AuditEvent.WORKSPACE_UPDATED,
        resourceType: AuditResource.WORKSPACE,
        resourceId: workspace.id,
        changes: {
          before: Object.fromEntries(
            Object.keys(set).map((k) => [k, (before as any)[k]]),
          ),
          after: set,
        },
      });
    }
    return this.getSettings(workspace);
  }

  /** daily purge of audit entries older than each workspace's retention */
  @Interval('community-audit-retention', 24 * 60 * 60 * 1000)
  async purgeExpired() {
    try {
      const result = await sql`
        DELETE FROM audit a
        USING workspaces w
        WHERE a.workspace_id = w.id
          AND a.created_at < now() - make_interval(days => coalesce(w.audit_retention_days, ${DEFAULT_AUDIT_RETENTION_DAYS})::int)
      `.execute(this.db);
      const n = Number(result.numAffectedRows ?? 0);
      if (n) this.logger.log(`Purged ${n} expired audit entries`);
    } catch (err) {
      this.logger.error({ err }, 'Audit retention purge failed');
    }
  }
}
