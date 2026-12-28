/**
 * Proteção das rotas de API. Só roda no servidor.
 *
 * A demo é pública e a chave do modelo é paga, então cada rota passa por três
 * portões antes de gastar: origem do pedido, tamanho e formato do corpo, e
 * limite de uso. Nada disto substitui autenticação; reduz abuso e custo.
 */

/** Resposta JSON que nunca fica em cache de navegador nem de CDN. */
export function json(corpo: unknown, status = 200, cabecalhos: Record<string, string> = {}): Response {
  return Response.json(corpo, { status, headers: { "cache-control": "no-store", ...cabecalhos } });
}

/**
 * IP do visitante. Vale o cabeçalho escrito pela plataforma de hospedagem,
 * que o cliente não consegue forjar; `x-forwarded-for` fica por último porque
 * fora de um proxy confiável quem preenche é o próprio cliente.
 */
export function ipDe(req: Request): string {
  const h = req.headers;
  const ip =
    h.get("x-vercel-forwarded-for") ?? h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0] ?? "";
  return ip.trim().slice(0, 64) || "local";
}

/**
 * As rotas só atendem a própria tela. Navegadores mandam `Origin` em todo POST
 * e `Sec-Fetch-Site` em todo pedido: se um dos dois aponta outro site, recusa.
 * Clientes sem esses cabeçalhos (curl, monitoramento) passam e caem no limite de uso.
 */
export function mesmaOrigem(req: Request): boolean {
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return false;
  const origem = req.headers.get("origin");
  if (!origem) return true;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    return new URL(origem).host === host;
  } catch {
    return false;
  }
}

export type Leitura = { ok: true; dados: unknown } | { ok: false; status: 400 | 413 | 415 };

/** Lê o corpo como JSON, com teto de tamanho conferido antes e durante a leitura. */
export async function lerJson(req: Request, maxBytes: number): Promise<Leitura> {
  if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return { ok: false, status: 415 };
  if (Number(req.headers.get("content-length") ?? 0) > maxBytes) return { ok: false, status: 413 };
  if (!req.body) return { ok: false, status: 400 };

  const leitor = req.body.getReader();
  const partes: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await leitor.cancel();
      return { ok: false, status: 413 };
    }
    partes.push(value);
  }
  try {
    return { ok: true, dados: JSON.parse(Buffer.concat(partes).toString("utf8")) };
  } catch {
    return { ok: false, status: 400 };
  }
}

export interface OpcoesLimite {
  /** Pedidos por visitante dentro da janela. */
  porChave: number;
  janelaMs: number;
  /** Teto de pedidos do dia, somando todos os visitantes. */
  totalDia: number;
  /** Teto de visitantes guardados, para a memória não crescer sem fim. */
  maxChaves?: number;
  agora?: () => number;
}

export type Permissao = { ok: true } | { ok: false; esperarSeg: number };

/**
 * Limite de uso em memória: janela deslizante por visitante e teto diário.
 * Vale por processo. Em hospedagem com várias instâncias cada uma conta
 * separado, então o teto real de gasto deve ser definido também no provedor do modelo.
 */
export class Limite {
  private usos = new Map<string, number[]>();
  private dia = "";
  private noDia = 0;
  private readonly agora: () => number;
  private readonly maxChaves: number;

  constructor(private readonly o: OpcoesLimite) {
    this.agora = o.agora ?? Date.now;
    this.maxChaves = o.maxChaves ?? 5000;
  }

  tentar(chave: string): Permissao {
    const t = this.agora();
    const hoje = new Date(t).toISOString().slice(0, 10);
    if (hoje !== this.dia) {
      this.dia = hoje;
      this.noDia = 0;
      this.usos.clear();
    }
    if (this.noDia >= this.o.totalDia) {
      const amanha = Date.parse(`${hoje}T00:00:00Z`) + 86_400_000;
      return { ok: false, esperarSeg: Math.ceil((amanha - t) / 1000) };
    }
    const recentes = (this.usos.get(chave) ?? []).filter((x) => t - x < this.o.janelaMs);
    if (recentes.length >= this.o.porChave) {
      return { ok: false, esperarSeg: Math.max(1, Math.ceil((recentes[0] + this.o.janelaMs - t) / 1000)) };
    }
    recentes.push(t);
    // Reinsere no fim: o Map guarda ordem de inserção, então o primeiro é o visitante parado há mais tempo.
    this.usos.delete(chave);
    this.usos.set(chave, recentes);
    if (this.usos.size > this.maxChaves) this.usos.delete(this.usos.keys().next().value!);
    this.noDia++;
    return { ok: true };
  }
}

/** Número inteiro positivo vindo de variável de ambiente, com valor padrão se vier vazio ou inválido. */
export function inteiroDoAmbiente(valor: string | undefined, padrao: number): number {
  const n = Number(valor);
  return Number.isInteger(n) && n > 0 ? n : padrao;
}
