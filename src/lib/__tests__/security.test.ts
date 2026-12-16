import { describe, expect, it } from "vitest";
import { escapeHtml, isSafeWebhookUrl } from "@/lib/security";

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
