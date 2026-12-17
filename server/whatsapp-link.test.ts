import { beforeEach, describe, expect, it } from "vitest";
import {
  assertReadableChannels,
  createUnavailableProvider,
  describeLinkFreshness,
  emptySession,
  getSession,
  isChannelId,
  pollWhatsAppLink,
  readWhatsAppChannelUpdates,
  resetSessionsForTests,
  selectWhatsAppChannels,
  startWhatsAppLink,
  unlinkWhatsApp,
  type WhatsAppPairingProvider,
} from "./whatsapp-link";

const STUDENT = "student-1";
const CHANNEL = "120363000000000001@newsletter";
const OTHER_CHANNEL = "120363000000000002@newsletter";

function fakeProvider(overrides: Partial<WhatsAppPairingProvider> = {}): WhatsAppPairingProvider {
  let linked = false;
  return {
    id: "fake",
    available: () => true,
    startPairing: async () => ({ qr: "2@abc,def,ghi", expiresAt: "2026-12-17T08:05:00.000Z" }),
    pollPairing: async () => {
      linked = true;
      return {
        state: linked ? "linked" : "awaiting_scan",
        channels: [
          { id: CHANNEL, name: "بسطتهالك" },
          { id: OTHER_CHANNEL, name: "انجلشاوي" },
        ],
      };
    },
    readChannels: async (_studentKey, ids) => ids.map((id) => ({ channelId: id, title: "t", body: "b", publishedAt: "2026-12-16T00:00:00.000Z", url: null })),
    unlink: async () => undefined,
    ...overrides,
  };
}

describe("whatsapp link scope", () => {
  beforeEach(() => resetSessionsForTests());

  it("accepts only channel ids, never a phone number or a chat", () => {
    expect(isChannelId(CHANNEL)).toBe(true);
    expect(isChannelId("201118820543@s.whatsapp.net")).toBe(false);
    expect(isChannelId("201118820543")).toBe(false);
  });

  it("refuses to read a channel the student did not select", () => {
    expect(() => assertReadableChannels([CHANNEL], [OTHER_CHANNEL])).toThrow(/مش ضمن القنوات/);
  });

  it("refuses a personal chat even when it is asked for", () => {
    expect(() => assertReadableChannels([CHANNEL], ["201118820543@s.whatsapp.net"])).toThrow(/الشاتات الشخصية/);
  });

  it("allows exactly the selected channels", () => {
    expect(assertReadableChannels([CHANNEL, OTHER_CHANNEL], [CHANNEL])).toEqual([CHANNEL]);
  });
});

describe("whatsapp link state machine", () => {
  beforeEach(() => resetSessionsForTests());

  it("starts idle and says so without claiming a link", () => {
    const session = getSession(STUDENT);
    expect(session.state).toBe("idle");
    expect(session.selectedChannelIds).toEqual([]);
    expect(describeLinkFreshness(session).live).toBe(false);
  });

  it("goes idle → awaiting scan → linked, and only then accepts channels", async () => {
    const provider = fakeProvider();
    const started = await startWhatsAppLink(STUDENT, provider);
    expect(started.session.state).toBe("awaiting_scan");
    expect(started.session.qr?.value).toBeTruthy();
    expect(() => selectWhatsAppChannels(STUDENT, [CHANNEL])).toThrow(/لازم تربط/);

    const polled = await pollWhatsAppLink(STUDENT, provider);
    expect(polled.session.state).toBe("linked");
    expect(polled.session.channels).toHaveLength(2);

    const selected = selectWhatsAppChannels(STUDENT, [CHANNEL]);
    expect(selected.selectedChannelIds).toEqual([CHANNEL]);
    expect(describeLinkFreshness(selected).live).toBe(true);
  });

  it("turns a dropped session into a visible re-pair, not silent stale content", async () => {
    const provider = fakeProvider();
    await startWhatsAppLink(STUDENT, provider);
    await pollWhatsAppLink(STUDENT, provider);
    selectWhatsAppChannels(STUDENT, [CHANNEL]);

    const dropped = await pollWhatsAppLink(
      STUDENT,
      fakeProvider({ pollPairing: async () => ({ state: "disconnected" }) }),
    );
    expect(dropped.session.state).toBe("disconnected");
    expect(dropped.session.message).toContain("صوّر QR تاني");
    expect(describeLinkFreshness(dropped.session).live).toBe(false);
    // The selection survives, so re-pairing does not lose the student's choices.
    expect(dropped.session.selectedChannelIds).toEqual([CHANNEL]);
  });

  it("reads only the selected channels and stamps the sync", async () => {
    const provider = fakeProvider();
    await startWhatsAppLink(STUDENT, provider);
    await pollWhatsAppLink(STUDENT, provider);
    selectWhatsAppChannels(STUDENT, [CHANNEL]);
    const messages = await readWhatsAppChannelUpdates(STUDENT, provider);
    expect(messages.map((message) => message.channelId)).toEqual([CHANNEL]);
    expect(getSession(STUDENT).lastSyncAt).toBeTruthy();
  });

  it("reads nothing while unlinked", async () => {
    expect(await readWhatsAppChannelUpdates(STUDENT, fakeProvider())).toEqual([]);
  });

  it("unlinking clears the link and the selection", async () => {
    const provider = fakeProvider();
    await startWhatsAppLink(STUDENT, provider);
    await pollWhatsAppLink(STUDENT, provider);
    selectWhatsAppChannels(STUDENT, [CHANNEL]);
    const cleared = await unlinkWhatsApp(STUDENT, provider);
    expect(cleared.state).toBe("idle");
    expect(cleared.selectedChannelIds).toEqual([]);
  });

  it("reports an unavailable client as a state the student can read", async () => {
    const provider = createUnavailableProvider("مفيش خدمة واتساب على السيرفر");
    const result = await startWhatsAppLink(STUDENT, provider);
    expect(result.providerAvailable).toBe(false);
    expect(result.session.state).toBe("provider_unavailable");
    expect(result.session.qr).toBeNull();
    expect(describeLinkFreshness(result.session).line).toContain("مش جاهز");
  });

  it("keeps the empty session shape stable for the client", () => {
    expect(emptySession(STUDENT)).toMatchObject({
      state: "idle",
      qr: null,
      channels: [],
      selectedChannelIds: [],
    });
  });
});
