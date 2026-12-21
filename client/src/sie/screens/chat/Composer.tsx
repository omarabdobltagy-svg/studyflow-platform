import React, { useEffect, useRef } from "react";
import { ArrowLeft, FileText, Mic, Paperclip, Square, X } from "lucide-react";
import type { ExtractedFile } from "../../core/fileText";
import { sizeLabel } from "../../core/fileText";
import { useVoice, recordingClock } from "./useVoice";
import styles from "./Composer.module.css";

/**
 * What the student writes, says, or attaches.
 *
 * Three ways in, one place: the words he types, the words he says (written into
 * the box as he speaks, so he can fix a word before sending), and the file he
 * hands over. None of them sends anything by itself.
 */
export interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  attachments: ExtractedFile[];
  extracting: boolean;
  onPick: (files: FileList | null) => void;
  onRemove: (index: number) => void;
  planMode: boolean;
  onTogglePlanMode: () => void;
  streaming: boolean;
  onSend: () => void;
  onStop: () => void;
  errorAr: string | null;
  onDismissError: () => void;
  /** The empty state's «دي خطتي» card opens this same picker. */
  attachRef?: React.MutableRefObject<() => void>;
}

export function Composer(props: ComposerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const baseTextRef = useRef("");

  useEffect(() => {
    if (!props.attachRef) return;
    props.attachRef.current = () => inputRef.current?.click();
  }, [props.attachRef]);

  const voice = useVoice((text, isFinal) => {
    const base = baseTextRef.current;
    const merged = isFinal ? `${base}${text}`.trim() : `${base}${text}`.trimEnd();
    props.onChange(merged);
  });

  // The box grows with the sentence instead of scrolling a two-line window.
  useEffect(() => {
    const node = textareaRef.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${Math.min(node.scrollHeight, 132)}px`;
  }, [props.value]);

  const startVoice = () => {
    baseTextRef.current = props.value.trim() ? `${props.value.trim()} ` : "";
    props.onDismissError();
    void voice.start();
  };

  const canSend = !props.streaming && (props.value.trim().length > 0 || props.attachments.length > 0);

  return (
    <div className={styles.shell}>
      {/* Above the box, not under it: at 360px the note under the composer sat
          off the bottom edge, so a refused microphone looked like a dead button. */}
      {(props.errorAr || voice.errorAr || props.extracting) && (
        <div className={styles.note} role={props.errorAr || voice.errorAr ? "alert" : "status"}>
          {props.extracting ? "بقرا الملف…" : (props.errorAr ?? voice.errorAr)}
        </div>
      )}
      <div className={styles.composer} data-recording={voice.recording ? "true" : undefined}>
        {props.attachments.length > 0 && (
          <div className={styles.chips}>
            {props.attachments.map((file, index) => (
              <span key={`${file.meta.name}-${index}`} className={styles.chip}>
                <FileText size={14} strokeWidth={1.7} aria-hidden="true" />
                <span className={styles.chipName}>{file.meta.name}</span>
                <span className={styles.chipSize}>{sizeLabel(file.meta.size)}</span>
                <button
                  type="button"
                  className={styles.chipX}
                  onClick={() => props.onRemove(index)}
                  aria-label={`شيل ${file.meta.name}`}
                >
                  <X size={11} strokeWidth={2.4} aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
        )}

        {props.planMode && (
          <div className={styles.planRow}>
            <span className={styles.planChip}>
              دي خطتي · هقارنها بخطة المنصة
              <button
                type="button"
                className={styles.chipX}
                onClick={props.onTogglePlanMode}
                aria-label="اقفل وضع الخطة"
              >
                <X size={11} strokeWidth={2.4} aria-hidden="true" />
              </button>
            </span>
          </div>
        )}

        {voice.recording ? (
          <div className={styles.recording}>
            <div className={styles.bars} aria-hidden="true">
              {[0.35, 0.6, 0.9, 1, 0.7, 0.95, 0.5, 0.75, 0.4].map((factor, index) => (
                <i key={index} style={{ height: `${8 + Math.round(26 * Math.min(1, voice.level * factor + 0.12))}px` }} />
              ))}
            </div>
            <span className={styles.timer}>{recordingClock(voice.elapsedMs)}</span>
            <span className={styles.live}>{props.value.trim() || "اتكلم… أنا بسمعك"}</span>
            <button type="button" className={styles.stopBtn} onClick={voice.stop} aria-label="وقّف التسجيل">
              <Square size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <textarea
            ref={textareaRef}
            className={styles.textarea}
            value={props.value}
            onChange={(event) => props.onChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                if (canSend) props.onSend();
              }
            }}
            placeholder="اكتب سؤالك… أو دوس المايك واتكلم"
            rows={1}
            aria-label="رسالتك"
          />
        )}

        <div className={styles.row}>
          {!props.planMode && (
            <button type="button" className={styles.planToggle} onClick={props.onTogglePlanMode}>
              خطتي
            </button>
          )}
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".pdf,.docx,.txt,.md,.csv,image/png,image/jpeg,image/webp"
            className={styles.fileInput}
            onChange={(event) => {
              props.onPick(event.target.files);
              if (inputRef.current) inputRef.current.value = "";
            }}
          />
          <button
            type="button"
            className={styles.iconBtn}
            onClick={() => inputRef.current?.click()}
            aria-label="إرفاق ملف أو صورة"
            disabled={props.extracting || props.streaming}
          >
            <Paperclip size={20} strokeWidth={1.7} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={styles.iconBtn}
            onClick={voice.recording ? voice.stop : startVoice}
            aria-label={voice.recording ? "وقّف التسجيل" : "اتكلم"}
            aria-pressed={voice.recording}
            disabled={props.streaming}
          >
            <Mic size={20} strokeWidth={1.7} aria-hidden="true" />
          </button>

          {props.streaming ? (
            <button type="button" className={styles.send} onClick={props.onStop} aria-label="وقّف الرد">
              <Square size={17} strokeWidth={2} aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              className={styles.send}
              onClick={props.onSend}
              disabled={!canSend}
              aria-label="إرسال"
            >
              <ArrowLeft size={21} strokeWidth={1.9} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {voice.recording && <div className={styles.note}>الكلام بيتكتب قدامك — تقدر توقف في أي وقت</div>}
    </div>
  );
}
