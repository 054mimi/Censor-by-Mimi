/* Censor by Mimi source guide: Dashboard page for the Protection feature area; routed through the protected application shell. */
import { useState } from 'react';
import { PageHeader } from '../../components/ui/PageHeader';
import { SectionCard } from '../../components/ui/SectionCard';
import { LoadingState, ErrorState } from '../../components/ui/PageStates';
import { PreviewNotice } from '../../components/ui/PreviewNotice';
import { useResource } from '../../hooks/useResource';
import { fetchSettings, updateSetting, checkBackendHealth } from '../../services/api/admin';
import { isSupabaseConfigured } from '../../services/supabase/client';
import { useToast } from '../../app/providers/ToastProvider';

/** Route page component ProtectionPage; composes shared state/services with the dashboard UI for its feature area. */
export default function ProtectionPage(){
  const {data,reload,loading,error}=useResource(fetchSettings,'settings');const {showToast}=useToast();const [busy,setBusy]=useState(false);
  const setting=data?.find(item=>item.setting_name==='protection_enabled')?.setting_value;
  const enabled=setting===true;
  const paused=setting===false;
  async function toggle(){if(!isSupabaseConfigured){showToast('Connect Supabase before saving protection configuration.','error');return;}setBusy(true);try{await updateSetting('protection_enabled',!enabled);await reload();showToast('Global protection setting saved. Service health is reported separately.');}catch(reason){showToast(reason instanceof Error?reason.message:'Could not save configuration.','error');}finally{setBusy(false);}}
  if(loading)return <div className="section-page"><PageHeader title="Protection" description="Configuration and operational health are tracked separately."/><LoadingState label="Loading protection settings"/></div>;
  if(error)return <div className="section-page"><PageHeader title="Protection" description="Configuration and operational health are tracked separately."/><ErrorState message={error} onRetry={reload}/></div>;
  return <div className="section-page"><PageHeader title="Protection" description="Review filtering configuration and verify service connectivity."/><PreviewNotice>Protection cannot filter traffic until the Android or DNS services are deployed and connected.</PreviewNotice>
    <div className="content-grid"><SectionCard title="Global filtering control" description="This switch controls whether shared DNS decisions enforce filtering."><div className="protection-state"><span className={`state-orb ${enabled?'configured':''}`}/><div><strong>{enabled?'Enabled':paused?'Paused':'Not configured'}</strong><small>{enabled?'Enabled policy decisions are enforced.':paused?'DNS requests are allowed while protection is paused.':'DNS returns SERVFAIL until protection is enabled.'}</small></div><button className="button button-secondary" disabled={busy||!isSupabaseConfigured} onClick={()=>void toggle()}>{busy?'Saving…':enabled?'Pause protection':'Enable protection'}</button></div><p className="inline-note">An enabled global switch still requires an enabled filtering policy. Service status is checked independently in Diagnostics.</p></SectionCard>
    <SectionCard title="Deployment modes" description="These are separate Android deployment options."><div className="method-row"><span className="method-index">01</span><div><strong>Android Private DNS</strong><small>Device owner configures the hosted DNS-over-TLS hostname in Android settings.</small></div><span className="state-chip state-muted">Separate mode</span></div><div className="method-row"><span className="method-index">02</span><div><strong>Native protection app</strong><small>Device owner approves the app's official Android VpnService.</small></div><span className="state-chip state-muted">Separate mode</span></div><p className="inline-note">Android generally permits one active VPN service at a time. DNS hostname configuration does not mean the resolver is healthy.</p></SectionCard></div>
    <SectionCard title="Backend connectivity" description="A successful database request confirms the dashboard can reach Supabase; it does not check DNS or device traffic." className="section-gap"><BackendCheck/></SectionCard>
  </div>;
}
function BackendCheck(){const {data,loading,error,reload}=useResource(checkBackendHealth,'backend-health');return <div className="resolver-check"><span>Management backend</span>{loading?<b>Checking…</b>:error?<><b className="text-danger">Unavailable</b><button className="text-link" onClick={reload}>Retry</button></>:<b>{data?.healthy?'Connected':'Unavailable'} · {data?.latencyMs} ms</b>}</div>;}
