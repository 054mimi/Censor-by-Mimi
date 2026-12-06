import { requireDevice } from '../_shared/adminAuth.ts';
import { handler,json } from '../_shared/http.ts';
Deno.serve(request=>handler(request,async req=>{
  const {db,device}=await requireDevice(req);
  const [policyResult,categoriesResult,overridesResult]=await Promise.all([
    db.from('policies').select('id,name,category_rules,default_behavior,confidence_threshold,temporary_allow_minutes,updated_at').eq('enabled',true).maybeSingle(),
    db.from('categories').select('id,name,enabled,default_decision').eq('enabled',true),
    db.from('domain_overrides').select('domain,decision').limit(20_000),
  ]);
  if(policyResult.error||categoriesResult.error||overridesResult.error)return json({error:'Device policy synchronization failed.'},503);
  const {error}=await db.from('devices').update({last_sync_at:new Date().toISOString()}).eq('id',device.id);
  if(error)return json({error:'Device synchronization status could not be updated.'},503);
  return json({deviceId:device.id,policy:policyResult.data??null,categories:categoriesResult.data??[],overrides:overridesResult.data??[],syncedAt:new Date().toISOString()});
}));
