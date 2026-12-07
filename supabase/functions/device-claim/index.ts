/* Censor by Mimi source guide: Supabase Edge Function endpoint participating in dashboard, DNS service, or Android client integration. */
import { serviceClient } from '../_shared/adminAuth.ts';
import { handler,json,readJson } from '../_shared/http.ts';

async function hash(value:string){const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));return [...new Uint8Array(digest)].map(part=>part.toString(16).padStart(2,'0')).join('');}
function token(){return [...crypto.getRandomValues(new Uint8Array(32))].map(value=>value.toString(16).padStart(2,'0')).join('');}
/** Endpoint entry point: validates the request, delegates to shared policy/auth helpers as needed, and returns the integration response. */
Deno.serve(request=>handler(request,async req=>{
  const body=await readJson(req);const enrollmentToken=typeof body.enrollmentToken==='string'?body.enrollmentToken:'';
  if(enrollmentToken.length!==64)return json({error:'A valid single-use enrollment token is required.'},401);
  const db=serviceClient();const digest=await hash(enrollmentToken);
  const {data:device,error}=await db.from('devices').select('id,name,deployment_mode').eq('credential_hash',digest).eq('registration_status','pending').gt('enrollment_expires_at',new Date().toISOString()).maybeSingle();
  if(error)return json({error:'Enrollment could not be verified.'},503);if(!device)return json({error:'Enrollment token is invalid, expired, or already used.'},401);
  const deviceToken=token();
  const {data:updated,error:updateError}=await db.from('devices').update({credential_hash:await hash(deviceToken),registration_status:'active',enrollment_expires_at:null,last_sync_at:new Date().toISOString()}).eq('id',device.id).eq('registration_status','pending').select('id').maybeSingle();
  if(updateError)return json({error:'Device registration could not be completed.'},503);if(!updated)return json({error:'Enrollment token has already been used.'},409);
  return json({deviceId:device.id,deviceName:device.name,deploymentMode:device.deployment_mode,deviceToken});
}));
