export type ErrorCode =
  | "unauthorized"
  | "forbidden"
  | "misconfigured"
  | "not_found"
  | "invalid_protocol"
  | "invalid_path"
  | "invalid_json"
  | "invalid_body"
  | "invalid_magic"
  | "invalid_content_type"
  | "invalid_storage"
  | "precondition_required"
  | "precondition_failed"
  | "payload_too_large"
  | "method_not_allowed"
  | "snapshot_is_head"
  | "snapshot_not_found"
  | "gc_backlog_full"
  | "storage_unavailable";

export type MisconfiguredReason =
  | "auth_not_configured"
  | "storage_not_configured";

export type ErrorResponseOptions = {
  reason?: MisconfiguredReason;
  extra?: Record<string, unknown>;
  headers?: HeadersInit;
};

export function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders?: HeadersInit,
): Response {
  const headers = new Headers(extraHeaders);
  headers.set("content-type", "application/json");
  return new Response(JSON.stringify(data), { status, headers });
}

export function errorResponse(
  status: number,
  code: ErrorCode,
  message: string,
  options?: ErrorResponseOptions,
): Response {
  const error: Record<string, string> = { code, message };
  if (options?.reason !== undefined) {
    error.reason = options.reason;
  }
  return jsonResponse({ error, ...options?.extra }, status, options?.headers);
}
