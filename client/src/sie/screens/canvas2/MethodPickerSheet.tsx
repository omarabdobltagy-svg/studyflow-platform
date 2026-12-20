import React from "react";
import { useQuery } from "@tanstack/react-query";
import { coreApiClient, type MethodRow } from "../../core/client";
import { useCoreActions } from "../../core/hooks";
import { Sheet } from "../../primitives";
import type { CanvasNode } from "./CanvasBoard";
import styles from "./MethodPicker.module.css";

/** Which of the library's methods fit this card: same kind of work. */
function fits(row: MethodRow, node: CanvasNode): boolean {
  const nodeKind = node.kind ?? "lesson";
  if (row.nodeKinds.length > 0 && !row.nodeKinds.includes(nodeKind)) return false;
  return true;
}

/**
 * «غيّر الطريقة» — the student's own override. The engine's pick stays the
 * default; this sheet is how he says otherwise, and the choice is written on the
 * server so his other devices agree.
 */
export function MethodPickerSheet({ node, onClose }: { node: CanvasNode | null; onClose: () => void }) {
  const { setNodeMethod } = useCoreActions();
  const { data, isLoading } = useQuery({
    queryKey: ["sie", "methods"],
    queryFn: () => coreApiClient.listMethods(),
    enabled: Boolean(node),
    staleTime: 5 * 60_000,
  });
  const rows = (data?.methods ?? []).filter((row) => (node ? fits(row, node) : false));
  return (
    <Sheet
      open={Boolean(node)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="غيّر الطريقة"
      description={node ? `${node.subjectName ?? ""} — ${node.title}` : ""}
      accent="signal"
    >
      <div className={styles.list} data-method-list>
        {isLoading ? <p className={styles.note}>بنجيب الطرق…</p> : null}
        {!isLoading && rows.length === 0 ? <p className={styles.note}>مفيش طرق تناسب الكارت ده.</p> : null}
        {rows.map((row) => {
          const current = node?.method?.methodId === row.id;
          return (
            <button
              key={row.id}
              type="button"
              className={styles.row}
              data-current={current ? "true" : undefined}
              disabled={setNodeMethod.isPending}
              onClick={() => {
                if (!node || current) {
                  onClose();
                  return;
                }
                setNodeMethod.mutate({ nodeId: node.id, methodId: row.id }, { onSuccess: () => onClose() });
              }}
            >
              <span className={styles.rowHead}>
                <span className={styles.name}>{row.nameAr}</span>
                <span className={styles.minutes}>{`${row.baseMinutes} د`}</span>
              </span>
              <span className={styles.oneLine}>{row.evidence ?? ""}</span>
              <span className={styles.meta}>{`${row.stepCount} خطوات`}{current ? " · دي اللي شغالة" : ""}</span>
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}

export default MethodPickerSheet;
