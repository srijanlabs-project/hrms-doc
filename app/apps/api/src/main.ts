import { existsSync } from "node:fs";
import { join } from "node:path";
import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import cookieParser from "cookie-parser";
import type { Request, Response, NextFunction } from "express";
import helmet from "helmet";
import { AppModule } from "./app.module";
import { assertProductionConfig } from "./platform/config/production-config";
import { originCheckMiddleware } from "./platform/security/origin-check";
import type { FieldError } from "./platform/errors/app-error";
import { ValidationAppError } from "./platform/errors/errors";

async function bootstrap() {
  // Refuse to boot with unsafe secrets in production, and shout about known UAT-only shortcuts.
  assertProductionConfig();

  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Behind Railway's proxy: trust the forwarded client address (needed for per-address throttling and
  // the IP stored on sessions). Override the hop count with TRUST_PROXY_HOPS if the edge changes.
  app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS ?? 1));
  app.disable("x-powered-by");

  // Security headers. The SPA is served from this same origin, so a strict self-only policy works;
  // OpenStreetMap tiles are the one external resource (geofence map preview).
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          "default-src": ["'self'"],
          "script-src": ["'self'"],
          "style-src": ["'self'", "'unsafe-inline'"],
          "img-src": ["'self'", "data:", "blob:", "https://tile.openstreetmap.org", "https://*.tile.openstreetmap.org"],
          "font-src": ["'self'", "data:"],
          "connect-src": ["'self'"],
          "object-src": ["'none'"],
          "base-uri": ["'self'"],
          "form-action": ["'self'"],
          "frame-ancestors": ["'none'"],
        },
      },
      hsts: process.env.NODE_ENV === "production" ? { maxAge: 15552000, includeSubDomains: true } : false,
      referrerPolicy: { policy: "no-referrer" },
      crossOriginResourcePolicy: { policy: "same-site" },
    }),
  );

  // All routes live under /api/v1 per the API standards in
  // docs/06-cross-cutting-specs and appendix 28 contract conventions.
  app.setGlobalPrefix("api/v1");

  // Required for AuthGuard to read the httpOnly session cookie off req.cookies.
  app.use(cookieParser());

  // CSRF defence in depth: cookie-authenticated mutations must come from this origin (or ALLOWED_ORIGINS).
  app.use(originCheckMiddleware());

  // Wave 2 W2·E27 Integration Platform gap closure: the entire real REST surface built across this
  // session is introspected automatically (nest-cli's @nestjs/swagger plugin infers DTO shapes from
  // class-validator decorators, no manual @ApiProperty annotation needed) rather than hand-documented.
  // The interactive docs list every route, so they are off in production unless explicitly enabled.
  if (process.env.NODE_ENV !== "production" || process.env.ENABLE_API_DOCS === "true") {
    const openApiDocument = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle("Staffsy API")
        .setDescription("Staffsy Enterprise HRMS REST API. Auth: sign in via /auth/login, then the httpOnly session cookie rides automatically.")
        .setVersion("1.0")
        .addCookieAuth("staffsy_session")
        .build(),
    );
    SwaggerModule.setup("api/docs", app, openApiDocument);
  }

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (errors) => {
        // Nested DTO errors (arrays of objects) live in `children`; flatten them with a dotted path.
        const flatten = (list: typeof errors, prefix = ""): FieldError[] =>
          list.flatMap((error) => [
            ...Object.entries(error.constraints ?? {}).map(([code, message]) => ({
              field: prefix + error.property,
              code: code.toUpperCase(),
              message,
            })),
            ...flatten(error.children ?? [], `${prefix}${error.property}.`),
          ]);
        const fieldErrors: FieldError[] = flatten(errors);
        return new ValidationAppError(fieldErrors);
      },
    }),
  );

  // UAT/production deployment: the built web SPA is served from this same origin (see repo-root
  // Dockerfile), avoiding cross-origin cookie/CORS complexity entirely — no-op in local dev, where
  // apps/web is served by its own Vite dev server instead and this directory doesn't exist.
  const webDist = join(process.cwd(), "web-dist");
  if (existsSync(webDist)) {
    app.useStaticAssets(webDist);
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.method !== "GET" || req.path.startsWith("/api/")) {
        next();
        return;
      }
      res.sendFile(join(webDist, "index.html"));
    });
  }

  await app.listen(process.env.PORT ?? 3000);
}

void bootstrap();
