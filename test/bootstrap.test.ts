import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

import worker from "../src/index";

const HEALTH_URL = "https://worker.test/v2/health";

describe("snapshot-only bootstrap routes", () => {
  it("serves the root marker for plain requests and unauthenticated v2 health", async () => {
    const root = await exports.default.fetch("https://worker.test/");
    expect(root.status).toBe(200);
    expect(root.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    expect(root.headers.get("vary")).toBe("Accept");
    expect(root.headers.get("Cache-Control")).toBeNull();
    expect(await root.text()).toBe("vibe-prompt-worker");

    const apiRoot = await exports.default.fetch("https://worker.test/", {
      headers: { Accept: "application/json, */*" },
    });
    expect(apiRoot.status).toBe(200);
    expect(apiRoot.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    expect(apiRoot.headers.get("Cache-Control")).toBeNull();
    expect(await apiRoot.text()).toBe("vibe-prompt-worker");

    const health = await exports.default.fetch(HEALTH_URL);
    expect(health.status).toBe(200);
    expect(health.headers.get("Cache-Control")).toBe("no-store, no-transform");
    expect(await health.json()).toEqual({
      schema: "vibe-prompt.health/2",
      name: "vibe-prompt-worker",
      protocolVersion: 2,
      backend: "r2-snapshot",
      capabilities: ["snapshot-head", "snapshot-history", "etag", "if-match"],
      authConfigured: false,
      storageConfigured: true,
    });
  });

  it("renders a compact self-hosted HTML readiness card without leaking secrets", async () => {
    const secret = "super-secret-auth-value-never-leak";
    const ctxReady = createExecutionContext();
    const readyResponse = await worker.fetch(
      new Request("https://sync.example.com/", {
        headers: { Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8" },
      }),
      { ...env, AUTH_VALUE: secret },
      ctxReady,
    );
    await waitOnExecutionContext(ctxReady);
    expect(readyResponse.status).toBe(200);
    expect(readyResponse.headers.get("cache-control")).toBe("no-store");
    expect(readyResponse.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(readyResponse.headers.get("vary")).toBe("Accept");

    const readyHtml = await readyResponse.text();
    const readyBytes = new TextEncoder().encode(readyHtml).byteLength;
    expect(readyBytes).toBeLessThan(3584);
    expect(readyHtml).toContain("Vibe Prompt Worker");
    expect(readyHtml).toContain("Protocol v2");
    expect(readyHtml).toContain("prefers-color-scheme:dark");
    expect(readyHtml).toContain("Configured");
    expect(readyHtml).toContain("Bound");
    expect(readyHtml).toContain("Copy Worker URL");
    expect(readyHtml).toContain("https://sync.example.com");
    expect(readyHtml).toContain("Connect Mac &amp; Android");
    expect(readyHtml).not.toContain(secret);
    expect(readyHtml).not.toMatch(/<link\b|<img\b|<script[^>]+src=|url\(/i);

    const ctxMissing = createExecutionContext();
    const missingResponse = await worker.fetch(
      new Request("https://sync.example.com/", {
        headers: { Accept: "text/html" },
      }),
      { ...env, AUTH_VALUE: undefined, SNAPSHOTS: undefined } as unknown as Env,
      ctxMissing,
    );
    await waitOnExecutionContext(ctxMissing);
    expect(missingResponse.status).toBe(200);
    const missingHtml = await missingResponse.text();
    expect(new TextEncoder().encode(missingHtml).byteLength).toBeLessThan(3584);
    expect(missingHtml).toContain("Action needed before connecting your devices.");
    expect(missingHtml).toContain("Missing");
    expect(missingHtml).toContain("Not bound");
  });

  it("reports auth and storage readiness without exposing the secret", async () => {
    const ctx = createExecutionContext();
    const response = await worker.fetch(
      new Request(HEALTH_URL),
      { ...env, AUTH_VALUE: "test-secret" },
      ctx,
    );
    await waitOnExecutionContext(ctx);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      authConfigured: true,
      storageConfigured: true,
    });

    const missingStorageCtx = createExecutionContext();
    const missingStorage = await worker.fetch(
      new Request(HEALTH_URL),
      { ...env, AUTH_VALUE: "test-secret", SNAPSHOTS: undefined } as unknown as Env,
      missingStorageCtx,
    );
    await waitOnExecutionContext(missingStorageCtx);
    expect(missingStorage.status).toBe(200);
    expect(await missingStorage.json()).toMatchObject({
      authConfigured: true,
      storageConfigured: false,
    });
  });

  it("returns 404 for every retired v1 route and method before auth checks", async () => {
    for (const [path, method] of [
      ["/v1/health", "GET"],
      ["/v1/vault", "PUT"],
      ["/v1/index", "GET"],
      ["/v1/sync/push", "POST"],
      ["/v1/objects/prompts/id", "DELETE"],
      ["/v1/snapshots", "GET"],
    ]) {
      const response = await exports.default.fetch(`https://worker.test${path}`, { method });
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({
        error: { code: "not_found", message: "Not Found" },
      });
    }
  });

  it("keeps preflight unauthenticated and allows v2 and device headers", async () => {
    const response = await exports.default.fetch("https://worker.test/v2/head", {
      method: "OPTIONS",
    });
    expect(response.status).toBe(204);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(response.headers.get("Access-Control-Allow-Methods"))
      .toBe("GET, PUT, DELETE, OPTIONS, HEAD");
    expect(response.headers.get("Access-Control-Expose-Headers"))
      .toBe("ETag, X-Vibe-Prompt-Manifest-ETag");
    expect(response.headers.get("Access-Control-Allow-Headers"))
      .toContain("X-Vibe-Prompt-Device-Id");
    expect(response.headers.get("Access-Control-Allow-Headers"))
      .toContain("X-Vibe-Prompt-Protocol");
    expect(response.headers.get("Cache-Control")).toBe("no-store, no-transform");
  });
});
