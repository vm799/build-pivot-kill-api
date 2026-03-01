/**
 * Twitter Integration
 * 
 * Connects to Twitter API v2 to:
 * - Get follower count (viability +1 if > 10k followers)
 * - Track audience size
 * - Display to user: "Your 42K followers are waiting for this"
 */

import axios from 'axios';
import { Pool } from 'pg';

export interface TwitterIntegrationConfig {
  accessToken: string;
  username: string;
  db: Pool;
}

export interface TwitterProfile {
  username: string;
  followers_count: number;
  following_count: number;
  tweet_count: number;
  verified: boolean;
  created_at: string;
  last_sync: Date;
}

/**
 * Get Twitter profile data
 * 
 * API: GET /2/users/by/username/{username}
 * Requires: Twitter API v2 access
 */
export async function getTwitterProfile(config: TwitterIntegrationConfig): Promise<TwitterProfile> {
  const { accessToken, username } = config;

  try {
    const response = await axios.get(`https://api.twitter.com/2/users/by/username/${username}`, {
      params: {
        'user.fields': 'public_metrics,created_at,verified',
      },
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    const userData = response.data.data;

    if (!userData) {
      throw new Error('Twitter user not found');
    }

    const metrics = userData.public_metrics || {};

    return {
      username: userData.username,
      followers_count: metrics.followers_count || 0,
      following_count: metrics.following_count || 0,
      tweet_count: metrics.tweet_count || 0,
      verified: userData.verified || false,
      created_at: userData.created_at || new Date().toISOString(),
      last_sync: new Date(),
    };
  } catch (error) {
    console.error('Twitter API error:', error);
    throw new Error('Failed to fetch Twitter profile');
  }
}

/**
 * Store Twitter data in database
 */
export async function saveTwitterData(
  userId: number,
  data: TwitterProfile,
  db: Pool
): Promise<void> {
  try {
    // Save followers count
    await db.query(
      `INSERT INTO integration_data (user_id, source, field, value)
       VALUES ($1, 'twitter', 'followers', $2)
       ON CONFLICT (user_id, source, field) DO UPDATE SET value = $2`,
      [userId, data.followers_count.toString()]
    );

    // Save following count
    await db.query(
      `INSERT INTO integration_data (user_id, source, field, value)
       VALUES ($1, 'twitter', 'following', $2)
       ON CONFLICT (user_id, source, field) DO UPDATE SET value = $2`,
      [userId, data.following_count.toString()]
    );

    // Save tweet count
    await db.query(
      `INSERT INTO integration_data (user_id, source, field, value)
       VALUES ($1, 'twitter', 'tweet_count', $2)
       ON CONFLICT (user_id, source, field) DO UPDATE SET value = $2`,
      [userId, data.tweet_count.toString()]
    );

    // Update sync timestamp
    await db.query(
      `UPDATE integrations 
       SET last_synced = NOW(), sync_status = 'success'
       WHERE user_id = $1 AND integration_type = 'twitter'`,
      [userId]
    );
  } catch (error) {
    console.error('Twitter data save error:', error);
    await db.query(
      `UPDATE integrations 
       SET sync_status = 'error'
       WHERE user_id = $1 AND integration_type = 'twitter'`,
      [userId]
    );
    throw error;
  }
}

/**
 * Apply Twitter data to game scores
 * 
 * Rule: IF followers > 10k: viability +1 (audience ready)
 */
export function applyTwitterScoreBonus(
  viability: number,
  followers: number
): { viability: number; boost: number } {
  let boost = 0;

  if (followers > 10000) {
    boost = 1; // Audience ready
  }

  if (followers > 50000) {
    boost = 2; // Large audience
  }

  if (followers > 100000) {
    boost = 3; // Massive audience
  }

  return {
    viability: Math.min(10, viability + boost),
    boost,
  };
}

/**
 * Format Twitter data for display
 */
export function formatTwitterData(data: TwitterProfile): string {
  const verified = data.verified ? '✓' : '';
  const formatted = `
🐦 *Twitter Integration* ${verified}
Followers: ${data.followers_count.toLocaleString()}
Following: ${data.following_count.toLocaleString()}
Tweets: ${data.tweet_count.toLocaleString()}
  `;

  return formatted.trim();
}
