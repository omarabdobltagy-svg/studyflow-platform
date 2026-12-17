/**
 * WhatsApp linking for teacher channels.
 *
 * The student links his own WhatsApp as a linked device (the same thing
 * WhatsApp Web does), picks which channels the platform may read, and nothing
 * else is touched: the reader is only ever handed the channel ids the student
 * checked, and every id must be a channel (newsletter) id, never a phone
 * number or a chat id. A personal chat cannot be read even if a caller asks
 * for it — `assertReadableChannels` throws.
 *
 * The WhatsApp client itself is a separate process (a linked device needs a
 * long-lived socket). This module defines the seam and the state machine; when
 * no client is installed on the host, the state is `provider_unavailable` and
 * the screen says so. YouTube keeps working with no linking at all.
 */

export type WhatsAppLinkState =
  | "idle"
  | "awaiting_scan"
  | "linked"
  | "disconnected"
  | "provider_unavailable";

export type WhatsAppChannelOption = {
  /** A channel (newsletter) id, e.g. «120363…@newsletter». Never a phone number. */
  id: string;
  name: string;
  subscribersLabel?: string;
};

export type WhatsAppChannelMessage = {
  channelId: string;
  title: string;
  body: string;
  publishedAt: string;
  url: string | null;
};

export type WhatsAppLinkSession = {
  studentKey: string;
  state: WhatsAppLinkState;
  qr: { value: string; expiresAt: string } | null;
  message: string | null;
  linkedAt: string | null;
  disconnectedAt: string | null;
  lastSyncAt: string | null;
  channels: WhatsAppChannelOption[];
  selectedChannelIds: string[];
  updatedAt: string;
};

export type WhatsAppPairingProvider = {
  id: string;
  available(): boolean;
  /** Starts a pairing and returns the QR the student scans. */
  startPairing(studentKey: string): Promise<{ qr: string; expiresAt: string }>;
  /** Current pairing state and the channels visible to the linked account. */
  pollPairing(studentKey: string): Promise<{
    state: "awaiting_scan" | "linked" | "disconnected";
    qr?: { value: string; expiresAt: string } | null;
    channels?: WhatsAppChannelOption[];
  }>;
  readChannels(studentKey: string, channelIds: string[]): Promise<WhatsAppChannelMessage[]>;
  unlink(studentKey: string): Promise<void>;
};

const CHANNEL_ID = /^[0-9]{6,}@newsletter$/;

export function isChannelId(value: string): boolean {
  return CHANNEL_ID.test(value.trim());
}

/**
 * The one gate that keeps the promise written on the screen: only channels the
 * student picked, and only channel ids. Anything else is refused loudly.
 */
export function assertReadableChannels(selectedChannelIds: string[], requested: string[]): string[] {
  const selected = new Set(selectedChannelIds);
  const readable: string[] = [];
  for (const id of requested) {
    const trimmed = id.trim();
    if (!isChannelId(trimmed)) {
      throw new Error("مرفوض: مش قناة — الشاتات الشخصية مش بتتقرأ");
    }
    if (!selected.has(trimmed)) {
      throw new Error("مرفوض: القناة دي مش ضمن القنوات اللي الطالب اختارها");
    }
    readable.push(trimmed);
  }
  return readable;
}

const SESSION_TTL_MS = 24 * 60 * 60 * 1_000;
const sessions = new Map<string, WhatsAppLinkSession>();

function nowIso(): string {
  return new Date().toISOString();
}

export function emptySession(studentKey: string, state: WhatsAppLinkState = "idle"): WhatsAppLinkSession {
  return {
    studentKey,
    state,
    qr: null,
    message: null,
    linkedAt: null,
    disconnectedAt: null,
    lastSyncAt: null,
    channels: [],
    selectedChannelIds: [],
    updatedAt: nowIso(),
  };
}

export function getSession(studentKey: string): WhatsAppLinkSession {
  const existing = sessions.get(studentKey);
  if (!existing) return emptySession(studentKey);
  if (Date.now() - Date.parse(existing.updatedAt) > SESSION_TTL_MS && existing.state !== "linked") {
    sessions.delete(studentKey);
    return emptySession(studentKey);
  }
  return existing;
}

function saveSession(session: WhatsAppLinkSession): WhatsAppLinkSession {
  const next = { ...session, updatedAt: nowIso() };
  sessions.set(next.studentKey, next);
  return next;
}

export function resetSessionsForTests(): void {
  sessions.clear();
}

/**
 * A linked device needs a long-lived socket, so the client that speaks the
 * WhatsApp protocol is a host concern, not something the web app can start by
 * itself. A host registers one here; until it does, the state is
 * `provider_unavailable` and the screen says so plainly.
 */
let registeredProvider: WhatsAppPairingProvider | null = null;

export function registerWhatsAppProvider(provider: WhatsAppPairingProvider | null): void {
  registeredProvider = provider;
}

export function createUnavailableProvider(reason: string): WhatsAppPairingProvider {
  const fail = async () => {
    throw new Error(reason);
  };
  return {
    id: "unavailable",
    available: () => false,
    startPairing: fail,
    pollPairing: fail,
    readChannels: async () => [],
    unlink: async () => undefined,
  };
}

export const PROVIDER_UNAVAILABLE_REASON =
  "ربط واتساب مش جاهز في النسخة دي. بنقرا قنوات واتساب من مصدر تاني، ويوتيوب شغال عادي من غير ربط.";

export function resolveProvider(): WhatsAppPairingProvider {
  return registeredProvider ?? createUnavailableProvider(PROVIDER_UNAVAILABLE_REASON);
}

export type WhatsAppLinkResult = {
  session: WhatsAppLinkSession;
  providerAvailable: boolean;
};

export async function startWhatsAppLink(
  studentKey: string,
  provider: WhatsAppPairingProvider,
): Promise<WhatsAppLinkResult> {
  if (!provider.available()) {
    const session = saveSession({
      ...getSession(studentKey),
      state: "provider_unavailable",
      message: PROVIDER_UNAVAILABLE_REASON,
      qr: null,
    });
    return { session, providerAvailable: false };
  }
  const pairing = await provider.startPairing(studentKey);
  const session = saveSession({
    ...getSession(studentKey),
    state: "awaiting_scan",
    message: null,
    qr: { value: pairing.qr, expiresAt: pairing.expiresAt },
    disconnectedAt: null,
  });
  return { session, providerAvailable: true };
}

export async function pollWhatsAppLink(
  studentKey: string,
  provider: WhatsAppPairingProvider,
): Promise<WhatsAppLinkResult> {
  const current = getSession(studentKey);
  if (!provider.available()) {
    return {
      session: saveSession({ ...current, state: "provider_unavailable", message: PROVIDER_UNAVAILABLE_REASON, qr: null }),
      providerAvailable: false,
    };
  }
  if (current.state === "idle") return { session: current, providerAvailable: true };

  const status = await provider.pollPairing(studentKey);
  if (status.state === "linked") {
    const channels = status.channels ?? current.channels;
    return {
      session: saveSession({
        ...current,
        state: "linked",
        qr: null,
        message: null,
        linkedAt: current.linkedAt ?? nowIso(),
        disconnectedAt: null,
        channels,
      }),
      providerAvailable: true,
    };
  }
  if (status.state === "disconnected") {
    // The session died. The content stops being presented as live and the
    // student is told to scan again — the QR is offered on the next start.
    return {
      session: saveSession({
        ...current,
        state: "disconnected",
        qr: null,
        message: "الربط اتقفل — صوّر QR تاني.",
        disconnectedAt: nowIso(),
        channels: current.channels,
      }),
      providerAvailable: true,
    };
  }
  return {
    session: saveSession({ ...current, state: "awaiting_scan", qr: status.qr ?? current.qr }),
    providerAvailable: true,
  };
}

export function selectWhatsAppChannels(
  studentKey: string,
  channelIds: string[],
): WhatsAppLinkSession {
  const current = getSession(studentKey);
  if (current.state !== "linked") {
    throw new Error("لازم تربط واتساب الأول قبل ما تختار القنوات");
  }
  const known = new Set(current.channels.map((channel) => channel.id));
  const selected = Array.from(new Set(channelIds.map((id) => id.trim()).filter(Boolean)));
  for (const id of selected) {
    if (!isChannelId(id)) throw new Error("مرفوض: مش قناة");
    if (!known.has(id)) throw new Error("القناة دي مش ظاهرة في حسابك");
  }
  return saveSession({ ...current, selectedChannelIds: selected });
}

export async function readWhatsAppChannelUpdates(
  studentKey: string,
  provider: WhatsAppPairingProvider,
): Promise<WhatsAppChannelMessage[]> {
  const current = getSession(studentKey);
  if (current.state !== "linked") return [];
  const readable = assertReadableChannels(current.selectedChannelIds, current.selectedChannelIds);
  if (!readable.length) return [];
  const messages = await provider.readChannels(studentKey, readable);
  saveSession({ ...current, lastSyncAt: nowIso() });
  return messages;
}

export async function unlinkWhatsApp(
  studentKey: string,
  provider: WhatsAppPairingProvider,
): Promise<WhatsAppLinkSession> {
  if (provider.available()) {
    try {
      await provider.unlink(studentKey);
    } catch {
      // An unlink that fails on the client side still clears our side: the
      // student asked for it, and the state must not keep claiming a link.
    }
  }
  return saveSession({
    ...getSession(studentKey),
    state: "idle",
    qr: null,
    message: null,
    linkedAt: null,
    disconnectedAt: null,
    lastSyncAt: null,
    channels: [],
    selectedChannelIds: [],
  });
}

/** What the screen shows about freshness: never a silent stale read. */
export function describeLinkFreshness(session: WhatsAppLinkSession): {
  live: boolean;
  line: string;
} {
  if (session.state === "linked") {
    return { live: true, line: "الربط شغال — القنوات المختارة بتتقرا." };
  }
  if (session.state === "disconnected") {
    const last = session.lastSyncAt ? new Date(session.lastSyncAt).toISOString() : null;
    return {
      live: false,
      line: last
        ? "الربط اتقفل — صوّر QR تاني. المحتوى اللي تحت من آخر ربط."
        : "الربط اتقفل — صوّر QR تاني.",
    };
  }
  if (session.state === "provider_unavailable") {
    return { live: false, line: PROVIDER_UNAVAILABLE_REASON };
  }
  if (session.state === "awaiting_scan") {
    return { live: false, line: "مستني مسح الـQR من واتساب." };
  }
  return { live: false, line: "واتساب مش مربوط. يوتيوب شغال عادي من غير ربط." };
}
