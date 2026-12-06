import { isSupabaseConfigured } from '../../services/supabase/client';
export function PreviewNotice({children='Connect Supabase to load live records.'}:{children?:string}) { return isSupabaseConfigured?null:<div className="preview-notice"><strong>Preview mode</strong><span>{children}</span></div>; }
