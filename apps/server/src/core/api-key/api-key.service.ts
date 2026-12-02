import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { UserRepo } from '@docmost/db/repos/user/user.repo';
import { WorkspaceRepo } from '@docmost/db/repos/workspace/workspace.repo';
import { TokenService } from '../auth/services/token.service';
import { JwtApiKeyPayload } from '../auth/dto/jwt-payload';
import { UserRole } from '../../common/helpers/types/permission';
import { isUserDisabled } from '../../common/helpers/utils';
import { AuditEvent, AuditResource } from '../../common/events/audit-events';
import {
  AUDIT_SERVICE,
  IAuditService,
} from '../../integrations/audit/audit.service';
import { CreateApiKeyDto } from './api-key.dto';

/** "never expires" keys still need a JWT expiry */
const NO_EXPIRY_SECONDS = 100 * 365 * 24 * 60 * 60;
/** write last_used_at at most this often */
const LAST_USED_RESOLUTION_MS = 5 * 60 * 1000;

/** stored as a jsonb array; unknown shapes fall back to read-only */
function parseScopes(value: unknown): string[] {
  let v = value;
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v);
    } catch {
      return ['read'];
    }
  }
  return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : ['read'];
}

const isAdmin = (user: { role?: string | null }) =>
  user.role === UserRole.OWNER || user.role === UserRole.ADMIN;

/**
 * Community API keys. A key is a long-lived JWT of type "api_key" that
 * points to a row in api_keys; deleting the row revokes the key. The JWT
 * strategy calls validateApiKey() for these tokens, and JwtAuthGuard
 * enforces read/write scopes.
 */
@Injectable()
export class CommunityApiKeyService {
  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly userRepo: UserRepo,
    private readonly workspaceRepo: WorkspaceRepo,
    private readonly tokenService: TokenService,
    @Inject(AUDIT_SERVICE) private readonly auditService: IAuditService,
  ) {}

  /** own keys, or all workspace keys for admins with all=true */
  async list(user: User, workspace: Workspace, all = false) {
    if (all && !isAdmin(user)) throw new ForbiddenException();
    let q = this.db
      .selectFrom('apiKeys as k')
      .innerJoin('users as u', 'u.id', 'k.creatorId')
      .select([
        'k.id',
        'k.name',
        'k.scopes',
        'k.expiresAt',
        'k.lastUsedAt',
        'k.createdAt',
        'k.creatorId',
        'u.name as creatorName',
        'u.email as creatorEmail',
        'u.avatarUrl as creatorAvatarUrl',
      ])
      .where('k.workspaceId', '=', workspace.id)
      .where('k.deletedAt', 'is', null);
    if (!all) q = q.where('k.creatorId', '=', user.id);
    return q.orderBy('k.createdAt', 'desc').execute();
  }

  async create(dto: CreateApiKeyDto, user: User, workspace: Workspace) {
    if (this.isRestricted(workspace) && !isAdmin(user)) {
      throw new ForbiddenException(
        'Only administrators can create API keys in this workspace',
      );
    }
    let expiresAt: Date | null = null;
    if (dto.expiresAt) {
      expiresAt = new Date(dto.expiresAt);
      if (expiresAt.getTime() <= Date.now()) {
        throw new BadRequestException('Expiry date must be in the future');
      }
    }
    const scopes = [
      ...new Set(dto.scopes?.length ? dto.scopes : ['read', 'write']),
    ];

    const apiKey = await this.db
      .insertInto('apiKeys')
      .values({
        name: dto.name.trim(),
        creatorId: user.id,
        workspaceId: workspace.id,
        expiresAt,
        scopes: scopes as any,
      })
      .returning(['id', 'name', 'scopes', 'expiresAt', 'createdAt'])
      .executeTakeFirstOrThrow();

    const expiresIn = expiresAt
      ? Math.max(60, Math.floor((expiresAt.getTime() - Date.now()) / 1000))
      : NO_EXPIRY_SECONDS;
    const token = await this.tokenService.generateApiToken({
      apiKeyId: apiKey.id,
      user,
      workspaceId: workspace.id,
      expiresIn,
    });

    this.auditService.log({
      event: AuditEvent.API_KEY_CREATED,
      resourceType: AuditResource.API_KEY,
      resourceId: apiKey.id,
      metadata: { name: apiKey.name, scopes, expiresAt },
    });
    return { ...apiKey, token };
  }

  async rename(
    apiKeyId: string,
    name: string,
    user: User,
    workspace: Workspace,
  ) {
    const key = await this.getManageable(apiKeyId, user, workspace);
    await this.db
      .updateTable('apiKeys')
      .set({ name: name.trim(), updatedAt: new Date() })
      .where('id', '=', key.id)
      .execute();
    this.auditService.log({
      event: AuditEvent.API_KEY_UPDATED,
      resourceType: AuditResource.API_KEY,
      resourceId: key.id,
      changes: { before: { name: key.name }, after: { name: name.trim() } },
    });
  }

  async revoke(apiKeyId: string, user: User, workspace: Workspace) {
    const key = await this.getManageable(apiKeyId, user, workspace);
    await this.db
      .updateTable('apiKeys')
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where('id', '=', key.id)
      .execute();
    this.auditService.log({
      event: AuditEvent.API_KEY_DELETED,
      resourceType: AuditResource.API_KEY,
      resourceId: key.id,
      metadata: { name: key.name, creatorId: key.creatorId },
    });
  }

  getSettings(workspace: Workspace) {
    return { restrictToAdmins: this.isRestricted(workspace) };
  }

  async updateSettings(
    restrictToAdmins: boolean,
    user: User,
    workspace: Workspace,
  ) {
    if (!isAdmin(user)) throw new ForbiddenException();
    const before = this.isRestricted(workspace);
    await this.workspaceRepo.updateApiSettings(
      workspace.id,
      'restrictToAdmins',
      restrictToAdmins,
    );
    if (before !== restrictToAdmins) {
      this.auditService.log({
        event: AuditEvent.WORKSPACE_UPDATED,
        resourceType: AuditResource.WORKSPACE,
        resourceId: workspace.id,
        changes: {
          before: { restrictApiToAdmins: before },
          after: { restrictApiToAdmins: restrictToAdmins },
        },
      });
    }
    return { restrictToAdmins };
  }

  /** called by JwtStrategy for tokens of type api_key */
  async validateApiKey(payload: JwtApiKeyPayload) {
    const key = await this.db
      .selectFrom('apiKeys')
      .selectAll()
      .where('id', '=', payload.apiKeyId)
      .executeTakeFirst();
    if (
      !key ||
      key.deletedAt ||
      key.workspaceId !== payload.workspaceId ||
      key.creatorId !== payload.sub ||
      (key.expiresAt && new Date(key.expiresAt).getTime() <= Date.now())
    ) {
      throw new UnauthorizedException('Invalid API key');
    }

    const workspace = await this.workspaceRepo.findById(payload.workspaceId);
    if (!workspace) throw new UnauthorizedException();
    const user = await this.userRepo.findById(
      payload.sub,
      payload.workspaceId,
      {
        includeTimezone: true,
      },
    );
    if (!user || isUserDisabled(user)) throw new UnauthorizedException();
    if (this.isRestricted(workspace) && !isAdmin(user)) {
      throw new UnauthorizedException(
        'API access is restricted to administrators',
      );
    }

    if (
      !key.lastUsedAt ||
      Date.now() - new Date(key.lastUsedAt).getTime() > LAST_USED_RESOLUTION_MS
    ) {
      this.db
        .updateTable('apiKeys')
        .set({ lastUsedAt: new Date() })
        .where('id', '=', key.id)
        .execute()
        .catch(() => undefined);
    }
    this.auditService.setActorType('api_key');

    const scopes = parseScopes(key.scopes);
    return {
      user,
      workspace,
      apiKey: { id: key.id, name: key.name, scopes },
    };
  }

  private isRestricted(workspace: Workspace) {
    return (workspace.settings as any)?.api?.restrictToAdmins === true;
  }

  private async getManageable(
    apiKeyId: string,
    user: User,
    workspace: Workspace,
  ) {
    const key = await this.db
      .selectFrom('apiKeys')
      .selectAll()
      .where('id', '=', apiKeyId)
      .where('workspaceId', '=', workspace.id)
      .where('deletedAt', 'is', null)
      .executeTakeFirst();
    if (!key) throw new NotFoundException('API key not found');
    if (key.creatorId !== user.id && !isAdmin(user)) {
      throw new ForbiddenException();
    }
    return key;
  }
}
