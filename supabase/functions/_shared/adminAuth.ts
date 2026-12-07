/* Censor by Mimi source guide: Shared Edge Function helper; endpoint handlers import this module to keep authorization and decisions consistent. */
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

export function serviceClient():SupabaseClient{
  const url=Deno.env.get('SUPABASE_URL');const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if(!url||!key)throw new Error('Server-side Supabase configuration is missing.');
  return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
}

/** Verifies the caller's Supabase JWT and active administrator record before privileged work. */
export async function requireAdministrator(request:Request){
  const bearer=request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if(!bearer)throw new Response('Authentication required.',{status:401});
  const db=serviceClient();const {data,error}=await db.auth.getUser(bearer);
  if(error||!data.user)throw new Response('Invalid or expired session.',{status:401});
  const {data:admin,error:adminError}=await db.from('administrators').select('id,account_status').eq('id',data.user.id).maybeSingle();
  if(adminError)throw new Response('Administrator authorization could not be checked.',{status:503});
  if(admin?.account_status!=='active')throw new Response('Active administrator access is required.',{status:403});
  return {db,user:data.user};
}

export async function requireDevice(request:Request){
  const token=request.headers.get('x-device-token');
  if(!token||token.length<32)throw new Response('Device authentication required.',{status:401});
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
  const hash=[...new Uint8Array(digest)].map(value=>value.toString(16).padStart(2,'0')).join('');
  const db=serviceClient();const {data:device,error}=await db.from('devices').select('id,name,deployment_mode,registration_status').eq('credential_hash',hash).eq('registration_status','active').maybeSingle();
  if(error)throw new Response('Device authorization could not be checked.',{status:503});
  if(!device)throw new Response('Device credential is invalid or revoked.',{status:401});
  return {db,device};
}
