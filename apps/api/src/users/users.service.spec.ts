import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { PasswordHasher } from "../auth/password-hasher.service";
import { UserRole, UserStatus } from "../generated/prisma/enums";
import { PrismaService } from "../prisma/prisma.service";
import { UsersService } from "./users.service";

jest.mock("../prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

describe("UsersService", () => {
  const admin = {
    id: "9ca156d9-66bf-43cf-a6c4-ef3b06b84384",
    email: "admin@ujwal.local",
    role: UserRole.ADMIN,
    status: UserStatus.ACTIVE,
    emailVerifiedAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const prisma = {
    user: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    authSession: {
      updateMany: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
    $transaction: jest.fn(),
  };
  const hasher = {
    hash: jest.fn(),
  };
  let service: UsersService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: PrismaService, useValue: prisma },
        { provide: PasswordHasher, useValue: hasher },
      ],
    }).compile();

    service = moduleRef.get(UsersService);
  });

  it("rejects an existing email when creating an internal user", async () => {
    prisma.user.findUnique.mockResolvedValue(admin);

    await expect(
      service.create(admin.id, {
        email: admin.email,
        password: "SecurePassword123",
        role: UserRole.STAFF,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("prevents an administrator from suspending themselves", async () => {
    prisma.user.findFirst.mockResolvedValue(admin);

    await expect(
      service.update(admin.id, admin.id, {
        status: UserStatus.SUSPENDED,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("prevents removal of the final active administrator", async () => {
    const otherId = "0fe9db61-e9ee-474c-9327-ff3a2e82d193";
    prisma.user.findFirst.mockResolvedValue({ ...admin, id: otherId });
    prisma.user.count.mockResolvedValue(0);

    await expect(
      service.update(admin.id, otherId, {
        role: UserRole.STAFF,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("rejects a missing internal user", async () => {
    prisma.user.findFirst.mockResolvedValue(null);

    await expect(service.findOne(admin.id)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it("resets a password and revokes active sessions", async () => {
    prisma.user.findFirst.mockResolvedValue(admin);
    hasher.hash.mockResolvedValue("scrypt$hash");
    prisma.user.update.mockReturnValue({ operation: "user" });
    prisma.authSession.updateMany.mockReturnValue({ operation: "sessions" });
    prisma.auditLog.create.mockReturnValue({ operation: "audit" });
    prisma.$transaction.mockResolvedValue([]);

    await expect(
      service.resetPassword(admin.id, admin.id, {
        password: "NewSecurePassword123",
      }),
    ).resolves.toEqual({
      passwordReset: true,
      sessionsRevoked: true,
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });
});
