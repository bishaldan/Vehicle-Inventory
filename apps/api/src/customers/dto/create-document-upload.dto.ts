import {
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import { CustomerDocumentType } from "../../generated/prisma/enums";

const DOCUMENT_MIME_TYPES = ["application/pdf", "image/jpeg", "image/png"];

export class CreateDocumentUploadDto {
  @IsEnum(CustomerDocumentType)
  documentType!: CustomerDocumentType;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  identifier?: string;

  @IsOptional()
  @IsDateString({ strict: true })
  issueDate?: string;

  @IsOptional()
  @IsDateString({ strict: true })
  expiryDate?: string;

  @IsString()
  @MaxLength(255)
  originalName!: string;

  @IsIn(DOCUMENT_MIME_TYPES)
  mimeType!: string;

  @IsInt()
  @Min(1)
  @Max(10 * 1024 * 1024)
  sizeBytes!: number;
}
