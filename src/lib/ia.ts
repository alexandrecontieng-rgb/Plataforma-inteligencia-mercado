/**
 * Acesso ao modelo. Só roda no servidor.
 *
 * A chave é opcional: sem ela o portal funciona no modo de regras e diz isso
 * na tela. Com ela, a IA redige, mas nunca fornece números (ver verificador.ts).
 */
import Anthropic from "@anthropic-ai/sdk";
import { Limite, inteiroDoAmbiente } from "./protecao";

export const MODELO = process.env.ANTHROPIC_MODEL || "claude-opus-5-6";

export const temChave = () => Boolean(process.env.ANTHROPIC_API_KEY);

let cliente: Anthropic | null = null;
export function claude(): Anthropic {
  if (!cliente) cliente = new Anthropic({ timeout: 45_000, maxRetries: 1 });
  return cliente;
}

/** Recusa do modelo: o servidor cai para o modelo de reserva na mesma chamada. */
export const reserva = () => ({
  betas: ["server-side-fallback-2026-07-01"] satisfies Anthropic.Beta.AnthropicBeta[],
  fallbacks: "default" as const,
});

/** Limite das chamadas pagas: 12 por visitante a cada 10 minutos e um teto por dia. */
export const limiteDoModelo = new Limite({
  porChave: 12,
  janelaMs: 10 * 60_000,
  totalDia: inteiroDoAmbiente(process.env.LIMITE_DIARIO, 300),
});
