/* Censor by Mimi source guide: Reusable presentation component used by dashboard pages to keep shared UI states and structure consistent. */
import type { SVGProps, ReactNode } from 'react';

const paths: Record<string, ReactNode> = {
  home: <><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/><path d="M9 21v-7h6v7"/></>,
  shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/></>,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
  globe: <><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20"/></>,
  device: <><rect x="5" y="2" width="14" height="20" rx="2"/><path d="M11 18h2"/></>,
  cloud: <path d="M20 16.2A4.8 4.8 0 0 0 18 7h-1.3A7 7 0 1 0 5 18h13a4 4 0 0 0 2-1.8Z"/>,
  sliders: <><path d="M4 21v-7m0-4V3m8 18v-9m0-4V3m8 18v-5m0-4V3M2 14h4m4-6h4m4 8h4"/></>,
  settings: <><circle cx="12" cy="12" r="3"/><path d="M19.4 15.1 21 16.3l-1.7 3-2-.7a8 8 0 0 1-1.6.9l-.4 2.1h-3.5l-.4-2.1a8 8 0 0 1-1.6-.9l-2 .7-1.7-3 1.6-1.2a8 8 0 0 1 0-1.9l-1.6-1.3 1.7-3 2 .8a8 8 0 0 1 1.6-.9l.4-2.1h3.5l.4 2.1a8 8 0 0 1 1.6.9l2-.8 1.7 3-1.6 1.3a8 8 0 0 1 0 1.9Z"/></>,
  search: <><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></>,
  bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></>,
  arrow: <><path d="M5 12h14m-7-7 7 7-7 7"/></>,
  check: <path d="m5 12 4 4L19 6"/>,
  block: <><circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/></>,
  activity: <path d="M3 12h4l3-8 4 16 3-8h4"/>,
  menu: <><path d="M4 6h16M4 12h16M4 18h16"/></>,
  chevron: <path d="m6 9 6 6 6-6"/>,
  help: <><circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3m.1 4h.01"/></>,
  sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></>,
  moon: <path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"/>,
  database: <><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/></>,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></>,
};

/** Reusable dashboard component Icon; composes shared state/services with the dashboard UI for its feature area. */
export function Icon({ name, ...props }: SVGProps<SVGSVGElement> & { name: string }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>{paths[name] ?? paths.activity}</svg>;
}
