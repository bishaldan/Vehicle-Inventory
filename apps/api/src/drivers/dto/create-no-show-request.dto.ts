import { IsArray, IsOptional, IsString, MaxLength, MinLength } from "class-validator";

export class CreateNoShowRequestDto {
  @IsString()
  @MinLength(3)
  @MaxLength(1_000)
  notes!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  evidence?: string[];
}
