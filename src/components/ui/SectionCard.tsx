import type { ReactNode } from 'react';
export function SectionCard({title,description,action,children,className=''}:{title:string;description?:string;action?:ReactNode;children:ReactNode;className?:string}) {return <article className={`detail-card ${className}`}><div className="section-heading"><div><h2>{title}</h2>{description&&<p>{description}</p>}</div>{action}</div>{children}</article>;}
