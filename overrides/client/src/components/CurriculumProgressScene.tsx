import { useState } from "react";
import { StatusBadge, type StudyFlowStatus } from "@/components/design-system";

export type SceneNode = {
  nodeId: string;
  title: string;
  state: "completed" | "watched" | "review" | "gap" | "next" | "future" | "unmapped";
};

export type SceneBranch = {
  branchId: string;
  title: string;
  nodes: SceneNode[];
};

type Props = {
  branches: SceneBranch[];
  onSelectBranch: (branchId: string) => void;
};

const NODE_STATE_META: Record<
  SceneNode["state"],
  { label: string; badgeStatus: StudyFlowStatus }
> = {
  completed: { label: "ذاكرتها وفهمتها", badgeStatus: "completed" },
  watched: { label: "شاهدت الشرح ولم تسجل مذاكرتها", badgeStatus: "watched_only" },
  review: { label: "ذاكرتها لكنها تحتاج مراجعة", badgeStatus: "needs_review" },
  gap: { label: "لم تشاهدها داخل نطاق شرح المدرس", badgeStatus: "blocked" },
  next: { label: "الخطوة التالية حسب موضعك", badgeStatus: "in_progress" },
  unmapped: { label: "حالة مذاكرتها غير مسجلة", badgeStatus: "not_recorded" },
  future: { label: "نقطة لاحقة في المنهج", badgeStatus: "not_started" },
};

/**
 * Lightweight interactive RTL curriculum constellation map.
 * Replaces the WebGL Three.js scene with zero-lag keyboard & touch-accessible tracks.
 */
export default function CurriculumProgressScene({ branches, onSelectBranch }: Props) {
  const [focused, setFocused] = useState<{ branchTitle: string; node: SceneNode } | null>(null);

  if (!branches.length) return null;

  return (
    <div className="sf-curriculum-scene-wrap sf-map-canvas">
      <div
        className="sf-curriculum-scene-tracks"
        role="region"
        aria-label="خريطة تفاعلية لمسارات المنهج، اختر فرعًا أو نقطة لعرض حالتها."
      >
        {branches.map(branch => {
          const completedCount = branch.nodes.filter(node => node.state === "completed").length;
          return (
            <div key={branch.branchId} className="sf-curriculum-track-row">
              <div className="sf-curriculum-track-head">
                <button
                  type="button"
                  className="sf-curriculum-track-title"
                  onClick={() => onSelectBranch(branch.branchId)}
                >
                  {branch.title}
                </button>
                <span className="sf-curriculum-track-count num">
                  {completedCount}/{branch.nodes.length}
                </span>
              </div>

              <div className="sf-curriculum-node-rail" role="list" aria-label={branch.title}>
                {branch.nodes.map((node, index) => {
                  const meta = NODE_STATE_META[node.state];
                  return (
                    <button
                      key={node.nodeId}
                      type="button"
                      role="listitem"
                      data-state={node.state}
                      className="sf-curriculum-node-dot"
                      aria-label={`${node.title} — ${meta.label}`}
                      onMouseEnter={() => setFocused({ branchTitle: branch.title, node })}
                      onFocus={() => setFocused({ branchTitle: branch.title, node })}
                      onClick={() => {
                        setFocused({ branchTitle: branch.title, node });
                        onSelectBranch(branch.branchId);
                      }}
                    >
                      {index + 1}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <div className="sf-curriculum-scene-focus" aria-live="polite">
        {focused ? (
          <>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <b>{focused.node.title}</b>
              <span className="text-xs text-muted-foreground">({focused.branchTitle})</span>
            </div>
            <StatusBadge
              status={NODE_STATE_META[focused.node.state].badgeStatus}
              label={NODE_STATE_META[focused.node.state].label}
              size="sm"
            />
          </>
        ) : (
          <span>مرّر أو انقر على أي نقطة أو فرع لاختياره ومتابعة تفاصيله أسفل الصفحة.</span>
        )}
      </div>
    </div>
  );
}
