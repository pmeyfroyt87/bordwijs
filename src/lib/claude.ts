// Talking to the Claude API straight from the browser. The API key is pasted
// in Settings and stored only on this phone. The Content Security Policy in
// vite.config.ts makes sure the page can't connect anywhere except itself and
// api.anthropic.com.

import type Anthropic from '@anthropic-ai/sdk';
import { getSetting } from './db';

export const DEFAULT_MODEL = 'claude-opus-5-5';

export interface ModelOption {
  id: string;
  label: string;
  // US dollars per million tokens (Anthropic price list, November 2026)
  inputPerMTok: number;
  outputPerMTok: number;
  cacheReadPerMTok: number;
  cacheWritePerMTok: number;
}

export const MODELS: readonly ModelOption[] = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5 (standaard, beste)', inputPerMTok: 4, outputPerMTok: 20, cacheReadPerMTok: 0.2, cacheWritePerMTok: 5 },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (sneller, goedkoper)', inputPerMTok: 2, outputPerMTok: 10, cacheReadPerMTok: 0.1, cacheWritePerMTok: 2.5 },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (snelst, goedkoopst)', inputPerMTok: 0.1, outputPerMTok: 0.5, cacheReadPerMTok: 0.01, cacheWritePerMTok: 0.125 },
];

export function modelOption(id: string): ModelOption | undefined {
  return MODELS.find((m) => m.id === id);
}

export async function currentModel(): Promise<string> {
  return (await getSetting<string>('model')) ?? DEFAULT_MODEL;
}

/** Estimated cost in US dollars; null for a model that isn't in the price list. */
export function estimateCostUsd(
  model: string,
  usage: { inputTokens: number; outputTokens: number; cacheReadTokens?: number; cacheWriteTokens?: number },
): number | null {
  const m = modelOption(model);
  if (!m) return null;
  return (
    (usage.inputTokens * m.inputPerMTok +
      usage.outputTokens * m.outputPerMTok +
      (usage.cacheReadTokens ?? 0) * m.cacheReadPerMTok +
      (usage.cacheWriteTokens ?? 0) * m.cacheWritePerMTok) /
    1_000_000
  );
}

/** A client for the browser. The SDK is loaded only when it's first needed. */
export async function makeClient(apiKey: string): Promise<Anthropic> {
  const { default: AnthropicClient } = await import('@anthropic-ai/sdk');
  return new AnthropicClient({
    apiKey,
    // Needed to call the API from a web page. Acceptable here because the key is
    // your own, stays on your phone, and the page can only reach api.anthropic.com.
    dangerouslyAllowBrowser: true,
    timeout: 120_000, // ms
    maxRetries: 2,
  });
}

export class ClaudeError extends Error {}

/** A Dutch explanation for anything that goes wrong talking to the API. */
export async function describeError(err: unknown): Promise<string> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'Geen internetverbinding. Probeer het opnieuw zodra je weer online bent.';
  }
  if (err instanceof ClaudeError) return err.message;
  const sdk = await import('@anthropic-ai/sdk');
  if (err instanceof sdk.APIConnectionTimeoutError) {
    return 'Claude reageerde niet op tijd. Probeer het nog eens.';
  }
  if (err instanceof sdk.APIConnectionError) {
    return 'Kon Claude niet bereiken. Controleer je internetverbinding.';
  }
  if (err instanceof sdk.AuthenticationError) {
    return 'De API-sleutel klopt niet. Controleer of je hem volledig hebt geplakt.';
  }
  if (err instanceof sdk.PermissionDeniedError) {
    return 'Deze API-sleutel heeft geen toegang. Kijk in de Claude Console of de sleutel actief is.';
  }
  if (err instanceof sdk.NotFoundError) {
    return 'Dit model is niet gevonden. Kies een ander model in Instellingen.';
  }
  if (err instanceof sdk.RateLimitError) {
    return 'Te veel verzoeken of je bestedingslimiet is bereikt. Wacht even of kijk in de Claude Console.';
  }
  if (err instanceof sdk.OverloadedError) {
    return 'Claude is op dit moment overbelast. Probeer het over een paar minuten opnieuw.';
  }
  if (err instanceof sdk.InternalServerError) {
    return 'Er is een storing bij Anthropic. Probeer het later opnieuw.';
  }
  if (err instanceof sdk.APIError) {
    const message = err.message ?? '';
    if (/credit balance/i.test(message)) {
      return 'Je API-tegoed is op. Vul het aan in de Claude Console (Billing).';
    }
    return `Claude gaf een foutmelding: ${message}`;
  }
  return `Er ging iets mis: ${err instanceof Error ? err.message : String(err)}`;
}

/**
 * Checks the key and the model with the Models API. This call costs no tokens.
 */
export async function testConnection(apiKey: string, model: string): Promise<string> {
  const client = await makeClient(apiKey);
  const info = await client.models.retrieve(model);
  return info.display_name ?? info.id;
}
