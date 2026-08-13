import { Module } from "@nestjs/common";
import { PaymentsModule } from "../payments/payments.module";
import { AdminDriversController } from "./admin-drivers.controller";
import { DriverController } from "./driver.controller";
import { DriversService } from "./drivers.service";

@Module({
  imports: [PaymentsModule],
  controllers: [DriverController, AdminDriversController],
  providers: [DriversService],
})
export class DriversModule {}
