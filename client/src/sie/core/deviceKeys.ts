/**
 * مفاتيح التخزين على الجهاز اللي فيها بيانات طالب (مش تفضيلات).
 *
 * كل واحد منها فيه حاجة تخص اللي فتح التطبيق: محادثة، قراءة منصة، خطة، مسودّة.
 * وجودها هنا مش تنظيم شكلي: قايمة الخروج (forgetDeviceDrafts في core/auth) لازم
 * تشيلها كلها، ولو مفتاح اتحط في مكان تاني واتنسى، بيانات طالب بتفضل على جهاز
 * مشترك. المصدر واحد، والمستخدمين بيستوردوا منه.
 *
 * المفاتيح اللي هنا متطابقة بالحرف مع اللي بتستخدمها الشاشات، والاختبار
 * (deviceKeys.test.ts) بيفشل لو شاشة كتبت مفتاح من عندها.
 */
export const CHAT_STORE_KEY = "sie:chat:v4";
export const PLATFORM_READ_STATE_KEY = "sie:platform-read-state:v1";
/** المسودّات اللي كانت معرّفة في core/auth قبل كده، مكانها هنا مع الباقي. */
export const FLOW_DRAFT_KEY = "sie:start:flow:v1";
export const PLAN_DRAFT_KEY = "sie:plan-draft:v1";
export const LAST_KNOWN_SNAPSHOT_KEY = "sie-last-known-snapshot";
export const DEMO_PROGRESS_KEY = "sie-demo-progress";

/** كل مفتاح فيه بيانات الطالب، وبيتشال لما يسجّل خروج أو حساب تاني يفتح الجهاز. */
export const DEVICE_DATA_KEYS: string[] = [
  CHAT_STORE_KEY,
  PLATFORM_READ_STATE_KEY,
  FLOW_DRAFT_KEY,
  PLAN_DRAFT_KEY,
  LAST_KNOWN_SNAPSHOT_KEY,
  DEMO_PROGRESS_KEY,
];
