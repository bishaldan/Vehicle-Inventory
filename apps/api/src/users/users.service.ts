import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { PasswordHasher } from "../auth/password-hasher.service";
import { Prisma } from "../generated/prisma/client";
import { UserRole, UserStatus } from "../generated/prisma/enums";
import { PrismaService } from "../prisma/prisma.service";
import { CreateInternalUserDto } from "./dto/create-internal-user.dto";
import { ListInternalUsersQueryDto } from "./dto/list-internal-users-query.dto";
import { ResetUserPasswordDto } from "./dto/reset-user-password.dto";
import { UpdateInternalUserDto } from "./dto/update-internal-user.dto";

const INTERNAL_ROLES: UserRole[] = [
  UserRole.ADMIN,
  UserRole.STAFF,
  UserRole.DRIVER,
];
const PUBLIC_USER_SELECT = {
  id: true,
  email: true,
  role: true,
  status: true,
  emailVerifiedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  findAll(query: ListInternalUsersQueryDto) {
    const search = query.search?.trim();
    const roles =
      query.role && INTERNAL_ROLES.includes(query.role)
        ? [query.role]
        : INTERNAL_ROLES;

    return this.prisma.user.findMany({
      where: {
        role: { in: roles },
        status: query.status,
        ...(search
          ? {
              email: {
                contains: search,
                mode: "insensitive",
              },
            }
          : {}),
      },
      select: PUBLIC_USER_SELECT,
      orderBy: [{ createdAt: "desc" }],
    });
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findFirst({
      where: {
        id,
        role: { in: INTERNAL_ROLES },
      },
      select: PUBLIC_USER_SELECT,
    });

    if (!user) {
      throw new NotFoundException("Internal user not found");
    }

    return user;
  }

  async create(actorId: string, input: CreateInternalUserDto) {
    const email = input.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });

    if (existing) {
      throw new ConflictException("An account with this email already exists");
    }

    const id = randomUUID();
    const passwordHash = await this.passwordHasher.hash(input.password);
    const now = new Date();
    const [user] = await this.prisma.$transaction([
      this.prisma.user.create({
        data: {
          id,
          email,
          passwordHash,
          role: input.role,
          status: UserStatus.ACTIVE,
          emailVerifiedAt: now,
        },
        select: PUBLIC_USER_SELECT,
      }),
      this.prisma.auditLog.create({
        data: {
          actorId,
          action: "INTERNAL_USER_CREATED",
          entityType: "User",
          entityId: id,
          metadata: {
            email,
            role: input.role,
          },
        },
      }),
    ]);

    return user;
  }

  async update(
    actorId: string,
    id: string,
    input: UpdateInternalUserDto,
  ) {
    const current = await this.findOne(id);

    if (
      actorId === id &&
      ((input.role && input.role !== UserRole.ADMIN) ||
        (input.status && input.status !== UserStatus.ACTIVE))
    ) {
      throw new BadRequestException(
        "Administrators cannot remove their own access",
      );
    }

    const nextRole = input.role ?? current.role;
    const nextStatus = input.status ?? current.status;
    await this.assertActiveAdminRemains(current, nextRole, nextStatus);

    const [user] = await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id },
        data: input,
        select: PUBLIC_USER_SELECT,
      }),
      this.prisma.auditLog.create({
        data: {
          actorId,
          action: "INTERNAL_USER_UPDATED",
          entityType: "User",
          entityId: id,
          metadata: {
            previousRole: current.role,
            nextRole,
            previousStatus: current.status,
            nextStatus,
          },
        },
      }),
    ]);

    return user;
  }

  async resetPassword(
    actorId: string,
    id: string,
    input: ResetUserPasswordDto,
  ) {
    await this.findOne(id);
    const passwordHash = await this.passwordHasher.hash(input.password);
    const now = new Date();

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id },
        data: { passwordHash },
      }),
      this.prisma.authSession.updateMany({
        where: {
          userId: id,
          revokedAt: null,
        },
        data: { revokedAt: now },
      }),
      this.prisma.auditLog.create({
        data: {
          actorId,
          action: "INTERNAL_USER_PASSWORD_RESET",
          entityType: "User",
          entityId: id,
        },
      }),
    ]);

    return {
      passwordReset: true,
      sessionsRevoked: true,
    };
  }

  private async assertActiveAdminRemains(
    current: Awaited<ReturnType<UsersService["findOne"]>>,
    nextRole: UserRole,
    nextStatus: UserStatus,
  ) {
    const removesActiveAdmin =
      current.role === UserRole.ADMIN &&
      current.status === UserStatus.ACTIVE &&
      (nextRole !== UserRole.ADMIN || nextStatus !== UserStatus.ACTIVE);

    if (!removesActiveAdmin) {
      return;
    }

    const otherActiveAdmins = await this.prisma.user.count({
      where: {
        id: { not: current.id },
        role: UserRole.ADMIN,
        status: UserStatus.ACTIVE,
      },
    });

    if (otherActiveAdmins === 0) {
      throw new ConflictException(
        "At least one active administrator must remain",
      );
    }
  }
}
