/* Censor by Mimi source guide: Reusable presentation component used by dashboard pages to keep shared UI states and structure consistent. */
import type { ReactNode } from 'react';
/** Reusable dashboard component SectionCard; composes shared state/services with the dashboard UI for its feature area. */
export function SectionCard({title,description,action,children,className=''}:{title:string;description?:string;action?:ReactNode;children:ReactNode;className?:string}) {return <article className={`detail-card ${className}`}><div className="section-heading"><div><h2>{title}</h2>{description&&<p>{description}</p>}</div>{action}</div>{children}</article>;}
