import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  escapeHtml,
  hashIdentifier,
  isSafeWebhookUrl,
  sanitizeRedirectPath,
} from "@/lib/security";
import { deleteAccountSchema } from "@/lib/validations";
import {
  checkRateLimit,
  resetRateLimitStore,
} from "@/lib/rate-limit";

const securityRpcMock = vi.hoisted(() => vi.fn());
const isSupabaseConfiguredMock = vi.hoisted(() => vi.fn(() => true));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ rpc: securityRpcMock }),
}));

vi.mock("@/lib/webhooks", () => ({
  dispatchOrganizationWebhooks: vi.fn(),
}));

vi.mock("@/lib/env", () => ({
  isSupabaseConfigured: isSupabaseConfiguredMock,
}));

import { GET as confirmGET } from "@/app/api/appointments/[token]/confirmar/route";

describe("SSRF webhook URL guard", () => {
  it("allows valid public HTTPS webhook URLs", () => {
    expect(isSafeWebhookUrl("https://hooks.example.com/agendaflow").safe).toBe(
      true
    );
    expect(isSafeWebhookUrl("https://n8n.minhaempresa.com.br/webhook/123").safe).toBe(
      true
    );
  });

  it("blocks localhost, loopback, RFC 1918 private IPs and cloud metadata endpoints", () => {
    const dangerous = [
      "http://localhost:3000/hook",
      "http://127.0.0.1:8080/admin",
      "http://169.254.169.254/latest/meta-data/",
      "http://10.0.0.5/internal",
      "http://192.168.1.10/router",
      "http://172.16.0.1/service",
      "http://[::1]:3000/",
      "http://metadata.google.internal/computeMetadata/v1/",
      "file:///etc/passwd",
      "ftp://example.com/file",
    ];

    for (const url of dangerous) {
      expect(isSafeWebhookUrl(url).safe, `Expected ${url} to be blocked`).toBe(
        false
      );
    }
  });
});

describe("escapeHtml (XSS prevention)", () => {
  it("escapes script tags and HTML special characters", () => {
    expect(escapeHtml(`<script>alert("xss")</script>`)).toBe(
      "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;"
    );
    expect(escapeHtml("A & B 'test'")).toBe("A &amp; B &#39;test&#39;");
  });
});

describe("ISO 27001 auth security helpers", () => {
  it("prevents Open Redirect attacks", () => {
    expect(sanitizeRedirectPath("/dashboard")).toBe("/dashboard");
    expect(sanitizeRedirectPath("/agendar/clinica-aurora")).toBe(
      "/agendar/clinica-aurora"
    );
    expect(sanitizeRedirectPath("https://evil.com")).toBe("/dashboard");
    expect(sanitizeRedirectPath("//evil.com/phish")).toBe("/dashboard");
    expect(sanitizeRedirectPath("/\\evil.com")).toBe("/dashboard");
    expect(sanitizeRedirectPath(null)).toBe("/dashboard");
  });

  it("hashes IP addresses deterministically into 16-char SHA-256 prefix", async () => {
    const h1 = await hashIdentifier("203.0.113.42");
    const h2 = await hashIdentifier("203.0.113.42");
    expect(h1).toBe(h2);
    expect(h1).toMatch(/^[a-f0-9]{16}$/);
    expect(h1).not.toContain("203.0.113.42");
  });
});

describe("Account deletion confirmation validation", () => {
  it("requires typing EXCLUIR and acknowledging permanence", () => {
    expect(
      deleteAccountSchema.safeParse({
        confirmationText: "EXCLUIR",
        acknowledgePermanent: true,
      }).success
    ).toBe(true);

    expect(
      deleteAccountSchema.safeParse({
        confirmationText: "  excluir  ",
        acknowledgePermanent: true,
      }).success
    ).toBe(true);

    expect(
      deleteAccountSchema.safeParse({
        confirmationText: "DELETE",
        acknowledgePermanent: true,
      }).success
    ).toBe(false);

    expect(
      deleteAccountSchema.safeParse({
        confirmationText: "EXCLUIR",
        acknowledgePermanent: false,
      }).success
    ).toBe(false);
  });
});

describe("checkRateLimit (sliding window)", () => {
  beforeEach(() => {
    resetRateLimitStore();
  });

  it("allows up to maxRequests inside the window, then blocks with retryAfterSeconds", () => {
    const now = 1_700_000_000_000;

    for (let i = 0; i < 10; i++) {
      const rl = checkRateLimit("test-key", {
        maxRequests: 10,
        windowMs: 60_000,
        nowMs: now + i,
      });
      expect(rl.allowed).toBe(true);
    }

    const blocked = checkRateLimit("test-key", {
      maxRequests: 10,
      windowMs: 60_000,
      nowMs: now + 500,
    });
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
    expect(blocked.retryAfterSeconds).toBeLessThanOrEqual(60);
  });

  it("frees the key again once the window has fully elapsed", () => {
    const now = 1_700_000_000_000;

    for (let i = 0; i < 10; i++) {
      checkRateLimit("test-key-2", {
        maxRequests: 10,
        windowMs: 60_000,
        nowMs: now,
      });
    }
    expect(
      checkRateLimit("test-key-2", {
        maxRequests: 10,
        windowMs: 60_000,
        nowMs: now + 30_000,
      }).allowed
    ).toBe(false);

    expect(
      checkRateLimit("test-key-2", {
        maxRequests: 10,
        windowMs: 60_000,
        nowMs: now + 60_001,
      }).allowed
    ).toBe(true);
  });

  it("isolates buckets per key (different IP -> own budget)", () => {
    const now = 1_700_000_000_000;

    for (let i = 0; i < 10; i++) {
      checkRateLimit("ip-a", { maxRequests: 10, windowMs: 60_000, nowMs: now });
    }

    expect(
      checkRateLimit("ip-a", { maxRequests: 10, windowMs: 60_000, nowMs: now })
        .allowed
    ).toBe(false);
    expect(
      checkRateLimit("ip-b", { maxRequests: 10, windowMs: 60_000, nowMs: now })
        .allowed
    ).toBe(true);
  });
});

describe("Token-scoped attendance confirmation (no data leakage)", () => {
  const UNKNOWN_TOKEN = "999e4567-e89b-12d3-a456-426614174999";

  function makeRequest(token: string) {
    return confirmGET(
      new Request(
        `https://agendaflow.test/api/appointments/${token}/confirmar`
      ),
      { params: Promise.resolve({ token }) }
    );
  }

  beforeEach(() => {
    securityRpcMock.mockReset();
    resetRateLimitStore();
  });

  it("returns NULL for a nonexistent token and leaks no appointment data", async () => {
    // confirm_appointment_attendance is scoped by token: unknown token -> NULL
    securityRpcMock.mockResolvedValue({ data: null, error: null });

    const res = await makeRequest(UNKNOWN_TOKEN);

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(
      `https://agendaflow.test/agendamento/${UNKNOWN_TOKEN}?confirmado=0`
    );
    expect(securityRpcMock).toHaveBeenCalledWith(
      "confirm_appointment_attendance",
      { p_token: UNKNOWN_TOKEN }
    );

    // A redirect carries no body: no appointment payload can leak
    const body = await res.text();
    expect(body).toBe("");
  });

  it("never echoes a non-UUID token back in the redirect", async () => {
    const malicious = "../../etc/passwd";

    const res = await makeRequest(malicious);

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(
      "https://agendaflow.test/agendamento"
    );
    expect(res.headers.get("location")).not.toContain("passwd");
    expect(securityRpcMock).not.toHaveBeenCalled();
  });
});
