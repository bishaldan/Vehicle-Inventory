import { Module } from "@nestjs/common";
import { AdminInsurancePackagesController } from "./admin-insurance-packages.controller";
import { InsurancePackagesController } from "./insurance-packages.controller";
import { InsurancePackagesService } from "./insurance-packages.service";

@Module({
  controllers: [
    InsurancePackagesController,
    AdminInsurancePackagesController,
  ],
  providers: [InsurancePackagesService],
})
export class InsurancePackagesModule {}
