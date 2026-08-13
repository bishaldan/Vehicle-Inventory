import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import {
  createHash,
  randomBytes,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { UserRole, UserStatus } from "../generated/prisma/enums";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { LoginDto } from "./dto/login.dto";
import { RegisterDto } from "./dto/register.dto";
import { VerifyLoginChallengeDto } from "./dto/verify-login-challenge.dto";
import { PasswordHasher } from "./password-hasher.service";

type RequestMetadata = {
  ipAddress?: string;
  userAgent?: string;
};

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordHasher: PasswordHasher,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly notifications: NotificationsService,
  ) {}

  async register(input: RegisterDto) {
    const email = normalizeEmail(input.email);
    const existing = await this.prisma.user.findUnique({ where: { email } });

    if (existing) {
      throw new ConflictException("An account with this email already exists");
    }

    const passwordHash = await this.passwordHasher.hash(input.password);
    const verificationToken = randomBytes(32).toString("base64url");
    const tokenHash = hashToken(verificationToken);
    const expiresAt = addMinutes(
      new Date(),
      this.config.get<number>("EMAIL_VERIFICATION_TTL_MINUTES", 60),
    );

    const user = await this.prisma.user.create({
      data: {
        email,
        passwordHash,
        verificationTokens: {
          create: {
            tokenHash,
            expiresAt,
          },
        },
      },
      select: {
        id: true,
        email: true,
        status: true,
      },
    });

    return {
      user,
      verificationRequired: true,
      ...(this.config.get("NODE_ENV") !== "production"
        ? { developmentVerificationToken: verificationToken }
        : {}),
    };
  }

  async verifyEmail(token: string) {
    const verification = await this.prisma.emailVerificationToken.findUnique({
      where: { tokenHash: hashToken(token) },
    });

    if (
      !verification ||
      verification.usedAt ||
      verification.expiresAt <= new Date()
    ) {
      throw new UnauthorizedException(
        "Email verification token is invalid or expired",
      );
    }

    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.emailVerificationToken.update({
        where: { id: verification.id },
        data: { usedAt: now },
      }),
      this.prisma.user.update({
        where: { id: verification.userId },
        data: {
          emailVerifiedAt: now,
          status: UserStatus.ACTIVE,
        },
      }),
    ]);

    return { verified: true };
  }

  async login(input: LoginDto, metadata: RequestMetadata) {
    const user = await this.prisma.user.findUnique({
      where: { email: normalizeEmail(input.email) },
    });
    const passwordMatches =
      user &&
      (await this.passwordHasher.verify(input.password, user.passwordHash));

    if (!user || !passwordMatches) {
      throw new UnauthorizedException("Invalid email or password");
    }

    if (user.status === UserStatus.SUSPENDED) {
      throw new ForbiddenException("User account is suspended");
    }

    if (
      user.status !== UserStatus.ACTIVE ||
      user.emailVerifiedAt === null
    ) {
      throw new ForbiddenException("Email verification is required");
    }

    if (user.role === UserRole.ADMIN) {
      return this.createLoginChallenge(user.id, user.email, metadata);
    }

    return this.createSession(user.id, metadata);
  }

  async verifyLoginChallenge(
    input: VerifyLoginChallengeDto,
    metadata: RequestMetadata,
  ) {
    const challenge = await this.prisma.authLoginChallenge.findUnique({
      where: { challengeHash: hashToken(input.challengeToken) },
      include: { user: true },
    });

    if (
      !challenge ||
      challenge.usedAt ||
      challenge.expiresAt <= new Date() ||
      challenge.attempts >= 5 ||
      challenge.user.role !== UserRole.ADMIN ||
      challenge.user.status !== UserStatus.ACTIVE
    ) {
      throw new UnauthorizedException("Login verification is invalid or expired");
    }

    if (!safeHashComparison(input.code, challenge.codeHash)) {
      await this.prisma.authLoginChallenge.update({
        where: { id: challenge.id },
        data: { attempts: { increment: 1 } },
      });
      throw new UnauthorizedException("Incorrect verification code");
    }

    await this.prisma.authLoginChallenge.update({
      where: { id: challenge.id },
      data: { usedAt: new Date() },
    });
    const session = await this.createSession(challenge.userId, metadata);
    await this.prisma.auditLog.create({
      data: {
        actorId: challenge.userId,
        action: "ADMIN_MFA_LOGIN_SUCCEEDED",
        entityType: "User",
        entityId: challenge.userId,
        ipAddress: metadata.ipAddress,
      },
    });
    return session;
  }

  async refresh(refreshToken: string) {
    const sessionId = refreshToken.split(".", 1)[0];

    if (!sessionId || !isUuid(sessionId)) {
      throw new UnauthorizedException("Invalid refresh token");
    }

    const session = await this.prisma.authSession.findUnique({
      where: { id: sessionId },
      include: { user: true },
    });

    if (
      !session ||
      session.revokedAt ||
      session.expiresAt <= new Date() ||
      session.user.status !== UserStatus.ACTIVE ||
      !safeHashComparison(refreshToken, session.refreshTokenHash)
    ) {
      throw new UnauthorizedException("Invalid or expired refresh token");
    }

    const rotatedRefreshToken = createRefreshToken(session.id);
    const expiresAt = addDays(
      new Date(),
      this.config.get<number>("REFRESH_TOKEN_TTL_DAYS", 30),
    );
    await this.prisma.authSession.update({
      where: { id: session.id },
      data: {
        refreshTokenHash: hashToken(rotatedRefreshToken),
        expiresAt,
      },
    });

    return {
      accessToken: await this.signAccessToken(session.userId, session.id),
      refreshToken: rotatedRefreshToken,
      expiresIn: this.config.get<number>("ACCESS_TOKEN_TTL_SECONDS", 900),
    };
  }

  async logout(userId: string, sessionId: string) {
    await this.prisma.authSession.updateMany({
      where: {
        id: sessionId,
        userId,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });

    return { loggedOut: true };
  }

  findProfile(userId: string) {
    return this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
        emailVerifiedAt: true,
        createdAt: true,
      },
    });
  }

  private async createSession(userId: string, metadata: RequestMetadata) {
    const sessionId = randomUUID();
    const refreshToken = createRefreshToken(sessionId);
    const expiresAt = addDays(
      new Date(),
      this.config.get<number>("REFRESH_TOKEN_TTL_DAYS", 30),
    );

    await this.prisma.authSession.create({
      data: {
        id: sessionId,
        userId,
        refreshTokenHash: hashToken(refreshToken),
        expiresAt,
        ipAddress: metadata.ipAddress,
        userAgent: metadata.userAgent?.slice(0, 500),
      },
    });

    return {
      accessToken: await this.signAccessToken(userId, sessionId),
      refreshToken,
      expiresIn: this.config.get<number>("ACCESS_TOKEN_TTL_SECONDS", 900),
    };
  }

  private async createLoginChallenge(
    userId: string,
    email: string,
    metadata: RequestMetadata,
  ) {
    const challengeToken = randomBytes(32).toString("base64url");
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const expiresAt = addMinutes(
      new Date(),
      this.config.get<number>("ADMIN_MFA_TTL_MINUTES", 10),
    );

    await this.prisma.$transaction([
      this.prisma.authLoginChallenge.updateMany({
        where: { userId, usedAt: null },
        data: { usedAt: new Date() },
      }),
      this.prisma.authLoginChallenge.create({
        data: {
          userId,
          challengeHash: hashToken(challengeToken),
          codeHash: hashToken(code),
          expiresAt,
          ipAddress: metadata.ipAddress,
          userAgent: metadata.userAgent?.slice(0, 500),
        },
      }),
      this.prisma.notificationOutbox.create({
        data: {
          userId,
          recipient: email,
          template: "ADMIN_LOGIN_CODE",
          subject: "Your Ujwal Rental administrator login code",
          textBody: `Your administrator login code is ${code}. It expires in 10 minutes. If you did not request this, change your password immediately.`,
        },
      }),
      this.prisma.auditLog.create({
        data: {
          actorId: userId,
          action: "ADMIN_MFA_CHALLENGE_CREATED",
          entityType: "User",
          entityId: userId,
          ipAddress: metadata.ipAddress,
        },
      }),
    ]);
    await this.notifications.processPending();

    return {
      mfaRequired: true,
      challengeToken,
      expiresIn: this.config.get<number>("ADMIN_MFA_TTL_MINUTES", 10) * 60,
      ...(this.config.get("NODE_ENV") !== "production"
        ? { developmentCode: code }
        : {}),
    };
  }

  private signAccessToken(userId: string, sessionId: string) {
    return this.jwt.signAsync(
      {
        sub: userId,
        sid: sessionId,
      },
      {
        expiresIn: this.config.get<number>("ACCESS_TOKEN_TTL_SECONDS", 900),
      },
    );
  }
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function safeHashComparison(token: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashToken(token), "hex");
  const expected = Buffer.from(expectedHash, "hex");

  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function createRefreshToken(sessionId: string): string {
  return `${sessionId}.${randomBytes(48).toString("base64url")}`;
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000);
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}
