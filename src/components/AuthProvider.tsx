"use client";

import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { createClientBrowser } from "@/lib/supabase-client";
import type { User } from "@/types";

interface AuthCtx {
  user: User | null;
  loading: boolean;
  signIn: (phone: string) => Promise<void>;
  signOut: () => Promise<void>;
  verifyOTP: (phone: string, token: string) => Promise<void>;
}

const AuthContext = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const supabase = createClientBrowser();

    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user as unknown as User | null);
      setLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
        setUser(session?.user as unknown as User | null);
      } else if (event === "SIGNED_OUT") {
        setUser(null);
      }
    });

    return () => sub?.subscription?.unsubscribe?.();
  }, []);

  const signIn = async (phone: string) => {
    const supabase = createClientBrowser();
    const { error } = await supabase.auth.signInWithOtp({ phone });
    if (error) throw error;
  };

  const verifyOTP = async (phone: string, token: string) => {
    const supabase = createClientBrowser();
    const { error } = await supabase.auth.verifyOtp({
      phone,
      token,
      type: "sms",
    });
    if (error) throw error;
    const { data } = await supabase.auth.getUser();
    setUser(data.user as unknown as User | null);
  };

  const signOut = async () => {
    const supabase = createClientBrowser();
    await supabase.auth.signOut();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, signIn, signOut, verifyOTP }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
