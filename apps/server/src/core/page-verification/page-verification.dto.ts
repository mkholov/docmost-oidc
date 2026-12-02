import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

export const PERIOD_UNITS = ['day', 'week', 'month', 'year'] as const;
export type PeriodUnit = (typeof PERIOD_UNITS)[number];

export const VERIFICATION_STATUSES = [
  'verified',
  'expiring',
  'expired',
  'invalidated',
] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export class VerificationPageDto {
  @IsUUID()
  pageId: string;
}

export class UpsertVerificationDto extends VerificationPageDto {
  /** null/absent means the verification never expires */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  periodAmount?: number | null;

  @IsOptional()
  @IsIn(PERIOD_UNITS)
  periodUnit?: PeriodUnit | null;

  @IsArray()
  @ArrayMaxSize(20)
  @IsUUID('all', { each: true })
  verifierIds: string[];
}

export class VerificationListDto {
  @IsOptional()
  @IsUUID()
  spaceId?: string;

  @IsOptional()
  @IsIn(VERIFICATION_STATUSES)
  status?: VerificationStatus;

  @IsOptional()
  @IsString()
  query?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
