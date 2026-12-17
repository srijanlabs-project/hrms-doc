import { Body, Controller, Get, HttpCode, Param, Post, Req, Res } from "@nestjs/common";
import { StrictUuidPipe } from "../common/pipes/strict-pipes";
import type { Request, Response } from "express";
import { AuthService } from "./auth.service";
import { SESSION_COOKIE_NAME, SESSION_TTL_MS } from "./constants";
import { AllowSeparated } from "./decorators/allow-separated.decorator";
import { Public } from "./decorators/public.decorator";
import { Roles } from "./decorators/roles.decorator";
import { RequestOtpDto } from "./dto/request-otp.dto";
import { VerifyOtpDto } from "./dto/verify-otp.dto";
import type { LoginResult } from "./auth.service";
import { MfaChallengeDto } from "./mfa/dto/mfa-challenge.dto";

@Controller("auth")
export class AuthController {
  constructor(private readonly service: AuthService) {}

  @Public()
  @Post("otp/request")
  @HttpCode(200)
  async requestOtp(@Body() dto: RequestOtpDto, @Req() req: Request) {
    const data = await this.service.requestOtp(dto, req.ip);
    return { data };
  }

  @Public()
  @Post("otp/verify")
  @HttpCode(200)
  async verifyOtp(@Body() dto: VerifyOtpDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const result = await this.service.verifyOtp(dto, { userAgent: req.headers["user-agent"], ipAddress: req.ip });
    if ("mfaRequired" in result) {
      return { data: result };
    }
    return this.respondWithSession(res, result);
  }

  @Public()
  @Post("mfa/challenge")
  @HttpCode(200)
  async mfaChallenge(@Body() dto: MfaChallengeDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const result = await this.service.completeMfaChallenge(dto.pendingToken, dto.code, req.ip);
    return this.respondWithSession(res, result);
  }

  /** Mobile sliding session — see AuthService.refreshSession. */
  @Post("refresh")
  @HttpCode(200)
  async refresh() {
    const result = await this.service.refreshSession();
    return { data: { token: result.token, user: result.user, expiresAt: result.expiresAt } };
  }

  @Roles("org_admin", "hr_ops")
  @Post("proxy-login/:userId")
  @HttpCode(200)
  async proxyLogin(@Param("userId", new StrictUuidPipe({ field: "userId" })) userId: string, @Res({ passthrough: true }) res: Response) {
    const result = await this.service.proxyLogin(userId);
    this.setSessionCookie(res, result);
    return { data: { user: result.user, expiresAt: result.expiresAt } };
  }

  @Roles("org_admin", "hr_ops")
  @Post("proxy-login/employee/:employeeId")
  @HttpCode(200)
  async proxyLoginByEmployee(@Param("employeeId", new StrictUuidPipe({ field: "employeeId" })) employeeId: string, @Res({ passthrough: true }) res: Response) {
    const result = await this.service.proxyLoginByEmployee(employeeId);
    this.setSessionCookie(res, result);
    return { data: { user: result.user, expiresAt: result.expiresAt } };
  }

  @AllowSeparated()
  @Post("logout")
  @HttpCode(200)
  async logout(@Res({ passthrough: true }) res: Response) {
    await this.service.logout();
    res.clearCookie(SESSION_COOKIE_NAME, { path: "/" });
    return { data: { loggedOut: true } };
  }

  @AllowSeparated()
  @Get("session/current")
  async currentSession() {
    const data = await this.service.getCurrentSession();
    return { data };
  }

  @Get("sessions")
  async listSessions() {
    const data = await this.service.listSessions();
    return { data };
  }

  @Post("sessions/:id/revoke")
  @HttpCode(200)
  async revokeSession(@Param("id", new StrictUuidPipe()) id: string) {
    await this.service.revokeSessionById(id);
    return { data: { revoked: true } };
  }

  /** Web gets an httpOnly cookie only; mobile gets the bearer token in the body (and no cookie). */
  private respondWithSession(res: Response, result: LoginResult) {
    if (result.client === "mobile") {
      return { data: { user: result.user, expiresAt: result.expiresAt, token: result.token } };
    }
    this.setSessionCookie(res, result);
    return { data: { user: result.user, expiresAt: result.expiresAt } };
  }

  private setSessionCookie(res: Response, result: LoginResult) {
    res.cookie(SESSION_COOKIE_NAME, result.token, {
      httpOnly: true,
      sameSite: "lax",
      // Dev runs over plain http on localhost; production must serve the
      // app over https for `secure` to be safely enabled here.
      secure: process.env.NODE_ENV === "production",
      maxAge: SESSION_TTL_MS,
      path: "/",
    });
  }
}
