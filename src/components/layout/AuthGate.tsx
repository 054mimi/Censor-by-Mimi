/* Censor by Mimi source guide: Shared application layout and navigation component used by routed dashboard pages. */
import { useState, type FormEvent, type ReactNode } from 'react';
import { useAuth } from '../../app/providers/AuthProvider';
import { Icon } from '../ui/Icon';

/** Reusable dashboard component AuthGate; composes shared state/services with the dashboard UI for its feature area. */
export function AuthGate({ children }: { children: ReactNode }) {
  const {loading,user,previewMode,access,signIn,signOut}=useAuth(); const [error,setError]=useState(''); const [busy,setBusy]=useState(false);
  if(loading)return <div className="auth-loading"><span className="loading-ring"/><p>Restoring secure session…</p></div>;
  if(previewMode)return <>{children}</>;
  if(user&&access==='loading')return <div className="auth-loading"><span className="loading-ring"/><p>Checking administrator access…</p></div>;
  if(user&&access==='administrator')return <>{children}</>;
  if(user&&(access==='denied'||access==='error'))return <main className="auth-screen"><section className="auth-card"><div className="auth-brand">Censor <small>by Mimi</small></div><h1>Administrator access required</h1><p className="auth-intro">This signed-in account does not have an active administrator record. Ask the project owner to provision access, then sign in again.</p><button className="button button-secondary auth-submit" onClick={()=>void signOut()}>Sign out</button></section></main>;
  async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();setBusy(true);setError('');const data=new FormData(event.currentTarget);try{await signIn(String(data.get('email')),String(data.get('password')));}catch(e){setError(e instanceof Error?e.message:'Sign in failed. Check your credentials.');}finally{setBusy(false);}}
  return <main className="auth-screen"><form className="auth-card" onSubmit={submit}><div className="auth-brand"><span className="auth-mark"><Icon name="shield"/></span><span>Censor <small>by Mimi</small></span></div><p className="eyebrow-mini">SECURE ADMINISTRATOR ACCESS</p><h1>Welcome back</h1><p className="auth-intro">Sign in to manage your protection services.</p><label>Email address<input name="email" type="email" autoComplete="username" required/></label><label>Password<input name="password" type="password" autoComplete="current-password" required/></label>{error&&<div className="inline-error" role="alert">{error}</div>}<button className="button button-primary auth-submit" type="submit" disabled={busy}>{busy?'Signing in…':'Sign in securely'}</button><p className="auth-note">Accounts are created by an existing project administrator.</p></form></main>;
}
