/* Censor by Mimi source guide: Reusable presentation component used by dashboard pages to keep shared UI states and structure consistent. */
import type { ReactNode } from 'react';
/** Reusable dashboard component DataTable; composes shared state/services with the dashboard UI for its feature area. */
export function DataTable({headers,children}:{headers:string[];children:ReactNode}) {return <div className="table-scroll"><table className="data-table"><thead><tr>{headers.map(header=><th key={header}>{header}</th>)}</tr></thead><tbody>{children}</tbody></table></div>;}
