import { randomUUID } from "node:crypto";
import { ApolloDriver, type ApolloDriverConfig } from "@nestjs/apollo";
import { Module } from "@nestjs/common";
import { GraphQLModule as NestGraphQLModule } from "@nestjs/graphql";
import type { Request, Response } from "express";
import { LeaveModule } from "../../leave/leave.module";
import { OrgModule } from "../../org/org.module";
import { PeopleModule } from "../../people/people.module";
import { RequestContextService } from "../context/request-context.service";
import { depthLimitRule } from "./depth-limit";
import { httpStatusPlugin } from "./http-status.plugin";
import { complexityLimitRule } from "./query-limits";
import { DepartmentResolver } from "./resolvers/department.resolver";
import { EmployeeResolver } from "./resolvers/employee.resolver";
import { LeaveRequestResolver } from "./resolvers/leave-request.resolver";

/**
 * "GraphQL optional layer" catalog gap closure — deliberately scoped to
 * avoid rabbit-holing: exactly 3 code-first object types (Employee,
 * Department, LeaveRequest) with flat scalar fields only, exactly 3
 * read-only @Query() resolvers reusing the SAME existing service methods
 * REST already calls (zero new business logic), no mutations, no
 * subscriptions, no nested relation resolvers. Fully additive — one new
 * POST /graphql endpoint, zero changes to any of the 190+ existing REST
 * controllers. AuthGuard/RolesGuard (global APP_GUARD providers) apply here
 * exactly as they do to REST, via the GraphQL-context branch added to
 * AuthGuard.canActivate(). Explicitly NOT in scope for a future session to
 * scope-creep into: mutations, subscriptions, nested field resolvers,
 * exposing more than these 3 entities.
 */
@Module({
  imports: [
    PeopleModule,
    OrgModule,
    LeaveModule,
    NestGraphQLModule.forRootAsync<ApolloDriverConfig>({
      driver: ApolloDriver,
      inject: [RequestContextService],
      useFactory: (requestContext: RequestContextService) => ({
        autoSchemaFile: true,
        playground: false,
        // Schema introspection hands an attacker the full type map: dev/test only.
        introspection: process.env.NODE_ENV !== "production",
        // Depth, then breadth: at most 20 fields/aliases per selection and 100 fields per operation.
        validationRules: [depthLimitRule(6), complexityLimitRule({ maxFieldsPerSelection: 20, maxTotalFields: 100, maxAliases: 20 })],
        // No "Did you mean ...?" hints (they leak schema names even with introspection off), and no stack
        // traces in error responses in any environment.
        hideSchemaDetailsFromClientErrors: true,
        includeStacktraceInErrorResponses: false,
        // Authentication failures become a real HTTP 401 instead of 200 + errors[].
        plugins: [httpStatusPlugin()] as ApolloDriverConfig["plugins"],
        // Apollo Server's own request pipeline does not stay within the
        // synchronous continuation RequestContextMiddleware's
        // AsyncLocalStorage.run() started (unlike plain REST controllers),
        // so guards/resolvers would otherwise see an empty context. Rebind
        // one here, mirroring RequestContextMiddleware's own X-Tenant-Code
        // resolution — see RequestContextService.enterWith's doc comment.
        context: ({ req, res }: { req: Request; res: Response }) => {
          const suppliedId = req.header("X-Correlation-Id");
          const correlationId = suppliedId && /^[A-Za-z0-9-]{8,64}$/.test(suppliedId) ? suppliedId : randomUUID();
          requestContext.enterWith({ correlationId });
          return { req, res };
        },
      }),
    }),
  ],
  providers: [EmployeeResolver, DepartmentResolver, LeaveRequestResolver],
})
export class PlatformGraphQLModule {}
