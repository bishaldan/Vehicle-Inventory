import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from "@nestjs/common";
import { CurrentAuthContext } from "../auth/current-auth.decorator";
import type { CurrentAuth } from "../auth/current-auth.decorator";
import { Roles } from "../auth/roles.decorator";
import { UserRole } from "../generated/prisma/enums";
import { CreateDocumentUploadDto } from "./dto/create-document-upload.dto";
import { UpsertCustomerProfileDto } from "./dto/upsert-customer-profile.dto";
import { CustomersService } from "./customers.service";

@Controller("customers/me")
@Roles(UserRole.CUSTOMER)
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @Get("profile")
  findProfile(@CurrentAuthContext() auth: CurrentAuth) {
    return this.customersService.findProfile(auth.userId);
  }

  @Put("profile")
  upsertProfile(
    @CurrentAuthContext() auth: CurrentAuth,
    @Body() input: UpsertCustomerProfileDto,
  ) {
    return this.customersService.upsertProfile(auth.userId, input);
  }

  @Get("documents")
  findDocuments(@CurrentAuthContext() auth: CurrentAuth) {
    return this.customersService.findOwnDocuments(auth.userId);
  }

  @Post("documents/upload-intent")
  createDocumentUpload(
    @CurrentAuthContext() auth: CurrentAuth,
    @Body() input: CreateDocumentUploadDto,
  ) {
    return this.customersService.createDocumentUpload(auth.userId, input);
  }

  @Post("documents/:id/complete")
  completeDocumentUpload(
    @CurrentAuthContext() auth: CurrentAuth,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.customersService.completeDocumentUpload(auth.userId, id);
  }

  @Get("documents/:id/download-url")
  createDownloadUrl(
    @CurrentAuthContext() auth: CurrentAuth,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.customersService.createOwnDownloadUrl(auth.userId, id);
  }
}
