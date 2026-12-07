/* Censor by Mimi source guide: Shared Edge Function helper; endpoint handlers import this module to keep authorization and decisions consistent. */
export interface ProviderResult {category:string;confidence:number;source:string;verified:boolean}
export interface ClassificationProvider {name:string;classify(domain:string):Promise<ProviderResult|null>}

/** No third-party provider is enabled until the project owner selects one and supplies server-side credentials. */
export function configuredProviders():ClassificationProvider[]{return [];}
