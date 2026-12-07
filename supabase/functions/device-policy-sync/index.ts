/* Censor by Mimi source guide: Supabase Edge Function endpoint participating in dashboard, DNS service, or Android client integration. */
import { requireDevice } from '../_shared/adminAuth.ts';
import { handler,json } from '../_shared/http.ts';
/** Endpoint entry point: validates the request, delegates to shared policy/auth helpers as needed, and returns the integration response. */
Deno.serve(request=>handler(request,async req=>{
  const {db,device}=await requireDevice(req);
  const [policyResult,categoriesResult,overridesResult,protectionResult]=await Promise.all([
    db.from('policies').select('id,name,category_rules,default_behavior,confidence_threshold,temporary_allow_minutes,updated_at').eq('enabled',true).maybeSingle(),
    db.from('categories').select('id,name,enabled,default_decision').eq('enabled',true),
    db.from('domain_overrides').select('domain,decision').limit(20_000),
    db.from('system_settings').select('setting_value').eq('setting_name','protection_enabled').maybeSingle(),
  ]);
  if(policyResult.error||categoriesResult.error||overridesResult.error||protectionResult.error)return json({error:'Device policy synchronization failed.'},503);
  const {error}=await db.from('devices').update({last_sync_at:new Date().toISOString()}).eq('id',device.id);
  if(error)return json({error:'Device synchronization status could not be updated.'},503);
  const settingValue=protectionResult.data?.setting_value;
  const protectionEnabled=typeof settingValue==='boolean'?settingValue:null;
  return json({deviceId:device.id,policy:policyResult.data??null,categories:categoriesResult.data??[],overrides:overridesResult.data??[],protectionEnabled,syncedAt:new Date().toISOString()});
}));
