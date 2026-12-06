import { Icon } from './Icon';
import type { ReactNode } from 'react';
export function LoadingState({label='Loading data'}:{label?:string}) { return <div className="page-state" role="status"><span className="loading-ring"/><strong>{label}</strong><small>Connecting securely…</small></div>; }
export function ErrorState({message,onRetry}:{message:string;onRetry?:()=>void}) { return <div className="page-state error-state" role="alert"><span className="state-icon error">!</span><strong>Could not load this information</strong><small>{message}</small>{onRetry&&<button className="button button-secondary" onClick={onRetry}>Try again</button>}</div>; }
export function EmptyState({title,description,action}:{title:string;description:string;action?:ReactNode}) { return <div className="empty-state"><span className="state-icon"><Icon name="database"/></span><strong>{title}</strong><p>{description}</p>{action}</div>; }
