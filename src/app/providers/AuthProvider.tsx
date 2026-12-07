/* Censor by Mimi source guide: Application-wide React context provider consumed by dashboard routes and components. */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../../services/supabase/client';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  loading: boolean;
  access: 'loading'|'administrator'|'denied'|'error';
  previewMode: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}
const AuthContext = createContext<AuthContextValue | null>(null);

/** Owns the Supabase Auth session and administrator-status check shared by the login flow and protected routes. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [access,setAccess]=useState<AuthContextValue['access']>(isSupabaseConfigured?'loading':'denied');
  useEffect(() => {
    if (!supabase) { setLoading(false); return; }
    void supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); }).catch(()=>setLoading(false));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => subscription.unsubscribe();
  }, []);
  useEffect(()=>{
    if(!session?.user){setAccess(isSupabaseConfigured?'denied':'denied');return;}
    if(!supabase){setAccess('denied');return;}
    let alive=true;setAccess('loading');
    void supabase.from('administrators').select('id,account_status').eq('id',session.user.id).maybeSingle().then(({data,error})=>{
      if(!alive)return;
      if(error)setAccess('error');else setAccess(data?.account_status==='active'?'administrator':'denied');
    });
    return()=>{alive=false;};
  },[session?.user.id]);
  const value = useMemo<AuthContextValue>(() => ({
    session,
    user: session?.user ?? null,
    loading,
    access,
    previewMode: !isSupabaseConfigured,
    signIn: async (email, password) => {
      if (!supabase) throw new Error('Supabase is not configured. Add the VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY values.');
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
    },
    signOut: async () => {
      if (supabase) { const { error } = await supabase.auth.signOut(); if (error) throw error; }
      setSession(null);
    },
  }), [session, loading, access]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** Reads authentication state from AuthProvider; throws when called outside that provider to expose wiring errors. */
export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
