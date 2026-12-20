import React from "react";
import { useQuery } from "@tanstack/react-query";
import { coreApiClient, type CustomMethodRow, type MethodRow } from "../../core/client";
import { useCoreActions } from "../../core/hooks";
import { Sheet } from "../../primitives";
import type { CanvasNode } from "./CanvasBoard";
import { MethodEditor } from "./MethodEditor";
import styles from "./MethodPicker.module.css";
import { arTitle } from "../../copy/ar";

const AR = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
const num = (value: string | number) => String(value).replace(/[0-9]/g, (d) => AR[Number(d)]);

/** Which of the library's methods fit this card: same kind of work. */
function fits(row: MethodRow, node: CanvasNode): boolean {
  const nodeKind = node.kind ?? "lesson";
  if (row.nodeKinds.length > 0 && !row.nodeKinds.includes(nodeKind)) return false;
  return true;
}

/**
 * «غيّر الطريقة» — طرق المكتبة، وطرقه هو فوقها بعلامة «طريقتي».
 * الاختيار والكتابة بيتحفظوا على السيرفر، فالتليفون التاني بيشوف نفس الحاجة.
 */
export function MethodPickerSheet({ node, onClose }: { node: CanvasNode | null; onClose: () => void }) {
  const { setNodeMethod, deleteCustomMethod } = useCoreActions();
  /* undefined = القايمة، null = طريقة جديدة، غير كده = بنعدّل طريقته. */
  const [editing, setEditing] = React.useState<CustomMethodRow | null | undefined>(undefined);
  const { data, isLoading, refetch } = useQuery({
    queryKey: ["sie", "methods"],
    queryFn: () => coreApiClient.listMethods(),
    enabled: Boolean(node),
    staleTime: 60_000,
  });
  React.useEffect(() => {
    if (!node) setEditing(undefined);
  }, [node]);
  const own = data?.custom ?? [];
  const rows = (data?.methods ?? []).filter((row) => (node ? fits(row, node) : false));
  const pick = (methodId: string) => {
    if (!node) return;
    setNodeMethod.mutate({ nodeId: node.id, methodId }, { onSuccess: () => onClose() });
  };
  const title = editing === undefined ? "غيّر الطريقة" : editing ? "عدّل طريقتك" : "اعمل طريقة";

  return (
    <Sheet
      open={Boolean(node)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={title}
      description={node ? `${node.subjectName ?? ""} — ${arTitle(node.title)}` : ""}
      accent="signal"
    >
      {editing !== undefined ? (
        <MethodEditor
          node={node}
          initial={editing}
          onCancel={() => setEditing(undefined)}
          onSaved={(methodId) => {
            setEditing(undefined);
            void refetch();
            pick(methodId);
          }}
        />
      ) : (
        <div className={styles.list} data-method-list>
          <div className={styles.sectionHead}>
            <span className={styles.sectionTitle}>طريقتي</span>
            <button type="button" className={styles.newBtn} onClick={() => setEditing(null)} data-new-method>
              اعمل طريقة
            </button>
          </div>
          {own.length === 0 ? (
            <p className={styles.note}>لسه مفيش طريقة من عندك — اكتبها بنفسك، أو احكيها بالعامية وأنا هرتبها.</p>
          ) : (
            own.map((row) => {
              const current = node?.method?.methodId === row.id;
              return (
                <div key={row.id} className={styles.row} data-current={current ? "true" : undefined} data-own-method>
                  <button type="button" className={styles.rowMain} disabled={setNodeMethod.isPending} onClick={() => pick(row.id)}>
                    <span className={styles.rowHead}>
                      <span className={styles.name}>
                        {row.nameAr}
                        <span className={styles.ownBadge}>طريقتي</span>
                      </span>
                      <span className={styles.minutes}>{`${num(row.minutes)} دقيقة`}</span>
                    </span>
                    <span className={styles.meta}>
                      {`${num(row.stepCount)} خطوات`}
                      {current ? " · دي اللي شغالة" : ""}
                    </span>
                  </button>
                  <div className={styles.rowTools}>
                    <button type="button" className={styles.toolBtn} onClick={() => setEditing(row)}>
                      عدّل
                    </button>
                    <button
                      type="button"
                      className={styles.toolBtn}
                      disabled={deleteCustomMethod.isPending}
                      onClick={() => deleteCustomMethod.mutate({ methodId: row.id })}
                    >
                      امسح
                    </button>
                  </div>
                </div>
              );
            })
          )}

          <div className={styles.sectionHead}>
            <span className={styles.sectionTitle}>مكتبة الطرق</span>
          </div>
          {isLoading ? <p className={styles.note}>بنجيب الطرق…</p> : null}
          {!isLoading && rows.length === 0 ? <p className={styles.note}>مفيش طرق تناسب الكارت ده.</p> : null}
          {/* «غير محدد»: مفيش طريقة — الكارت بيفضل لوحده و«خلصت» تحته. */}
          <button
            type="button"
            className={styles.row}
            data-current={node?.methodChoice === "none" ? "true" : undefined}
            disabled={setNodeMethod.isPending}
            onClick={() => {
              if (!node) return;
              pick("none");
            }}
            data-method-none
          >
            <span className={styles.rowHead}>
              <span className={styles.name}>غير محدد</span>
            </span>
            <span className={styles.oneLine} dir="rtl">من غير خطوات — لو مش عايز طريقة على الكارت ده</span>
            <span className={styles.meta}>{node?.methodChoice === "none" ? "دي اللي شغالة" : "مفيش خطوات"}</span>
          </button>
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
                  pick(row.id);
                }}
              >
                <span className={styles.rowHead}>
                  <span className={styles.name}>{row.nameAr}</span>
                  <span className={styles.minutes}>{`${row.baseMinutes} دقيقة`}</span>
                </span>
                {/* إمتى تستخدمها بالعربي وبس: مفيش أسماء دراسات لاتيني في القايمة. */}
                <span className={styles.oneLine} dir="rtl">{row.whenToUse ?? ""}</span>
                <span className={styles.meta}>
                  {`${num(row.stepsCount?.full ?? row.stepCount)} خطوات`}
                  {row.stepsCount ? ` (${num(row.stepsCount.quick)} مضغوطة)` : ""}
                  {current ? " · دي اللي شغالة" : ""}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </Sheet>
  );
}

export default MethodPickerSheet;
