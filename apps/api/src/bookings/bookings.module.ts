import { Module } from "@nestjs/common";
import { CustomersModule } from "../customers/customers.module";
import { PaymentsModule } from "../payments/payments.module";
import { AdminBookingsController } from "./admin-bookings.controller";
import { BookingsController } from "./bookings.controller";
import { BookingsService } from "./bookings.service";

@Module({
  imports: [CustomersModule, PaymentsModule],
  controllers: [BookingsController, AdminBookingsController],
  providers: [BookingsService],
  exports: [BookingsService],
})
export class BookingsModule {}
