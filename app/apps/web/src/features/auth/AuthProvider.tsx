import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { getCurrentSession, type SessionUser } from "../../lib/api/auth";
import { setUnauthorizedHandler } from "../../lib/api/http";

/** sessionStorage flag read once by the login page to explain why the user landed there. */
export const SESSION_EXPIRED_FLAG = "staffsy.sessionExpired";

interface AuthContextValue {
  user: SessionUser | null;
  isLoading: boolean;
  refresh: () => void;
  /** Clears the cached session immediately (e.g. right after logout) instead of waiting on a refetch. */
  clear: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** Bootstraps "who am I" once on load via the session cookie; no token is ever held in JS. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();

  // Any 401 from a non-auth endpoint means the session cookie is gone/expired/revoked: drop every cached
  // (possibly tenant-sensitive) query, mark the session as signed out, and go to /login with a message.
  // Guards against loops: ignored when there is no signed-in session cached (e.g. a late 401 landing after
  // sign-out, or the login screen itself) and when already on /login.
  useEffect(() => {
    let handling = false;
    setUnauthorizedHandler(() => {
      if (handling) return;
      if (!queryClient.getQueryData(["session"])) return;
      if (window.location.pathname === "/login") return;
      handling = true;
      sessionStorage.setItem(SESSION_EXPIRED_FLAG, "1");
      void queryClient.cancelQueries();
      queryClient.setQueryData(["session"], null);
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== "session" });
      navigate("/login", { replace: true });
      window.setTimeout(() => {
        handling = false;
      }, 1000);
    });
    return () => setUnauthorizedHandler(null);
  }, [navigate, queryClient, location.pathname]);

  const query = useQuery({
    queryKey: ["session"],
    queryFn: getCurrentSession,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  const value: AuthContextValue = {
    user: query.data ?? null,
    isLoading: query.isLoading,
    refresh: () => {
      void queryClient.invalidateQueries({ queryKey: ["session"] });
    },
    clear: () => {
      queryClient.setQueryData(["session"], null);
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
