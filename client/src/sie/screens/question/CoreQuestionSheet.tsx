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
  const { answerQuestion } = useCoreActions();
  const q = snapshot?.pendingQuestion && (!questionId || snapshot.pendingQuestion.id === questionId)
    ? snapshot.pendingQuestion
    : snapshot?.pendingQuestion;

  const choose = async (choiceId: string) => {
    if (!q) {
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
      title={AR.coreQuestion.title}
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
                loading={answerQuestion.isPending}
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
