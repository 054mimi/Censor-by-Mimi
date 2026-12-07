/* Censor by Mimi source guide: Dashboard service boundary that connects UI features to Supabase-backed application operations. */
import { isSupabaseConfigured, supabase } from '../supabase/client';
import { normalizeDomain } from '../../../supabase/functions/_shared/domainRules';
export interface LookupResult {domain:string;decision:'allow'|'block'|'temporary_allow'|'pending';category:string|null;confidence:number|null;source:string|null;verified:boolean;reason:string;expiresAt?:string}
/** Reusable dashboard component lookupDomain; composes shared state/services with the dashboard UI for its feature area. */
export async function lookupDomain(input:string):Promise<LookupResult>{if(!isSupabaseConfigured||!supabase)throw new Error('Classification requires a configured Supabase project and administrator session.');const domain=normalizeDomain(input);const {data,error}=await supabase.functions.invoke('classify-domain',{body:{domain}});if(error)throw new Error(error.message);return data as LookupResult;}
