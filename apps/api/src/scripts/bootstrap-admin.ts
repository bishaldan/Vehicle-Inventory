import { PrismaPg } from "@prisma/adapter-pg";
import { config } from "dotenv";
import { Pool } from "pg";
import { PasswordHasher } from "../auth/password-hasher.service";
import { PrismaClient } from "../generated/prisma/client";
import { UserRole, UserStatus } from "../generated/prisma/enums";

config({ path: "../../.env" });

async function bootstrapAdmin() {
  const databaseUrl = required("DATABASE_URL");
  const email = required("BOOTSTRAP_ADMIN_EMAIL").trim().toLowerCase();
  const password = required("BOOTSTRAP_ADMIN_PASSWORD");

  if (password.length < 10) {
    throw new Error("BOOTSTRAP_ADMIN_PASSWORD must contain at least 10 characters");
  }

  const pool = new Pool({ connectionString: databaseUrl });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

  try {
    const passwordHash = await new PasswordHasher().hash(password);
    const existing = await prisma.user.findUnique({ where: { email } });
    const now = new Date();

    if (existing) {
      await prisma.$transaction([
        prisma.user.update({
          where: { id: existing.id },
          data: {
            passwordHash,
            role: UserRole.ADMIN,
            status: UserStatus.ACTIVE,
            emailVerifiedAt: existing.emailVerifiedAt ?? now,
          },
        }),
        prisma.authSession.updateMany({
          where: {
            userId: existing.id,
            revokedAt: null,
          },
          data: { revokedAt: now },
        }),
        prisma.auditLog.create({
          data: {
            actorId: existing.id,
            action: "ADMIN_BOOTSTRAP_UPDATED",
            entityType: "User",
            entityId: existing.id,
          },
        }),
      ]);
      process.stdout.write(`Administrator updated: ${email}\n`);
      return;
    }

    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        role: UserRole.ADMIN,
        status: UserStatus.ACTIVE,
        emailVerifiedAt: now,
        auditLogs: {
          create: {
            action: "ADMIN_BOOTSTRAP_CREATED",
            entityType: "User",
          },
        },
      },
    });

    await prisma.auditLog.updateMany({
      where: {
        actorId: user.id,
        action: "ADMIN_BOOTSTRAP_CREATED",
        entityId: null,
      },
      data: { entityId: user.id },
    });
    process.stdout.write(`Administrator created: ${email}\n`);
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

function required(key: string): string {
  const value = process.env[key];

  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }

  return value;
}

bootstrapAdmin().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`Administrator bootstrap failed: ${message}\n`);
  process.exitCode = 1;
});
