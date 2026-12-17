import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { RankedTeacherWatchEvent, TeacherWatchCard, TeacherWatchProgressContext } from "@shared/teacher-watch";

/**
 * The watch screen reads its own endpoint instead of the plan bootstrap: a
 * channel feed that is slow or down must never hold up the plan, and the plan
 * must never be the reason the watch list looks empty.
 */
export type TeacherWatchPayload = {
  generatedAt: string;
  cards: TeacherWatchCard[];
  alerts: RankedTeacherWatchEvent[];
};

export type WhatsAppLinkSessionView = {
  state: "idle" | "awaiting_scan" | "linked" | "disconnected" | "provider_unavailable";
  qr: { value: string; expiresAt: string } | null;
  message: string | null;
  linkedAt: string | null;
  disconnectedAt: string | null;
  lastSyncAt: string | null;
  channels: Array<{ id: string; name: string; subscribersLabel?: string }>;
  selectedChannelIds: string[];
  providerAvailable: boolean;
  freshness?: { live: boolean; line: string };
  limits?: { readsSelectedChannelsOnly: boolean; personalChats: boolean; unavailableReason: string | null };
};

async function readJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    ...init,
  });
  const text = await response.text();
  let parsed: unknown = {};
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    throw new Error("استجابة غير صالحة من الخادم");
  }
  if (!response.ok) {
    const message =
      typeof parsed === "object" && parsed !== null && "error" in parsed
        ? String((parsed as { error: unknown }).error)
        : `خطأ ${response.status}`;
    throw new Error(message);
  }
  return parsed as T;
}

export function useTeacherWatch(
  teacherIds: string[],
  progress: TeacherWatchProgressContext,
  options: { enabled?: boolean } = {},
) {
  const key = teacherIds.join(",");
  return useQuery<TeacherWatchPayload>({
    queryKey: ["teacher-watch", key, progress.termOneProgress.toFixed(2), progress.schoolTerm ?? "none"],
    enabled: (options.enabled ?? true) && teacherIds.length > 0,
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: () => {
      const params = new URLSearchParams({
        teacherIds: teacherIds.join(","),
        termOneProgress: progress.termOneProgress.toFixed(3),
      });
      if (progress.schoolTerm) params.set("schoolTerm", String(progress.schoolTerm));
      return readJson<TeacherWatchPayload>(`/api/teachers/watch?${params.toString()}`);
    },
  });
}

export function useWhatsAppLink() {
  return useQuery<WhatsAppLinkSessionView>({
    queryKey: ["whatsapp-link"],
    queryFn: () => readJson<WhatsAppLinkSessionView>("/api/whatsapp/link"),
    staleTime: 15_000,
    retry: 0,
  });
}

export function useWhatsAppLinkActions() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["whatsapp-link"] });

  const start = useMutation({
    mutationFn: () => readJson<WhatsAppLinkSessionView>("/api/whatsapp/link/start", { method: "POST", body: "{}" }),
    onSuccess: refresh,
  });

  const poll = useMutation({
    mutationFn: () => readJson<WhatsAppLinkSessionView>("/api/whatsapp/link/status"),
    onSuccess: (data) => {
      queryClient.setQueryData(["whatsapp-link"], data);
    },
  });

  const selectChannels = useMutation({
    mutationFn: (channelIds: string[]) =>
      readJson<WhatsAppLinkSessionView>("/api/whatsapp/link/channels", {
        method: "POST",
        body: JSON.stringify({ channelIds }),
      }),
    onSuccess: refresh,
  });

  const unlink = useMutation({
    mutationFn: () => readJson<WhatsAppLinkSessionView>("/api/whatsapp/link/unlink", { method: "POST", body: "{}" }),
    onSuccess: refresh,
  });

  return { start, poll, selectChannels, unlink };
}
