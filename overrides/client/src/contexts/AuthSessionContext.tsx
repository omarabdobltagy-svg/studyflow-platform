import { createContext, useContext, type ReactNode } from "react";
import { useAuth } from "@/_core/hooks/useAuth";

type AuthSession = ReturnType<typeof useAuth>;

const AuthSessionContext = createContext<AuthSession | null>(null);

export function AuthSessionProvider({ children }: { children: ReactNode }) {
  const session = useAuth();
  return (
    <AuthSessionContext.Provider value={session}>
      {children}
    </AuthSessionContext.Provider>
  );
}

/** Consume the single application-level authentication observer. */
export function useAuthSession(): AuthSession {
  const session = useContext(AuthSessionContext);
  if (!session) {
    throw new Error("useAuthSession must be used inside AuthSessionProvider");
  }
  return session;
}
