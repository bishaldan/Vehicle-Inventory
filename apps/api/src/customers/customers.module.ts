import { Module } from "@nestjs/common";
import { AdminCustomerDocumentsController } from "./admin-customer-documents.controller";
import { CustomersController } from "./customers.controller";
import { CustomersService } from "./customers.service";

@Module({
  controllers: [CustomersController, AdminCustomerDocumentsController],
  providers: [CustomersService],
  exports: [CustomersService],
})
export class CustomersModule {}
