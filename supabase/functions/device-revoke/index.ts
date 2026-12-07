/* Censor by Mimi source guide: Supabase Edge Function endpoint participating in dashboard, DNS service, or Android client integration. */
import { handler,json,readJson } from '../_shared/http.ts';
import { requireAdministrator } from '../_shared/adminAuth.ts';

/** Endpoint entry point: validates the request, delegates to shared policy/auth helpers as needed, and returns the integration response. */
Deno.serve(request=>handler(request,async req=>{
  const {db}=await requireAdministrator(req);const body=await readJson(req);
  if(typeof body.deviceId!=='string'||!/^[-0-9a-f]{36}$/i.test(body.deviceId))return json({error:'A valid device id is required.'},400);
  const {data,error}=await db.from('devices').update({registration_status:'revoked',credential_hash:null,enrollment_expires_at:null,revoked_at:new Date().toISOString()}).eq('id',body.deviceId).neq('registration_status','revoked').select('id').maybeSingle();
  if(error)return json({error:'Device revocation failed.'},503);if(!data)return json({error:'Active device not found.'},404);
  await db.from('activity_logs').insert({event_type:'device_credential_revoked',action_taken:'revoked',device_id:data.id});
  return json({ok:true});
}));
