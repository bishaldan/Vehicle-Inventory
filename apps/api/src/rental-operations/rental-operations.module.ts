import { Module } from "@nestjs/common";
import { PaymentsModule } from "../payments/payments.module";
import { AdminRentalOperationsController } from "./admin-rental-operations.controller";
import { CustomerRentalOperationsController } from "./customer-rental-operations.controller";
import { RentalOperationsService } from "./rental-operations.service";

@Module({
  imports: [PaymentsModule],
  controllers: [
    AdminRentalOperationsController,
    CustomerRentalOperationsController,
  ],
  providers: [RentalOperationsService],
  exports: [RentalOperationsService],
})
export class RentalOperationsModule {}
