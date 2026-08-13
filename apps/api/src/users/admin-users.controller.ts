import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { CurrentAuthContext } from "../auth/current-auth.decorator";
import type { CurrentAuth } from "../auth/current-auth.decorator";
import { Roles } from "../auth/roles.decorator";
import { UserRole } from "../generated/prisma/enums";
import { CreateInternalUserDto } from "./dto/create-internal-user.dto";
import { ListInternalUsersQueryDto } from "./dto/list-internal-users-query.dto";
import { ResetUserPasswordDto } from "./dto/reset-user-password.dto";
import { UpdateInternalUserDto } from "./dto/update-internal-user.dto";
import { UsersService } from "./users.service";

@Controller("admin/users")
@Roles(UserRole.ADMIN)
export class AdminUsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  findAll(@Query() query: ListInternalUsersQueryDto) {
    return this.usersService.findAll(query);
  }

  @Get(":id")
  findOne(@Param("id", ParseUUIDPipe) id: string) {
    return this.usersService.findOne(id);
  }

  @Post()
  create(
    @CurrentAuthContext() auth: CurrentAuth,
    @Body() input: CreateInternalUserDto,
  ) {
    return this.usersService.create(auth.userId, input);
  }

  @Patch(":id")
  update(
    @CurrentAuthContext() auth: CurrentAuth,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() input: UpdateInternalUserDto,
  ) {
    return this.usersService.update(auth.userId, id, input);
  }

  @Post(":id/reset-password")
  resetPassword(
    @CurrentAuthContext() auth: CurrentAuth,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() input: ResetUserPasswordDto,
  ) {
    return this.usersService.resetPassword(auth.userId, id, input);
  }
}
