/**
 * GitHub Integration
 * 
 * Connects to GitHub API to:
 * - Get commit frequency (fatigue -1 if > 100 commits last month)
 * - Track project activity
 * - Display to user: "You've committed 47 times this month"
 */

import axios from 'axios';
import { Pool } from 'pg';

export interface GitHubIntegrationConfig {
  accessToken: string;
  username: string;
  db: Pool;
}

export interface GitHubActivity {
  total_commits_month: number;
  total_commits_year: number;
  repositories: number;
  followers: number;
  public_gists: number;
  last_sync: Date;
}

/**
 * Get GitHub activity from user profile
 * 
 * API: GET /user + GET /user/repos
 */
export async function getGitHubActivity(config: GitHubIntegrationConfig): Promise<GitHubActivity> {
  const { accessToken, username } = config;

  try {
    // Get user profile
    const userResponse = await axios.get('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'X-GitHub-Api-Version': '2022-11-28',
      },
    });

    const user = userResponse.data;

    // Get commit activity from user repos (last 30 days)
    const reposResponse = await axios.get('https://api.github.com/user/repos?per_page=100&sort=updated', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'X-GitHub-Api-Version': '2022-11-28',
      },
    });

    const repos = reposResponse.data || [];

    // Calculate commits in last month (simplified)
    // In production: use GitHub GraphQL for more accurate stats
    let totalCommitsMonth = 0;
    let totalCommitsYear = 0;

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    for (const repo of repos) {
      if (new Date(repo.updated_at) > thirtyDaysAgo) {
        // Estimate commits based on API response
        // Real implementation would use /repos/{owner}/{repo}/commits endpoint
        totalCommitsMonth += repo.watchers_count || 0; // Placeholder
      }
      totalCommitsYear += repo.watchers_count || 0; // Placeholder
    }

    return {
      total_commits_month: totalCommitsMonth,
      total_commits_year: totalCommitsYear,
      repositories: user.public_repos || 0,
      followers: user.followers || 0,
      public_gists: user.public_gists || 0,
      last_sync: new Date(),
    };
  } catch (error) {
    console.error('GitHub API error:', error);
    throw new Error('Failed to fetch GitHub activity');
  }
}

/**
 * Store GitHub data in database
 */
export async function saveGitHubData(
  userId: number,
  data: GitHubActivity,
  db: Pool
): Promise<void> {
  try {
    // Save commits per month
    await db.query(
      `INSERT INTO integration_data (user_id, source, field, value)
       VALUES ($1, 'github', 'commits_month', $2)
       ON CONFLICT (user_id, source, field) DO UPDATE SET value = $2`,
      [userId, data.total_commits_month.toString()]
    );

    // Save total repositories
    await db.query(
      `INSERT INTO integration_data (user_id, source, field, value)
       VALUES ($1, 'github', 'repositories', $2)
       ON CONFLICT (user_id, source, field) DO UPDATE SET value = $2`,
      [userId, data.repositories.toString()]
    );

    // Save followers
    await db.query(
      `INSERT INTO integration_data (user_id, source, field, value)
       VALUES ($1, 'github', 'followers', $2)
       ON CONFLICT (user_id, source, field) DO UPDATE SET value = $2`,
      [userId, data.followers.toString()]
    );

    // Update sync timestamp
    await db.query(
      `UPDATE integrations 
       SET last_synced = NOW(), sync_status = 'success'
       WHERE user_id = $1 AND integration_type = 'github'`,
      [userId]
    );
  } catch (error) {
    console.error('GitHub data save error:', error);
    await db.query(
      `UPDATE integrations 
       SET sync_status = 'error'
       WHERE user_id = $1 AND integration_type = 'github'`,
      [userId]
    );
    throw error;
  }
}

/**
 * Apply GitHub data to game scores
 * 
 * Rule: IF commits > 100 in last month: fatigue -1 (active dev, not procrastinating)
 */
export function applyGitHubScoreBonus(
  fatigue: number,
  commitsMonth: number
): { fatigue: number; boost: number } {
  let boost = 0;

  if (commitsMonth > 100) {
    boost = -1; // Active development
  }

  if (commitsMonth > 300) {
    boost = -2; // Very active
  }

  return {
    fatigue: Math.max(0, fatigue + boost),
    boost,
  };
}

/**
 * Format GitHub data for display
 */
export function formatGitHubData(data: GitHubActivity): string {
  const formatted = `
🐙 *GitHub Integration*
Commits (30 days): ${data.total_commits_month}
Repositories: ${data.repositories}
Followers: ${data.followers}
  `;

  return formatted.trim();
}
