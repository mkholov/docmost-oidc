import { Global, Module } from '@nestjs/common';
import { AUDIT_SERVICE } from '../../integrations/audit/audit.service';
import { CommunityAuditService } from './community-audit.service';
import { AuditLogController } from './audit-log.controller';
import { AuditLogService } from './audit-log.service';

/**
 * Community audit log. Replaces the no-op audit service when the EE
 * module is not bundled (see app.module.ts).
 */
@Global()
@Module({
  controllers: [AuditLogController],
  providers: [
    CommunityAuditService,
    { provide: AUDIT_SERVICE, useExisting: CommunityAuditService },
    AuditLogService,
  ],
  exports: [AUDIT_SERVICE],
})
export class CommunityAuditModule {}
