/* Censor by Mimi source guide: Reusable presentation component used by dashboard pages to keep shared UI states and structure consistent. */
/** Page-shaped loading fallbacks keep route transitions aligned with each page's real layout. */
export function RouteSkeleton({page}:{page:string}) {
  return <div className={`route-skeleton skeleton-${page}`} aria-label={`Loading ${page}`} aria-busy="true">
    <SkeletonHeading/>
    {page==='dashboard'?<DashboardSkeleton/>:
      page==='websites'||page==='devices'||page==='intelligence'?<TablePageSkeleton page={page}/>:
      page==='categories'?<CategoriesSkeleton/>:
      page==='policies'?<PolicySkeleton/>:
      page==='dns'?<DnsSkeleton/>:
      page==='diagnostics'?<DiagnosticsSkeleton/>:
      page==='settings'?<SettingsSkeleton/>:<ProtectionSkeleton/>}
  </div>;
}
function Shimmer({className=''}:{className?:string}){return <i className={`skeleton-block ${className}`}/>;}
function SkeletonHeading(){return <div className="skeleton-heading"><Shimmer className="sk-eyebrow"/><Shimmer className="sk-title"/><Shimmer className="sk-subtitle"/></div>;}
function SkeletonCard({rows=2}:{rows?:number}){return <div className="skeleton-card"><Shimmer className="sk-card-title"/>{Array.from({length:rows},(_,index)=><Shimmer key={index} className="sk-row"/>)}</div>;}
function DashboardSkeleton(){return <><div className="skeleton-metrics">{Array.from({length:4},(_,i)=><Shimmer key={i} className="sk-metric"/>)}</div><div className="skeleton-feature-row"><SkeletonCard rows={5}/><SkeletonCard rows={3}/></div><div className="skeleton-dashboard-bottom">{Array.from({length:3},(_,i)=><SkeletonCard key={i} rows={4}/>)}</div></>;}
function TablePageSkeleton({page}:{page:string}){return <><div className="skeleton-filter-row"><Shimmer/><Shimmer/><Shimmer className="sk-button"/></div><div className="skeleton-table">{Array.from({length:page==='websites'?7:5},(_,i)=><div key={i}><Shimmer/><Shimmer/><Shimmer/><Shimmer/></div>)}</div><SkeletonCard rows={3}/></>;}
function CategoriesSkeleton(){return <><SkeletonCard rows={2}/><div className="skeleton-category-list">{Array.from({length:6},(_,i)=><div key={i}><Shimmer className="sk-dot"/><Shimmer/><Shimmer className="sk-toggle"/></div>)}</div></>;}
function PolicySkeleton(){return <div className="skeleton-policy-grid"><SkeletonCard rows={6}/><SkeletonCard rows={5}/></div>;}
function DnsSkeleton(){return <><div className="skeleton-two-col"><SkeletonCard rows={3}/><SkeletonCard rows={3}/></div><div className="skeleton-steps">{Array.from({length:3},(_,i)=><SkeletonCard key={i} rows={2}/>)}</div></>;}
function DiagnosticsSkeleton(){return <><div className="skeleton-health-cards">{Array.from({length:3},(_,i)=><SkeletonCard key={i} rows={2}/>)}</div><SkeletonCard rows={6}/></>;}
function SettingsSkeleton(){return <><div className="skeleton-two-col"><SkeletonCard rows={3}/><SkeletonCard rows={3}/></div><SkeletonCard rows={4}/></>;}
function ProtectionSkeleton(){return <><div className="skeleton-two-col"><SkeletonCard rows={4}/><SkeletonCard rows={4}/></div><SkeletonCard rows={5}/></>;}
