import type { ReactNode } from 'react';
export function PageHeader({eyebrow='CENSOR BY MIMI / MANAGEMENT',title,description,action}:{eyebrow?:string;title:ReactNode;description:string;action?:ReactNode}) {
  return <section className="section-page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/>{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action}</section>;
}
