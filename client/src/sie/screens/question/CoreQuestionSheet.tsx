import React from "react";
import type { CoreBootstrapSnapshot } from "@core/types";
import { AR, arDigits } from "../../copy/ar";
import { useCoreActions } from "../../core/hooks";
import { Button, Card, Sheet } from "../../primitives";

export function CoreQuestionSheet({
  questionId,
  snapshot,
  onClose,
}: {
  questionId: string | null;
  snapshot: CoreBootstrapSnapshot | undefined;
  onClose: () => void;
}) {
  const { answerQuestion, checkinEnergy } = useCoreActions();
  /* أي رفض من السيرفر لازم يبان: شيب فضل برتقالي على ٤٠٤ أسوأ من زرار ميت،
     لأنه بيوهم الطالب إنه اختار. */
  const [errorAr, setErrorAr] = React.useState<string | null>(null);
  const q = snapshot?.pendingQuestion && (!questionId || snapshot.pendingQuestion.id === questionId)
    ? snapshot.pendingQuestion
    : snapshot?.pendingQuestion;

  const choose = async (choiceId: string) => {
    setErrorAr(null);
    if (!q) {
      onClose();
      return;
    }
    /* The energy check is his own record, not an answer to a plan question:
       it is written on the server so every device knows how today feels. */
    if (q.kind === "energy_checkin") {
      try {
        await checkinEnergy.mutateAsync({ level: Number(choiceId) as 1 | 2 | 3 });
      } catch (err) {
        setErrorAr(err instanceof Error ? err.message.split("|")[0] : "مش قادرين نحفظ طاقتك دلوقتي");
        return;
      }
      onClose();
      return;
    }
    try {
      await answerQuestion.mutateAsync({ questionId: q.id, choiceId });
    } catch (err) {
      setErrorAr(err instanceof Error ? err.message.split("|")[0] : "مش قادرين نسجّل الإجابة دلوقتي");
      return;
    }
    onClose();
  };

  if (typeof window !== "undefined" && q?.kind === "energy_checkin") {
    // TEMP: says whether the numbers reached the sheet at all.
    console.log("energyOptions", (snapshot?.settings as { energyOptions?: unknown })?.energyOptions, "kind", q.kind, "choices", q.choices.map((c) => c.id).join(","));
  }

  return (
    <Sheet
      open={Boolean(questionId)}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={q?.kind === "energy_checkin" ? "طاقتك النهاردة" : AR.coreQuestion.title}
      description={q?.contextLabel ?? AR.coreQuestion.title}
      accent="signal"
    >
      {errorAr ? (
        <p role="alert" style={{ color: "var(--danger, #E5484D)", marginBlock: "0 var(--s-2)" }}>
          {errorAr}
        </p>
      ) : null}
      {q && (
        <>
          <Card lifted>
            <p className="t-h3">{q.text}</p>
          </Card>

          <div style={{ display: "flex", flexDirection: "column", gap: "var(--s-2)" }}>
            {q.choices.map((c, idx) => {
              /* «عالية» لوحدها مش معلومة: الرقم جنبها هو اللي بيقول نتيجتها،
                 ومن نفس قاعدة المحرك (settings.energyOptions). */
              const minutes =
                q.kind === "energy_checkin"
                  ? (snapshot?.settings as { energyOptions?: { level: number; minutes: number }[] })
                      .energyOptions?.find((option) => String(option.level) === c.id)?.minutes
                  : undefined;
              return (
                <Button
                  key={c.id}
                  variant={idx === 0 ? "primary" : "secondary"}
                  fullWidth
                  loading={answerQuestion.isPending || checkinEnergy.isPending}
                  onClick={() => choose(c.id)}
                >
                  {typeof minutes === "number" ? `${c.label} · ${arDigits(minutes)} دقيقة` : c.label}
                </Button>
              );
            })}
            <Button variant="quiet" fullWidth onClick={() => choose("unsure")}>
              {AR.coreQuestion.dismiss}
            </Button>
          </div>
        </>
      )}
    </Sheet>
  );
}
