"use client";

import { useCallback, useEffect, useState } from "react";
import type { UserRole } from "@/types/auth";

export interface ClientSessionUser {
  userId: string;
  displayName: string;
  role: UserRole;
  emailVerified?: boolean;
  emailMasked?: string;
}

export interface AuthSessionState {
  loading: boolean;
  authenticated: boolean;
  user: ClientSessionUser | null;
}

const AUTH_EVENT_NAME = "bismillah-auth-changed";

export function notifyAuthChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(AUTH_EVENT_NAME));
  }
}

export function useAuthSession() {
  const [state, setState] = useState<AuthSessionState>({
    loading: true,
    authenticated: false,
    user: null,
  });

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/session", { cache: "no-store" });
      if (!res.ok) {
        setState({ loading: false, authenticated: false, user: null });
        return;
      }
      const data = (await res.json()) as {
        authenticated?: boolean;
        user?: ClientSessionUser | null;
      };
      setState({
        loading: false,
        authenticated: Boolean(data.authenticated && data.user),
        user: data.authenticated && data.user ? data.user : null,
      });
    } catch {
      setState({ loading: false, authenticated: false, user: null });
    }
  }, []);

  const logout = useCallback(async () => {
    await fetch("/api/auth/session", { method: "DELETE" });
    setState({ loading: false, authenticated: false, user: null });
    notifyAuthChanged();
  }, []);

  useEffect(() => {
    let active = true;

    const loadSession = () => {
      fetch("/api/auth/session", { cache: "no-store" })
        .then((res) =>
          res.ok
            ? (res.json() as Promise<{ authenticated?: boolean; user?: ClientSessionUser | null }>)
            : null
        )
        .then((data) => {
          if (!active) return;
          if (!data) {
            setState({ loading: false, authenticated: false, user: null });
            return;
          }
          setState({
            loading: false,
            authenticated: Boolean(data.authenticated && data.user),
            user: data.authenticated && data.user ? data.user : null,
          });
        })
        .catch(() => {
          if (active) setState({ loading: false, authenticated: false, user: null });
        });
    };

    loadSession();
    window.addEventListener(AUTH_EVENT_NAME, loadSession);
    return () => {
      active = false;
      window.removeEventListener(AUTH_EVENT_NAME, loadSession);
    };
  }, []);

  return {
    loading: state.loading,
    authenticated: state.authenticated,
    user: state.user,
    refresh,
    logout,
  };
}
