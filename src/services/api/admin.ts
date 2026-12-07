import { isSupabaseConfigured, supabase } from '../supabase/client';
import type { ActivityEvent, Category, DashboardSummary, Device, DomainOverride, Policy, Website } from '../../types';
import type { ClassificationFeedRecord } from '../classification/feed';

function client() {
  if (!supabase) throw new Error('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  return supabase;
}
function throwIf(error:{message:string}|null) { if(error) throw new Error(error.message); }

export async function fetchDashboardSummary():Promise<DashboardSummary> {
  if(!isSupabaseConfigured) return {protectionEnabled:null,devicesRegistered:0,devicesOnline:0,blockedDomains24h:0,allowedDomains24h:0,recentActivity:[],backendStatus:'preview'};
  const db=client();
  const since=new Date(Date.now()-24*60*60*1000).toISOString();
  const [devices,online,blocked,allowed,events,settings]=await Promise.all([
    db.from('devices').select('id',{count:'exact',head:true}).eq('registration_status','active'),
    db.from('devices').select('id',{count:'exact',head:true}).eq('registration_status','active').gte('last_sync_at',new Date(Date.now()-5*60*1000).toISOString()),
    db.from('activity_logs').select('id',{count:'exact',head:true}).eq('action_taken','block').gte('created_at',since),
    db.from('activity_logs').select('id',{count:'exact',head:true}).in('action_taken',['allow','temporary_allow']).gte('created_at',since),
    db.from('activity_logs').select('*').order('created_at',{ascending:false}).limit(5),
    db.from('system_settings').select('setting_value').eq('setting_name','protection_enabled').maybeSingle(),
  ]);
  [devices,online,blocked,allowed,events,settings].forEach(result=>throwIf(result.error));
  const protectionValue=settings.data?.setting_value;
  return {protectionEnabled:typeof protectionValue==='boolean'?protectionValue:null,devicesRegistered:devices.count??0,devicesOnline:online.count??0,blockedDomains24h:blocked.count??0,allowedDomains24h:allowed.count??0,recentActivity:(events.data??[]) as ActivityEvent[],backendStatus:'connected'};
}

export async function fetchCategories():Promise<Category[]> { const {data,error}=await client().from('categories').select('*').order('name');throwIf(error);return (data??[]) as Category[]; }
export async function createCategory(name:string,description:string,decision:Category['default_decision']):Promise<void> {const {error}=await client().from('categories').insert({name,description,default_decision:decision,enabled:false});throwIf(error);}
export async function updateCategory(id:string,values:Partial<Pick<Category,'enabled'|'default_decision'>>):Promise<void> { const {error}=await client().from('categories').update(values).eq('id',id);throwIf(error); }
export async function fetchWebsites(query=''):Promise<Website[]> { let request=client().from('websites').select('*').order('updated_at',{ascending:false}).limit(100);if(query)request=request.ilike('domain',`%${query.replace(/[%_]/g,'\\$&')}%`);const {data,error}=await request;throwIf(error);return (data??[]) as Website[]; }
export async function reviewClassification(websiteId:string,reviewStatus:'verified'|'rejected'|'pending'):Promise<void> {const {error}=await client().functions.invoke('review-classification',{body:{websiteId,reviewStatus}});throwIf(error);}
export async function setManualClassification(domain:string,category:string,confidence:number):Promise<void> {const {error}=await client().functions.invoke('set-classification',{body:{domain,category,confidence}});throwIf(error);}
export async function importClassificationFeed(source:string,trusted:boolean,records:ClassificationFeedRecord[]):Promise<{imported:number;verifiedPreserved:number;trusted:boolean;source:string}> {const {data,error}=await client().functions.invoke('import-classification-feed',{body:{source,trusted,records}});throwIf(error);return data as {imported:number;verifiedPreserved:number;trusted:boolean;source:string};}
export async function fetchOverrides():Promise<DomainOverride[]> {const {data,error}=await client().from('domain_overrides').select('*').order('created_at',{ascending:false}).limit(100);throwIf(error);return (data??[]) as DomainOverride[];}
export async function saveOverride(domain:string,decision:'allow'|'block',reason:string):Promise<void> {const {error}=await client().from('domain_overrides').upsert({domain,decision,reason},{onConflict:'domain'});throwIf(error);}
export async function fetchDevices():Promise<Device[]> {const {data,error}=await client().from('devices').select('*').order('created_at',{ascending:false});throwIf(error);return (data??[]) as Device[];}
export async function requestDeviceEnrollment(name:string,deviceType:string,deploymentMode:string):Promise<{deviceId:string;enrollmentToken:string;expiresAt:string}> {const {data,error}=await client().functions.invoke('device-enroll',{body:{name,deviceType,deploymentMode}});throwIf(error);return data as {deviceId:string;enrollmentToken:string;expiresAt:string};}
export async function revokeDevice(deviceId:string):Promise<void> {const {error}=await client().functions.invoke('device-revoke',{body:{deviceId}});throwIf(error);}
export async function fetchPolicies():Promise<Policy[]> {const {data,error}=await client().from('policies').select('*').order('name');throwIf(error);return (data??[]) as Policy[];}
export async function createPolicy(name:string,defaultBehavior:Policy['default_behavior'],confidenceThreshold:number,temporaryMinutes:number|null):Promise<void> {const {error}=await client().from('policies').insert({name,default_behavior:defaultBehavior,confidence_threshold:confidenceThreshold,temporary_allow_minutes:temporaryMinutes,category_rules:{},enabled:false});throwIf(error);}
export async function savePolicy(id:string,values:Partial<Policy>):Promise<void> {const {error}=await client().from('policies').update(values).eq('id',id);throwIf(error);}
export async function fetchActivity():Promise<ActivityEvent[]> {const {data,error}=await client().from('activity_logs').select('*').order('created_at',{ascending:false}).limit(100);throwIf(error);return (data??[]) as ActivityEvent[];}
export async function fetchSettings():Promise<Record<string,unknown>[]> {const {data,error}=await client().from('system_settings').select('setting_name,setting_value,updated_at').order('setting_name');throwIf(error);return (data??[]) as Record<string,unknown>[];}
export async function updateSetting(settingName:string,settingValue:unknown):Promise<void> {const {error}=await client().from('system_settings').upsert({setting_name:settingName,setting_value:settingValue},{onConflict:'setting_name'});throwIf(error);}
export async function checkBackendHealth():Promise<{healthy:boolean;latencyMs:number;checkedAt:string;detail:string}> {const started=performance.now();const {error}=await client().from('system_settings').select('setting_name').limit(1);const latencyMs=Math.round(performance.now()-started);if(error)throw new Error(error.message);return {healthy:true,latencyMs,checkedAt:new Date().toISOString(),detail:'Authenticated database request succeeded'};}
export async function checkDNSHealth():Promise<{status:string;hostname:string|null;latencyMs:number|null}> {const {data,error}=await client().functions.invoke('dns-health');throwIf(error);return data as {status:string;hostname:string|null;latencyMs:number|null};}
