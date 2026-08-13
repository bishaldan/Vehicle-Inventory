import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from "class-validator";

export class ReviewCancellationDto {
  @IsBoolean()
  approved!: boolean;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  approvedRefundAmount?: number;

  @IsOptional()
  @IsString()
  @MaxLength(1_000)
  reviewNotes?: string;
}
