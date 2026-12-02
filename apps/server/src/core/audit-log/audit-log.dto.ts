import {
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class AuditLogListDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  event?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  resourceType?: string;

  @IsOptional()
  @IsUUID()
  actorId?: string;

  @IsOptional()
  @IsUUID()
  spaceId?: string;

  @IsOptional()
  @IsUUID()
  resourceId?: string;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;

  /** id of the last item from the previous page */
  @IsOptional()
  @IsUUID()
  cursor?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}

export class RetentionSettingsDto {
  /** days to keep audit entries; null = default */
  @IsOptional()
  @IsInt()
  @Min(7)
  @Max(3650)
  auditRetentionDays?: number | null;

  /** days deleted pages stay in trash; null = default */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3650)
  trashRetentionDays?: number | null;
}
