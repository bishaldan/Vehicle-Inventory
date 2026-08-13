import { IsBoolean, IsOptional, IsString, MaxLength } from "class-validator";

export class ReviewDepositDeductionDto {
  @IsBoolean()
  approved!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(1_000)
  reviewNotes?: string;
}
