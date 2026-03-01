/**
 * BUILD/PIVOT/KILL API
 * Express backend for game persistence, authentication, and integrations
 */

import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { Pool } from 'pg';
import crypto from 'crypto';
import Anthropic from '@anthropic-ai/sdk';
import { findBestTemplate, formatTemplate, getCoachingPrompt } from './verdictTemplates';

const app = express();

// ============================================
// CONFIGURATION
// ============================================

const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://localhost:5432/build_pivot_kill';
const API_PORT = process.env.API_PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-in-production';
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;

const pool = new Pool({
  connectionString: DATABASE_URL,
});

const anthropic = ANTHROPIC_API_KEY ? new Anthropic({ apiKey: ANTHROPIC_API_KEY }) : null;

// ============================================
// MIDDLEWARE
// ============================================

app.use(cors());
app.use(express.json());

// Auth middleware
app.use((req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7);
    req.userId = token; // Simplified for MVP; use JWT in production
  }
  next();
});

declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

// ============================================
// AUTHENTICATION ENDPOINTS
// ============================================

/**
 * POST /auth/magic-link
 * Send magic link to email
 */
app.post('/auth/magic-link', async (req: Request, res: Response) => {
  const { email } = req.body;

  if (!email || !email.includes('@')) {
    return res.status(400).json({ error: 'Invalid email' });
  }

  try {
    // Get or create user
    const userResult = await pool.query(
      'INSERT INTO users (email) VALUES ($1) ON CONFLICT (email) DO UPDATE SET last_login = NOW() RETURNING id',
      [email]
    );
    const userId = userResult.rows[0].id;

    // Create magic link token
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

    await pool.query(
      'INSERT INTO auth_tokens (user_id, token, token_type, expires_at) VALUES ($1, $2, $3, $4)',
      [userId, token, 'magic_link', expiresAt]
    );

    // In production: send email with link
    // For MVP: return token in response (client will use it)
    res.json({
      message: 'Magic link sent',
      magicLink: `https://app.buildpivotkill.com/auth/verify?token=${token}`, // Example URL
      devToken: token, // For testing only
    });
  } catch (error) {
    console.error('Magic link error:', error);
    res.status(500).json({ error: 'Failed to send magic link' });
  }
});

/**
 * POST /auth/verify
 * Verify magic link token
 */
app.post('/auth/verify', async (req: Request, res: Response) => {
  const { token } = req.body;

  try {
    const result = await pool.query(
      `SELECT u.id, u.email 
       FROM users u
       JOIN auth_tokens t ON u.id = t.user_id
       WHERE t.token = $1 
         AND t.expires_at > NOW()
         AND t.is_used = false`,
      [token]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }

    const userId = result.rows[0].id;

    // Mark token as used
    await pool.query(
      'UPDATE auth_tokens SET is_used = true WHERE token = $1',
      [token]
    );

    // Return session token (simplified)
    const sessionToken = crypto.randomBytes(32).toString('hex');
    await pool.query(
      'INSERT INTO auth_tokens (user_id, token, token_type, expires_at) VALUES ($1, $2, $3, $4)',
      [userId, sessionToken, 'session', new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)]
    );

    res.json({
      success: true,
      sessionToken,
      userId,
      email: result.rows[0].email,
    });
  } catch (error) {
    console.error('Token verification error:', error);
    res.status(500).json({ error: 'Failed to verify token' });
  }
});

// ============================================
// GAME ENDPOINTS
// ============================================

/**
 * POST /games
 * Create a new game
 */
app.post('/games', async (req: Request, res: Response) => {
  if (!req.userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { idea, risk_type, game_data } = req.body;

  if (!idea || !risk_type) {
    return res.status(400).json({ error: 'Missing idea or risk_type' });
  }

  try {
    const result = await pool.query(
      `INSERT INTO games (user_id, idea, risk_type, game_data, created_at)
       VALUES ($1, $2, $3, $4, NOW())
       RETURNING id, user_id, idea, risk_type, created_at`,
      [req.userId, idea, risk_type, game_data || {}]
    );

    res.json({ success: true, game: result.rows[0] });
  } catch (error) {
    console.error('Game creation error:', error);
    res.status(500).json({ error: 'Failed to create game' });
  }
});

/**
 * POST /games/:gameId/complete
 * Complete a game with verdict
 */
app.post('/games/:gameId/complete', async (req: Request, res: Response) => {
  if (!req.userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { gameId } = req.params;
  const { viability, fit, fatigue } = req.body;

  if (viability === undefined || fit === undefined || fatigue === undefined) {
    return res.status(400).json({ error: 'Missing scores' });
  }

  try {
    // Validate scores are 0-10
    if (viability < 0 || viability > 10 || fit < 0 || fit > 10 || fatigue < 0 || fatigue > 10) {
      return res.status(400).json({ error: 'Scores must be 0-10' });
    }

    // Get game
    const gameResult = await pool.query(
      'SELECT id, idea FROM games WHERE id = $1 AND user_id = $2',
      [gameId, req.userId]
    );

    if (gameResult.rows.length === 0) {
      return res.status(404).json({ error: 'Game not found' });
    }

    const game = gameResult.rows[0];

    // Find best template
    const template = findBestTemplate({ viability, fit, fatigue });

    if (!template) {
      return res.status(400).json({ error: 'No matching verdict template' });
    }

    // Get optional personalized analysis from Claude (cached)
    let personalizedAnalysis = formatTemplate(template);

    if (anthropic && ANTHROPIC_API_KEY) {
      try {
        const coachingPrompt = getCoachingPrompt(template, game.idea, { viability, fit, fatigue });

        const message = await anthropic.messages.create({
          model: 'claude-3-5-haiku-20241022',
          max_tokens: 500,
          system: 'You are a helpful startup coach. Be concise, direct, and actionable.',
          messages: [{
            role: 'user',
            content: coachingPrompt
          }]
        });

        const analysisText = message.content[0].type === 'text' ? message.content[0].text : '';
        personalizedAnalysis = `${formatTemplate(template)}\n\n*Your personalized plan:*\n${analysisText}`;
      } catch (claudeError) {
        console.error('Claude personalization failed, using template:', claudeError);
        // Fall back to template if Claude fails
      }
    }

    // Save game completion
    const updateResult = await pool.query(
      `UPDATE games 
       SET viability = $1, fit = $2, fatigue = $3, verdict = $4, completed_at = NOW()
       WHERE id = $5
       RETURNING id, viability, fit, fatigue, verdict, created_at, completed_at`,
      [viability, fit, fatigue, template.verdict_type, gameId]
    );

    const completedGame = updateResult.rows[0];

    // Create game outcome record
    await pool.query(
      'INSERT INTO game_outcomes (game_id, outcome) VALUES ($1, $2)',
      [gameId, 'pending']
    );

    // Log activity
    await pool.query(
      'INSERT INTO activity_log (user_id, event_type, event_data) VALUES ($1, $2, $3)',
      [req.userId, 'game_completed', JSON.stringify({
        game_id: gameId,
        verdict: template.verdict_type,
        scores: { viability, fit, fatigue }
      })]
    );

    res.json({
      success: true,
      game: completedGame,
      verdict: template.verdict_type,
      analysis: personalizedAnalysis,
    });
  } catch (error) {
    console.error('Game completion error:', error);
    res.status(500).json({ error: 'Failed to complete game' });
  }
});

/**
 * GET /games
 * Get user's game history
 */
app.get('/games', async (req: Request, res: Response) => {
  if (!req.userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const result = await pool.query(
      `SELECT id, idea, risk_type, verdict, viability, fit, fatigue, created_at, completed_at
       FROM games
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.userId]
    );

    res.json({
      games: result.rows,
      total: result.rows.length,
    });
  } catch (error) {
    console.error('Game history error:', error);
    res.status(500).json({ error: 'Failed to fetch games' });
  }
});

/**
 * GET /games/:gameId
 * Get a specific game
 */
app.get('/games/:gameId', async (req: Request, res: Response) => {
  if (!req.userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { gameId } = req.params;

  try {
    const result = await pool.query(
      `SELECT id, idea, risk_type, verdict, viability, fit, fatigue, created_at, completed_at, game_data
       FROM games
       WHERE id = $1 AND user_id = $2`,
      [gameId, req.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Game not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Game fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch game' });
  }
});

// ============================================
// USER PROFILE ENDPOINTS
// ============================================

/**
 * GET /users/me
 * Get current user profile
 */
app.get('/users/me', async (req: Request, res: Response) => {
  if (!req.userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    // Verify user exists
    const userResult = await pool.query('SELECT id, email, name, bio, avatar_url, created_at FROM users WHERE id = $1', [req.userId]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = userResult.rows[0];

    // Get game stats
    const statsResult = await pool.query(
      `SELECT 
         COUNT(*) as total_games,
         COUNT(CASE WHEN verdict = 'BUILD' THEN 1 END) as build_count,
         COUNT(CASE WHEN verdict = 'PIVOT' THEN 1 END) as pivot_count,
         COUNT(CASE WHEN verdict = 'KILL' THEN 1 END) as kill_count
       FROM games
       WHERE user_id = $1`,
      [req.userId]
    );

    const stats = statsResult.rows[0];

    res.json({
      user,
      stats: {
        total_games: parseInt(stats.total_games),
        build_count: parseInt(stats.build_count),
        pivot_count: parseInt(stats.pivot_count),
        kill_count: parseInt(stats.kill_count),
      }
    });
  } catch (error) {
    console.error('User profile error:', error);
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
});

/**
 * PUT /users/me
 * Update user profile
 */
app.put('/users/me', async (req: Request, res: Response) => {
  if (!req.userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { name, bio, avatar_url } = req.body;

  try {
    const result = await pool.query(
      `UPDATE users 
       SET name = COALESCE($1, name), 
           bio = COALESCE($2, bio),
           avatar_url = COALESCE($3, avatar_url)
       WHERE id = $4
       RETURNING id, email, name, bio, avatar_url, created_at`,
      [name || null, bio || null, avatar_url || null, req.userId]
    );

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Profile update error:', error);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

// ============================================
// ANALYTICS ENDPOINTS (Phase 2)
// ============================================

/**
 * GET /stats/benchmarks
 * Get benchmark statistics for idea categories
 */
app.get('/stats/benchmarks', async (req: Request, res: Response) => {
  try {
    const { verdict, category } = req.query;

    let query = 'SELECT * FROM benchmark_stats WHERE 1=1';
    const params: any[] = [];

    if (verdict) {
      query += ` AND verdict_type = $${params.length + 1}`;
      params.push(verdict);
    }

    if (category) {
      query += ` AND idea_category = $${params.length + 1}`;
      params.push(category);
    }

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Benchmarks fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch benchmarks' });
  }
});

/**
 * GET /stats/similar-founders
 * Find similar founders (by verdict and scores)
 */
app.get('/stats/similar-founders', async (req: Request, res: Response) => {
  if (!req.userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const { verdict, tolerance = 2 } = req.query;

    if (!verdict) {
      return res.status(400).json({ error: 'Missing verdict parameter' });
    }

    // Find count of similar games
    const result = await pool.query(
      `SELECT 
         verdict,
         COUNT(*) as count,
         ROUND(AVG(viability)::numeric, 1) as avg_viability,
         ROUND(AVG(fit)::numeric, 1) as avg_fit,
         ROUND(AVG(fatigue)::numeric, 1) as avg_fatigue
       FROM games
       WHERE verdict = $1 AND user_id != $2
       GROUP BY verdict`,
      [verdict, req.userId]
    );

    if (result.rows.length === 0) {
      return res.json({
        verdict,
        similar_founders: 0,
        message: 'No similar founders yet',
      });
    }

    const stats = result.rows[0];

    res.json({
      verdict,
      similar_founders: parseInt(stats.count),
      avg_scores: {
        viability: parseFloat(stats.avg_viability),
        fit: parseFloat(stats.avg_fit),
        fatigue: parseFloat(stats.avg_fatigue),
      }
    });
  } catch (error) {
    console.error('Similar founders error:', error);
    res.status(500).json({ error: 'Failed to fetch similar founders' });
  }
});

// ============================================
// INTEGRATION ENDPOINTS (Phase 2)
// ============================================

/**
 * GET /integrations
 * Get user's integrations
 */
app.get('/integrations', async (req: Request, res: Response) => {
  if (!req.userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const result = await pool.query(
      `SELECT id, integration_type, external_id, is_active, created_at, last_synced
       FROM integrations
       WHERE user_id = $1`,
      [req.userId]
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Integrations fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch integrations' });
  }
});

/**
 * POST /integrations/:type/oauth-callback
 * Handle OAuth callback for integrations
 */
app.post('/integrations/:type/oauth-callback', async (req: Request, res: Response) => {
  if (!req.userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { type } = req.params;
  const { code, accessToken, externalId } = req.body;

  if (!['stripe', 'github', 'twitter'].includes(type)) {
    return res.status(400).json({ error: 'Invalid integration type' });
  }

  try {
    // In production: exchange code for token
    // For MVP: use provided accessToken directly

    await pool.query(
      `INSERT INTO integrations (user_id, integration_type, access_token, external_id, is_active)
       VALUES ($1, $2, $3, $4, true)
       ON CONFLICT (user_id, integration_type)
       DO UPDATE SET access_token = $3, external_id = $4, is_active = true`,
      [req.userId, type, accessToken, externalId]
    );

    res.json({ success: true, message: `${type} connected` });
  } catch (error) {
    console.error('OAuth callback error:', error);
    res.status(500).json({ error: 'Failed to connect integration' });
  }
});

/**
 * DELETE /integrations/:type
 * Disconnect an integration
 */
app.delete('/integrations/:type', async (req: Request, res: Response) => {
  if (!req.userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { type } = req.params;

  try {
    await pool.query(
      'DELETE FROM integrations WHERE user_id = $1 AND integration_type = $2',
      [req.userId, type]
    );

    res.json({ success: true, message: `${type} disconnected` });
  } catch (error) {
    console.error('Integration disconnect error:', error);
    res.status(500).json({ error: 'Failed to disconnect integration' });
  }
});

// ============================================
// HEALTH CHECK
// ============================================

app.get('/health', (req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ============================================
// ERROR HANDLING
// ============================================

app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// ============================================
// STARTUP
// ============================================

const PORT = process.env.PORT || API_PORT;

app.listen(PORT, () => {
  console.log(`🚀 BUILD/PIVOT/KILL API running on http://localhost:${PORT}`);
  console.log(`📊 Database: ${DATABASE_URL}`);
  console.log(`🤖 Claude integration: ${ANTHROPIC_API_KEY ? 'enabled' : 'disabled'}`);
});

export default app;
