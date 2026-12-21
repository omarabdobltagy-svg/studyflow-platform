import { isOwnedByCurrentAccount, ownerStamp } from "../../core/deviceOwner";
import { CHAT_STORE_KEY } from "../../core/deviceKeys";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  CalendarDays,
  Check,
  FileText,
  List,
  Pin,
  Plus,
  Sparkles,
  Target,
  TrendingUp,
  X,
} from "lucide-react";
import { arDigits, arTitle } from "../../copy/ar";
import { useBootstrap } from "../../core/hooks";
import {
  newMessageId,
  splitPlanBlock,
  streamChat,
  type ChatAttachmentPayload,
  type ChatMessage,
  type StreamOutcome,
} from "../../core/chatClient";
import { extractFile, sizeLabel, type ExtractedFile } from "../../core/fileText";
import { Composer } from "./Composer";
import { MessageBody } from "./MessageBody";
import { PlanApplyBar, PlanReview } from "./PlanReview";
import { applyPlanOps, type ApplyOutcome } from "./applyPlanOps";
import styles from "./ChatScreen.module.css";

/**
 * «المساعد» — the default conversation is the memory, and the other chats feed it.
 *
 * There is one long conversation that never closes and never gets deleted: it
 * is the student's memory, and the page always opens where he stopped. A new
 * chat is a real chat — it has a title, it sits in the list, he can keep
 * working in it and read it later — but it is temporary as memory: when it is
 * closed (he starts another one, or presses «خلصت»), the model writes its
 * summary, that summary appears as a visible line inside the default
 * conversation, and the chat stays in the list marked «اتلخّص» without feeding
 * the memory any more.
 *
 * What the model is told is the accumulated summaries plus the last few turns —
 * never a raw archive. Nothing closes on a timer: a thought is not interrupted
 * because a minute went by.
 */

/** The default conversation: pinned, permanent, the memory. */
const MAIN_ID = "main";
/** How many turns of the default conversation stay verbatim. The rest is summary. */
const MEMORY_TURNS = 12;
/** A hard ceiling on those turns in characters: one plan proposal is five
    ordinary replies, so a count alone does not bound the request. */
const RECENT_CHAR_BUDGET = 8000;
/** The summary is one growing line; past this it stops being a summary. */
const SUMMARY_CHAR_BUDGET = 2500;
/** The request budget, in estimated tokens. The fallback model's window is
    8k, and that is the window that decides — the primary model's is wide, so
    sizing on it would break exactly when the key falls over. */
const SEND_TOKEN_BUDGET = 6000;
/** Shorter replies appear at once: pacing them only makes a quick answer feel slow. */
const PACE_MIN_CHARS = 400;
/** A long reply is spread over about this long, whatever its length. */
const PACE_TARGET_MS = 5000;
const PACE_MIN_RATE = 400;
const PACE_MAX_RATE = 1200;
/* Chips the composer holds at once. More than this and the box is a wall. */
const MAX_ATTACHMENTS = 6;
/* المفتاح من core/deviceKeys: قايمة الخروج لازم تعرفه عشان تمسح المحادثة من
   جهاز مشترك. */
const STORE_KEY = CHAT_STORE_KEY;
/* Every earlier key is dropped, not carried over. A conversation that still
   holds an answer from before a numbers fix shows the student two different
   figures for the same question in one thread, and one contradiction is enough
   to stop him trusting every other number on the page. */
const RETIRED_KEYS = ["sie:chat:v1", "sie:chat:v2", "sie:chat:v3"];

interface Chat {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  /** Folded into the default conversation: still readable, no longer memory. */
  summarized: boolean;
  messages: ChatMessage[];
}

interface ChatStore {
  chats: Chat[];
  activeId: string;
}

function newMainChat(): Chat {
  const now = Date.now();
  return { id: MAIN_ID, title: "المحادثة الأساسية", createdAt: now, updatedAt: now, summarized: false, messages: [] };
}

function loadStore(): ChatStore {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ChatStore & { owner?: string | null };
      /* A conversation on this device belongs to the account that had it. A
         shared phone must not show the last student's chat to the next one,
         and it must not reach the model as context either. No stamp means it
         predates this and belongs to nobody: drop it. */
      if (!isOwnedByCurrentAccount(parsed.owner)) {
        localStorage.removeItem(STORE_KEY);
        return { chats: [newMainChat()], activeId: MAIN_ID };
      }
      if (Array.isArray(parsed.chats) && parsed.chats.length) {
        const chats = parsed.chats.map((chat) => ({
          ...chat,
          messages: Array.isArray(chat.messages) ? chat.messages.map((m) => ({ ...m, streaming: false })) : [],
        }));
        const main = chats.find((chat) => chat.id === MAIN_ID) ?? newMainChat();
        return {
          chats: [main, ...chats.filter((chat) => chat.id !== MAIN_ID)],
          activeId: parsed.activeId && chats.some((chat) => chat.id === parsed.activeId) ? parsed.activeId : MAIN_ID,
        };
      }
    }
    for (const key of RETIRED_KEYS) {
      try {
        localStorage.removeItem(key);
      } catch {
        /* nothing to free */
      }
    }
  } catch {
    /* an unreadable store is a fresh start, not a broken page */
  }
  return { chats: [newMainChat()], activeId: MAIN_ID };
}

function saveStore(store: ChatStore) {
  try {
    localStorage.setItem(
      STORE_KEY,
      JSON.stringify({
        owner: ownerStamp(),
        activeId: store.activeId,
        chats: store.chats.map((chat) =>
          chat.id === MAIN_ID
            ? { ...chat, messages: trimMain(chat.messages) }
            : chat,
        ),
      }),
    );
  } catch {
    /* a refused store is not worth a broken screen */
  }
}

function charsOf(message: ChatMessage): number {
  const names = message.attachments?.reduce((total, file) => total + file.name.length, 0) ?? 0;
  return message.text.length + names;
}

/**
 * The last few turns, bounded twice: by count and by characters.
 *
 * The oldest whole message goes first and nothing is ever cut mid-sentence:
 * half a proposal read by the model is worse than not sending it.
 */
function recentWithinBudget(messages: ChatMessage[]): ChatMessage[] {
  const turns = messages.filter((message) => message.kind !== "summary").slice(-MEMORY_TURNS);
  const kept: ChatMessage[] = [];
  let total = 0;
  for (let index = turns.length - 1; index >= 0; index -= 1) {
    const chars = charsOf(turns[index]);
    if (kept.length > 0 && total + chars > RECENT_CHAR_BUDGET) break;
    kept.unshift(turns[index]);
    total += chars;
  }
  return kept;
}

/** One summary (the merged one) plus the last few turns. */
function trimMain(messages: ChatMessage[]): ChatMessage[] {
  const summaries = messages.filter((message) => message.kind === "summary").slice(-1);
  return [...summaries, ...recentWithinBudget(messages)];
}

function estimateTokens(text: string): number {
  /* Arabic tokenises heavier than English; dividing by two is the safe side. */
  return Math.ceil(text.length / 2);
}

/**
 * What actually goes to the model: the summary, then as many recent turns as
 * the request budget allows. If even one turn does not fit, the summary goes
 * alone — the conversation keeps working, the memory carries it.
 */
function buildRequest(summary: string, turns: ChatMessage[]): { role: "user" | "assistant"; text: string }[] {
  const memory = summary ? `ذاكرة المحادثة الأساسية:\n${summary}` : "";
  const picked = turns
    .filter((message) => message.text.trim().length > 0)
    .map((message) => ({ role: message.role as "user" | "assistant", text: message.text }));
  const cost = (list: { text: string }[]) =>
    estimateTokens(memory) + list.reduce((total, turn) => total + estimateTokens(turn.text), 0);
  while (picked.length > 1 && cost(picked) > SEND_TOKEN_BUDGET) picked.shift();
  const base = memory ? [{ role: "user" as const, text: memory }] : [];
  if (cost(picked) > SEND_TOKEN_BUDGET) return base;
  return [...base, ...picked];
}

function memoryText(messages: ChatMessage[]): string {
  return messages
    .filter((message) => message.kind === "summary")
    .map((message) => message.text.trim())
    .filter(Boolean)
    .join("\n");
}

function daysWord(days: number): string {
  if (days === 1) return "يوم";
  if (days === 2) return "يومين";
  if (days >= 3 && days <= 10) return "أيام";
  return "يوم";
}

export default function ChatScreen() {
  const { data: snapshot } = useBootstrap();
  const queryClient = useQueryClient();

  const [store, setStore] = useState<ChatStore>(() => loadStore());
  const [listOpen, setListOpen] = useState(false);
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<ExtractedFile[]>([]);
  const [extracting, setExtracting] = useState(false);
  const [planMode, setPlanMode] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [folding, setFolding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [flashId, setFlashId] = useState<string | null>(null);

  /* The reveal: what the model has sent so far, and how much of it is painted.
     A network chunk can carry several frames at once; applying them one by one
     in the same tick is a single React render, which is how a live answer ends
     up appearing in one piece. So the text is painted at a readable pace on
     animation frames — never more than has actually arrived. */
  const receivedRef = useRef("");
  const shownRef = useRef(0);
  const rafRef = useRef(0);
  /* Pacing is for the eye, not for the wire: the model's text lands in under a
     second, and painting it that fast reads as a jump, not as writing. */
  const paceRef = useRef({ start: 0, base: 0 });
  const flushRef = useRef(false);
  const revealWaitRef = useRef<(() => void) | null>(null);

  const threadRef = useRef<HTMLElement>(null);
  const pinnedRef = useRef(true);
  const controllerRef = useRef<AbortController | null>(null);
  const attachRef = useRef<() => void>(() => undefined);
  /* Set in the same tick as the first tap on إرسال, so a second tap that lands
     before React re-renders cannot start a second request. */
  const sendingRef = useRef(false);
  const planCardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    saveStore(store);
  }, [store]);

  const active = useMemo(
    () => store.chats.find((chat) => chat.id === store.activeId) ?? store.chats[0],
    [store],
  );
  const isMain = active.id === MAIN_ID;
  const visible = useMemo(
    () => (isMain ? trimMain(active.messages) : active.messages),
    [active.messages, isMain],
  );

  const patchChat = useCallback((id: string, patch: (chat: Chat) => Chat) => {
    setStore((previous) => ({
      ...previous,
      chats: previous.chats.map((chat) => (chat.id === id ? patch(chat) : chat)),
    }));
  }, []);

  const appendTo = useCallback(
    (id: string, messages: ChatMessage[]) => {
      patchChat(id, (chat) => ({ ...chat, messages: [...chat.messages, ...messages], updatedAt: Date.now() }));
    },
    [patchChat],
  );

  const patchMessage = useCallback(
    (id: string, messageId: string, patch: Partial<ChatMessage>) => {
      patchChat(id, (chat) => ({
        ...chat,
        messages: chat.messages.map((message) => (message.id === messageId ? { ...message, ...patch } : message)),
      }));
    },
    [patchChat],
  );

  const paint = useCallback((chatId: string, messageId: string) => {
    rafRef.current = 0;
    const target = receivedRef.current;
    if (shownRef.current >= target.length) {
      const waiter = revealWaitRef.current;
      revealWaitRef.current = null;
      waiter?.();
      return;
    }
    let next = target.length;
    if (target.length >= PACE_MIN_CHARS && !flushRef.current) {
      const now = performance.now();
      if (!paceRef.current.start) paceRef.current = { start: now, base: shownRef.current };
      /* A long reply is spread over roughly PACE_TARGET_MS whatever its length,
         so a burst of 2000 characters reads as writing instead of a jump, and a
         6000-character one does not crawl. */
      const rate = Math.min(
        PACE_MAX_RATE,
        Math.max(PACE_MIN_RATE, target.length / (PACE_TARGET_MS / 1000)),
      );
      const want = paceRef.current.base + Math.floor(((now - paceRef.current.start) * rate) / 1000);
      next = Math.min(target.length, Math.max(shownRef.current + 1, want));
    }
    shownRef.current = next;
    const visible = target.slice(0, shownRef.current);
    setStore((previous) => ({
      ...previous,
      chats: previous.chats.map((chat) =>
        chat.id === chatId
          ? {
              ...chat,
              messages: chat.messages.map((message) =>
                message.id === messageId ? { ...message, text: visible } : message,
              ),
            }
          : chat,
      ),
    }));
    /* The thread follows the reply as it grows. Without this the text was only
       scrolled to the bottom when a whole message was added, so the end of a
       reply sat below the fold until the student scrolled by hand. */
    const node = threadRef.current;
    if (node && pinnedRef.current) node.scrollTop = node.scrollHeight;
    if (shownRef.current < target.length) {
      rafRef.current = requestAnimationFrame(() => paint(chatId, messageId));
    } else {
      const waiter = revealWaitRef.current;
      revealWaitRef.current = null;
      waiter?.();
    }
  }, []);

  /* The wire going quiet is not the end of the reveal: the last chunk can carry
     half the answer. Waiting here is what stops the tail of a long reply from
     landing in one piece after the pacing already did its work. */
  const finishReveal = useCallback(
    (chatId: string, messageId: string, total: number) =>
      new Promise<void>((resolve) => {
        if (shownRef.current >= total) {
          resolve();
          return;
        }
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          resolve();
        };
        revealWaitRef.current = done;
        if (!rafRef.current) rafRef.current = requestAnimationFrame(() => paint(chatId, messageId));
        /* Cosmetic work must never hold the message open. */
        window.setTimeout(() => {
          flushRef.current = true;
          if (!rafRef.current) rafRef.current = requestAnimationFrame(() => paint(chatId, messageId));
          done();
        }, PACE_TARGET_MS + 2000);
      }),
    [paint],
  );

  const scrollToBottom = useCallback((smooth = false) => {
    const node = threadRef.current;
    if (!node) return;
    node.scrollTo({ top: node.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  }, []);

  useEffect(() => {
    pinnedRef.current = true;
    scrollToBottom();
  }, [store.activeId, scrollToBottom]);

  useEffect(() => {
    if (pinnedRef.current) scrollToBottom();
  }, [visible.length, scrollToBottom]);

  /* The thread stays pinned to its bottom while the student has not scrolled
     away. A reply that grows after the last scroll — a wrapped line, a loaded
     font, a plan card — used to push its own end below the fold. The observer
     follows the content, not the event that changed it. */
  useEffect(() => {
    const node = threadRef.current;
    const inner = node?.firstElementChild as HTMLElement | null;
    if (!node || !inner || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (pinnedRef.current) node.scrollTop = node.scrollHeight;
    });
    observer.observe(inner);
    return () => observer.disconnect();
  }, []);

  const onThreadScroll = () => {
    const node = threadRef.current;
    if (!node) return;
    const atBottom = node.scrollHeight - node.scrollTop - node.clientHeight < 140;
    /* Scrolling away means the student is reading something else: the rest of
       the answer appears at once instead of trickling under his eyes. */
    if (pinnedRef.current && !atBottom) flushRef.current = true;
    pinnedRef.current = atBottom;
  };

  /* خطوات النهاردة زي ما بتترسم بالظبط، ودقايقها مجموعها منها. */
  const todayNodes = useMemo(() => {
    const day = snapshot?.plan.days.find((d) => d.date === snapshot.todayIso) ?? null;
    return day?.nodes ?? [];
  }, [snapshot]);

  const facts = useMemo(() => {
    if (!snapshot) return null;
    const subjects = snapshot.progress.bySubject.filter((row) => row.totalLessons > 0);
    const today = snapshot.plan.days.find((day) => day.date === snapshot.todayIso) ?? null;
    const dated = snapshot.exams
      .filter((exam) => exam.hasExactDate && exam.dateIso)
      .sort((a, b) => (a.dateIso as string).localeCompare(b.dateIso as string));
    const nextDated = dated.find((exam) => (exam.dateIso as string) >= snapshot.todayIso) ?? dated[0] ?? null;
    const approx = snapshot.exams.find((exam) => !exam.hasExactDate) ?? null;
    const daysTo = nextDated?.dateIso
      ? Math.round(
          (Date.parse(`${nextDated.dateIso}T00:00:00Z`) - Date.parse(`${snapshot.todayIso}T00:00:00Z`)) / 86_400_000,
        )
      : null;
    return { subjects, today, nextDated, approx, daysTo };
  }, [snapshot]);

  const pickFiles = useCallback(
    async (files: FileList | null) => {
      if (!files || !files.length) return;
      setExtracting(true);
      setError(null);
      const incoming = Array.from(files);
      /* Every file is either a chip or a reason. Cutting the list at four in
         silence made a plan he attached look sent when it never left the phone. */
      const room = Math.max(0, MAX_ATTACHMENTS - attachments.length);
      const accepted: ExtractedFile[] = [];
      const failures: string[] = [];
      if (incoming.length > room) {
        failures.push(`أقصى عدد ${arDigits(MAX_ATTACHMENTS)} ملفات في الرسالة — ${arDigits(incoming.length - room)} من الملفات مش هتتبعت.`);
      }
      for (const file of incoming.slice(0, room)) {
        try {
          accepted.push(await extractFile(file));
        } catch (failure) {
          failures.push((failure as Error).message);
        }
      }
      if (accepted.length) setAttachments((previous) => [...previous, ...accepted].slice(0, MAX_ATTACHMENTS));
      /* Every reason, not the first one: three files failing with one message
         reads as one file failing. */
      if (failures.length) setError(failures.join(" · "));
      setExtracting(false);
    },
    [attachments.length],
  );

  const send = useCallback(
    async (override?: string) => {
      const text = (override ?? input).trim();
      if (sendingRef.current || streaming || folding) return;
      if (!text && !attachments.length) return;
      /* «دي خطتي» without a plan compares an empty sheet: it answered with a
         list of «مش عندي» instead of asking for the file. */
      if (planMode && !attachments.length && text.length < 60) {
        setError("دي خطتي محتاجة الخطة نفسها — ارفعها كملف أو الصقها في الرسالة، وبعدها أقارنها بخطة المنصة.");
        return;
      }
      sendingRef.current = true;

      const chatId = active.id;
      const userMessage: ChatMessage = {
        id: newMessageId("u"),
        role: "user",
        text,
        at: Date.now(),
        attachments: attachments.map((file) => file.meta),
        mode: planMode ? "plan" : "chat",
      };
      const assistantId = newMessageId("a");
      const assistantMessage: ChatMessage = {
        id: assistantId,
        role: "assistant",
        text: "",
        at: Date.now(),
        streaming: true,
        mode: planMode ? "plan" : "chat",
      };

      const memory = isMain ? memoryText(active.messages) : "";
      const history = buildRequest(memory, [...visible, userMessage]);

      const payloads: ChatAttachmentPayload[] = attachments.map((file) => file.payload);

      appendTo(chatId, [userMessage, assistantMessage]);
      // A new chat names itself from the first thing he says in it.
      if (!isMain && active.messages.length === 0 && text) {
        patchChat(chatId, (chat) => ({ ...chat, title: text.slice(0, 48) }));
      }
      setInput("");
      setAttachments([]);
      setError(null);
      setStreaming(true);
      setPlanMode(false);
      pinnedRef.current = true;

      const controller = new AbortController();
      controllerRef.current = controller;
      receivedRef.current = "";
      shownRef.current = 0;
      paceRef.current = { start: 0, base: 0 };
      flushRef.current = false;

      /* A send that dies on a thrown request would leave the guard closed for
         the rest of the session: one network hiccup and إرسال stops working. */
      const outcome = await streamChat({
        messages: history,
        attachments: payloads,
        mode: userMessage.mode === "plan" ? "plan" : "chat",
        signal: controller.signal,
        onDelta: (delta) => {
          receivedRef.current += delta;
          if (!rafRef.current) rafRef.current = requestAnimationFrame(() => paint(chatId, assistantId));
        },
        onModel: (model) => patchMessage(chatId, assistantId, { model }),
      }).catch(
        (): StreamOutcome => ({ ok: false, errorAr: "الاتصال اتقطع قبل آخر الرد، جرّب تاني." }),
      );

      controllerRef.current = null;
      const fullText = receivedRef.current;
      /* A cut-off answer is not worth pacing: it appears at once, with its mark. */
      if (!outcome.ok) flushRef.current = true;
      await finishReveal(chatId, assistantId, fullText.length);
      setStreaming(false);

      if (!outcome.ok) {
        /* Whatever arrived stays on screen: a half answer the student can read
           is worth more than an empty bubble, and it says that it stopped. */
        patchMessage(chatId, assistantId, {
          streaming: false,
          error: outcome.errorAr ?? null,
          interrupted: Boolean(fullText.trim()),
        });
        sendingRef.current = false;
        return;
      }
      // The plan block is parsed from the finished text: half a JSON block is
      // not a proposal.
      setStore((previous) => ({
        ...previous,
        chats: previous.chats.map((chat) =>
          chat.id !== chatId
            ? chat
            : {
                ...chat,
                messages: chat.messages.map((message) => {
                  if (message.id !== assistantId) return message;
                  const split = splitPlanBlock(fullText);
                  const decisions: Record<number, "accept" | "reject"> = {};
                  split.ops.forEach((_op, index) => {
                    decisions[index] = "accept";
                  });
                  return {
                    ...message,
                    text: split.prose || fullText,
                    ops: split.ops,
                    recommendations: split.recommendations,
                    decisions,
                    streaming: false,
                  };
                }),
              },
        ),
      }));
      sendingRef.current = false;
    },
    [active, appendTo, attachments, finishReveal, folding, input, isMain, patchChat, patchMessage, planMode, streaming, visible],
  );

  const stop = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setStreaming(false);
  }, []);

  /**
   * Closing a temporary chat: its summary lands inside the default conversation
   * as a visible line, and the chat itself stays in the list, marked.
   */
  const foldChat = useCallback(
    async (chatId: string) => {
      const chat = store.chats.find((entry) => entry.id === chatId);
      if (!chat || chat.id === MAIN_ID || folding) return;
      const said = chat.messages.filter((message) => message.kind !== "summary" && message.text.trim().length > 0);
      if (!said.length) {
        patchChat(chatId, (entry) => ({ ...entry, summarized: true }));
        return;
      }
      setFolding(true);
      const main = store.chats.find((entry) => entry.id === MAIN_ID) ?? newMainChat();

      let summaryText = "";
      const outcome = await streamChat({
        messages: buildRequest("", said),
        attachments: [],
        mode: "summary",
        summary: memoryText(main.messages) || undefined,
        signal: new AbortController().signal,
        onDelta: (delta) => {
          summaryText += delta;
        },
      });
      setFolding(false);
      if (!outcome.ok || !summaryText.trim()) return;

      /* One summary, not a pile: the merged one replaces what came before it,
         and it is cut at the last line that fits instead of mid-sentence. */
      let merged = summaryText.trim();
      if (merged.length > SUMMARY_CHAR_BUDGET) {
        const cut = merged.slice(0, SUMMARY_CHAR_BUDGET);
        const boundary = Math.max(cut.lastIndexOf("\n"), cut.lastIndexOf("."), cut.lastIndexOf("،"));
        merged = (boundary > SUMMARY_CHAR_BUDGET * 0.6 ? cut.slice(0, boundary) : cut).trim();
      }
      const line: ChatMessage = {
        id: newMessageId("s"),
        role: "assistant",
        kind: "summary",
        text: merged,
        at: Date.now(),
      };
      setStore((previous) => ({
        ...previous,
        chats: previous.chats.map((entry) => {
          if (entry.id === MAIN_ID) {
            const kept = entry.messages.filter((message) => message.kind !== "summary");
            return { ...entry, messages: [...kept, line], updatedAt: Date.now() };
          }
          if (entry.id === chatId) return { ...entry, summarized: true };
          return entry;
        }),
      }));
      setFlashId(line.id);
      window.setTimeout(() => setFlashId(null), 2600);
    },
    [folding, patchChat, store.chats],
  );

  const startChat = useCallback(async () => {
    if (folding) return;
    /* A new chat opened over a reply in flight used to abort the stream and
       leave nothing behind. The reply that arrived stays, marked, before the
       new chat opens. */
    if (streaming) stop();
    if (!isMain && active.messages.length > 0 && !active.summarized) {
      await foldChat(active.id);
    }
    stop();
    const now = Date.now();
    const chat: Chat = {
      id: newMessageId("c"),
      title: "محادثة جديدة",
      createdAt: now,
      updatedAt: now,
      summarized: false,
      messages: [],
    };
    setStore((previous) => ({ chats: [previous.chats[0], chat, ...previous.chats.slice(1)], activeId: chat.id }));
    setListOpen(false);
    setPlanMode(false);
    setError(null);
  }, [active.id, active.messages.length, active.summarized, foldChat, folding, isMain, stop]);

  const openChat = useCallback((id: string) => {
    stop();
    setStore((previous) => ({ ...previous, activeId: id }));
    setListOpen(false);
    setError(null);
  }, [stop]);

  const pendingPlan = useMemo(() => {
    for (let index = visible.length - 1; index >= 0; index -= 1) {
      const message = visible[index];
      if (message.role !== "assistant") continue;
      if (!message.ops || !message.ops.length) continue;
      if (message.applied) continue;
      return message;
    }
    return null;
  }, [visible]);

  const acceptedCount = pendingPlan
    ? (pendingPlan.ops ?? []).filter((_op, index) => (pendingPlan.decisions ?? {})[index] !== "reject").length
    : 0;

  const decide = useCallback(
    (messageId: string, index: number, decision: "accept" | "reject") => {
      patchChat(active.id, (chat) => ({
        ...chat,
        messages: chat.messages.map((message) =>
          message.id === messageId
            ? { ...message, decisions: { ...(message.decisions ?? {}), [index]: decision } }
            : message,
        ),
      }));
    },
    [active.id, patchChat],
  );

  const apply = useCallback(async () => {
    if (!pendingPlan || !snapshot || applying) return;
    setApplying(true);
    let outcome: ApplyOutcome;
    try {
      outcome = await applyPlanOps({ ops: pendingPlan.ops ?? [], decisions: pendingPlan.decisions ?? {}, snapshot });
    } catch {
      outcome = { applied: 0, failed: ["الخطة"] };
    }
    setApplying(false);
    patchMessage(active.id, pendingPlan.id, { applied: outcome });
    await queryClient.invalidateQueries({ queryKey: ["sie", "bootstrap"] });
  }, [active.id, applying, patchMessage, pendingPlan, queryClient, snapshot]);

  useEffect(() => {
    if (!pendingPlan) return;
    const card = planCardRef.current;
    if (!card) return;
    const timer = window.setTimeout(() => card.scrollIntoView({ block: "start", behavior: "smooth" }), 120);
    return () => window.clearTimeout(timer);
  }, [pendingPlan?.id]);

  const empty = visible.length === 0;
  const others = store.chats.filter((chat) => chat.id !== MAIN_ID);

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <Link to="/horizon" className={styles.back} aria-label="رجوع للمحور">
          <ArrowRight size={20} strokeWidth={1.8} aria-hidden="true" />
        </Link>
        <div className={styles.titles}>
          <h1>{isMain ? "المساعد" : active.title}</h1>
          <p className={styles.sub}>
            <span className={styles.dot} data-live={streaming || folding ? "true" : undefined} aria-hidden="true" />
            {folding ? "بيلخّص المحادثة…" : streaming ? "بيكتب…" : isMain ? "المحادثة الأساسية — ذاكرتك" : "محادثة مؤقتة"}
          </p>
        </div>
        <button type="button" className={styles.iconBtn} onClick={() => setListOpen(true)} aria-label="المحادثات">
          <List size={19} strokeWidth={1.7} aria-hidden="true" />
        </button>
        <button type="button" className={styles.iconBtn} onClick={() => void startChat()} aria-label="محادثة جديدة">
          <Plus size={19} strokeWidth={1.7} aria-hidden="true" />
        </button>
      </header>

      <main className={styles.thread} ref={threadRef} onScroll={onThreadScroll}>
        <div className={styles.col}>
          {!isMain && (
            <div className={styles.branchBar}>
              <span>محادثة مؤقتة — لما تقفلها هتتلخّص في المحادثة الأساسية وتفضل مقروءة هنا</span>
              <button
                type="button"
                className={styles.branchDone}
                onClick={() => void foldChat(active.id)}
                disabled={folding || active.summarized}
              >
                <Check size={15} strokeWidth={2} aria-hidden="true" />
                {active.summarized ? "اتلخّصت" : folding ? "بيلخّص…" : "خلصت"}
              </button>
            </div>
          )}

          {empty ? (
            <div className={styles.empty}>
              <div className={styles.hero}>
                <h2>إيه اللي محتاجه دلوقتي؟</h2>
                <p>
                  {facts ? (
                    <>
                      أنا شايف خطتك: <b>{arDigits(facts.subjects.length)} مواد</b>
                      {facts.nextDated?.dateIso && facts.daysTo !== null ? (
                        <>
                          ، أقرب امتحان{" "}
                          <b>
                            {facts.nextDated.subjectName} بعد {arDigits(facts.daysTo)} {daysWord(facts.daysTo)}
                          </b>
                        </>
                      ) : facts.approx ? (
                        <>
                          ، أقرب امتحان{" "}
                          <b>
                            {facts.approx.subjectName} — {facts.approx.dateLabel} (تقديري)
                          </b>
                        </>
                      ) : null}
                      {facts.today && facts.today.nodes.length > 0 ? (
                        <>
                          ، والنهارده <b>{arDigits(facts.today.nodes.length)} خطوات</b>
                        </>
                      ) : null}
                      .
                    </>
                  ) : (
                    "اسألني عن خطتك، أو ارفع خطتك وأنا أقارنها بخطة المنصة."
                  )}
                </p>
              </div>

              <div className={styles.cards}>
                <button
                  type="button"
                  className={`${styles.card} ${styles.cardPrimary}`}
                  onClick={() => {
                    setPlanMode(true);
                    attachRef.current();
                  }}
                >
                  <FileText className={styles.cardIcon} size={19} strokeWidth={1.7} aria-hidden="true" />
                  <span>
                    <span className={styles.cardTitle}>دي خطتي — عدّلها</span>
                    <span className={styles.cardDesc}>ارفع ملف أو اكتبها، وأنا أقارنها بخطة المنصة وأقولك الفرق</span>
                  </span>
                </button>
                <button type="button" className={styles.card} onClick={() => void send("أذاكر إيه النهاردة؟")}>
                  <Target className={styles.cardIcon} size={19} strokeWidth={1.7} aria-hidden="true" />
                  <span>
                    <span className={styles.cardTitle}>أذاكر إيه النهاردة؟</span>
                    <span className={styles.cardDesc}>
                      {facts?.today
                        ? `${arDigits(facts.today.nodes.length)} خطوات`
                        : "خطوات النهاردة من خطتك"}
                    </span>
                  </span>
                </button>
                <button type="button" className={styles.card} onClick={() => void send("أنا متأخر في إيه؟")}>
                  <TrendingUp className={styles.cardIcon} size={19} strokeWidth={1.7} aria-hidden="true" />
                  <span>
                    <span className={styles.cardTitle}>أنا متأخر في إيه؟</span>
                    <span className={styles.cardDesc}>المواد اللي ورا المنهج، وأقربها للامتحان</span>
                  </span>
                </button>
                <button type="button" className={styles.card} onClick={() => void send("امتحاني امتى؟")}>
                  <CalendarDays className={styles.cardIcon} size={19} strokeWidth={1.7} aria-hidden="true" />
                  <span>
                    <span className={styles.cardTitle}>امتحاني امتى؟</span>
                    <span className={styles.cardDesc}>التواريخ المؤكدة والتقديرية، والفرق بينهم</span>
                  </span>
                </button>
              </div>

              {facts?.today && todayNodes.length > 0 && (
                <div className={styles.today}>
                  {/* كل الخطوات بتترسم، والإجمالي بيتجمع منها هي نفسها — مش رقم
                      تاني بيتحسب في مكان مختلف، ولا صفوف بتتشال من غير ما تتقال. */}
                  <div className={styles.todayHead}>
                    <span>النهاردة في خطتك</span>
                    <span>
                      {arDigits(todayNodes.length)} خطوات
                    </span>
                  </div>
                  {todayNodes.map((node) => (
                    <div key={node.id} className={styles.todayRow}>
                      <span className={styles.todayMark} aria-hidden="true" />
                      <span className={styles.todayTitle}>{arTitle(node.title)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            visible.map((message) => {
              if (message.kind === "summary") {
                return (
                  <div key={message.id} className={styles.summary} data-flash={flashId === message.id ? "true" : undefined}>
                    <div className={styles.summaryHead}>
                      <span>ملخص محادثة اتلخّصت</span>
                      <span>دخل ذاكرة المحادثة الأساسية</span>
                    </div>
                    <p>{arDigits(message.text)}</p>
                  </div>
                );
              }
              if (message.role === "user") {
                return (
                  <div key={message.id} className={styles.userMessage}>
                    <div className={styles.bubble}>
                      {message.text ? <span>{message.text}</span> : null}
                      {message.attachments?.map((file, fileIndex) => (
                        <span key={fileIndex} className={styles.attachment}>
                          <FileText size={15} strokeWidth={1.7} aria-hidden="true" />
                          <b>{file.name}</b>
                          <span className={styles.attachmentSize}>{sizeLabel(file.size)}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                );
              }
              const hasPlan = Boolean(
                (message.ops && message.ops.length) || (message.recommendations && message.recommendations.length),
              );
              return (
                <div key={message.id} className={styles.aiMessage}>
                  <div className={styles.who}>
                    <span className={styles.whoMark}>مِحور</span>
                    <span aria-hidden="true">·</span>
                    <span>{message.streaming ? "بيكتب…" : "دلوقتي"}</span>
                  </div>
                  {message.text ? (
                    <div>
                      <MessageBody text={message.text} />
                      {message.streaming && <span className={styles.cursor} aria-hidden="true" />}
                    </div>
                  ) : message.streaming ? (
                    <div className={styles.thinking}>
                      <span className={styles.cursor} aria-hidden="true" />
                    </div>
                  ) : null}

                  {message.interrupted && !message.error && !message.streaming && (
                    <div className={styles.interruptedLine}>
                      <span>الرد اتقطع قبل ما يخلص. اللي وصل فوق زي ما هو.</span>
                    </div>
                  )}

                  {message.error && (
                    <div className={styles.errorBox}>
                      <span>{message.error}</span>
                      <button type="button" className={styles.retry} onClick={() => void send()}>
                        جرّب تاني
                      </button>
                    </div>
                  )}

                  {hasPlan && snapshot && !message.streaming && (
                    <div ref={message.id === pendingPlan?.id ? planCardRef : undefined}>
                      <PlanReview
                        ops={message.ops ?? []}
                        recommendations={message.recommendations ?? []}
                        decisions={message.decisions ?? {}}
                        onDecide={(opIndex, decision) => decide(message.id, opIndex, decision)}
                        snapshot={snapshot}
                      />
                    </div>
                  )}

                  {message.applied && (
                    <div className={styles.appliedLine}>
                      <Sparkles size={14} strokeWidth={1.7} aria-hidden="true" />
                      <span>
                        {message.applied.failed.length === 0
                          ? `اتطبّق ${arDigits(message.applied.applied)} تعديل على خطتك`
                          : `اتطبّق ${arDigits(message.applied.applied)} · فشل: ${message.applied.failed.join("، ")}`}
                      </span>
                      <Link to="/horizon" className={styles.appliedLink}>
                        شوف الخطة
                      </Link>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </main>

      <div className={styles.footer}>
        {pendingPlan && !pendingPlan.streaming && (
          <PlanApplyBar
            count={acceptedCount}
            applying={applying}
            applied={pendingPlan.applied ?? null}
            onApply={() => void apply()}
          />
        )}
        <Composer
          value={input}
          onChange={setInput}
          attachments={attachments}
          extracting={extracting}
          onPick={(files) => void pickFiles(files)}
          onRemove={(index) => setAttachments((previous) => previous.filter((_file, at) => at !== index))}
          planMode={planMode}
          onTogglePlanMode={() => setPlanMode((previous) => !previous)}
          streaming={streaming}
          onSend={() => void send()}
          onStop={stop}
          errorAr={error}
          onDismissError={() => setError(null)}
          attachRef={attachRef}
        />
      </div>

      {listOpen && (
        <div className={styles.sheetLayer} role="dialog" aria-modal="true" aria-label="المحادثات">
          <button type="button" className={styles.sheetScrim} onClick={() => setListOpen(false)} aria-label="اقفل" />
          <div className={styles.sheet}>
            <div className={styles.sheetHead}>
              <b>المحادثات</b>
              <button type="button" className={styles.iconBtn} onClick={() => setListOpen(false)} aria-label="اقفل">
                <X size={18} strokeWidth={1.8} aria-hidden="true" />
              </button>
            </div>
            <div className={styles.sheetList}>
              <button
                type="button"
                className={styles.chatRow}
                data-active={active.id === MAIN_ID ? "true" : undefined}
                onClick={() => openChat(MAIN_ID)}
              >
                <span className={styles.chatPin} aria-hidden="true">
                  <Pin size={14} strokeWidth={1.8} />
                </span>
                <span className={styles.chatMain}>
                  <span className={styles.chatTitle}>المحادثة الأساسية</span>
                  <span className={styles.chatMeta}>
                    ذاكرتك · {arDigits(trimMain(active.id === MAIN_ID ? active.messages : store.chats[0].messages).length)} رسالة
                  </span>
                </span>
              </button>
              {others.map((chat) => (
                <button
                  key={chat.id}
                  type="button"
                  className={styles.chatRow}
                  data-active={active.id === chat.id ? "true" : undefined}
                  onClick={() => openChat(chat.id)}
                >
                  <span className={styles.chatMain}>
                    <span className={styles.chatTitle}>{chat.title}</span>
                    <span className={styles.chatMeta}>
                      {arDigits(chat.messages.length)} رسالة
                      {chat.summarized ? " · اتلخّص" : ""}
                    </span>
                  </span>
                  {chat.summarized && <span className={styles.chatBadge}>اتلخّص</span>}
                </button>
              ))}
              {others.length === 0 && <div className={styles.sheetEmpty}>مفيش محادثات تانية — أي محادثة تفتحها هتظهر هنا.</div>}
            </div>
            <button type="button" className={styles.sheetNew} onClick={() => void startChat()}>
              <Plus size={16} strokeWidth={1.8} aria-hidden="true" />
              محادثة جديدة
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
