import { describe, expect, it } from "vitest";
import {
  escapeHtml,
  hashIdentifier,
  isSafeWebhookUrl,
  sanitizeRedirectPath,
} from "@/lib/security";
import { deleteAccountSchema } from "@/lib/validations";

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
