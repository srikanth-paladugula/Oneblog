// src/hooks/use-auth.ts — Auth context and useAuth hook
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
import { api, authEvents, type AuthUser } from "@/lib/api";

const OAUTH_PROVIDER_KEY = "oauth_provider";
const LOGGED_IN_KEY = "logged_in";

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isAdmin: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (data: {
    firstName: string;
    lastName?: string;
    email: string;
    password: string;
  }) => Promise<string>;
  logout: () => Promise<void>;
  deleteAccount: (data: {
    confirm: string;
    password?: string;
  }) => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  // If we have no record of the user ever logging in, skip the network
  // check entirely and render the login page instantly (isLoading = false).
  const hadSession = !!localStorage.getItem(LOGGED_IN_KEY);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(hadSession);

  const refreshUser = useCallback(async () => {
    try {
      const me = await api.getMe();
      setUser(me);
      localStorage.setItem(LOGGED_IN_KEY, "1");
    } catch {
      setUser(null);
      localStorage.removeItem(LOGGED_IN_KEY);
    }
  }, []);

  // Check auth on mount — only if we think we might have a session
  useEffect(() => {
    if (!hadSession) return; // No session hint → login page already visible
    (async () => {
      try {
        const me = await api.getMe();
        setUser(me);
      } catch {
        setUser(null);
        localStorage.removeItem(LOGGED_IN_KEY);
      }
      setIsLoading(false);
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Clear auth state when a token refresh fails mid-session
  useEffect(() => {
    const onExpired = () => {
      setUser(null);
      localStorage.removeItem(LOGGED_IN_KEY);
    };
    authEvents.addEventListener("auth:expired", onExpired);
    return () => authEvents.removeEventListener("auth:expired", onExpired);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      await api.login({ email, password });
      localStorage.setItem(LOGGED_IN_KEY, "1");
      await refreshUser();
    },
    [refreshUser]
  );

  const signup = useCallback(
    async (data: {
      firstName: string;
      lastName?: string;
      email: string;
      password: string;
    }) => {
      const result = await api.signup(data);
      return result.message;
    },
    []
  );

  const logout = useCallback(async () => {
    await api.logout();
    setUser(null);
    localStorage.removeItem(OAUTH_PROVIDER_KEY);
    localStorage.removeItem(LOGGED_IN_KEY);
  }, []);

  const deleteAccount = useCallback(
    async (data: { confirm: string; password?: string }) => {
      await api.deleteAccount(data);
      setUser(null);
      localStorage.removeItem(LOGGED_IN_KEY);
    },
    []
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        isAdmin: user?.role === "ADMIN",
        login,
        signup,
        logout,
        deleteAccount,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
