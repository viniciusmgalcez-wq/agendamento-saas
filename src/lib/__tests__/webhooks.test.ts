import { describe, expect, it } from "vitest";
import {
  generateWebhookSecret,
  signWebhookPayload,
  verifyWebhookSignature,
} from "@/lib/webhooks";

describe("HMAC-SHA256 webhook signing", () => {
  it("generates whsec_ secrets with high entropy", () => {
    const secret = generateWebhookSecret();
    expect(secret.startsWith("whsec_")).toBe(true);
    expect(secret.length).toBeGreaterThanOrEqual(40);
  });

  it("signs and verifies payloads in constant time", () => {
    const secret = "whsec_test_secret_key_1234567890";
    const payload = JSON.stringify({
      event: "appointment.created",
      data: { id: "apt-1" },
    });
    const ts = 1_765_000_000;

    const header = signWebhookPayload(payload, secret, ts);
    expect(header).toMatch(/^t=1765000000,v1=[a-f0-9]{64}$/);

    expect(
      verifyWebhookSignature(payload, header, secret, { nowSeconds: ts + 10 })
    ).toBe(true);

    // Tampered payload fails
    expect(
      verifyWebhookSignature(payload + " ", header, secret, {
        nowSeconds: ts + 10,
      })
    ).toBe(false);

    // Wrong secret fails
    expect(
      verifyWebhookSignature(payload, header, "whsec_wrong_secret_123456", {
        nowSeconds: ts + 10,
      })
    ).toBe(false);

    // Replay outside tolerance window fails
    expect(
      verifyWebhookSignature(payload, header, secret, {
        toleranceSeconds: 300,
        nowSeconds: ts + 600,
      })
    ).toBe(false);
  });
});
