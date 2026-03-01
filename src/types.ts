/**
 * TypeScript Types for BUILD/PIVOT/KILL API
 */

export interface User {
  id: number;
  email: string;
  name?: string;
  bio?: string;
  avatar_url?: string;
  created_at: string;
  last_login?: string;
  beta_features: boolean;
}

export interface GameState {
  viability: number;
  fit: number;
  fatigue: number;
}

export interface Game {
  id: number;
  user_id: number;
  idea: string;
  risk_type: 'time' | 'money' | 'reputation' | 'energy';
  viability: number;
  fit: number;
  fatigue: number;
  verdict: 'BUILD' | 'PIVOT' | 'KILL';
  created_at: string;
  completed_at?: string;
  game_data?: Record<string, any>;
  integration_data?: Record<string, any>;
}

export interface GameOutcome {
  id: number;
  game_id: number;
  outcome: 'success' | 'pivot' | 'failed' | 'abandoned' | 'pending';
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface VerdictHistory {
  id: number;
  user_id: number;
  game_id_prev?: number;
  game_id_current: number;
  old_verdict?: string;
  new_verdict: string;
  days_diff?: number;
  created_at: string;
}

export interface Integration {
  id: number;
  user_id: number;
  integration_type: 'stripe' | 'github' | 'twitter';
  access_token?: string;
  refresh_token?: string;
  token_expires_at?: string;
  external_id?: string;
  created_at: string;
  last_synced?: string;
  sync_status: 'pending' | 'success' | 'error';
  is_active: boolean;
}

export interface IntegrationData {
  id: number;
  user_id: number;
  integration_id?: number;
  source: 'stripe' | 'github' | 'twitter';
  field: string; // revenue, commits, followers, etc.
  value: string;
  last_updated: string;
}

export interface BenchmarkStats {
  id: number;
  idea_category?: string;
  verdict_type: 'BUILD' | 'PIVOT' | 'KILL';
  total_count: number;
  success_count: number;
  pivot_count: number;
  failed_count: number;
  abandoned_count: number;
  avg_time_to_success?: number;
  avg_viability?: number;
  avg_fit?: number;
  avg_fatigue?: number;
  updated_at: string;
}

export interface AuthToken {
  id: number;
  user_id: number;
  token: string;
  token_type: 'magic_link' | 'session';
  expires_at: string;
  is_used: boolean;
  created_at: string;
}

export interface ActivityLog {
  id: number;
  user_id?: number;
  event_type: string;
  event_data?: Record<string, any>;
  created_at: string;
}

// API Request/Response types

export interface MagicLinkRequest {
  email: string;
}

export interface MagicLinkResponse {
  message: string;
  magicLink: string;
  devToken?: string; // For testing
}

export interface VerifyTokenRequest {
  token: string;
}

export interface VerifyTokenResponse {
  success: boolean;
  sessionToken: string;
  userId: number;
  email: string;
}

export interface CreateGameRequest {
  idea: string;
  risk_type: 'time' | 'money' | 'reputation' | 'energy';
  game_data?: Record<string, any>;
}

export interface CreateGameResponse {
  success: boolean;
  game: Game;
}

export interface CompleteGameRequest {
  viability: number;
  fit: number;
  fatigue: number;
}

export interface CompleteGameResponse {
  success: boolean;
  game: Game;
  verdict: 'BUILD' | 'PIVOT' | 'KILL';
  analysis: string;
}

export interface UserStatsResponse {
  user: User;
  stats: {
    total_games: number;
    build_count: number;
    pivot_count: number;
    kill_count: number;
  };
}

export interface GameHistoryResponse {
  games: Game[];
  total: number;
}

export interface IntegrationsResponse {
  success?: boolean;
  integrations?: Integration[];
  error?: string;
}

export interface SimilarFoundersResponse {
  verdict: string;
  similar_founders: number;
  message?: string;
  avg_scores?: {
    viability: number;
    fit: number;
    fatigue: number;
  };
}

export interface BenchmarkStatsResponse {
  stats: BenchmarkStats[];
}
