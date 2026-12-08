import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  getActiveSupabaseClient,
  getAuthProviderMode,
  initializeAuthRuntime,
  signInWithEmail,
  signOutSession,
  signUpWithEmail,
  type AuthProviderMode,
  type AuthSession,
  type AuthUser,
  type SignInResult,
  type SignOutResult,
  type SignUpResult,
} from '../lib/supabaseClient';

interface AuthContextValue {
  session: AuthSession | null;
  user: AuthUser | null;
  loading: boolean;
  isConfigured: boolean;
  authProvider: AuthProviderMode;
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
  authProvider: 'unconfigured',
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
  const [session, setSession] = useState<AuthSession | null>(null);
  const [authProvider, setAuthProvider] = useState<AuthProviderMode>(() => getAuthProviderMode());
  const [loading, setLoading] = useState<boolean>(true);
  const [isSigningOut, setIsSigningOut] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | null = null;

    void initializeAuthRuntime().then((mode) => {
      if (!active) return;
      setAuthProvider(mode);

      const client = getActiveSupabaseClient();
      if (mode !== 'supabase' || !client) {
        setLoading(false);
        return;
      }

      void client.auth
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
      } = client.auth.onAuthStateChange((_event, nextSession) => {
        if (!active) return;
        setSession(nextSession ?? null);
        setLoading(false);
      });
      unsubscribe = () => subscription.unsubscribe();
    });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  const signUp = useCallback(async (email: string, password: string): Promise<SignUpResult> => {
    const result = await signUpWithEmail(email, password);
    setAuthProvider(getAuthProviderMode());
    if (result.ok && result.session) {
      setSession(result.session);
    }
    return result;
  }, []);

  const signIn = useCallback(async (email: string, password: string): Promise<SignInResult> => {
    const result = await signInWithEmail(email, password);
    setAuthProvider(getAuthProviderMode());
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
      isConfigured: authProvider !== 'unconfigured',
      authProvider,
      isSigningOut,
      signUp,
      signIn,
      signOut,
    }),
    [session, loading, authProvider, isSigningOut, signUp, signIn, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
