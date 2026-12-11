import { PRIVACY_UPDATED } from "@/lib/privacy-content";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { normalizeEmail } from "@/lib/auth-validation";

// Login is optional: everyone can browse the whole site. An account only unlocks personal features
// (favorites). The session lives in the browser (supabase-js, localStorage), so server rendering
// always sees "signed out" and the real state appears after hydration.
type AuthCtx = {
  user: User | null;
  session: Session | null;
  /** true until the stored session has been read in the browser */
  loading: boolean;
  signIn: (email: string, password: string) => Promise<string | null>;
  /** resolves to null on success; `needsConfirm` is true when the project requires email confirmation */
  signUp: (email: string, password: string) => Promise<{ error: string | null; needsConfirm: boolean }>;
  signOut: () => Promise<void>;
  /** Deletes the signed-in user's account and saved data, then signs out. Resolves to an error message or null. */
  deleteAccount: () => Promise<string | null>;
};

const AuthContext = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Login is optional, so a missing or broken Supabase setup must never break the site:
    // in that case we simply stay signed out.
    let active = true;
    let unsubscribe = () => {};
    try {
      supabase.auth
        .getSession()
        .then(({ data }) => {
          if (active) setSession(data.session);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoading(false);
        });
      const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
        setSession(next);
        setLoading(false);
      });
      unsubscribe = () => sub.subscription.unsubscribe();
    } catch (err) {
      console.error("[auth] Supabase is not configured; continuing signed out.", err);
      setLoading(false);
    }
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const value = useMemo<AuthCtx>(
    () => ({
      user: session?.user ?? null,
      session,
      loading,
      signIn: async (email, password) => {
        try {
          const { error } = await supabase.auth.signInWithPassword({ email: normalizeEmail(email), password });
          return error ? error.message : null;
        } catch (err) {
          return err instanceof Error ? err.message : "sign in failed";
        }
      },
      signUp: async (email, password) => {
        try {
          const { data, error } = await supabase.auth.signUp({
            email: normalizeEmail(email),
            password,
            options: {
              ...(typeof window !== "undefined" ? { emailRedirectTo: window.location.origin } : {}),
              // Record of the consent given on the sign-up form (privacy policy + storage outside Egypt).
              data: { privacy_consent_at: new Date().toISOString(), privacy_policy_version: PRIVACY_UPDATED },
            },
          });
          if (error) return { error: error.message, needsConfirm: false };
          // No session back means the project requires the user to confirm their email first.
          return { error: null, needsConfirm: !data.session };
        } catch (err) {
          return { error: err instanceof Error ? err.message : "sign up failed", needsConfirm: false };
        }
      },
      signOut: async () => {
        try {
          await supabase.auth.signOut();
        } catch (err) {
          console.error("[auth] sign out failed", err);
        }
      },
      deleteAccount: async () => {
        try {
          const { error } = await supabase.rpc("delete_my_account");
          if (error) return error.message;
          // The user no longer exists on the server; clear the local session too.
          await supabase.auth.signOut({ scope: "local" });
          return null;
        } catch (err) {
          return err instanceof Error ? err.message : "delete failed";
        }
      },
    }),
    [session, loading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth outside AuthProvider");
  return ctx;
}
