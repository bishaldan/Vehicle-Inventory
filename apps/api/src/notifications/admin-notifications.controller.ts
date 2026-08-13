import { Controller, Post } from "@nestjs/common";
import { Roles } from "../auth/roles.decorator";
import { UserRole } from "../generated/prisma/enums";
import { NotificationsService } from "./notifications.service";

@Controller("admin/notifications")
@Roles(UserRole.ADMIN, UserRole.STAFF)
export class AdminNotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Post("process")
  process() {
    return this.notifications.processPending();
  }
}
