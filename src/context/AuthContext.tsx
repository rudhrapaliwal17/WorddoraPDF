import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { getSupabaseClient, getSupabaseRuntimeConfig } from '../lib/supabase';

interface AuthContextValue {
  ready: boolean;
  supabaseConfigured: boolean;
  ownerEmail: string;
  user: User | null;
  session: Session | null;
  isAdmin: boolean;
  emailVerified: boolean;
  refreshAccountRole: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  ready: false,
  supabaseConfigured: false,
  ownerEmail: 'rudhrapaliwal18@gmail.com',
  user: null,
  session: null,
  isAdmin: false,
  emailVerified: false,
  refreshAccountRole: async () => {},
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [supabaseConfigured, setSupabaseConfigured] = useState(false);
  const [ownerEmail, setOwnerEmail] = useState('rudhrapaliwal18@gmail.com');
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const verifyServerRole = useCallback(async (activeSession: Session | null) => {
    if (!activeSession?.access_token) {
      setIsAdmin(false);
      return;
    }
    try {
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${activeSession.access_token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setIsAdmin(Boolean(data.isAdmin));
      } else {
        setIsAdmin(false);
      }
    } catch {
      setIsAdmin(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    let unsubscribe: (() => void) | undefined;

    (async () => {
      const cfg = await getSupabaseRuntimeConfig();
      if (!mounted) return;
      setSupabaseConfigured(cfg.configured);
      setOwnerEmail(cfg.ownerEmail);

      const client = await getSupabaseClient();
      if (!client) {
        if (mounted) setReady(true);
        return;
      }

      const { data } = await client.auth.getSession();
      if (!mounted) return;
      setSession(data.session ?? null);
      setUser(data.session?.user ?? null);
      await verifyServerRole(data.session ?? null);
      if (mounted) setReady(true);

      const { data: listener } = client.auth.onAuthStateChange((_event, nextSession) => {
        if (!mounted) return;
        setSession(nextSession);
        setUser(nextSession?.user ?? null);
        verifyServerRole(nextSession);
      });
      unsubscribe = () => listener.subscription.unsubscribe();
    })();

    return () => {
      mounted = false;
      unsubscribe?.();
    };
  }, [verifyServerRole]);

  const refreshAccountRole = useCallback(async () => {
    await verifyServerRole(session);
  }, [session, verifyServerRole]);

  const signOut = useCallback(async () => {
    const client = await getSupabaseClient();
    if (client) {
      await client.auth.signOut();
    }
    setSession(null);
    setUser(null);
    setIsAdmin(false);
  }, []);

  const emailVerified = Boolean(user?.email_confirmed_at || user?.user_metadata?.email_verified);

  return (
    <AuthContext.Provider
      value={{
        ready,
        supabaseConfigured,
        ownerEmail,
        user,
        session,
        isAdmin,
        emailVerified,
        refreshAccountRole,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
