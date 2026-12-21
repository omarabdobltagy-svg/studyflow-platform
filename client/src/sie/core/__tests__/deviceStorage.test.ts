import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { clearLegacyDeviceVault, hasLegacyDeviceVault, LEGACY_VAULT_KEY } from "../deviceVault";
import { DEVICE_DATA_KEYS, CHAT_STORE_KEY, PLATFORM_READ_STATE_KEY } from "../deviceKeys";

/**
 * اللي بيتخزن على الجهاز: مفيش كلمة سر، واللي فيه بيتمسح مع الخروج.
 *
 * الملف ده بيحمي حاجتين اتصلحوا قبل الإطلاق:
 *   ١. الخزنة اللي كانت بتحفظ كلمة سر منصة الطالب كنص مكشوف، ومفيش حاجة كانت
 *      بتقراها. لو حد رجّع `setItem` للخزنة، الاختبار بيفشل.
 *   ٢. المحادثة وقراءة المنصات كانوا بيفضلوا على الجهاز بعد الخروج، فجهاز
 *      مشترك (مدرسة، مكتبة، موبايل الاخ) بيفضل فيه كلام الطالب اللي قبله.
 */

const root = process.cwd();
const read = (relative: string) => readFileSync(join(root, relative), "utf8");

/** localStorage صغير، عشان الملف يشتغل في node من غير متصفح. */
function withStorage<T>(seed: Record<string, string>, run: () => T): T {
  const store = new Map(Object.entries(seed));
  const fake = {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => void store.set(key, String(value)),
    removeItem: (key: string) => void store.delete(key),
    key: (index: number) => [...store.keys()][index] ?? null,
    get length() {
      return store.size;
    },
  };
  const holder = globalThis as unknown as { localStorage?: unknown };
  const previous = holder.localStorage;
  holder.localStorage = fake;
  try {
    return run();
  } finally {
    holder.localStorage = previous;
  }
}

describe("device storage", () => {
  it("never writes a platform password again", () => {
    const source = read("client/src/sie/core/deviceVault.ts");
    /* الملف بقى فيه مسح بس. أي كتابة ترجّع الخزنة دي. */
    expect(source).not.toContain("setItem");
    expect(source).not.toContain("secret");
  });

  it("deletes the old plaintext vault from a device that still has it", () => {
    withStorage({ [LEGACY_VAULT_KEY]: JSON.stringify({ c1: { identifier: "0100", secret: "hunter2" } }) }, () => {
      expect(hasLegacyDeviceVault()).toBe(true);
      clearLegacyDeviceVault();
      expect(hasLegacyDeviceVault()).toBe(false);
    });
  });

  it("is safe on a device that never had the vault", () => {
    withStorage({}, () => {
      expect(() => clearLegacyDeviceVault()).not.toThrow();
      expect(hasLegacyDeviceVault()).toBe(false);
    });
  });

  it("clears every key that holds student data on sign-out", () => {
    const auth = read("client/src/sie/core/auth.ts");
    /* القايمة واحدة، ومكانها deviceKeys. لو حد رجّع قايمة محلية في auth،
       المفتاح الجديد هيتنسى تاني. */
    expect(auth).toContain("for (const key of DEVICE_DATA_KEYS)");
    expect(auth).not.toContain("DEVICE_DRAFT_KEYS");
    expect(auth).toContain("clearLegacyDeviceVault()");
    /* والمفاتيح اللي فيها بيانات طالب لازم تكون في القايمة. */
    for (const key of [CHAT_STORE_KEY, PLATFORM_READ_STATE_KEY, "sie:start:flow:v1", "sie:plan-draft:v1", "sie-last-known-snapshot"]) {
      expect(DEVICE_DATA_KEYS, `${key} must be cleared on sign-out`).toContain(key);
    }
  });

  it("keeps the screens on the shared keys instead of their own copies", () => {
    expect(read("client/src/sie/screens/chat/ChatScreen.tsx")).toContain("const STORE_KEY = CHAT_STORE_KEY;");
    expect(read("client/src/sie/core/platforms.ts")).toContain("const READ_STATE_KEY = PLATFORM_READ_STATE_KEY;");
  });

  it("asks the student for no platform password anywhere in the connect flow", () => {
    const screen = read("client/src/sie/screens/platforms/PlatformsScreen.tsx");
    expect(screen).not.toContain("saveDeviceCredential");
    expect(screen).not.toContain("type={show");
    expect(screen).not.toContain("كلمة المرور");
  });
});
