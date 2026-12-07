/* Censor by Mimi source guide: Reusable presentation component used by dashboard pages to keep shared UI states and structure consistent. */
import type { ReactNode } from 'react';
/** Reusable dashboard component PageHeader; composes shared state/services with the dashboard UI for its feature area. */
export function PageHeader({eyebrow='CENSOR BY MIMI / MANAGEMENT',title,description,action}:{eyebrow?:string;title:ReactNode;description:string;action?:ReactNode}) {
  return <section className="section-page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/>{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action}</section>;
}
