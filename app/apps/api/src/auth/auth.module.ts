import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { JwtModule } from "@nestjs/jwt";
import { AuthController } from "./auth.controller";
import { AuthRepository } from "./auth.repository";
import { AuthService } from "./auth.service";
import { AuthGuard } from "./guards/auth.guard";
import { ExitStatusGuard } from "./guards/exit-status.guard";
import { RolesGuard } from "./guards/roles.guard";
import { MfaController } from "./mfa/mfa.controller";
import { MfaRepository } from "./mfa/mfa.repository";
import { MfaService } from "./mfa/mfa.service";
import { createOtpProvider, OTP_PROVIDER } from "./otp/otp-provider";
import { resolveJwtSecret } from "../platform/config/production-config";
import { RoleCatalogRepository } from "../security/role-catalog/role-catalog.repository";

/**
 * AuthGuard and RolesGuard are registered here as global APP_GUARD providers
 * (not in AppModule) because their constructors depend on JwtService and
 * AuthRepository, both of which live in this module's scope. NestJS applies
 * an APP_GUARD provider globally regardless of which module declares it, as
 * long as that module is part of the app's module graph — declaring it here
 * keeps the guards' dependencies resolvable without re-exporting JwtModule.
 * Guard order matters: AuthGuard runs before RolesGuard (roles aren't known
 * until the session is verified), and ExitStatusGuard runs last (needs the
 * verified tenantId/userId from AuthGuard, and role-based rejection should
 * still win over the more generic exit-restriction message) — array order
 * is registration order.
 *
 * AuthGuard/RolesGuard are registered as plain class providers AND as
 * APP_GUARD via useExisting (one shared instance, not two): a provider can
 * only be exported if it's directly registered under its own class token in
 * this module, and other modules (e.g. LeaveModule) need AuthRepository
 * exported too, for cross-module "resolve this employee's user account"
 * lookups.
 */
@Module({
  imports: [
    JwtModule.register({
      // The development fallback secret is only ever used outside production; production boot
      // refuses to start without a real JWT_SECRET (see platform/config/production-config.ts).
      secret: resolveJwtSecret(),
      signOptions: { algorithm: "HS256" },
    }),
  ],
  controllers: [AuthController, MfaController],
  providers: [
    AuthService,
    AuthRepository,
    MfaService,
    MfaRepository,
    // Sign-in code delivery: SMTP email, MSG91 SMS, or the static development code, chosen from the environment
    // (OTP_PROVIDER / SMTP_* / MSG91_* / STATIC_OTP_TENANTS). See otp/otp-provider.ts and DEPLOYMENT.md.
    { provide: OTP_PROVIDER, useFactory: () => createOtpProvider(process.env) },
    AuthGuard,
    RolesGuard,
    ExitStatusGuard,
    RoleCatalogRepository,
    { provide: APP_GUARD, useExisting: AuthGuard },
    { provide: APP_GUARD, useExisting: RolesGuard },
    { provide: APP_GUARD, useExisting: ExitStatusGuard },
  ],
  exports: [AuthGuard, RolesGuard, ExitStatusGuard, AuthRepository],
})
export class AuthModule {}
