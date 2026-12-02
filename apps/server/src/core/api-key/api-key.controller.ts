import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { RequireSessionAuth } from '../../common/decorators/require-session-auth.decorator';
import { CommunityApiKeyService } from './api-key.service';
import {
  ApiKeyIdDto,
  ApiKeyListDto,
  ApiSettingsDto,
  CreateApiKeyDto,
  UpdateApiKeyDto,
} from './api-key.dto';

/** key management needs a real login session, not another API key */
@UseGuards(JwtAuthGuard)
@RequireSessionAuth()
@Controller('community-api-keys')
export class ApiKeyController {
  constructor(private readonly service: CommunityApiKeyService) {}

  @HttpCode(HttpStatus.OK)
  @Post()
  list(
    @Body() dto: ApiKeyListDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    return this.service.list(user, workspace, !!dto.all);
  }

  @HttpCode(HttpStatus.OK)
  @Post('create')
  create(
    @Body() dto: CreateApiKeyDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    return this.service.create(dto, user, workspace);
  }

  @HttpCode(HttpStatus.OK)
  @Post('update')
  async update(
    @Body() dto: UpdateApiKeyDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    await this.service.rename(dto.apiKeyId, dto.name, user, workspace);
  }

  @HttpCode(HttpStatus.OK)
  @Post('revoke')
  async revoke(
    @Body() dto: ApiKeyIdDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    await this.service.revoke(dto.apiKeyId, user, workspace);
  }

  @HttpCode(HttpStatus.OK)
  @Post('settings')
  settings(@AuthWorkspace() workspace: Workspace) {
    return this.service.getSettings(workspace);
  }

  @HttpCode(HttpStatus.OK)
  @Post('settings/update')
  updateSettings(
    @Body() dto: ApiSettingsDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    return this.service.updateSettings(dto.restrictToAdmins, user, workspace);
  }
}
