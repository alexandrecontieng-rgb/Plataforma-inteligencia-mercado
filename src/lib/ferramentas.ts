/**
 * Ferramentas do agente analítico.
 *
 * O agente não tem acesso à base: ele só pode chamar estas consultas,
 * que rodam no motor e devolvem fatos com código (A1, A2...). É com esses
 * códigos que ele cita as fontes na resposta.
 */
import { z } from "zod";
import { CANAIS, CATEGORIAS, SEMANAS, ZONAS, base } from "./dados";
import { fatoMetrica, formatar, formatarVariacao, type Fato } from "./fatos";
import { LISTA_METRICAS, porDimensao, type Filtro, type MetricaId } from "./motor";
import { carteiraEmRisco } from "./carteira";
import { projetar } from "./metas";
import { fatoPreco } from "./precos";
import { PREMISSAS_PADRAO, simularPromo } from "./promo";

const idsMetricas = LISTA_METRICAS.map((m) => m.id) as [MetricaId, ...MetricaId[]];
const idsSku = () => base().skus.map((s) => s.id) as [string, ...string[]];

const filtro = {
  zona: z.enum(ZONAS).nullable(),
  categoria: z.enum(CATEGORIAS).nullable(),
  canal: z.enum(CANAIS).nullable(),
  sku: z.string().nullable(),
};

const limpar = (f: { zona: string | null; categoria: string | null; canal: string | null; sku: string | null }): Filtro => {
  if (f.sku && !idsSku().includes(f.sku)) throw new Error(`SKU desconhecido: ${f.sku}. Use um código do catálogo.`);
  return Object.fromEntries(Object.entries(f).filter(([, v]) => v !== null)) as Filtro;
};

const Esquemas = {
  consultar_indicador: z.object({ indicador: z.enum(idsMetricas), ...filtro, semana: z.number().int().min(2).max(SEMANAS).nullable() }),
  ranking: z.object({
    dimensao: z.enum(["zona", "bairro", "categoria", "canal", "sku"]),
    indicador: z.enum(idsMetricas),
    ordem: z.enum(["maiores", "menores"]),
    quantos: z.number().int().min(1).max(8),
    ...filtro,
  }),
  comparar_preco: z.object({ sku: z.string(), zona: z.enum(ZONAS) }),
  simular_promocao: z.object({
    sku: z.string(),
    zonas: z.array(z.enum(ZONAS)).min(1),
    desconto_pct: z.number().min(1).max(30),
    semanas: z.number().int().min(1).max(8),
    verba_industria_pct: z.number().min(0).max(100).nullable(),
  }),
  meta_do_mes: z.object({ zona: z.enum(ZONAS).nullable() }),
  carteira_em_risco: z.object({ zona: z.enum(ZONAS).nullable(), quantos: z.number().int().min(1).max(8) }),
};

export type NomeFerramenta = keyof typeof Esquemas;

const DESCRICOES: Record<NomeFerramenta, string> = {
  consultar_indicador:
    "Valor de um indicador em uma semana, já comparado com a semana anterior. Use para perguntas sobre um número específico. Campos de filtro nulos significam sem filtro; semana nula significa a última semana.",
  ranking:
    "Os maiores ou menores valores de um indicador por zona, bairro, categoria, canal ou SKU, na última semana. Use para descobrir onde algo se concentra ou o que puxou uma variação.",
  comparar_preco:
    "Nosso preço líquido médio contra o preço médio do concorrente para um SKU em uma zona, na última semana. Índice 100 é preço igual; acima de 100 estamos mais caros.",
  simular_promocao:
    "Simula um desconto adicional para um SKU em uma ou mais zonas: ganho de volume esperado, ganho necessário para empatar e resultado em margem. Use antes de recomendar qualquer promoção.",
  meta_do_mes:
    "Meta de receita do mês corrente, quanto já foi faturado, projeção de fechamento com faixa provável e quanto é preciso faturar por semana para bater a meta. Zona nula significa toda a operação.",
  carteira_em_risco:
    "PDVs que pararam de pedir, que compraram bem menos que o próprio histórico ou que tiveram pedido não atendido, ordenados pela receita semanal em jogo. Use para dizer quem visitar primeiro. Zona nula significa todas.",
};

/**
 * O modo estrito da API não aceita limites numéricos nem de tamanho no esquema.
 * Eles saem daqui e continuam valendo na validação com Zod em `executar`.
 */
const NAO_ACEITAS = new Set(["$schema", "minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "minItems", "maxItems"]);
function enxugar(no: unknown): unknown {
  if (Array.isArray(no)) return no.map(enxugar);
  if (!no || typeof no !== "object") return no;
  return Object.fromEntries(
    Object.entries(no)
      .filter(([k]) => !NAO_ACEITAS.has(k))
      .map(([k, v]) => [k, enxugar(v)]),
  );
}

/** Definições no formato da API, com esquema estrito. */
export const DEFINICOES = (Object.keys(Esquemas) as NomeFerramenta[]).map((name) => ({
  name,
  description: DESCRICOES[name],
  strict: true,
  input_schema: enxugar(z.toJSONSchema(Esquemas[name], { target: "draft-7" })) as { type: "object"; [k: string]: unknown },
}));

export function catalogo(): string {
  const b = base();
  return [
    `Zonas: ${ZONAS.join(", ")}.`,
    `Canais: ${CANAIS.join(", ")}.`,
    `Categorias: ${CATEGORIAS.join(", ")}.`,
    `Indicadores: ${LISTA_METRICAS.map((m) => `${m.id} (${m.nome})`).join(", ")}.`,
    `SKUs (código: nome): ${b.skus.map((s) => `${s.id}: ${s.nome}`).join("; ")}.`,
    `Bairros (código: nome, zona): ${b.bairros.map((x) => `${x.id}: ${x.nome}, ${x.zona}`).join("; ")}.`,
    `A base cobre as semanas 1 a ${SEMANAS}. A última semana é a ${SEMANAS}.`,
  ].join("\n");
}

/** Resumo de um fato do jeito que o modelo o recebe. */
export function resumir(f: Fato) {
  return {
    fonte: f.id,
    o_que_e: f.titulo,
    valor: formatar(f.valor, f.unidade),
    variacao: f.variacao ? `${formatarVariacao(f)} (antes: ${formatar(f.variacao.anterior, f.unidade)})` : undefined,
    // Preço por caixa vai com centavos: arredondado, o modelo não conseguiria explicar um índice de preço.
    insumos: f.insumos.map((i) => `${i.rotulo}: ${formatar(i.valor, i.unidade, { preciso: i.unidade === "BRL" && Math.abs(i.valor) < 1000 })}`),
    periodo: f.periodo,
    pdvs_no_recorte: f.pdvs,
    variacao_fora_do_padrao: f.variacao?.destaque ? `${f.variacao.destaque.nivel} (${f.variacao.destaque.motivo})` : undefined,
    confianca_no_valor: `${f.confianca.nivel} (${f.confianca.motivo})`,
  };
}

/**
 * Executa uma ferramenta. `novoId` numera as fontes da conversa.
 * Entrada inválida vira erro com mensagem que o modelo consegue corrigir.
 */
export function executar(nome: string, entradaBruta: unknown, novoId: () => string): Fato[] {
  if (!(nome in Esquemas)) throw new Error(`Ferramenta desconhecida: ${nome}`);
  const n = nome as NomeFerramenta;

  if (n === "consultar_indicador") {
    const e = Esquemas[n].parse(entradaBruta);
    return [fatoMetrica(novoId(), e.indicador, limpar(e), e.semana ?? SEMANAS)];
  }

  if (n === "ranking") {
    const e = Esquemas[n].parse(entradaBruta);
    const f = limpar(e);
    const m = LISTA_METRICAS.find((x) => x.id === e.indicador)!;
    const grupos = porDimensao(e.dimensao, f, SEMANAS, SEMANAS)
      .map((g) => ({ g, v: m.calc(g.soma) }))
      .sort((a, b) => (e.ordem === "maiores" ? b.v - a.v : a.v - b.v))
      .slice(0, e.quantos);
    return grupos.map(({ g }) => fatoMetrica(novoId(), e.indicador, { ...f, [e.dimensao]: g.chave }));
  }

  if (n === "comparar_preco") {
    const e = Esquemas[n].parse(entradaBruta);
    return [fatoPreco(novoId(), e.sku, e.zona)];
  }

  if (n === "meta_do_mes") {
    const e = Esquemas[n].parse(entradaBruta);
    return [projetar(e.zona, novoId()).fato];
  }

  if (n === "carteira_em_risco") {
    const e = Esquemas[n].parse(entradaBruta);
    return carteiraEmRisco({ zona: e.zona ?? undefined })
      .slice(0, e.quantos)
      .map((x) => ({ ...x.fato, id: novoId(), titulo: `${x.fato.titulo}: ${x.descricao.toLowerCase()} (vendedor: ${x.pdv.vendedor})` }));
  }

  const e = Esquemas.simular_promocao.parse(entradaBruta);
  if (!idsSku().includes(e.sku)) throw new Error(`SKU desconhecido: ${e.sku}. Use um código do catálogo.`);
  const r = simularPromo({
    ...PREMISSAS_PADRAO,
    sku: e.sku,
    zonas: e.zonas,
    desconto: e.desconto_pct / 100,
    semanas: e.semanas,
    verba: e.verba_industria_pct === null ? PREMISSAS_PADRAO.verba : e.verba_industria_pct / 100,
  });
  if (!r.viavel) throw new Error(r.motivoInviavel);
  return r.fatos.map((f) => ({ ...f, id: novoId() }));
}
