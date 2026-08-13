import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from "@nestjs/common";
import { UserRole } from "../generated/prisma/enums";
import { Roles } from "../auth/roles.decorator";
import { CreateVehicleCategoryDto } from "./dto/create-vehicle-category.dto";
import { UpdateVehicleCategoryDto } from "./dto/update-vehicle-category.dto";
import { VehicleCategoriesService } from "./vehicle-categories.service";

@Controller("admin/vehicle-categories")
@Roles(UserRole.ADMIN, UserRole.STAFF)
export class AdminVehicleCategoriesController {
  constructor(
    private readonly vehicleCategoriesService: VehicleCategoriesService,
  ) {}

  @Get()
  findAll() {
    return this.vehicleCategoriesService.findAll();
  }

  @Post()
  create(@Body() input: CreateVehicleCategoryDto) {
    return this.vehicleCategoriesService.create(input);
  }

  @Patch(":id")
  update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() input: UpdateVehicleCategoryDto,
  ) {
    return this.vehicleCategoriesService.update(id, input);
  }

  @Delete(":id")
  deactivate(@Param("id", ParseUUIDPipe) id: string) {
    return this.vehicleCategoriesService.deactivate(id);
  }
}
