interface ErrorLike {
  extensions?: Record<string, unknown>;
}

/** The slice of Apollo's request context this plugin touches (kept structural: @apollo/server ships cjs and esm typings). */
interface ResponseContext {
  response: {
    body: { kind: string; singleResult?: { errors?: readonly ErrorLike[] } };
    http?: { status?: number };
  };
}

/** 401 when any error is an authentication failure (set by AllExceptionsFilter's `extensions.httpStatus`/`code`). */
export function httpStatusFromGraphQLErrors(errors: readonly ErrorLike[] | undefined): number | undefined {
  if (!errors?.length) return undefined;
  const unauthenticated = errors.some((e) => e.extensions?.httpStatus === 401 || e.extensions?.code === "AUTH-001");
  return unauthenticated ? 401 : undefined;
}

/**
 * Apollo answers 200 for every resolver error. A sign-in failure must be a real HTTP 401 so clients, gateways
 * and scanners can tell "not authenticated" from a successful query. Register via `plugins: [httpStatusPlugin()]`.
 */
export function httpStatusPlugin() {
  return {
    async requestDidStart() {
      return {
        async willSendResponse(requestContext: ResponseContext) {
          const { response } = requestContext;
          if (response.body.kind !== "single") return;
          const status = httpStatusFromGraphQLErrors(response.body.singleResult?.errors);
          if (status && response.http) response.http.status = status;
        },
      };
    },
  };
}
