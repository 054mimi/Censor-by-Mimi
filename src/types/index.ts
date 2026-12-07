/* Censor by Mimi source guide: React administrator dashboard source */
export type DeploymentMode = 'private_dns' | 'vpn' | 'both' | 'unconfigured';
export type { UnknownBehavior, DomainDecision } from '../../supabase/functions/_shared/domainRules';
import type { DomainDecision, UnknownBehavior } from '../../supabase/functions/_shared/domainRules';
export type ReviewStatus = 'unreviewed' | 'pending' | 'verified' | 'rejected';

export interface Category {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  default_decision: DomainDecision;
  created_at?: string;
}
export interface Website {
  id: string;
  domain: string;
  classification: string | null;
  confidence: number | null;
  source: string | null;
  verified_at: string | null;
  review_status: ReviewStatus;
  created_at: string;
}
export interface Device {
  id: string;
  name: string;
  device_type: string;
  registration_status: 'pending' | 'active' | 'revoked';
  deployment_mode: DeploymentMode;
  last_sync_at: string | null;
  created_at: string;
}
export interface Policy {
  id: string;
  name: string;
  category_rules: Record<string, DomainDecision>;
  default_behavior: UnknownBehavior;
  confidence_threshold: number;
  temporary_allow_minutes: number | null;
  enabled: boolean;
  updated_at: string;
}
export interface ActivityEvent {
  id: string;
  event_type: string;
  domain: string | null;
  action_taken: DomainDecision | string;
  classification_result: string | null;
  device_id: string | null;
  created_at: string;
}
export interface DashboardSummary {
  protectionEnabled: boolean | null;
  devicesRegistered: number;
  devicesOnline: number;
  blockedDomains24h: number;
  allowedDomains24h: number;
  recentActivity: ActivityEvent[];
  backendStatus: 'connected' | 'unavailable' | 'preview';
}
export interface DomainOverride {
  id: string;
  domain: string;
  decision: 'allow' | 'block';
  reason: string | null;
  created_by: string;
  created_at: string;
}
