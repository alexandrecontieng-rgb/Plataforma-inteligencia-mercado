/**
 * Motor de cálculo. Funções puras sobre a base: toda soma exibida no
 * portal sai das somas deste arquivo; os módulos de regra (sinais, promo, metas, carteira) só as combinam.
 */
import { base, SEMANAS, ZONAS, type Canal, type Categoria, type Zona } from "./dados";

export interface Filtro {
  zona?: Zona;
  bairro?: string;
  categoria?: Categoria;
  canal?: Canal;
  sku?: string;
  /** Ignora linhas vendidas em campanha promocional (para calcular linha de base). */
  semPromo?: boolean;
}

export type Dimensao = "zona" | "bairro" | "categoria" | "canal" | "sku" | "pdv";

/** Somas brutas de um recorte. Toda métrica é derivada destas somas. */
export interface Soma {
  /** Receita a preço de lista, antes do desconto. */
  receitaBruta: number;
  /** Receita líquida, depois do desconto. */
  receita: number;
  custo: number;
  volume: number;
  volumePerdido: number;
  linhas: number;
  /** PDVs com ao menos uma caixa faturada. */
  pdvs: number;
  /** PDVs que fizeram pedido, atendido ou não. É o tamanho da amostra. */
  pdvsComPedido: number;
}

export type MetricaId =
  | "receita"
  | "volume"
  | "margem"
  | "margemPct"
  | "descontoPct"
  | "rupturaPct"
  | "cobertura"
  | "ticket";

export type Unidade = "BRL" | "cx" | "pct" | "pp" | "n" | "idx";

export interface Metrica {
  id: MetricaId;
  nome: string;
  unidade: Unidade;
  /** Se um aumento é boa notícia. */
  altaEhBom: boolean;
  formula: string;
  calc: (s: Soma) => number;
  /** Somas que entram na fórmula, para a trilha de auditoria. */
  insumos: (s: Soma) => { rotulo: string; valor: number; unidade: Unidade }[];
}

export const METRICAS: Record<MetricaId, Metrica> = {
  receita: {
    id: "receita",
    nome: "Receita líquida",
    unidade: "BRL",
    altaEhBom: true,
    formula: "Σ caixas faturadas × preço de lista × (1 − desconto)",
    calc: (s) => s.receita,
    insumos: (s) => [
      { rotulo: "Receita a preço de lista", valor: s.receitaBruta, unidade: "BRL" },
      { rotulo: "Descontos concedidos", valor: s.receitaBruta - s.receita, unidade: "BRL" },
    ],
  },
  volume: {
    id: "volume",
    nome: "Volume",
    unidade: "cx",
    altaEhBom: true,
    formula: "Σ caixas faturadas",
    calc: (s) => s.volume,
    insumos: (s) => [{ rotulo: "Caixas faturadas", valor: s.volume, unidade: "cx" }],
  },
  margem: {
    id: "margem",
    nome: "Margem bruta",
    unidade: "BRL",
    altaEhBom: true,
    formula: "Receita líquida − Σ caixas faturadas × custo",
    calc: (s) => s.receita - s.custo,
    insumos: (s) => [
      { rotulo: "Receita líquida", valor: s.receita, unidade: "BRL" },
      { rotulo: "Custo das caixas faturadas", valor: s.custo, unidade: "BRL" },
    ],
  },
  margemPct: {
    id: "margemPct",
    nome: "Margem bruta %",
    unidade: "pct",
    altaEhBom: true,
    formula: "(Receita líquida − custo) ÷ receita líquida",
    calc: (s) => (s.receita ? (s.receita - s.custo) / s.receita : 0),
    insumos: (s) => [
      { rotulo: "Receita líquida", valor: s.receita, unidade: "BRL" },
      { rotulo: "Custo das caixas faturadas", valor: s.custo, unidade: "BRL" },
    ],
  },
  descontoPct: {
    id: "descontoPct",
    nome: "Desconto médio",
    unidade: "pct",
    altaEhBom: false,
    formula: "Descontos concedidos ÷ receita a preço de lista",
    calc: (s) => (s.receitaBruta ? (s.receitaBruta - s.receita) / s.receitaBruta : 0),
    insumos: (s) => [
      { rotulo: "Descontos concedidos", valor: s.receitaBruta - s.receita, unidade: "BRL" },
      { rotulo: "Receita a preço de lista", valor: s.receitaBruta, unidade: "BRL" },
    ],
  },
  rupturaPct: {
    id: "rupturaPct",
    nome: "Ruptura",
    unidade: "pct",
    altaEhBom: false,
    formula: "Caixas não atendidas ÷ (caixas faturadas + caixas não atendidas)",
    calc: (s) => (s.volume + s.volumePerdido ? s.volumePerdido / (s.volume + s.volumePerdido) : 0),
    insumos: (s) => [
      { rotulo: "Caixas não atendidas", valor: s.volumePerdido, unidade: "cx" },
      { rotulo: "Caixas faturadas", valor: s.volume, unidade: "cx" },
    ],
  },
  cobertura: {
    id: "cobertura",
    nome: "PDVs com compra",
    unidade: "n",
    altaEhBom: true,
    formula: "Contagem de PDVs distintos com ao menos uma caixa faturada",
    calc: (s) => s.pdvs,
    insumos: (s) => [{ rotulo: "PDVs com compra", valor: s.pdvs, unidade: "n" }],
  },
  ticket: {
    id: "ticket",
    nome: "Receita por PDV",
    unidade: "BRL",
    altaEhBom: true,
    formula: "Receita líquida ÷ PDVs com compra",
    calc: (s) => (s.pdvs ? s.receita / s.pdvs : 0),
    insumos: (s) => [
      { rotulo: "Receita líquida", valor: s.receita, unidade: "BRL" },
      { rotulo: "PDVs com compra", valor: s.pdvs, unidade: "n" },
    ],
  },
};

export const LISTA_METRICAS = Object.values(METRICAS);

const vazio = (): Soma & { _pdvs: Set<number>; _pedido: Set<number> } => ({
  receitaBruta: 0,
  receita: 0,
  custo: 0,
  volume: 0,
  volumePerdido: 0,
  linhas: 0,
  pdvs: 0,
  pdvsComPedido: 0,
  _pdvs: new Set(),
  _pedido: new Set(),
});

function chave(dim: Dimensao, pdv: number, sku: number): string {
  const b = base();
  switch (dim) {
    case "zona":
      return b.pdvs[pdv].zona;
    case "bairro":
      return b.pdvs[pdv].bairro;
    case "canal":
      return b.pdvs[pdv].canal;
    case "pdv":
      return b.pdvs[pdv].id;
    case "categoria":
      return b.skus[sku].categoria;
    case "sku":
      return b.skus[sku].id;
  }
}

/**
 * A base nasce ordenada por semana. Este índice guarda onde cada semana começa,
 * para que uma consulta de uma semana leia só as linhas dela e não a base inteira.
 */
let inicioDaSemana: number[] | null = null;
function faixa(de: number, ate: number): [number, number] {
  const { linhas } = base();
  if (!inicioDaSemana) {
    inicioDaSemana = new Array<number>(SEMANAS + 2).fill(linhas.length);
    for (let i = linhas.length - 1; i >= 0; i--) inicioDaSemana[linhas[i].semana] = i;
    for (let s = SEMANAS; s >= 1; s--) inicioDaSemana[s] = Math.min(inicioDaSemana[s], inicioDaSemana[s + 1]);
  }
  const a = Math.max(1, de);
  const z = Math.min(SEMANAS, ate);
  return a > z ? [0, 0] : [inicioDaSemana[a], inicioDaSemana[z + 1]];
}

/**
 * Passada única pelo intervalo. Agrupa por uma função de chave e devolve as somas
 * de cada grupo. Todas as consultas do portal passam por aqui.
 */
function agrupar(
  f: Filtro,
  de: number,
  ate: number,
  grupo: (semana: number, pdv: number, sku: number) => string,
): Map<string, Soma> {
  const b = base();
  const acc = new Map<string, ReturnType<typeof vazio>>();
  const [ini, fim] = faixa(de, ate);
  for (let i = ini; i < fim; i++) {
    const l = b.linhas[i];
    const pdv = b.pdvs[l.pdv];
    const sku = b.skus[l.sku];
    if (f.zona && pdv.zona !== f.zona) continue;
    if (f.bairro && pdv.bairro !== f.bairro) continue;
    if (f.canal && pdv.canal !== f.canal) continue;
    if (f.categoria && sku.categoria !== f.categoria) continue;
    if (f.sku && sku.id !== f.sku) continue;
    if (f.semPromo && l.promo) continue;
    const k = grupo(l.semana, l.pdv, l.sku);
    let s = acc.get(k);
    if (!s) acc.set(k, (s = vazio()));
    const bruta = l.volume * sku.precoLista;
    s.receitaBruta += bruta;
    s.receita += bruta * (1 - l.desconto);
    s.custo += l.volume * sku.custo;
    s.volume += l.volume;
    s.volumePerdido += l.volumePerdido;
    s.linhas += 1;
    s._pedido.add(l.pdv);
    if (l.volume > 0) s._pdvs.add(l.pdv);
  }
  const out = new Map<string, Soma>();
  for (const [k, s] of acc) {
    const { _pdvs, _pedido, ...resto } = s;
    out.set(k, { ...resto, pdvs: _pdvs.size, pdvsComPedido: _pedido.size });
  }
  return out;
}

const SOMA_ZERO: Soma = { receitaBruta: 0, receita: 0, custo: 0, volume: 0, volumePerdido: 0, linhas: 0, pdvs: 0, pdvsComPedido: 0 };

/** Somas de um recorte em um intervalo de semanas (inclusive). */
export function somar(f: Filtro, de: number, ate: number): Soma {
  return agrupar(f, de, ate, () => "t").get("t") ?? SOMA_ZERO;
}

/** Uma soma por semana, da semana 1 até a última. */
export function serieSemanal(f: Filtro): Soma[] {
  const k = JSON.stringify([f.zona, f.bairro, f.categoria, f.canal, f.sku, f.semPromo]);
  let serie = memoSerie.get(k);
  if (!serie) {
    const m = agrupar(f, 1, SEMANAS, (semana) => String(semana));
    serie = Array.from({ length: SEMANAS }, (_, i) => m.get(String(i + 1)) ?? SOMA_ZERO);
    memoSerie.set(k, serie);
  }
  return serie;
}

const memoSerie = new Map<string, Soma[]>();

export interface Grupo {
  chave: string;
  rotulo: string;
  soma: Soma;
}

export function rotuloDe(dim: Dimensao, k: string): string {
  const b = base();
  if (dim === "bairro") return b.bairros.find((x) => x.id === k)?.nome ?? k;
  if (dim === "sku") return b.skus.find((x) => x.id === k)?.nome ?? k;
  if (dim === "pdv") return b.pdvs.find((x) => x.id === k)?.nome ?? k;
  return k;
}

/** Somas por valor de uma dimensão. */
export function porDimensao(dim: Dimensao, f: Filtro, de: number, ate: number): Grupo[] {
  const m = agrupar(f, de, ate, (_s, pdv, sku) => chave(dim, pdv, sku));
  return [...m].map(([k, soma]) => ({ chave: k, rotulo: rotuloDe(dim, k), soma }));
}

export function descreverFiltro(f: Filtro): string {
  const partes: string[] = [];
  if (f.sku) partes.push(rotuloDe("sku", f.sku));
  if (f.categoria) partes.push(f.categoria);
  if (f.bairro) partes.push(rotuloDe("bairro", f.bairro));
  if (f.zona) partes.push(`zona ${f.zona}`);
  if (f.canal) partes.push(`canal ${f.canal}`);
  return partes.length ? partes.join(", ") : "toda a operação";
}

/** Preço líquido médio praticado e preço do concorrente, por SKU e zona, em uma semana. */
export function indicePreco(skuId: string, zona: Zona, semana: number) {
  const b = base();
  const iSku = b.skus.findIndex((s) => s.id === skuId);
  const s = somar({ sku: skuId, zona }, semana, semana);
  const nosso = s.volume ? s.receita / s.volume : 0;
  const deles = b.concorrente[iSku][ZONAS.indexOf(zona)][semana - 1];
  return { nosso, concorrente: deles, indice: nosso && deles ? (nosso / deles) * 100 : 0, volume: s.volume, pdvs: s.pdvsComPedido, linhas: s.linhas };
}

export function media(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

export function desvioPadrao(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = media(xs);
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
}
