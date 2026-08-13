import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { AuthModule } from "./auth/auth.module";
import { validateEnvironment } from "./config/environment";
import { HealthModule } from "./health/health.module";
import { PrismaModule } from "./prisma/prisma.module";
import { VehicleCategoriesModule } from "./vehicle-categories/vehicle-categories.module";
import { VehiclesModule } from "./vehicles/vehicles.module";
import { UsersModule } from "./users/users.module";
import { PricingModule } from "./pricing/pricing.module";
import { DeliveryZonesModule } from "./delivery-zones/delivery-zones.module";
import { InsurancePackagesModule } from "./insurance-packages/insurance-packages.module";
import { StorageModule } from "./storage/storage.module";
import { CustomersModule } from "./customers/customers.module";
import { AvailabilityModule } from "./availability/availability.module";
import { PaymentsModule } from "./payments/payments.module";
import { BookingsModule } from "./bookings/bookings.module";
import { CancellationsModule } from "./cancellations/cancellations.module";
import { RentalOperationsModule } from "./rental-operations/rental-operations.module";
import { DriversModule } from "./drivers/drivers.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { ReportsModule } from "./reports/reports.module";

@Module({
  imports: [
    ConfigModule.forRoot({
      envFilePath: [".env", "../../.env"],
      isGlobal: true,
      validate: validateEnvironment,
    }),
    PrismaModule,
    StorageModule,
    AuthModule,
    HealthModule,
    VehicleCategoriesModule,
    VehiclesModule,
    UsersModule,
    PricingModule,
    DeliveryZonesModule,
    InsurancePackagesModule,
    CustomersModule,
    AvailabilityModule,
    PaymentsModule,
    BookingsModule,
    CancellationsModule,
    RentalOperationsModule,
    DriversModule,
    NotificationsModule,
    ReportsModule,
  ],
})
export class AppModule {}
