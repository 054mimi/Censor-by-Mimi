/* Censor by Mimi source guide: Reusable presentation component used by dashboard pages to keep shared UI states and structure consistent. */
import { isSupabaseConfigured } from '../../services/supabase/client';
/** Reusable dashboard component PreviewNotice; composes shared state/services with the dashboard UI for its feature area. */
export function PreviewNotice({children='Connect Supabase to load live records.'}:{children?:string}) { return isSupabaseConfigured?null:<div className="preview-notice"><strong>Preview mode</strong><span>{children}</span></div>; }
