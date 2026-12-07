import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import {
  signInWithEmail,
  signOutSession,
  signUpWithEmail,
  supabase,
  supabaseConfig,
  type SignInResult,
  type SignOutResult,
  type SignUpResult,
} from '../lib/supabaseClient';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  loading: boolean;
  isConfigured: boolean;
  isSigningOut: boolean;
  signUp: (email: string, password: string) => Promise<SignUpResult>;
  signIn: (email: string, password: string) => Promise<SignInResult>;
  signOut: () => Promise<SignOutResult>;
}

const AuthContext = createContext<AuthContextValue>({
  session: null,
  user: null,
  loading: true,
  isConfigured: false,
  isSigningOut: false,
  signUp: async () => ({
    ok: false,
    session: null,
    user: null,
    errorCode: 'supabase_not_configured',
  }),
  signIn: async () => ({
    ok: false,
    session: null,
    user: null,
    errorCode: 'supabase_not_configured',
  }),
  signOut: async () => ({ ok: true }),
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState<boolean>(() => Boolean(supabase));
  const [isSigningOut, setIsSigningOut] = useState<boolean>(false);

  useEffect(() => {
    if (!supabase) {
      setSession(null);
      setLoading(false);
      return undefined;
    }

    let active = true;

    void supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setSession(data.session ?? null);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setSession(null);
        setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession ?? null);
      setLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const signUp = useCallback(async (email: string, password: string): Promise<SignUpResult> => {
    const result = await signUpWithEmail(email, password);
    if (result.ok && result.session) {
      setSession(result.session);
    }
    return result;
  }, []);

  const signIn = useCallback(async (email: string, password: string): Promise<SignInResult> => {
    const result = await signInWithEmail(email, password);
    if (result.ok && result.session) {
      setSession(result.session);
    }
    return result;
  }, []);

  const signOut = useCallback(async (): Promise<SignOutResult> => {
    setIsSigningOut(true);
    try {
      const result = await signOutSession();
      setSession(null);
      return result;
    } finally {
      setIsSigningOut(false);
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      loading,
      isConfigured: supabaseConfig.isConfigured,
      isSigningOut,
      signUp,
      signIn,
      signOut,
    }),
    [session, loading, isSigningOut, signUp, signIn, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
