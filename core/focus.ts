/**
 * Focus, chosen for the moment he is actually in.
 *
 * The list is his: pomodoro, 52/17, ninety-minute blocks, flowtime, timeboxing,
 * and the two-minute rule. "Eat the frog" is deliberately absent: it assumes a
 * student starting a fresh day, and he usually arrives after half the day is
 * gone. The app meets him where he is.
 *
 * The recommendation is a rule over facts the app already holds — how long the
 * item is, whether it is a lecture or a review, how the last days went — so it
 * can be explained in one sentence and cannot invent a number.
 */

export type FocusSystemId = "pomodoro" | "fifty_two" | "ninety" | "flowtime" | "timebox" | "two_minutes";

export interface FocusSystem {
  id: FocusSystemId;
  nameAr: string;
  /** One line: what it is, in his words. */
  summaryAr: string;
  /** Work length in minutes; null for flowtime, which has no fixed length. */
  workMin: number | null;
  breakMin: number | null;
  /** How many work blocks before a longer break, when the system has rounds. */
  roundsBeforeLongBreak: number | null;
  longBreakMin: number | null;
  adjustable: { workMin: boolean; breakMin: boolean; rounds: boolean };
}

export const FOCUS_SYSTEMS: FocusSystem[] = [
  {
    id: "pomodoro",
    nameAr: "بومودورو",
    summaryAr: "25 دقيقة شغل، 5 راحة، وكل 4 جلسات راحة أطول.",
    workMin: 25,
    breakMin: 5,
    roundsBeforeLongBreak: 4,
    longBreakMin: 15,
    adjustable: { workMin: true, breakMin: true, rounds: true },
  },
  {
    id: "fifty_two",
    nameAr: "52 / 17",
    summaryAr: "52 دقيقة شغل و17 راحة — أطول من بومودورو وأهدى في الدخول.",
    workMin: 52,
    breakMin: 17,
    roundsBeforeLongBreak: 3,
    longBreakMin: 30,
    adjustable: { workMin: true, breakMin: true, rounds: true },
  },
  {
    id: "ninety",
    nameAr: "بلوكات 90 دقيقة",
    summaryAr: "بلوك واحد طويل، وبعده راحة طويلة. للمحاضرات والمواد اللي بتحتاج غرق.",
    workMin: 90,
    breakMin: 20,
    roundsBeforeLongBreak: 2,
    longBreakMin: 40,
    adjustable: { workMin: true, breakMin: true, rounds: true },
  },
  {
    id: "flowtime",
    nameAr: "فلوتايم",
    summaryAr: "من غير مؤقت. بتشتغل لحد ما تحس إنك خلاص، والراحة بتطلع قد خُمس اللي اشتغلت.",
    workMin: null,
    breakMin: null,
    roundsBeforeLongBreak: null,
    longBreakMin: null,
    adjustable: { workMin: false, breakMin: false, rounds: false },
  },
  {
    id: "timebox",
    nameAr: "تايم بوكسينج",
    summaryAr: "بتحجز للحاجة ميعاد محدد في اليوم، وبتقفل لما الوقت يخلص حتى لو ما خلصتش.",
    workMin: 45,
    breakMin: 10,
    roundsBeforeLongBreak: null,
    longBreakMin: null,
    adjustable: { workMin: true, breakMin: true, rounds: false },
  },
  {
    id: "two_minutes",
    nameAr: "قاعدة الدقيقتين",
    summaryAr: "أي حاجة أقل من دقيقتين تتعمل حالًا، برة الخطة، ومش بتاخد جلسة.",
    workMin: 2,
    breakMin: null,
    roundsBeforeLongBreak: null,
    longBreakMin: null,
    adjustable: { workMin: false, breakMin: false, rounds: false },
  },
];

export interface FocusInput {
  /** The item he is on now, as the plan describes it. */
  title: string;
  kind: string;
  estimateMinutes: number;
  subjectName: string;
  /** Days in a row with nothing finished; the app already counts them. */
  missedStreak: number;
  /** His daily cap, when the plan has one. */
  capMinutes: number | null;
}

export interface FocusRecommendation {
  system: FocusSystem;
  /** Why this one, in one sentence, from the facts above. */
  whyAr: string;
  /** What to do in the break, and what not to do. */
  breakAr: string;
  /** A short first move, so the start is not the whole item. */
  firstMoveAr: string;
}

/**
 * The rules, in the order they win. Each returns the reason it was chosen, so
 * the screen never shows a recommendation without its sentence.
 */
export function recommendFocus(input: FocusInput): FocusRecommendation {
  const system = (id: FocusSystemId) => FOCUS_SYSTEMS.find((s) => s.id === id)!;

  if (input.estimateMinutes > 0 && input.estimateMinutes <= 2) {
    return {
      system: system("two_minutes"),
      whyAr: "الحاجة دي أقل من دقيقتين، فمش محتاجة جلسة — خلّصها دلوقتي وارجع للخطة.",
      breakAr: "مفيش راحة لحاجة بالحجم ده.",
      firstMoveAr: "افتحها وخلّصها قبل ما تفكر فيها.",
    };
  }

  if (input.missedStreak >= 2) {
    return {
      system: system("pomodoro"),
      whyAr: "آخر يومين مفيش حاجة خلصت، فأصغر بداية هي اللي هترجع السلسلة: 25 دقيقة واحدة.",
      breakAr: "في الراحة: قوم من مكانك واشرب مية. متفتحش تليفون ولا يوتيوب — الراحة القصيرة بتضيع فيهم.",
      firstMoveAr: "افتح أول حاجة في الدرس واقرا صفحة واحدة بس.",
    };
  }

  if (input.kind === "lecture" && input.estimateMinutes >= 45) {
    return {
      system: system("fifty_two"),
      whyAr: "محاضرة طويلة، فـ52 دقيقة بتخليك تدخل في الموضوع بدل ما تقطعه كل 25.",
      breakAr: "في الـ17: اتحرك، اشرب حاجة، وبصّ بعيد عن الشاشة. متبدأش حاجة جديدة في الراحة.",
      firstMoveAr: "شغّل المحاضرة من الدقيقة اللي وقفت عندها.",
    };
  }

  if (input.kind === "review" || input.kind === "homework") {
    return {
      system: system("pomodoro"),
      whyAr: "مراجعة أو واجب: جلسة قصيرة واضحة أحسن من بلوك طويل بتخرج منه نصّه.",
      breakAr: "في الراحة: امشي دقيقتين. متفتحش الشات — هيرجعك مش متحمس.",
      firstMoveAr: "اكتب أول سؤال أو أول نقطة هتراجعها.",
    };
  }

  if (input.capMinutes !== null && input.capMinutes >= 120) {
    return {
      system: system("ninety"),
      whyAr: "وقتك المتاح بيسمح ببلوك طويل، والدرس ده محتاج غرق مش تقسيم.",
      breakAr: "بعد الـ90: راحة 20 دقيقة بعيد عن الشاشة خالص، وبعدها بلوك تاني لو لسه فيه طاقة.",
      firstMoveAr: "حدّد الجزء اللي هتخلصه في البلوك ده واكتبه في سطر.",
    };
  }

  return {
    system: system("fifty_two"),
    whyAr: "ده أنسب حد وسط لطول الدرس ووقتك المتاح.",
    breakAr: "في الراحة: اتحرك وابعد عن الشاشة. متحولش الراحة لتصفح.",
    firstMoveAr: "اقرا عنوان الدرس وقول لنفسك إيه اللي هتعمله في الجلسة.",
  };
}
