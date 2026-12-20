import React from "react";
import type { CoreBootstrapSnapshot } from "@core/types";
import { AR } from "../../copy/ar";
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
  const q = snapshot?.pendingQuestion && (!questionId || snapshot.pendingQuestion.id === questionId)
    ? snapshot.pendingQuestion
    : snapshot?.pendingQuestion;

  const choose = async (choiceId: string) => {
    if (!q) {
      onClose();
      return;
    }
    /* The energy check is his own record, not an answer to a plan question:
       it is written on the server so every device knows how today feels. */
    if (q.kind === "energy_checkin") {
      await checkinEnergy.mutateAsync({ level: Number(choiceId) as 1 | 2 | 3 });
      onClose();
      return;
    }
    await answerQuestion.mutateAsync({ questionId: q.id, choiceId });
    onClose();
  };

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
      {q && (
        <>
          <Card lifted>
            <p className="t-h3">{q.text}</p>
          </Card>

          <div style={{ display: "flex", flexDirection: "column", gap: "var(--s-2)" }}>
            {q.choices.map((c, idx) => (
              <Button
                key={c.id}
                variant={idx === 0 ? "primary" : "secondary"}
                fullWidth
                loading={answerQuestion.isPending || checkinEnergy.isPending}
                onClick={() => choose(c.id)}
              >
                {c.label}
              </Button>
            ))}
            <Button variant="quiet" fullWidth onClick={() => choose("unsure")}>
              {AR.coreQuestion.dismiss}
            </Button>
          </div>
        </>
      )}
    </Sheet>
  );
}
