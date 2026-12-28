/**
 * Fatos: a unidade de prova do portal.
 *
 * Um fato é um número com tudo o que alguém precisa para conferi-lo: fórmula,
 * insumos, recorte, quantidade de linhas lidas e um nível de confiança
 * calculado por regra. A IA só pode falar de números que existam em um fato.
 */
import { SEMANAS, rotuloSemana } from "./dados";
import {
  METRICAS,
  descreverFiltro,
  desvioPadrao,
  media,
  serieSemanal,
  type Filtro,
  type MetricaId,
  type Unidade,
} from "./motor";

export type Nivel = "alta" | "média" | "baixa";

export interface Confianca {
  nivel: Nivel;
  motivo: string;
}

export interface Fato {
  id: string;
  titulo: string;
  valor: number;
  unidade: Unidade;
  /** Variação contra a semana anterior, quando faz sentido. */
  variacao?: {
    anterior: number;
    /** Diferença absoluta. Para métricas em %, é em pontos percentuais. */
    delta: number;
    /** Variação relativa. Ausente quando a métrica já é um percentual. */
    deltaPct?: number;
    /** Quantos desvios-padrão a variação representa frente às 12 semanas anteriores. Só em comparações semana contra semana. */
    z?: number;
  };
  formula: string;
  insumos: { rotulo: string; valor: number; unidade: Unidade }[];
  recorte: string;
  periodo: string;
  linhasLidas: number;
  /** PDVs com pedido no recorte: o tamanho da amostra. */
  pdvs: number;
  confianca: Confianca;
}

const ORDEM: Nivel[] = ["baixa", "média", "alta"];
export const menorNivel = (ns: Nivel[]): Nivel => ORDEM[Math.min(...ns.map((n) => ORDEM.indexOf(n)))];

/**
 * Regra de confiança. Duas perguntas, fica valendo a pior resposta:
 * 1. A amostra é grande o bastante? (PDVs com pedido no recorte)
 * 2. A variação se destaca do vaivém normal das últimas 12 semanas?
 */
export function confiancaDe(pdvs: number, z?: number): Confianca {
  const amostra: Nivel = pdvs >= 30 ? "alta" : pdvs >= 12 ? "média" : "baixa";
  if (z === undefined) {
    return { nivel: amostra, motivo: `${pdvs} PDVs no recorte` };
  }
  const az = Math.abs(z);
  const d = az.toFixed(1).replace(".", ",");
  const sinal: Nivel = az >= 2 ? "alta" : az >= 1 ? "média" : "baixa";
  const nivel = menorNivel([amostra, sinal]);
  const txtSinal =
    az >= 2
      ? `variação de ${d} desvios, fora do padrão das últimas 12 semanas`
      : az >= 1
        ? `variação de ${d} desvio, acima do vaivém normal mas não conclusiva`
        : `variação de ${d} desvio, dentro do vaivém normal`;
  return { nivel, motivo: `${pdvs} PDVs no recorte; ${txtSinal}` };
}

/** Fato de uma métrica em uma semana, comparada à semana anterior. */
export function fatoMetrica(id: string, metrica: MetricaId, f: Filtro, semana = SEMANAS): Fato {
  const m = METRICAS[metrica];
  const serie = serieSemanal(f);
  const atual = serie[semana - 1];
  const valor = m.calc(atual);
  const ehPct = m.unidade === "pct";

  let variacao: Fato["variacao"];
  if (semana > 1) {
    const anterior = m.calc(serie[semana - 2]);
    // Histórico de variações semana contra semana, sem incluir a variação avaliada.
    const hist: number[] = [];
    for (let s = Math.max(2, semana - 12); s < semana; s++) {
      const a = m.calc(serie[s - 1]);
      const b = m.calc(serie[s - 2]);
      hist.push(ehPct ? a - b : b ? (a - b) / b : 0);
    }
    const delta = valor - anterior;
    const rel = anterior ? delta / anterior : 0;
    const dp = desvioPadrao(hist);
    const z = dp ? ((ehPct ? delta : rel) - media(hist)) / dp : 0;
    variacao = { anterior, delta, deltaPct: ehPct ? undefined : rel, z };
  }

  return {
    id,
    titulo: `${m.nome}, ${descreverFiltro(f)}`,
    valor,
    unidade: m.unidade,
    variacao,
    formula: m.formula,
    insumos: m.insumos(atual),
    recorte: descreverFiltro(f),
    periodo: `Semana ${semana} (${rotuloSemana(semana)})`,
    linhasLidas: atual.linhas,
    pdvs: atual.pdvsComPedido,
    confianca: confiancaDe(atual.pdvsComPedido, variacao?.z),
  };
}

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const brl2 = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const num = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const dec1 = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Formata um valor na sua unidade. É a única formatação de números do portal. */
export function formatar(valor: number, unidade: Unidade, opts: { sinal?: boolean; preciso?: boolean } = {}): string {
  const sinal = opts.sinal && valor > 0 ? "+" : "";
  const v = Object.is(valor, -0) ? 0 : valor;
  switch (unidade) {
    case "BRL":
      return sinal + (opts.preciso ? brl2 : brl).format(v).replace("-", "−");
    case "cx":
      return `${sinal}${num.format(v).replace("-", "−")} cx`;
    case "pct":
      return `${sinal}${dec1.format(v * 100).replace("-", "−")}%`;
    case "pp":
      return `${sinal}${dec1.format(v * 100).replace("-", "−")} p.p.`;
    case "idx":
      return dec1.format(v);
    case "n":
      return sinal + num.format(v).replace("-", "−");
  }
}

/** Texto curto da variação de um fato: "−12,4%" ou "+1,8 p.p.". */
export function formatarVariacao(f: Fato): string {
  if (!f.variacao) return "";
  return f.variacao.deltaPct !== undefined
    ? formatar(f.variacao.deltaPct, "pct", { sinal: true })
    : formatar(f.variacao.delta, "pp", { sinal: true });
}

/**
 * Todos os textos numéricos que um fato autoriza. O verificador usa esta lista
 * para checar se um número escrito pela IA veio mesmo de uma fonte.
 */
export function numerosAutorizados(f: Fato): string[] {
  const out = [formatar(f.valor, f.unidade), formatar(f.valor, f.unidade, { preciso: true })];
  for (const i of f.insumos) out.push(formatar(i.valor, i.unidade));
  if (f.variacao) {
    out.push(formatar(f.variacao.anterior, f.unidade), formatarVariacao(f));
    out.push(formatar(f.variacao.delta, f.unidade === "pct" ? "pp" : f.unidade, { sinal: true }));
  }
  out.push(String(f.pdvs));
  return out;
}
