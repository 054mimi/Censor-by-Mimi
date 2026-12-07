/* Censor by Mimi source guide: Supabase Edge Function endpoint participating in dashboard, DNS service, or Android client integration. */
import { handler,json,readJson } from '../_shared/http.ts';
import { requireAdministrator } from '../_shared/adminAuth.ts';

function token(){const bytes=crypto.getRandomValues(new Uint8Array(32));return [...bytes].map(value=>value.toString(16).padStart(2,'0')).join('');}
async function hash(value:string){const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));return [...new Uint8Array(digest)].map(part=>part.toString(16).padStart(2,'0')).join('');}

/** Endpoint entry point: validates the request, delegates to shared policy/auth helpers as needed, and returns the integration response. */
Deno.serve(request=>handler(request,async req=>{
  const {db}=await requireAdministrator(req);const body=await readJson(req);
  if(typeof body.name!=='string'||body.name.trim().length<1||body.name.length>100)return json({error:'Device name must be between 1 and 100 characters.'},400);
  if(typeof body.deviceType!=='string'||!['Android phone','Android tablet'].includes(body.deviceType))return json({error:'Unsupported device type.'},400);
  if(body.deploymentMode!=='private_dns'&&body.deploymentMode!=='vpn')return json({error:'Choose Private DNS or VPN deployment mode.'},400);
  const enrollmentToken=token();const expiresAt=new Date(Date.now()+60*60*1000).toISOString();
  const {data,error}=await db.from('devices').insert({name:body.name.trim(),device_type:body.deviceType,deployment_mode:body.deploymentMode,registration_status:'pending',credential_hash:await hash(enrollmentToken),enrollment_expires_at:expiresAt}).select('id').single();
  if(error)return json({error:'A device enrollment could not be created.'},503);
  await db.from('activity_logs').insert({event_type:'device_enrollment_created',action_taken:'pending',classification_result:data.id});
  return json({deviceId:data.id,enrollmentToken,expiresAt});
}));
