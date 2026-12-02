import {
  Body,
  Controller,
  ForbiddenException,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { UserRole } from '../../common/helpers/types/permission';
import { AuditLogService } from './audit-log.service';
import { AuditLogListDto, RetentionSettingsDto } from './audit-log.dto';

/** audit log and retention settings; workspace owners only */
@UseGuards(JwtAuthGuard)
@Controller('audit-log')
export class AuditLogController {
  constructor(private readonly service: AuditLogService) {}

  @HttpCode(HttpStatus.OK)
  @Post()
  list(
    @Body() dto: AuditLogListDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    this.assertOwner(user);
    return this.service.list(dto, workspace);
  }

  @HttpCode(HttpStatus.OK)
  @Post('events')
  events(@AuthUser() user: User, @AuthWorkspace() workspace: Workspace) {
    this.assertOwner(user);
    return this.service.eventTypes(workspace);
  }

  @HttpCode(HttpStatus.OK)
  @Post('settings')
  settings(@AuthUser() user: User, @AuthWorkspace() workspace: Workspace) {
    this.assertOwner(user);
    return this.service.getSettings(workspace);
  }

  @HttpCode(HttpStatus.OK)
  @Post('settings/update')
  updateSettings(
    @Body() dto: RetentionSettingsDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    this.assertOwner(user);
    return this.service.updateSettings(dto, user, workspace);
  }

  private assertOwner(user: User) {
    if (user.role !== UserRole.OWNER) {
      throw new ForbiddenException('Only workspace owners can do this');
    }
  }
}
