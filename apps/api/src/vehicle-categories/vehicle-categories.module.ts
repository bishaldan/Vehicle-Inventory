import { Module } from "@nestjs/common";
import { AdminVehicleCategoriesController } from "./admin-vehicle-categories.controller";
import { VehicleCategoriesController } from "./vehicle-categories.controller";
import { VehicleCategoriesService } from "./vehicle-categories.service";

@Module({
  controllers: [
    VehicleCategoriesController,
    AdminVehicleCategoriesController,
  ],
  providers: [VehicleCategoriesService],
})
export class VehicleCategoriesModule {}
