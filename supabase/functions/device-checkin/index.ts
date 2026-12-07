/* Censor by Mimi source guide: Supabase Edge Function endpoint participating in dashboard, DNS service, or Android client integration. */
import { requireDevice } from '../_shared/adminAuth.ts';
import { handler,json } from '../_shared/http.ts';
/** Endpoint entry point: validates the request, delegates to shared policy/auth helpers as needed, and returns the integration response. */
Deno.serve(request=>handler(request,async req=>{
  const {db,device}=await requireDevice(req);const {error}=await db.from('devices').update({last_sync_at:new Date().toISOString()}).eq('id',device.id).eq('registration_status','active');
  if(error)return json({error:'Device status could not be updated.'},503);
  return json({ok:true,deviceId:device.id,serverTime:new Date().toISOString()});
}));
