import { createClient, type Session, type SupabaseClient, type User } from '@supabase/supabase-js';
import {
  classifySignUpOutcome,
  resolveSupabaseConfig,
  type ResolvedSupabaseConfig,
  type SignUpOutcome,
} from './supabaseConfig';

declare const process: {
  env: {
    NEXT_PUBLIC_SUPABASE_URL?: string;
    NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
  };
};

// Auto-read Supabase keys from Vite or Next-style public environment variables
// with Vite compile-time replacement via vite.config.ts.
const envSupabaseUrl =
  import.meta.env.VITE_SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  'https://supabase.co';
const envSupabaseAnonKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  '';

export const supabaseConfig: ResolvedSupabaseConfig = resolveSupabaseConfig({
  viteUrl: import.meta.env.VITE_SUPABASE_URL,
  nextUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
  viteKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
  nextKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
});

export const supabase: SupabaseClient | null = supabaseConfig.isConfigured
  ? createClient(envSupabaseUrl.trim() || supabaseConfig.url, envSupabaseAnonKey.trim(), {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export interface SignUpResult {
  ok: boolean;
  outcome?: SignUpOutcome;
  session: Session | null;
  user: User | null;
  errorCode?: string;
}

export interface SignInResult {
  ok: boolean;
  session: Session | null;
  user: User | null;
  errorCode?: string;
}

export interface SignOutResult {
  ok: boolean;
  errorCode?: string;
}

export async function signUpWithEmail(
  email: string,
  password: string
): Promise<SignUpResult> {
  if (!supabase) {
    return { ok: false, session: null, user: null, errorCode: 'supabase_not_configured' };
  }
  const cleanEmail = email.trim().toLowerCase();
  try {
    const emailRedirectTo =
      typeof window !== 'undefined' && window.location?.origin
        ? `${window.location.origin}/`
        : undefined;
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: emailRedirectTo ? { emailRedirectTo } : undefined,
    });
    if (error) {
      return { ok: false, session: null, user: null, errorCode: error.message };
    }
    const outcome = classifySignUpOutcome({
      hasSession: Boolean(data.session),
      userIdentities: data.user?.identities,
    });
    if (outcome === 'already_exists') {
      return {
        ok: false,
        outcome,
        session: null,
        user: null,
        errorCode: 'User already registered',
      };
    }
    return {
      ok: true,
      outcome,
      session: data.session ?? null,
      user: data.user ?? null,
    };
  } catch (err) {
    return {
      ok: false,
      session: null,
      user: null,
      errorCode: err instanceof Error ? err.message : 'network_error',
    };
  }
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<SignInResult> {
  if (!supabase) {
    return { ok: false, session: null, user: null, errorCode: 'supabase_not_configured' };
  }
  const cleanEmail = email.trim().toLowerCase();
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    if (error) {
      return { ok: false, session: null, user: null, errorCode: error.message };
    }
    return {
      ok: Boolean(data.session),
      session: data.session ?? null,
      user: data.user ?? null,
      errorCode: data.session ? undefined : 'generic',
    };
  } catch (err) {
    return {
      ok: false,
      session: null,
      user: null,
      errorCode: err instanceof Error ? err.message : 'network_error',
    };
  }
}

export async function signOutSession(): Promise<SignOutResult> {
  if (!supabase) {
    return { ok: true };
  }
  try {
    const { error } = await supabase.auth.signOut();
    if (error) {
      return { ok: false, errorCode: error.message };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      errorCode: err instanceof Error ? err.message : 'network_error',
    };
  }
}
