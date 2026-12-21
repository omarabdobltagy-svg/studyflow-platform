import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { deleteAccountData, type D1Like } from "./d1-store";

/**
 * حذف الحساب لازم يمسح كل جدول فيه صف بيخص الحساب.
 *
 * السياسة بتقول للطالب «لما تمسح حسابك، الحساب وبياناته بيتمسحوا على طول»،
 * والجملة دي كانت مش صح: جداول اتضافت بعد `deleteAccountData` (توكّن
 * الاسترجاع، تأكيد البريد، عدّاد الموديل، سجل الأخطاء) وفضلت فيها صفوف بتشاور
 * على حساب مش موجود. الاختبار ده بيمنع التكرار: بيقرا الـmigrations، وكل جدول
 * فيه عمود بيخص الحساب لازم يظهر في قايمة المسح.
 *
 * الاستثناءات مكتوبة بالاسم، ومحدودة:
 *   - accounts: بيتشال آخر سطر في الدالة، بعد ما كل حاجة بتخصه تخلص.
 *   - device_trials: الصف بيفضل عشان نفس الجهاز ما ياخدش تجربة جديدة، وبصمة
 *     المتصفح اللي جواه بتتشال (UPDATE مش DELETE). الاستثناء ده مذكور في
 *     سياسة الخصوصية بنفس الكلام.
 */

/** الجداول اللي بتخص حساب، مقروءة من الـmigrations نفسها مش من الذاكرة. */
function accountScopedTables(): string[] {
  const dir = join(process.cwd(), "migrations");
  const tables = new Set<string>();
  for (const file of readdirSync(dir)) {
    if (!file.endsWith(".sql")) continue;
    const sql = readFileSync(join(dir, file), "utf8");
    const blocks = sql.split(/CREATE TABLE IF NOT EXISTS/i).slice(1);
    for (const block of blocks) {
      const name = block.trim().split(/[\s(]/)[0].replace(/"/g, "");
      const body = block.slice(0, block.indexOf(");") + 2);
      if (/\b(user_id|account_id|student_key|identifier_key)\b/.test(body)) tables.add(name);
    }
  }
  return [...tables].sort();
}

function fakeDb(): { db: D1Like; statements: string[] } {
  const statements: string[] = [];
  const db: D1Like = {
    prepare(query: string) {
      const record = {
        bind(..._values: unknown[]) {
          statements.push(query.replace(/\s+/g, " ").trim());
          return record;
        },
        async first() {
          return null;
        },
        async run() {
          return {};
        },
        async all() {
          return { results: [] };
        },
      };
      return record;
    },
    async batch() {
      return [];
    },
  };
  return { db, statements };
}

describe("deleting an account", () => {
  it("removes a row from every table that belongs to the account", async () => {
    const { db, statements } = fakeDb();
    await deleteAccountData(db, "acc-1", "+201000000000");
    const joined = statements.join("\n");

    const exceptions = new Set(["accounts", "device_trials"]);
    const missing = accountScopedTables().filter(
      (table) => !exceptions.has(table) && !new RegExp(`DELETE FROM ${table}\\b`).test(joined),
    );
    expect(missing, `tables left behind when an account is deleted: ${missing.join(", ")}`).toEqual([]);
  });

  it("keeps the device's trial row but drops the browser fingerprint in it", async () => {
    const { db, statements } = fakeDb();
    await deleteAccountData(db, "acc-1", "+201000000000");
    const update = statements.find((sql) => sql.startsWith("UPDATE device_trials"));
    expect(update, "the device trial row must lose its ua_hint").toBeTruthy();
    expect(update).toContain("ua_hint = NULL");
  });

  it("deletes the account row itself, and does it last", async () => {
    const { db, statements } = fakeDb();
    await deleteAccountData(db, "acc-1", "+201000000000");
    const accountDelete = statements.findIndex((sql) => sql.startsWith("DELETE FROM accounts"));
    expect(accountDelete).toBe(statements.length - 1);
  });

  it("never touches a row that belongs to another account", async () => {
    const { db, statements } = fakeDb();
    await deleteAccountData(db, "acc-1", "+201000000000");
    /* كل جملة بتتحادد بمفتاح واحد، ومفيش جملة بتحذف جدول كله. */
    for (const sql of statements) {
      expect(sql).not.toMatch(/DELETE FROM \w+\s*$/);
      expect(sql).toMatch(/\?1/);
    }
  });
});
