/* Censor by Mimi source guide: Shared application layout and navigation component used by routed dashboard pages. */
import { NavLink } from 'react-router-dom';
import { Icon } from '../ui/Icon';
import { useTheme } from '../../app/providers/ThemeProvider';
import { isSupabaseConfigured } from '../../services/supabase/client';

const links = [
  ['/dashboard', 'Overview', 'home'], ['/protection', 'Protection', 'shield'], ['/categories', 'Categories', 'grid'],
  ['/websites', 'Websites', 'globe'], ['/devices', 'Devices', 'device'], ['/dns-management', 'DNS management', 'cloud'],
  ['/policies', 'Policies', 'sliders'], ['/intelligence', 'Intelligence', 'database'], ['/diagnostics', 'Diagnostics', 'activity'], ['/settings', 'Settings', 'settings'],
] as const;

/** Reusable dashboard component Sidebar; composes shared state/services with the dashboard UI for its feature area. */
export function Sidebar({ onNavigate, open=false }: { onNavigate: () => void; open?:boolean }) {
  const { theme, toggleTheme } = useTheme();
  return <aside className={`sidebar${open?' open':''}`} id="sidebar">
    <NavLink className="brand" to="/dashboard" onClick={onNavigate} aria-label="Censor by Mimi overview">
      <div className="brand-mark"><svg viewBox="0 0 100 112" role="img" aria-label="Mimi shield"><path className="brand-shield" d="M50 5 89 19v30c0 27-16 45-39 58C27 94 11 76 11 49V19L50 5Z"/><path className="brand-letter" d="M27 38c4-8 9-8 14 0l9 15 9-15c5-8 10-8 14 0v39M27 77V38"/><rect className="brand-lock" x="72" y="68" width="19" height="17" rx="3"/><path className="brand-lock-line" d="M77 68v-5a4.5 4.5 0 0 1 9 0v5"/></svg></div>
      <span className="brand-name">Censor <small>by Mimi</small></span><span className="brand-tagline">Browse smart. Stay safe.</span>
    </NavLink>
    <div className="nav-label">Workspace</div>
    <nav className="primary-nav" aria-label="Main navigation">
      {links.map(([to,label,icon]) => <NavLink key={to} to={to} onClick={onNavigate} className={({isActive}) => `nav-item${isActive?' active':''}`}><Icon name={icon}/><span>{label}</span></NavLink>)}
    </nav>
    <div className="sidebar-bottom">
      <button className="theme-switch" id="themeToggle" type="button" onClick={toggleTheme} aria-label={`Switch to ${theme==='dark'?'light':'dark'} mode`}><span className="theme-sun"><Icon name="sun"/></span><span className="theme-knob"/><span className="theme-moon"><Icon name="moon"/></span></button>
      <div className="theme-caption">{theme==='dark'?'Dark':'Light'} appearance</div>
      <div className="system-card"><span className={`status-pulse${isSupabaseConfigured?'':' pulse-muted'}`}/><div><strong>{isSupabaseConfigured?'Backend configured':'Preview mode'}</strong><small>{isSupabaseConfigured?'Awaiting live health checks':'Supabase not configured'}</small></div><span className="preview-tag">{isSupabaseConfigured?'APP':'PREVIEW'}</span></div>
    </div>
  </aside>;
}
