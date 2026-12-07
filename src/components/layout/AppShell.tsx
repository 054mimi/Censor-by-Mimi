/* Censor by Mimi source guide: Shared application layout and navigation component used by routed dashboard pages. */
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../app/providers/AuthProvider';
import { Icon } from '../ui/Icon';
import { Sidebar } from './Sidebar';
import { Copyright } from './Copyright';

const titles: Record<string,string> = {'/dashboard':'Overview','/protection':'Protection','/categories':'Categories','/websites':'Website Management','/devices':'Device Management','/dns-management':'DNS Management','/policies':'Policies','/intelligence':'Website Intelligence','/settings':'System Settings','/diagnostics':'Diagnostics'};

/** Reusable dashboard component AppShell; composes shared state/services with the dashboard UI for its feature area. */
export function AppShell({ children }: { children: ReactNode }) {
  const [menuOpen,setMenuOpen] = useState(false);
  const [query,setQuery] = useState('');
  const searchRef=useRef<HTMLInputElement>(null);
  const location=useLocation(); const navigate=useNavigate(); const {user,previewMode,signOut}=useAuth();
  useEffect(()=>{document.title=`${titles[location.pathname]??'Control centre'} · Censor by Mimi`;},[location.pathname]);
  useEffect(()=>{function shortcut(event:KeyboardEvent){if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k'){event.preventDefault();searchRef.current?.focus();}if(event.key==='Escape'){searchRef.current?.blur();setMenuOpen(false);}}window.addEventListener('keydown',shortcut);return()=>window.removeEventListener('keydown',shortcut);},[]);
  const submit=(event:FormEvent)=>{event.preventDefault();navigate(`/websites${query.trim()?`?q=${encodeURIComponent(query.trim())}`:''}`);setMenuOpen(false);};
  return <div className="app-shell">
    <Sidebar open={menuOpen} onNavigate={()=>setMenuOpen(false)}/>
    <div className={`mobile-scrim${menuOpen?' visible':''}`} onClick={()=>setMenuOpen(false)}/>
    <main className="main-area">
      <header className="topbar">
        <button className="mobile-menu icon-button" type="button" onClick={()=>setMenuOpen(true)} aria-label="Open navigation"><Icon name="menu"/></button>
        <form className="search-box" onSubmit={submit}><Icon name="search"/><input ref={searchRef} value={query} onChange={event=>setQuery(event.target.value)} type="search" placeholder="Search domains, devices…" aria-label="Search domains and devices"/><kbd>⌘ K</kbd></form>
        <div className="topbar-right"><button className="icon-button notifications" type="button" aria-label="Open diagnostics" onClick={()=>navigate('/diagnostics')}><Icon name="bell"/></button><span className="topbar-divider"/><button className="profile-button" type="button" onClick={()=>navigate('/settings')}><span className="avatar">{(user?.email?.[0]??'M').toUpperCase()}</span><span className="profile-copy"><strong>{user?.email??'Mimi Admin'}</strong><small>{previewMode?'Preview session':'Administrator'}</small></span><Icon className="chevron" name="chevron"/></button>{!previewMode&&<button className="signout-link" onClick={()=>void signOut()} type="button">Sign out</button>}</div>
      </header>
      {previewMode&&<div className="preview-banner"><span className="preview-banner-dot"/><span className="preview-copy">Backend is not configured. Pages do not display sample counts as live data.</span><Link to="/settings">Configuration</Link></div>}
      <div className="page-wrap">{children}<footer className="page-footer"><Copyright/><span><i className="status-pulse"/> Backend status is shown per page</span><a href="/diagnostics">Help &amp; diagnostics <Icon name="arrow"/></a></footer></div>
    </main>
  </div>;
}
