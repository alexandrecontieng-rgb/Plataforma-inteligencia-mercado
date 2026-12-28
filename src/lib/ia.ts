/**
 * Acesso ao modelo. Só roda no servidor.
 *
 * A chave é opcional: sem ela o portal funciona no modo de regras e diz isso
 * na tela. Com ela, a IA redige, mas nunca fornece números (ver verificador.ts).
 */
import Anthropic from "@anthropic-ai/sdk";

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

/**
 * Limite de uso em memória, por IP e total do dia. É uma demo pública com
 * chave paga: o limite protege o bolso, não substitui autenticação.
 */
const POR_IP = 12;
const JANELA_MS = 10 * 60_000;
const TOTAL_DIA = Number(process.env.LIMITE_DIARIO || 300);
const usos = new Map<string, number[]>();
let dia = "";
let totalDia = 0;

export function dentroDoLimite(ip: string): boolean {
  const agora = Date.now();
  const hoje = new Date(agora).toISOString().slice(0, 10);
  if (hoje !== dia) {
    dia = hoje;
    totalDia = 0;
    usos.clear();
  }
  const recentes = (usos.get(ip) ?? []).filter((t) => agora - t < JANELA_MS);
  if (recentes.length >= POR_IP || totalDia >= TOTAL_DIA) return false;
  recentes.push(agora);
  usos.set(ip, recentes);
  totalDia++;
  return true;
}

export function ipDe(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
}
