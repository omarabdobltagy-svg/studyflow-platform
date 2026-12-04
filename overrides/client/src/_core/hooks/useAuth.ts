import { trpc } from "@/lib/trpc";
import { TRPCClientError } from "@trpc/client";
import { useCallback, useEffect, useState } from "react";

const AUTH_LOOKUP_TIMEOUT_MS = 12_000;

export function useAuth() {
  const utils = trpc.useUtils();
  const meQuery = trpc.auth.me.useQuery(undefined, {
    retry: false,
    refetchOnWindowFocus: false,
  });
  const [lookupTimedOut, setLookupTimedOut] = useState(false);

  // The shell must not remain on an infinite boot spinner if auth.me never
  // settles (for example, while MySQL is waiting on a metadata lock).
  useEffect(() => {
    if (!meQuery.isLoading || lookupTimedOut) return;
    const timer = window.setTimeout(() => setLookupTimedOut(true), AUTH_LOOKUP_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [meQuery.isLoading, lookupTimedOut]);

  useEffect(() => {
    if (!meQuery.isLoading) setLookupTimedOut(false);
  }, [meQuery.isLoading]);

  const logoutMutation = trpc.auth.logout.useMutation();

  const logout = useCallback(async () => {
    try {
      await logoutMutation.mutateAsync();
    } catch (error: unknown) {
      if (!(error instanceof TRPCClientError && error.data?.code === "UNAUTHORIZED")) {
        throw error;
      }
    } finally {
      utils.auth.me.setData(undefined, null);
      await utils.auth.me.invalidate();
    }
  }, [logoutMutation, utils]);

  const refresh = useCallback(() => {
    setLookupTimedOut(false);
    return meQuery.refetch();
  }, [meQuery.refetch]);

  return {
    user: meQuery.data ?? null,
    // The full-page bootstrap state is reserved for the initial session lookup.
    // An explicit logout must not replace the authenticated shell with a loader.
    loading: meQuery.isLoading && !lookupTimedOut,
    error: (lookupTimedOut && meQuery.isLoading
      ? new Error("انتهت مهلة التحقق من جلسة الدخول. أعد المحاولة؛ لم يتم تسجيل خروجك.")
      : meQuery.error) ?? logoutMutation.error ?? null,
    isAuthenticated: Boolean(meQuery.data),
    refresh,
    logout,
  };
}
