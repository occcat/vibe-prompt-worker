import { verifyAuthorization } from "./auth";
import { errorResponse, jsonResponse } from "./http";
import { routeSnapshotApi } from "./snapshot-api";
import { renderStatusPage } from "./status-page";

const WORKER_NAME = "vibe-prompt-worker";
const HEALTH_SCHEMA = "vibe-prompt.health/2";
const HEALTH_CAPABILITIES = [
  "snapshot-head",
  "snapshot-history",
  "etag",
  "if-match",
] as const;
const PROTOCOL_HEADER = "X-Vibe-Prompt-Protocol";
const PROTOCOL_VERSION = "2";
const V2_CACHE_CONTROL = "no-store, no-transform";
const WRITE_METHODS = new Set(["DELETE", "PATCH", "POST", "PUT"]);

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, PUT, DELETE, OPTIONS, HEAD",
  "Access-Control-Allow-Headers": [
    "Authorization",
    "Content-Type",
    "If-Match",
    "If-None-Match",
    "X-Vibe-Prompt-Device-Id",
    "X-Vibe-Prompt-Protocol",
  ].join(", "),
  "Access-Control-Expose-Headers": "ETag, X-Vibe-Prompt-Manifest-ETag",
};

export default {
  async fetch(request: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
    return withResponseHeaders(request, await handleRequest(request, env));
  },
} satisfies ExportedHandler<Env>;

async function handleRequest(
  request: Request,
  env: Env,
): Promise<Response> {
  const url = new URL(request.url);
  const pathname = url.pathname;

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204 });
  }
  if (request.method === "GET" && pathname === "/") {
    if (acceptsHtml(request)) {
      return new Response(
        renderStatusPage({
          origin: url.origin,
          authConfigured: isAuthConfigured(env.AUTH_VALUE),
          storageConfigured: snapshotsBucket(env) !== null,
        }),
        {
          status: 200,
          headers: {
            "cache-control": "no-store",
            "content-type": "text/html; charset=utf-8",
            "vary": "Accept",
            "x-content-type-options": "nosniff",
          },
        },
      );
    }
    return new Response(WORKER_NAME, {
      status: 200,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "vary": "Accept",
      },
    });
  }
  if (request.method === "GET" && pathname === "/v2/health") {
    return jsonResponse({
      schema: HEALTH_SCHEMA,
      name: WORKER_NAME,
      protocolVersion: 2,
      backend: "r2-snapshot",
      capabilities: [...HEALTH_CAPABILITIES],
      authConfigured: isAuthConfigured(env.AUTH_VALUE),
      storageConfigured: snapshotsBucket(env) !== null,
    });
  }
  if (pathname === "/v1" || pathname.startsWith("/v1/")) {
    return errorResponse(404, "not_found", "Not Found");
  }

  if (!isAuthConfigured(env.AUTH_VALUE)) {
    return errorResponse(
      503,
      "misconfigured",
      "Server is missing the AUTH_VALUE secret. Configure it in your Worker secrets and retry.",
      { reason: "auth_not_configured" },
    );
  }
  const authorization = await verifyAuthorization(
    request.headers.get("Authorization"),
    env.AUTH_VALUE,
  );
  if (authorization === "missing") {
    return errorResponse(
      401,
      "unauthorized",
      "Missing Authorization bearer token. Provide your Worker access key (AUTH_VALUE).",
      { headers: { "WWW-Authenticate": "Bearer" } },
    );
  }
  if (authorization === "invalid") {
    return errorResponse(
      403,
      "forbidden",
      "Invalid Worker access key. Verify the Authorization bearer token matches AUTH_VALUE.",
    );
  }
  if (hasInvalidProtocol(request)) {
    return errorResponse(
      400,
      "invalid_protocol",
      `Unsupported protocol version. X-Vibe-Prompt-Protocol must be ${PROTOCOL_VERSION}.`,
    );
  }

  if (pathname === "/v2/head" || pathname.startsWith("/v2/snapshots")) {
    const bucket = snapshotsBucket(env);
    if (bucket === null) {
      return errorResponse(
        503,
        "misconfigured",
        "R2 bucket binding 'SNAPSHOTS' is not configured on this Worker. " +
          "Bind it in Wrangler or the Cloudflare dashboard and redeploy.",
        { reason: "storage_not_configured" },
      );
    }
    const response = await routeSnapshotApi(request, bucket);
    if (response !== null) {
      return response;
    }
  }
  return errorResponse(404, "not_found", "Not Found");
}

function acceptsHtml(request: Request): boolean {
  const accept = request.headers.get("Accept");
  return accept !== null && accept.toLowerCase().includes("text/html");
}

function isAuthConfigured(value: string | undefined): value is string {
  return typeof value === "string" && value.length > 0;
}

function snapshotsBucket(env: Env): R2Bucket | null {
  try {
    return env.SNAPSHOTS ?? null;
  } catch {
    return null;
  }
}

function hasInvalidProtocol(request: Request): boolean {
  const raw = request.headers.get(PROTOCOL_HEADER);
  if (raw === null) {
    return WRITE_METHODS.has(request.method);
  }
  return raw.trim() !== PROTOCOL_VERSION;
}

function withResponseHeaders(request: Request, response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(CORS_HEADERS)) {
    headers.set(name, value);
  }
  if (isV2Path(new URL(request.url).pathname)) {
    headers.set("Cache-Control", V2_CACHE_CONTROL);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function isV2Path(pathname: string): boolean {
  return pathname === "/v2" || pathname.startsWith("/v2/");
}
