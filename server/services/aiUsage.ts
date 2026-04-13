/**
 * aiUsage.ts
 * Shared helpers for:
 * - Resolving the correct OpenAI API key per business (with global fallback)
 * - Logging token usage + estimated cost to ai_usage_log
 */

import OpenAI from 'openai';
import { getDb } from '../db.js';

// Pricing per million tokens (USD) — update if OpenAI changes rates
const MODEL_COSTS: Record<string, { input: number; output: number }> = {
  'gpt-4.1':        { input: 2.00,  output: 8.00  },
  'gpt-4o':         { input: 2.50,  output: 10.00 },
  'gpt-4o-mini':    { input: 0.15,  output: 0.60  },
  'gpt-4.1-mini':   { input: 0.40,  output: 1.60  },
  'gpt-4.1-nano':   { input: 0.10,  output: 0.40  },
};

export function getOpenAIForUser(userId?: number): OpenAI {
  const db = getDb();

  // 1. Per-business key (if configured)
  if (userId) {
    const row = db.prepare('SELECT openai_api_key FROM knowledge_base WHERE user_id = ?').get(userId) as any;
    if (row?.openai_api_key?.trim()) {
      return new OpenAI({ apiKey: row.openai_api_key.trim() });
    }
  }

  // 2. Global platform key (set by superadmin)
  const globalRow = db.prepare("SELECT value FROM global_settings WHERE key = 'openai_api_key'").get() as any;
  if (globalRow?.value?.trim()) return new OpenAI({ apiKey: globalRow.value.trim() });

  // 3. Environment variable fallback
  const envKey = process.env.OPENAI_API_KEY;
  if (envKey) return new OpenAI({ apiKey: envKey });

  throw new Error('No hay clave de OpenAI configurada. Añádela en el Panel de Admin → Config IA o en la empresa correspondiente.');
}

export function logAIUsage(
  userId: number,
  model: string,
  promptTokens: number,
  completionTokens: number,
  callType: 'chat' | 'insights' | 'brain' | 'scrape' | 'other' = 'chat'
): void {
  try {
    const costs = MODEL_COSTS[model] || MODEL_COSTS['gpt-4o'];
    const costUsd = (promptTokens * costs.input + completionTokens * costs.output) / 1_000_000;
    const db = getDb();
    db.prepare(
      'INSERT INTO ai_usage_log (user_id, model, prompt_tokens, completion_tokens, total_tokens, cost_usd, call_type) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(userId, model, promptTokens, completionTokens, promptTokens + completionTokens, costUsd, callType);
  } catch (_) {
    // Non-blocking — never let logging crash the agent
  }
}
