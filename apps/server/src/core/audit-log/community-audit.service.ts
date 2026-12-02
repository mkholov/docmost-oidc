import { Injectable, Logger } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { ClsService } from 'nestjs-cls';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { ActorType, AuditLogPayload } from '../../common/events/audit-events';
import {
  AuditContext,
  AUDIT_CONTEXT_KEY,
} from '../../common/middlewares/audit-context.middleware';
import {
  AuditLogContext,
  IAuditService,
} from '../../integrations/audit/audit.service';

type Row = {
  workspaceId: string;
  actorId: string | null;
  actorType: string;
  event: string;
  resourceType: string;
  resourceId: string | null;
  spaceId: string | null;
  changes: string | null;
  metadata: string | null;
  ipAddress: string | null;
  userAgent: string | null;
};

// events done by a not-yet-authenticated user on their own account
const SELF_ACTOR_EVENTS = new Set([
  'user.login',
  'user.password_reset',
  'user.password_reset_requested',
]);

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Community audit log: stores audit events in the `audit` table.
 *
 * Request data (workspace, actor, IP, user agent) comes from the CLS audit
 * context filled by AuditContextMiddleware and AuditActorInterceptor.
 * Writes are fire-and-forget so auditing never breaks the request.
 */
@Injectable()
export class CommunityAuditService implements IAuditService {
  private readonly logger = new Logger('AuditLog');

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly cls: ClsService,
  ) {}

  log(payload: AuditLogPayload): void {
    const ctx = this.getContext();
    if (!ctx?.workspaceId) return;
    this.write([this.toRow(payload, ctx as AuditLogContext)]);
  }

  logWithContext(payload: AuditLogPayload, context: AuditLogContext): void {
    if (!context?.workspaceId) return;
    this.write([this.toRow(payload, context)]);
  }

  logBatchWithContext(
    payloads: AuditLogPayload[],
    context: AuditLogContext,
  ): void {
    if (!context?.workspaceId || payloads.length === 0) return;
    this.write(payloads.map((p) => this.toRow(p, context)));
  }

  setActorId(actorId: string): void {
    const ctx = this.getContext();
    if (ctx) {
      ctx.actorId = actorId;
      this.cls.set(AUDIT_CONTEXT_KEY, ctx);
    }
  }

  setActorType(actorType: ActorType): void {
    const ctx = this.getContext();
    if (ctx) {
      ctx.actorType = actorType;
      this.cls.set(AUDIT_CONTEXT_KEY, ctx);
    }
  }

  async updateRetention(workspaceId: string, retentionDays: number) {
    await this.db
      .updateTable('workspaces')
      .set({ auditRetentionDays: retentionDays })
      .where('id', '=', workspaceId)
      .execute();
  }

  private getContext(): AuditContext | undefined {
    try {
      if (!this.cls.isActive()) return undefined;
      return this.cls.get<AuditContext>(AUDIT_CONTEXT_KEY);
    } catch {
      return undefined;
    }
  }

  private toRow(
    payload: AuditLogPayload,
    ctx: Partial<AuditLogContext> & { workspaceId: string },
  ): Row {
    let actorId = ctx.actorId && UUID_RE.test(ctx.actorId) ? ctx.actorId : null;
    if (
      !actorId &&
      payload.resourceType === 'user' &&
      SELF_ACTOR_EVENTS.has(payload.event) &&
      payload.resourceId &&
      UUID_RE.test(payload.resourceId)
    ) {
      actorId = payload.resourceId;
    }
    return {
      workspaceId: ctx.workspaceId,
      actorId,
      actorType: ctx.actorType ?? (ctx.actorId ? 'user' : 'system'),
      event: payload.event,
      resourceType: payload.resourceType,
      resourceId:
        payload.resourceId && UUID_RE.test(payload.resourceId)
          ? payload.resourceId
          : null,
      spaceId:
        payload.spaceId && UUID_RE.test(payload.spaceId)
          ? payload.spaceId
          : null,
      changes: payload.changes ? JSON.stringify(payload.changes) : null,
      metadata: payload.metadata ? JSON.stringify(payload.metadata) : null,
      ipAddress: normalizeIp(ctx.ipAddress),
      userAgent: ctx.userAgent ? ctx.userAgent.slice(0, 512) : null,
    };
  }

  private write(rows: Row[]) {
    this.db
      .insertInto('audit')
      .values(rows as any)
      .execute()
      .catch((err) =>
        this.logger.error({ err }, 'Failed to write audit log entry'),
      );
  }
}

/** strip IPv4-mapped IPv6 prefix and reject anything that is not an IP */
function normalizeIp(ip?: string | null): string | null {
  if (!ip) return null;
  const v = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  return /^[0-9a-f:.]+$/i.test(v) ? v : null;
}
