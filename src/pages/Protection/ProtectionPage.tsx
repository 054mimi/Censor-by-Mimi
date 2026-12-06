import { useState } from 'react';
import { PageHeader } from '../../components/ui/PageHeader';
import { SectionCard } from '../../components/ui/SectionCard';
import { LoadingState, ErrorState } from '../../components/ui/PageStates';
import { PreviewNotice } from '../../components/ui/PreviewNotice';
import { useResource } from '../../hooks/useResource';
import { fetchSettings, updateSetting, checkBackendHealth } from '../../services/api/admin';
import { isSupabaseConfigured } from '../../services/supabase/client';
import { useToast } from '../../app/providers/ToastProvider';

export default function ProtectionPage(){
  const {data,reload,loading,error}=useResource(fetchSettings,'settings');const {showToast}=useToast();const [busy,setBusy]=useState(false);
  const configured=Boolean(data?.find(item=>item.setting_name==='protection_enabled')?.setting_value===true);
  async function toggle(){if(!isSupabaseConfigured){showToast('Connect Supabase before saving protection configuration.','error');return;}setBusy(true);try{await updateSetting('protection_enabled',!configured);reload();showToast('Protection configuration saved. Service health is reported separately.');}catch(reason){showToast(reason instanceof Error?reason.message:'Could not save configuration.','error');}finally{setBusy(false);}}
  if(loading)return <div className="section-page"><PageHeader title="Protection" description="Configuration and operational health are tracked separately."/><LoadingState label="Loading protection settings"/></div>;
  if(error)return <div className="section-page"><PageHeader title="Protection" description="Configuration and operational health are tracked separately."/><ErrorState message={error} onRetry={reload}/></div>;
  return <div className="section-page"><PageHeader title="Protection" description="Review filtering configuration and verify service connectivity."/><PreviewNotice>Protection cannot filter traffic until the Android or DNS services are deployed and connected.</PreviewNotice>
    <div className="content-grid"><SectionCard title="Policy configuration" description="This setting records administrator intent; it does not prove traffic is being filtered."><div className="protection-state"><span className={`state-orb ${configured?'configured':''}`}/><div><strong>{configured?'Configured':'Not configured'}</strong><small>Protection policy switch</small></div><button className="button button-secondary" disabled={busy||!isSupabaseConfigured} onClick={()=>void toggle()}>{busy?'Saving…':configured?'Disable policy':'Enable policy'}</button></div><p className="inline-note">Service status is checked independently in Diagnostics. A configured policy alone is not proof of active protection.</p></SectionCard>
    <SectionCard title="Deployment modes" description="These are separate Android deployment options."><div className="method-row"><span className="method-index">01</span><div><strong>Android Private DNS</strong><small>Device owner configures the hosted DNS-over-TLS hostname in Android settings.</small></div><span className="state-chip state-muted">Separate mode</span></div><div className="method-row"><span className="method-index">02</span><div><strong>Native protection app</strong><small>Device owner approves the app's official Android VpnService.</small></div><span className="state-chip state-muted">Separate mode</span></div><p className="inline-note">Android generally permits one active VPN service at a time. DNS hostname configuration does not mean the resolver is healthy.</p></SectionCard></div>
    <SectionCard title="Backend connectivity" description="A successful database request confirms the dashboard can reach Supabase; it does not check DNS or device traffic." className="section-gap"><BackendCheck/></SectionCard>
  </div>;
}
function BackendCheck(){const {data,loading,error,reload}=useResource(checkBackendHealth,'backend-health');return <div className="resolver-check"><span>Management backend</span>{loading?<b>Checking…</b>:error?<><b className="text-danger">Unavailable</b><button className="text-link" onClick={reload}>Retry</button></>:<b>{data?.healthy?'Connected':'Unavailable'} · {data?.latencyMs} ms</b>}</div>;}
