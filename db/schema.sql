-- BUILD/PIVOT/KILL API Database Schema
-- PostgreSQL schema for Phase 1 & Phase 2

-- ============================================
-- USERS & AUTHENTICATION
-- ============================================

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  last_login TIMESTAMP,
  profile JSONB DEFAULT '{}'::jsonb,
  
  -- Profile fields
  name VARCHAR(255),
  bio TEXT,
  avatar_url VARCHAR(500),
  
  -- Feature flags
  beta_features BOOLEAN DEFAULT false
);

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_created_at ON users(created_at);

-- ============================================
-- GAMES & SCORING
-- ============================================

CREATE TABLE IF NOT EXISTS games (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  
  -- Game content
  idea VARCHAR(1000) NOT NULL,
  risk_type VARCHAR(50) NOT NULL CHECK (risk_type IN ('time', 'money', 'reputation', 'energy')),
  
  -- Scores (0-10)
  viability SMALLINT DEFAULT 0,
  fit SMALLINT DEFAULT 0,
  fatigue SMALLINT DEFAULT 0,
  
  -- Verdict
  verdict VARCHAR(50) NOT NULL CHECK (verdict IN ('BUILD', 'PIVOT', 'KILL')),
  
  -- Metadata
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  completed_at TIMESTAMP,
  
  -- Full game state (for history/replay)
  game_data JSONB,
  
  -- Integration data (if any were connected during game)
  integration_data JSONB DEFAULT '{}'::jsonb
);

CREATE INDEX idx_games_user_id ON games(user_id);
CREATE INDEX idx_games_verdict ON games(verdict);
CREATE INDEX idx_games_created_at ON games(created_at);
CREATE INDEX idx_games_risk_type ON games(risk_type);

-- ============================================
-- VERDICT TEMPLATES
-- ============================================

CREATE TABLE IF NOT EXISTS verdict_templates (
  id SERIAL PRIMARY KEY,
  
  -- Score ranges (inclusive)
  viability_min SMALLINT,
  viability_max SMALLINT,
  fit_min SMALLINT,
  fit_max SMALLINT,
  fatigue_min SMALLINT,
  fatigue_max SMALLINT,
  
  -- Verdict type
  verdict_type VARCHAR(50) NOT NULL CHECK (verdict_type IN ('BUILD', 'PIVOT', 'KILL')),
  
  -- Template content
  summary VARCHAR(200) NOT NULL,
  why_this_verdict TEXT NOT NULL,
  warning_signs TEXT,
  next_steps TEXT NOT NULL,
  
  -- Coaching prompt for personalization (if Claude is used)
  coaching_prompt TEXT,
  
  -- Metadata
  priority SMALLINT DEFAULT 0, -- Higher = more specific, checked first
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  
  -- Customization
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE, -- NULL = system template
  is_active BOOLEAN DEFAULT true
);

CREATE INDEX idx_templates_verdict ON verdict_templates(verdict_type);
CREATE INDEX idx_templates_user_id ON verdict_templates(user_id);
CREATE INDEX idx_templates_priority ON verdict_templates(priority DESC);

-- ============================================
-- GAME OUTCOMES & TRACKING
-- ============================================

CREATE TABLE IF NOT EXISTS game_outcomes (
  id SERIAL PRIMARY KEY,
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  
  -- Outcome tracking
  outcome VARCHAR(50) CHECK (outcome IN ('success', 'pivot', 'failed', 'abandoned', 'pending')),
  notes TEXT,
  
  -- Timeline
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_outcomes_game_id ON game_outcomes(game_id);
CREATE INDEX idx_outcomes_outcome ON game_outcomes(outcome);

-- ============================================
-- VERDICT HISTORY (Phase 2)
-- ============================================

CREATE TABLE IF NOT EXISTS verdict_history (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id_prev INTEGER REFERENCES games(id),
  game_id_current INTEGER NOT NULL REFERENCES games(id),
  
  -- Verdict change
  old_verdict VARCHAR(50),
  new_verdict VARCHAR(50) NOT NULL,
  
  -- Days between assessments
  days_diff SMALLINT,
  
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_history_user_id ON verdict_history(user_id);
CREATE INDEX idx_history_created_at ON verdict_history(created_at);

-- ============================================
-- INTEGRATIONS (Phase 2)
-- ============================================

CREATE TABLE IF NOT EXISTS integrations (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  
  -- Integration type
  integration_type VARCHAR(50) NOT NULL CHECK (integration_type IN ('stripe', 'github', 'twitter')),
  
  -- OAuth tokens (encrypted in production)
  access_token VARCHAR(500),
  refresh_token VARCHAR(500),
  token_expires_at TIMESTAMP,
  
  -- Integration-specific IDs
  external_id VARCHAR(255), -- stripe_id, github_username, twitter_handle, etc.
  
  -- Metadata
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  last_synced TIMESTAMP,
  sync_status VARCHAR(50) DEFAULT 'pending', -- pending, success, error
  
  is_active BOOLEAN DEFAULT true,
  
  UNIQUE(user_id, integration_type)
);

CREATE INDEX idx_integrations_user_id ON integrations(user_id);
CREATE INDEX idx_integrations_type ON integrations(integration_type);

-- ============================================
-- INTEGRATION DATA (Phase 2)
-- ============================================

CREATE TABLE IF NOT EXISTS integration_data (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  integration_id INTEGER REFERENCES integrations(id) ON DELETE CASCADE,
  
  -- Data source
  source VARCHAR(50) NOT NULL, -- stripe, github, twitter
  field VARCHAR(100) NOT NULL, -- revenue, commits, followers, etc.
  value VARCHAR(500), -- JSON-encoded if needed
  
  -- Metadata
  last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  
  UNIQUE(user_id, source, field)
);

CREATE INDEX idx_integ_data_user_id ON integration_data(user_id);
CREATE INDEX idx_integ_data_source ON integration_data(source);

-- ============================================
-- BENCHMARK STATS (Phase 2)
-- ============================================

CREATE TABLE IF NOT EXISTS benchmark_stats (
  id SERIAL PRIMARY KEY,
  
  -- Categorization
  idea_category VARCHAR(100),
  verdict_type VARCHAR(50) NOT NULL CHECK (verdict_type IN ('BUILD', 'PIVOT', 'KILL')),
  
  -- Stats
  total_count BIGINT DEFAULT 0,
  success_count BIGINT DEFAULT 0,
  pivot_count BIGINT DEFAULT 0,
  failed_count BIGINT DEFAULT 0,
  abandoned_count BIGINT DEFAULT 0,
  
  -- Averages
  avg_time_to_success INTEGER, -- days
  avg_viability DECIMAL(3, 1),
  avg_fit DECIMAL(3, 1),
  avg_fatigue DECIMAL(3, 1),
  
  -- Metadata
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  
  UNIQUE(idea_category, verdict_type)
);

CREATE INDEX idx_stats_verdict ON benchmark_stats(verdict_type);
CREATE INDEX idx_stats_category ON benchmark_stats(idea_category);

-- ============================================
-- AUTHENTICATION TOKENS
-- ============================================

CREATE TABLE IF NOT EXISTS auth_tokens (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  
  -- Magic link / session token
  token VARCHAR(500) UNIQUE NOT NULL,
  token_type VARCHAR(50) DEFAULT 'magic_link', -- magic_link, session
  
  -- Expiration
  expires_at TIMESTAMP NOT NULL,
  is_used BOOLEAN DEFAULT false,
  
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_tokens_user_id ON auth_tokens(user_id);
CREATE INDEX idx_tokens_token ON auth_tokens(token);
CREATE INDEX idx_tokens_expires_at ON auth_tokens(expires_at);

-- ============================================
-- ANALYTICS / ACTIVITY LOG
-- ============================================

CREATE TABLE IF NOT EXISTS activity_log (
  id BIGSERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  
  -- Event
  event_type VARCHAR(100) NOT NULL, -- game_started, game_completed, integration_connected, etc.
  event_data JSONB,
  
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_activity_user_id ON activity_log(user_id);
CREATE INDEX idx_activity_event_type ON activity_log(event_type);
CREATE INDEX idx_activity_created_at ON activity_log(created_at);
