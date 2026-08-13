import {
  Body,
  Controller,
  Get,
  Ip,
  Post,
  Req,
} from "@nestjs/common";
import { CurrentAuthContext } from "./current-auth.decorator";
import type { CurrentAuth } from "./current-auth.decorator";
import { AuthService } from "./auth.service";
import { LoginDto } from "./dto/login.dto";
import { RefreshTokenDto } from "./dto/refresh-token.dto";
import { RegisterDto } from "./dto/register.dto";
import { VerifyEmailDto } from "./dto/verify-email.dto";
import { VerifyLoginChallengeDto } from "./dto/verify-login-challenge.dto";
import { Public } from "./public.decorator";

type RequestHeaders = {
  headers: {
    "user-agent"?: string;
  };
};

@Controller("auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post("register")
  register(@Body() input: RegisterDto) {
    return this.authService.register(input);
  }

  @Public()
  @Post("verify-email")
  verifyEmail(@Body() input: VerifyEmailDto) {
    return this.authService.verifyEmail(input.token);
  }

  @Public()
  @Post("login")
  login(
    @Body() input: LoginDto,
    @Ip() ipAddress: string,
    @Req() request: RequestHeaders,
  ) {
    return this.authService.login(input, {
      ipAddress,
      userAgent: request.headers["user-agent"],
    });
  }

  @Public()
  @Post("refresh")
  refresh(@Body() input: RefreshTokenDto) {
    return this.authService.refresh(input.refreshToken);
  }

  @Public()
  @Post("login/verify")
  verifyLogin(
    @Body() input: VerifyLoginChallengeDto,
    @Ip() ipAddress: string,
    @Req() request: RequestHeaders,
  ) {
    return this.authService.verifyLoginChallenge(input, {
      ipAddress,
      userAgent: request.headers["user-agent"],
    });
  }

  @Post("logout")
  logout(@CurrentAuthContext() auth: CurrentAuth) {
    return this.authService.logout(auth.userId, auth.sessionId);
  }

  @Get("me")
  profile(@CurrentAuthContext() auth: CurrentAuth) {
    return this.authService.findProfile(auth.userId);
  }
}
