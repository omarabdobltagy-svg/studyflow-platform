import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  Bot,
  Cpu,
  Loader2,
  Mic,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  User,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Streamdown } from "streamdown";

export type MessageMeta = {
  providerUsed?: string;
  modelUsed?: string;
  isDeterministicFallback?: boolean;
  workflowRunId?: number;
  workflowStatus?: string;
  proposalsCount?: number;
};

export type Message = {
  role: "system" | "user" | "assistant";
  content: string;
  meta?: MessageMeta;
};

export type AIChatBoxProps = {
  messages: Message[];
  onSendMessage: (content: string) => void;
  isLoading?: boolean;
  placeholder?: string;
  className?: string;
  height?: string | number;
  emptyStateMessage?: string;
  suggestedPrompts?: string[];
  /** Optional quick operational prompts bar shown above the composer for one-tap access */
  quickPrompts?: string[];
  inputAccessory?: ReactNode;
  inputActions?: ReactNode;
};

const DEFAULT_OPERATIONAL_PROMPTS = [
  "رتّب مهامي المتراكمة",
  "فحص استعداد الامتحانات",
  "حلّل الدروس المعلّقة",
];

function providerBadgeLabel(meta?: MessageMeta): string | null {
  if (!meta?.providerUsed) return null;
  if (meta.providerUsed === "deterministic_local") {
    return "محرك تشغيلي حتمي (صفر تكلفة)";
  }
  return meta.modelUsed ? `${meta.providerUsed} · ${meta.modelUsed}` : meta.providerUsed;
}

export function AIChatBox({
  messages,
  onSendMessage,
  isLoading = false,
  placeholder = "اكتب طلبك التشغيلي هنا (تنظيم مهام، فحص تعارضات، استعداد امتحان)...",
  className,
  height = "min(72dvh, 720px)",
  emptyStateMessage = "ابدأ بتشخيص وضعك الدراسي، ترتيب مهامك المتراكمة، أو فحص استعداد الامتحانات.",
  suggestedPrompts = DEFAULT_OPERATIONAL_PROMPTS,
  quickPrompts,
  inputAccessory,
  inputActions,
}: AIChatBoxProps) {
  const [input, setInput] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const shouldFollowScrollRef = useRef(true);

  const displayMessages = messages.filter(msg => msg.role !== "system");
  const composerQuickPrompts = quickPrompts ?? suggestedPrompts;

  const getScrollViewport = () =>
    scrollAreaRef.current?.querySelector(
      "[data-radix-scroll-area-viewport]",
    ) as HTMLDivElement | null;

  const scrollToBottom = (behavior: ScrollBehavior = "smooth") => {
    const viewport = getScrollViewport();
    if (!viewport) return;
    requestAnimationFrame(() => {
      viewport.scrollTo({ top: viewport.scrollHeight, behavior });
    });
  };

  useEffect(() => {
    const viewport = getScrollViewport();
    if (!viewport) return;
    const updateFollowState = () => {
      const remaining =
        viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight;
      shouldFollowScrollRef.current = remaining < 120;
    };
    viewport.addEventListener("scroll", updateFollowState, { passive: true });
    updateFollowState();
    return () => viewport.removeEventListener("scroll", updateFollowState);
  }, [displayMessages.length]);

  useEffect(() => {
    if (shouldFollowScrollRef.current) scrollToBottom("auto");
  }, [messages, isLoading]);

  const submitPrompt = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isLoading) return;
    shouldFollowScrollRef.current = true;
    onSendMessage(trimmed);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;
    submitPrompt(input);
    setInput("");
    scrollToBottom();
    textareaRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const toggleVoice = () => {
    const SpeechRecognition =
      (
        window as typeof window & {
          SpeechRecognition?: new () => any;
          webkitSpeechRecognition?: new () => any;
        }
      ).SpeechRecognition ||
      (window as typeof window & { webkitSpeechRecognition?: new () => any })
        .webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setVoiceError(
        "التعرّف الصوتي غير متاح في هذا المتصفح. جرّب Chrome أو اكتب رسالتك يدويًا.",
      );
      return;
    }
    if (isRecording) {
      recognitionRef.current?.stop();
      return;
    }
    setVoiceError(null);
    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;
    recognition.lang = "ar-EG";
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.onstart = () => setIsRecording(true);
    recognition.onresult = (event: any) => {
      const transcript = Array.from(
        event.results as ArrayLike<{ 0: { transcript: string } }>,
      )
        .map(result => result[0]?.transcript || "")
        .join(" ");
      setInput(transcript);
    };
    recognition.onerror = () => {
      setVoiceError(
        "تعذّر التقاط الصوت. تأكد من إذن الميكروفون ثم حاول مرة أخرى.",
      );
      setIsRecording(false);
    };
    recognition.onend = () => setIsRecording(false);
    recognition.start();
  };

  return (
    <div
      dir="rtl"
      className={cn(
        "sf-card flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-elevated)] text-[var(--sf-ink-primary)]",
        className,
      )}
      style={{ height }}
    >
      {/* Messages Area */}
      <div
        ref={scrollAreaRef}
        className="min-h-0 flex-1 overflow-hidden overscroll-contain"
      >
        {displayMessages.length === 0 ? (
          <div className="flex h-full flex-col justify-center overflow-y-auto overscroll-contain p-4 sm:p-6">
            <div className="mx-auto flex w-full max-w-xl flex-col items-center justify-center gap-5 text-center">
              <div className="flex size-14 items-center justify-center rounded-2xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)] shadow-sm">
                <Bot className="size-7" />
              </div>
              <div className="space-y-2">
                <span className="sf-wine-badge">مساعد تشغيلي غير تعليمي</span>
                <p className="text-sm leading-7 text-[var(--sf-ink-secondary)]">
                  {emptyStateMessage}
                </p>
              </div>

              {suggestedPrompts && suggestedPrompts.length > 0 && (
                <div
                  className="flex w-full flex-wrap justify-center gap-2"
                  aria-label="أوامر تشغيلية سريعة"
                >
                  {suggestedPrompts.map((prompt, index) => (
                    <button
                      key={index}
                      type="button"
                      onClick={() => submitPrompt(prompt)}
                      disabled={isLoading}
                      className="pressable min-h-[44px] rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--sf-ink-primary)] transition hover:border-[var(--sf-gold)] hover:bg-[var(--sf-gold-subtle)] disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <ScrollArea className="h-full overscroll-contain">
            <div className="flex flex-col space-y-4 p-3 sm:p-5">
              {displayMessages.map((message, index) => {
                const isLastMessage = index === displayMessages.length - 1;
                const isStreamingAssistant =
                  isLoading && isLastMessage && message.role === "assistant";
                const metaLabel = providerBadgeLabel(message.meta);

                return (
                  <div
                    key={index}
                    className={cn(
                      "flex min-w-0 gap-2.5 sm:gap-3",
                      message.role === "user"
                        ? "items-start justify-end"
                        : "items-start justify-start",
                    )}
                  >
                    {message.role === "assistant" && (
                      <div
                        className="mt-1 flex size-8 shrink-0 items-center justify-center rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                        aria-hidden="true"
                      >
                        <Sparkles className="size-4" />
                      </div>
                    )}

                    <div
                      className={cn(
                        "min-w-0 max-w-[88%] rounded-2xl px-3.5 py-2.5 sm:max-w-[82%] sm:px-4 sm:py-3",
                        message.role === "user"
                          ? "border border-[var(--sf-wine-border)] bg-[var(--sf-wine)] text-[#F5F2EC]"
                          : "border border-[var(--sf-border-default)] bg-[var(--sf-bg-surface)] text-[var(--sf-ink-primary)]",
                      )}
                    >
                      {message.role === "assistant" ? (
                        <div className="min-w-0 space-y-2">
                          {message.content ? (
                            <div className="prose prose-sm prose-invert max-w-none break-words text-sm leading-7 text-[var(--sf-ink-primary)]">
                              <Streamdown>{message.content}</Streamdown>
                            </div>
                          ) : isStreamingAssistant ? (
                            <span
                              className="inline-flex items-center gap-2 text-xs text-[var(--sf-ink-secondary)]"
                              role="status"
                            >
                              <Loader2 className="size-3.5 animate-spin text-[var(--sf-gold)]" />
                              جارٍ تحليل حالتك التشغيلية…
                            </span>
                          ) : null}

                          {metaLabel && (
                            <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--sf-border-subtle)] pt-2 text-[11px] text-[var(--sf-ink-secondary)]">
                              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] px-2 py-0.5">
                                <Cpu className="size-3 text-[var(--sf-gold)]" />
                                {metaLabel}
                              </span>
                              {typeof message.meta?.proposalsCount === "number" &&
                                message.meta.proposalsCount > 0 && (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-[var(--sf-state-warning-border)] bg-[var(--sf-state-warning-subtle)] px-2 py-0.5 text-[var(--sf-state-warning)]">
                                    <ShieldCheck className="size-3" />
                                    {message.meta.proposalsCount} مقترح بانتظار موافقتك
                                  </span>
                                )}
                            </div>
                          )}
                        </div>
                      ) : (
                        <p className="whitespace-pre-wrap break-words text-sm leading-6">
                          {message.content}
                        </p>
                      )}
                    </div>

                    {message.role === "user" && (
                      <div
                        className="mt-1 flex size-8 shrink-0 items-center justify-center rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-[var(--sf-ink-secondary)]"
                        aria-hidden="true"
                      >
                        <User className="size-4" />
                      </div>
                    )}
                  </div>
                );
              })}

              {isLoading && displayMessages[displayMessages.length - 1]?.role === "user" && (
                <div className="flex items-start gap-2.5 sm:gap-3">
                  <div
                    className="mt-1 flex size-8 shrink-0 items-center justify-center rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                    aria-hidden="true"
                  >
                    <Loader2 className="size-4 animate-spin" />
                  </div>
                  <div className="rounded-2xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-surface)] px-4 py-3 text-xs text-[var(--sf-ink-secondary)]">
                    جارٍ تشغيل مراحل التحليل التشغيلي وتجهيز المقترحات الآمنة…
                  </div>
                </div>
              )}
            </div>
          </ScrollArea>
        )}
      </div>

      {/* Quick Prompts Strip + Input Composer */}
      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-2.5 border-t border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-3 sm:p-4"
      >
        {displayMessages.length > 0 &&
          composerQuickPrompts &&
          composerQuickPrompts.length > 0 && (
            <div
              className="flex flex-wrap items-center gap-1.5"
              aria-label="أوامر تشغيلية سريعة"
            >
              {composerQuickPrompts.map((prompt, index) => (
                <button
                  key={index}
                  type="button"
                  disabled={isLoading}
                  onClick={() => submitPrompt(prompt)}
                  className="min-h-[34px] rounded-full border border-[var(--sf-border-default)] bg-[var(--sf-bg-elevated)] px-3 py-1 text-[11px] font-semibold text-[var(--sf-ink-secondary)] transition hover:border-[var(--sf-gold-border)] hover:text-[var(--sf-ink-primary)] disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}

        {inputAccessory ? (
          <div className="flex w-full flex-wrap items-center gap-2">
            {inputAccessory}
          </div>
        ) : null}

        <div className="flex items-end gap-2">
          <Textarea
            ref={textareaRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            aria-label="رسالة المساعد التشغيلي"
            className="min-h-[44px] max-h-32 min-w-0 flex-1 resize-none rounded-xl border-[var(--sf-border-default)] bg-[var(--sf-bg-elevated)] text-sm text-[var(--sf-ink-primary)] placeholder:text-[var(--sf-ink-muted)]"
            rows={1}
          />
          {inputActions}
          <Button
            type="button"
            size="icon"
            variant="outline"
            onClick={toggleVoice}
            disabled={isLoading}
            aria-label={isRecording ? "إيقاف التسجيل الصوتي" : "تحويل الصوت إلى نص"}
            className={cn(
              "h-[44px] w-[44px] shrink-0 rounded-xl border-[var(--sf-border-default)] bg-[var(--sf-bg-elevated)]",
              isRecording &&
                "border-[var(--sf-state-danger-border)] bg-[var(--sf-state-danger-subtle)] text-[var(--sf-state-danger)]",
            )}
          >
            {isRecording ? (
              <Square className="size-4 fill-current" />
            ) : (
              <Mic className="size-4" />
            )}
          </Button>
          <Button
            type="submit"
            size="icon"
            disabled={!input.trim() || isLoading}
            aria-label="إرسال الطلب التشغيلي"
            className="sf-btn-gold h-[44px] w-[44px] shrink-0 rounded-xl p-0"
          >
            {isLoading ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Send className="size-4" />
            )}
          </Button>
        </div>
      </form>

      {voiceError && (
        <p
          role="status"
          className="border-t border-[var(--sf-state-danger-border)] bg-[var(--sf-state-danger-subtle)] px-4 py-2 text-xs text-[var(--sf-state-danger)]"
        >
          {voiceError}
        </p>
      )}
    </div>
  );
}
