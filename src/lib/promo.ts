/**
 * Simulador de promoção. Conta fechada, sem IA: dado um desconto adicional,
 * estima volume, margem e retorno a partir da linha de base e da elasticidade.
 */
import { SEMANAS, base, type Canal, type Zona } from "./dados";
import { confiancaDe, menorNivel, type Confianca, type Fato } from "./fatos";
import { desvioPadrao, media, serieSemanal, somar, type Soma } from "./motor";

export interface EntradaPromo {
  sku: string;
  zonas: Zona[];
  canal?: Canal;
  /** Desconto adicional para o PDV sobre o preço praticado hoje, de 0 a 1. */
  desconto: number;
  /** Duração em semanas. */
  semanas: number;
  /** Parte do desconto bancada pela indústria (verba), de 0 a 1. */
  verba: number;
  /** Parte do volume adicional que é compra antecipada e some depois da promoção. */
  antecipacao: number;
  /** Parte do volume adicional que sai de outros SKUs da mesma categoria. */
  canibalizacao: number;
}

export const PREMISSAS_PADRAO = { verba: 0.5, antecipacao: 0.15, canibalizacao: 0.2 };
const SEMANAS_BASE = 8;

export interface Cenario {
  nome: "Conservador" | "Base" | "Otimista";
  elasticidade: number;
  ganhoVolume: number;
  resultado: number;
  retorno: number;
}

export interface PassoCascata {
  rotulo: string;
  valor: number;
  tipo: "total" | "delta";
}

export interface ResultadoPromo {
  viavel: boolean;
  motivoInviavel?: string;
  linhaDeBase: {
    volumeSemana: number;
    precoLiquido: number;
    custo: number;
    pdvs: number;
    semanasUsadas: string;
  };
  elasticidade: number;
  precoPromo: number;
  ganhoVolume: number;
  ganhoNecessario: number;
  volumeAdicional: number;
  investimento: number;
  margemSem: number;
  margemCom: number;
  resultado: number;
  retorno: number;
  cascata: PassoCascata[];
  cenarios: Cenario[];
  confianca: Confianca;
  fatos: Fato[];
}

function somaZonas(e: EntradaPromo, semPromo: boolean, sku?: string, categoria = false): Soma[] {
  const b = base();
  const alvo = b.skus.find((s) => s.id === e.sku)!;
  const series = e.zonas.map((zona) =>
    serieSemanal({
      zona,
      canal: e.canal,
      semPromo,
      ...(categoria ? { categoria: alvo.categoria } : { sku: sku ?? e.sku }),
    }),
  );
  return Array.from({ length: SEMANAS }, (_, i) =>
    series.reduce<Soma>(
      (a, s) => ({
        receitaBruta: a.receitaBruta + s[i].receitaBruta,
        receita: a.receita + s[i].receita,
        custo: a.custo + s[i].custo,
        volume: a.volume + s[i].volume,
        volumePerdido: a.volumePerdido + s[i].volumePerdido,
        linhas: a.linhas + s[i].linhas,
        pdvs: a.pdvs + s[i].pdvs,
        pdvsComPedido: a.pdvsComPedido + s[i].pdvsComPedido,
      }),
      { receitaBruta: 0, receita: 0, custo: 0, volume: 0, volumePerdido: 0, linhas: 0, pdvs: 0, pdvsComPedido: 0 },
    ),
  );
}

function conta(v0: number, p0: number, c: number, mCat: number, e: EntradaPromo, elast: number) {
  // O PDV enxerga o desconto cheio; o distribuidor só arca com a parte que a verba não cobre.
  const p1 = p0 * (1 - e.desconto * (1 - e.verba));
  const ganho = Math.pow(1 - e.desconto, elast) - 1;
  const w = e.semanas;
  const volAdicional = w * v0 * ganho;
  const margemSem = w * v0 * (p0 - c);
  const custoDesconto = -w * v0 * (p0 - p1);
  const margemAdicional = volAdicional * (p1 - c);
  const antecip = -e.antecipacao * volAdicional * (p0 - c);
  const canib = -e.canibalizacao * volAdicional * mCat;
  const resultado = custoDesconto + margemAdicional + antecip + canib;
  // Investimento = a parte do desconto que sai do bolso do distribuidor durante a promoção.
  const investimento = w * v0 * (1 + ganho) * (p0 - p1);
  return { p1, ganho, volAdicional, margemSem, custoDesconto, margemAdicional, antecip, canib, resultado, investimento };
}

export function simularPromo(e: EntradaPromo): ResultadoPromo {
  const b = base();
  const sku = b.skus.find((s) => s.id === e.sku)!;
  const de = SEMANAS - SEMANAS_BASE + 1;
  // Semana em que todo o recorte estava em campanha não tem venda de base: fica fora da média, em vez de entrar como zero.
  const janela = somaZonas(e, true)
    .slice(de - 1)
    .filter((s) => s.volume > 0);
  const semanasDeBase = janela.length;
  const tot = janela.reduce((a, s) => ({ v: a.v + s.volume, r: a.r + s.receita, c: a.c + s.custo }), { v: 0, r: 0, c: 0 });

  const pdvs = e.zonas.reduce(
    (a, zona) => a + somar({ zona, canal: e.canal, sku: e.sku, semPromo: true }, de, SEMANAS).pdvs,
    0,
  );
  const semanasUsadas =
    semanasDeBase === SEMANAS_BASE
      ? `semanas ${de} a ${SEMANAS}, sem as vendas feitas em campanha`
      : `${semanasDeBase} das semanas ${de} a ${SEMANAS}; as demais estavam inteiras em campanha`;

  const v0 = semanasDeBase ? tot.v / semanasDeBase : 0;
  const p0 = tot.v ? tot.r / tot.v : sku.precoLista;
  const c = sku.custo;

  // Margem unitária média da categoria no mesmo recorte: é o que se perde por caixa canibalizada.
  const cat = somaZonas(e, true, undefined, true).slice(de - 1);
  const catTot = cat.reduce((a, s) => ({ v: a.v + s.volume, m: a.m + s.receita - s.custo }), { v: 0, m: 0 });
  const mCat = catTot.v ? catTot.m / catTot.v : 0;

  const r = conta(v0, p0, c, mCat, e, sku.elasticidade);
  const viavel = r.p1 > c && v0 > 0;
  // Empate pela conta inteira: cada caixa adicional rende a margem na promoção menos o que
  // se perde em antecipação e canibalização; o total precisa cobrir o desconto dado ao volume de base.
  const rendePorCaixa = r.p1 - c - e.antecipacao * (p0 - c) - e.canibalizacao * mCat;
  const ganhoNecessario = rendePorCaixa > 0 ? (p0 - r.p1) / rendePorCaixa : Infinity;

  const cenarios: Cenario[] = (
    [
      ["Conservador", sku.elasticidade + 0.4],
      ["Base", sku.elasticidade],
      ["Otimista", sku.elasticidade - 0.4],
    ] as const
  ).map(([nome, el]) => {
    const x = conta(v0, p0, c, mCat, e, el);
    return { nome, elasticidade: el, ganhoVolume: x.ganho, resultado: x.resultado, retorno: x.investimento ? x.resultado / x.investimento : 0 };
  });

  // Confiança: amostra da linha de base, estabilidade do volume e acordo entre cenários.
  const vols = janela.map((s) => s.volume);
  const cv = media(vols) ? desvioPadrao(vols) / media(vols) : 1;
  const amostra = confiancaDe(pdvs).nivel;
  const estabilidade = cv <= 0.12 ? "alta" : cv <= 0.25 ? "média" : "baixa";
  const acordo = Math.sign(cenarios[0].resultado) === Math.sign(cenarios[2].resultado) ? "alta" : "baixa";
  const confianca: Confianca = {
    nivel: menorNivel([amostra, estabilidade, acordo]),
    motivo: [
      `${pdvs} PDVs na linha de base`,
      `volume semanal varia ${(cv * 100).toFixed(0)}% em torno da média`,
      acordo === "alta" ? "os três cenários apontam para o mesmo lado" : "o sinal do resultado muda entre os cenários",
    ].join("; "),
  };

  const recorte = `${sku.nome}, ${e.zonas.length === 6 ? "todas as zonas" : "zona " + e.zonas.join(", ")}${e.canal ? ", canal " + e.canal : ""}`;
  const linhasLidas = janela.reduce((a, s) => a + s.linhas, 0);
  const comum = { recorte, periodo: `Linha de base: ${semanasUsadas}`, linhasLidas, pdvs, confianca };
  const fatos: Fato[] = [
    {
      id: "P1",
      titulo: "Volume semanal de base",
      valor: v0,
      unidade: "cx",
      formula: "Σ caixas faturadas fora de campanha ÷ semanas com venda fora de campanha",
      insumos: [
        { rotulo: "Caixas fora de campanha", valor: tot.v, unidade: "cx" },
        { rotulo: "Semanas na média", valor: semanasDeBase, unidade: "n" },
      ],
      ...comum,
    },
    {
      id: "P2",
      titulo: "Ganho de volume esperado",
      valor: r.ganho,
      unidade: "pct",
      formula: `(1 − desconto) ^ elasticidade − 1, com elasticidade ${sku.elasticidade.toFixed(1)}`,
      insumos: [{ rotulo: "Desconto para o PDV", valor: e.desconto, unidade: "pct" }],
      ...comum,
    },
    {
      id: "P3",
      titulo: "Ganho de volume necessário para empatar",
      valor: ganhoNecessario,
      unidade: "pct",
      formula:
        "Desconto por caixa ÷ o que cada caixa adicional rende (margem na promoção − antecipação × margem atual − canibalização × margem da categoria)",
      insumos: [
        { rotulo: "Desconto por caixa, já com a verba", valor: p0 - r.p1, unidade: "BRL" },
        { rotulo: "Rendimento por caixa adicional", valor: Math.max(0, rendePorCaixa), unidade: "BRL" },
        { rotulo: "Preço líquido atual", valor: p0, unidade: "BRL" },
        { rotulo: "Preço efetivo na promoção, já com a verba", valor: r.p1, unidade: "BRL" },
        { rotulo: "Custo por caixa", valor: c, unidade: "BRL" },
      ],
      ...comum,
    },
    {
      id: "P4",
      titulo: "Resultado da promoção em margem",
      valor: r.resultado,
      unidade: "BRL",
      formula: "Soma das quatro parcelas abaixo (as perdas já entram com sinal negativo)",
      insumos: [
        { rotulo: "Margem do volume adicional", valor: r.margemAdicional, unidade: "BRL" },
        { rotulo: "Desconto sobre o volume de base", valor: r.custoDesconto, unidade: "BRL" },
        { rotulo: "Antecipação de compra", valor: r.antecip, unidade: "BRL" },
        { rotulo: "Canibalização", valor: r.canib, unidade: "BRL" },
      ],
      ...comum,
    },
  ];

  return {
    viavel,
    motivoInviavel: !viavel
      ? v0 <= 0
        ? "Não há venda deste SKU fora de campanha neste recorte nas últimas 8 semanas."
        : "Com este desconto e esta verba, o preço efetivo fica abaixo do custo."
      : undefined,
    linhaDeBase: { volumeSemana: v0, precoLiquido: p0, custo: c, pdvs, semanasUsadas },
    elasticidade: sku.elasticidade,
    precoPromo: r.p1,
    ganhoVolume: r.ganho,
    ganhoNecessario,
    volumeAdicional: r.volAdicional,
    investimento: r.investimento,
    margemSem: r.margemSem,
    margemCom: r.margemSem + r.resultado,
    resultado: r.resultado,
    retorno: r.investimento ? r.resultado / r.investimento : 0,
    cascata: [
      { rotulo: "Margem sem promoção", valor: r.margemSem, tipo: "total" },
      { rotulo: "Desconto sobre o volume de base", valor: r.custoDesconto, tipo: "delta" },
      { rotulo: "Margem do volume adicional", valor: r.margemAdicional, tipo: "delta" },
      { rotulo: "Antecipação de compra", valor: r.antecip, tipo: "delta" },
      { rotulo: "Canibalização", valor: r.canib, tipo: "delta" },
      { rotulo: "Margem com promoção", valor: r.margemSem + r.resultado, tipo: "total" },
    ],
    cenarios,
    confianca,
    fatos,
  };
}

export interface PontoCurva {
  desconto: number;
  resultado: number;
  viavel: boolean;
}

/**
 * Resultado em margem para cada desconto de 1% a 30%, mantendo o resto da
 * entrada. Responde à pergunta que vem antes de "este desconto paga?":
 * "qual desconto paga mais?".
 */
export function curvaDesconto(e: EntradaPromo): { pontos: PontoCurva[]; melhor: PontoCurva | null } {
  const pontos = Array.from({ length: 30 }, (_, i) => {
    const desconto = (i + 1) / 100;
    const r = simularPromo({ ...e, desconto });
    return { desconto, resultado: r.resultado, viavel: r.viavel };
  });
  const melhor = pontos.filter((p) => p.viavel).reduce<PontoCurva | null>((a, p) => (!a || p.resultado > a.resultado ? p : a), null);
  return { pontos, melhor: melhor && melhor.resultado > 0 ? melhor : null };
}

/**
 * Parte do desconto que a indústria precisa bancar para a promoção empatar.
 * O resultado é linear na verba, então dois pontos bastam para achar o zero.
 * Devolve null quando nem com a indústria bancando tudo a conta fecha.
 */
export function verbaDeEmpate(e: EntradaPromo): number | null {
  const sem = simularPromo({ ...e, verba: 0 }).resultado;
  const cheia = simularPromo({ ...e, verba: 1 }).resultado;
  if (sem >= 0) return 0;
  if (cheia <= 0) return null;
  return -sem / (cheia - sem);
}
