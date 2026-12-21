import { describe, expect, it, vi, afterEach } from "vitest";
import { sendViaGmail, gmailConfigured } from "./gmail-send";

/**
 * Gmail sender: the three answers the screen depends on.
 *
 * No network here. What is tested is the contract `account-recovery.ts` reads:
 * "sent" only when Gmail accepted the message, "failed" for every attempt that
 * did not, and "unavailable" when the deployment has no Gmail credentials.
 * The bug this protects against is the one that shipped: a failed send being
 * reported to the student as «هيوصلك».
 */

const env = {
  GMAIL_CLIENT_ID: "id",
  GMAIL_CLIENT_SECRET: "secret",
  GMAIL_REFRESH_TOKEN: "refresh",
  MAIL_FROM: "mehwar.app@gmail.com",
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("sendViaGmail", () => {
  it("is unavailable when the deployment has no Gmail credentials", async () => {
    expect(gmailConfigured({})).toBe(false);
    await expect(sendViaGmail({}, "student@example.org", "s", "<p>x</p>")).resolves.toBe("unavailable");
  });

  it("is configured when all three pieces exist", () => {
    expect(gmailConfigured(env)).toBe(true);
  });

  it("reports failed when the refresh token is refused", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 400 })));
    await expect(sendViaGmail(env, "student@example.org", "s", "<p>x</p>")).resolves.toBe("failed");
  });

  it("reports sent when Gmail accepts the message", async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        calls.push(String(url));
        if (String(url).includes("oauth2")) {
          return new Response(JSON.stringify({ access_token: "ya29" }), { status: 200 });
        }
        return new Response(JSON.stringify({ id: "m1" }), { status: 200 });
      }),
    );
    await expect(sendViaGmail(env, "student@example.org", "استرجاع", "<p>x</p>")).resolves.toBe("sent");
    expect(calls.length).toBe(2);
    expect(calls[0]).toContain("oauth2.googleapis.com");
    expect(calls[1]).toContain("gmail.googleapis.com");
  });

  it("reports failed when Gmail refuses the message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        String(url).includes("oauth2")
          ? new Response(JSON.stringify({ access_token: "ya29" }), { status: 200 })
          : new Response(JSON.stringify({ error: "bad" }), { status: 403 }),
      ),
    );
    await expect(sendViaGmail(env, "student@example.org", "s", "<p>x</p>")).resolves.toBe("failed");
  });

  it("reports failed when the network throws, never throws itself", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );
    await expect(sendViaGmail(env, "student@example.org", "s", "<p>x</p>")).resolves.toBe("failed");
  });
});
