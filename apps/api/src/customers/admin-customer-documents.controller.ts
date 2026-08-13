import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
} from "@nestjs/common";
import { CurrentAuthContext } from "../auth/current-auth.decorator";
import type { CurrentAuth } from "../auth/current-auth.decorator";
import { Roles } from "../auth/roles.decorator";
import { UserRole } from "../generated/prisma/enums";
import { CustomersService } from "./customers.service";
import { ListCustomerDocumentsQueryDto } from "./dto/list-customer-documents-query.dto";
import { ReviewCustomerDocumentDto } from "./dto/review-customer-document.dto";

@Controller("admin/customer-documents")
@Roles(UserRole.ADMIN, UserRole.STAFF)
export class AdminCustomerDocumentsController {
  constructor(private readonly customersService: CustomersService) {}

  @Get()
  findDocuments(@Query() query: ListCustomerDocumentsQueryDto) {
    return this.customersService.findDocumentsForReview(query);
  }

  @Get(":id/download-url")
  createDownloadUrl(@Param("id", ParseUUIDPipe) id: string) {
    return this.customersService.createReviewDownloadUrl(id);
  }

  @Patch(":id/review")
  review(
    @CurrentAuthContext() auth: CurrentAuth,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() input: ReviewCustomerDocumentDto,
  ) {
    return this.customersService.reviewDocument(auth.userId, id, input);
  }
}
