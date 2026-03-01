/**
 * Stripe Integration
 * 
 * Connects to Stripe API to:
 * - Get account revenue (viability +3 if > $0)
 * - Track MRR/ARR
 * - Display to user: "You've made $X with this idea"
 */

import axios from 'axios';
import { Pool } from 'pg';

const STRIPE_API_VERSION = '2024-04-10';

export interface StripeIntegrationConfig {
  accessToken: string;
  stripeUserId: string;
  db: Pool;
}

export interface StripeRevenue {
  total_revenue: number;
  currency: string;
  mrr: number; // Monthly recurring revenue (estimated)
  customer_count: number;
  last_sync: Date;
}

/**
 * Get revenue from Stripe account
 * 
 * Stripe API call: GET /v1/accounts/{stripe_user_id}/charges
 * Calculates total revenue from charges
 */
export async function getStripeRevenue(config: StripeIntegrationConfig): Promise<StripeRevenue> {
  const { accessToken, stripeUserId } = config;

  try {
    // Stripe API doesn't directly expose revenue
    // Instead, we query charges and sum them up
    // In production: use Stripe Reporting API or webhook events

    const response = await axios.get(
      `https://api.stripe.com/v1/charges?limit=100&created[gte]=${Math.floor(Date.now() / 1000) - 30 * 24 * 60 * 60}`,
      {
        auth: {
          username: accessToken,
          password: '', // Stripe uses HTTP basic auth with token as username
        },
        headers: {
          'Stripe-Version': STRIPE_API_VERSION,
        },
      }
    );

    const charges = response.data.data || [];
    const totalRevenue = charges.reduce((sum: number, charge: any) => {
      if (charge.status === 'succeeded') {
        return sum + (charge.amount / 100); // Stripe amounts are in cents
      }
      return sum;
    }, 0);

    const mrr = totalRevenue / 30; // Simple approximation

    return {
      total_revenue: totalRevenue,
      currency: charges[0]?.currency?.toUpperCase() || 'USD',
      mrr,
      customer_count: charges.length,
      last_sync: new Date(),
    };
  } catch (error) {
    console.error('Stripe API error:', error);
    throw new Error('Failed to fetch Stripe revenue');
  }
}

/**
 * Store Stripe data in database
 */
export async function saveStripeData(
  userId: number,
  data: StripeRevenue,
  db: Pool
): Promise<void> {
  try {
    // Save revenue data
    await db.query(
      `INSERT INTO integration_data (user_id, source, field, value)
       VALUES ($1, 'stripe', 'revenue', $2)
       ON CONFLICT (user_id, source, field) DO UPDATE SET value = $2`,
      [userId, data.total_revenue.toString()]
    );

    // Save customer count
    await db.query(
      `INSERT INTO integration_data (user_id, source, field, value)
       VALUES ($1, 'stripe', 'customer_count', $2)
       ON CONFLICT (user_id, source, field) DO UPDATE SET value = $2`,
      [userId, data.customer_count.toString()]
    );

    // Save MRR
    await db.query(
      `INSERT INTO integration_data (user_id, source, field, value)
       VALUES ($1, 'stripe', 'mrr', $2)
       ON CONFLICT (user_id, source, field) DO UPDATE SET value = $2`,
      [userId, data.mrr.toString()]
    );

    // Update sync timestamp
    await db.query(
      `UPDATE integrations 
       SET last_synced = NOW(), sync_status = 'success'
       WHERE user_id = $1 AND integration_type = 'stripe'`,
      [userId]
    );
  } catch (error) {
    console.error('Stripe data save error:', error);
    await db.query(
      `UPDATE integrations 
       SET sync_status = 'error'
       WHERE user_id = $1 AND integration_type = 'stripe'`,
      [userId]
    );
    throw error;
  }
}

/**
 * Apply Stripe data to game scores
 * 
 * Rule: IF revenue > $0: viability +3 (proof of traction)
 */
export function applyStripeScoreBonus(
  viability: number,
  revenue: number
): { viability: number; boost: number } {
  let boost = 0;

  if (revenue > 0) {
    boost = 3; // Proof of traction
  }

  if (revenue > 10000) {
    boost = 4; // Strong traction
  }

  if (revenue > 100000) {
    boost = 5; // Excellent traction
  }

  return {
    viability: Math.min(10, viability + boost),
    boost,
  };
}

/**
 * Format Stripe data for display
 */
export function formatStripeData(data: StripeRevenue): string {
  const formatted = `
💰 *Stripe Integration*
Revenue: $${data.total_revenue.toFixed(2)} ${data.currency}
Customers: ${data.customer_count}
MRR: $${data.mrr.toFixed(2)}
  `;

  return formatted.trim();
}
