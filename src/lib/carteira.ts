/**
 * Carteira em risco: quais PDVs merecem a visita de hoje.
 *
 * Três sinais por PDV, todos contados na base: parou de pedir, a compra caiu
 * frente ao próprio histórico, ou pediu e não foi atendido. A ordem é pelo
 * dinheiro em jogo por semana, para o vendedor começar por onde pesa mais.
 */
import { SEMANAS, base, rotuloSemana, type Pdv, type Zona } from "./dados";
import { confiancaDe, type Fato } from "./fatos";
import { porDimensao, type Soma } from "./motor";

export type Motivo = "sem pedido" | "queda" | "não atendido";

export interface PdvEmRisco {
  pdv: Pdv;
  bairro: string;
  motivo: Motivo;
  /** Frase curta para a lista: "Sem pedido há 2 semanas". */
  descricao: string;
  /** Receita semanal que o PDV deixou de trazer frente ao próprio padrão. */
  emJogo: number;
  fato: Fato;
}

const JANELA = 4;
/** Só entra na lista quem perdeu ao menos isto por semana: abaixo disso é vaivém de pedido pequeno. */
const MINIMO_EM_JOGO = 250;
const QUEDA_MINIMA = 0.35;

const porPdv = (de: number, ate: number) => new Map(porDimensao("pdv", {}, de, ate).map((g) => [g.chave, g.soma]));
const receita = (s?: Soma) => s?.receita ?? 0;

export function carteiraEmRisco(filtro: { zona?: Zona; vendedor?: string } = {}): PdvEmRisco[] {
  const b = base();
  const iniRecente = SEMANAS - JANELA + 1;
  const iniAnterior = iniRecente - JANELA;
  const recente = porPdv(iniRecente, SEMANAS);
  const anterior = porPdv(iniAnterior, iniRecente - 1);
  const semanas = Array.from({ length: JANELA }, (_, i) => porPdv(SEMANAS - i, SEMANAS - i));
  const precoDe = new Map(b.skus.map((s) => [s.id, s.precoLista]));
  // Pedidos não atendidos na última semana, em reais a preço de lista, por PDV.
  const naoAtendido = new Map<string, number>();
  for (let i = b.linhas.length - 1; i >= 0 && b.linhas[i].semana === SEMANAS; i--) {
    const l = b.linhas[i];
    if (!l.volumePerdido) continue;
    const id = b.pdvs[l.pdv].id;
    naoAtendido.set(id, (naoAtendido.get(id) ?? 0) + l.volumePerdido * precoDe.get(b.skus[l.sku].id)!);
  }

  const lista: PdvEmRisco[] = [];
  for (const pdv of b.pdvs) {
    if (filtro.zona && pdv.zona !== filtro.zona) continue;
    if (filtro.vendedor && pdv.vendedor !== filtro.vendedor) continue;
    // PDV de temporada ainda não tem histórico para comparar.
    if (pdv.ativoDesde > iniAnterior) continue;

    const antes = receita(anterior.get(pdv.id)) / JANELA;
    const agora = receita(recente.get(pdv.id)) / JANELA;
    const perdido = naoAtendido.get(pdv.id) ?? 0;
    let semPedido = 0;
    while (semPedido < JANELA && !semanas[semPedido].get(pdv.id)?.volume) semPedido++;
    const queda = antes ? (agora - antes) / antes : 0;

    let motivo: Motivo;
    let descricao: string;
    let emJogo: number;
    if (semPedido >= 2) {
      motivo = "sem pedido";
      descricao = semPedido >= JANELA ? `Sem pedido há ${JANELA} semanas ou mais` : `Sem pedido há ${semPedido} semanas`;
      emJogo = antes;
    } else if (queda <= -QUEDA_MINIMA) {
      motivo = "queda";
      descricao = "Compra caiu frente às 4 semanas anteriores";
      emJogo = antes - agora;
    } else if (perdido > 0) {
      motivo = "não atendido";
      descricao = "Pedido da última semana não foi atendido por falta de estoque";
      emJogo = perdido;
    } else continue;
    if (emJogo < MINIMO_EM_JOGO) continue;

    const bairro = b.bairros.find((x) => x.id === pdv.bairro)!.nome;
    const s = recente.get(pdv.id);
    lista.push({
      pdv,
      bairro,
      motivo,
      descricao,
      emJogo,
      fato: {
        id: `C-${pdv.id}`,
        titulo: `Receita semanal em jogo, ${pdv.nome}`,
        valor: emJogo,
        unidade: "BRL",
        formula:
          motivo === "não atendido"
            ? "Σ caixas pedidas e não atendidas na última semana × preço de lista"
            : motivo === "sem pedido"
              ? `Receita semanal média das semanas ${iniAnterior} a ${iniRecente - 1}, quando o PDV ainda comprava`
              : `Receita semanal média das semanas ${iniAnterior} a ${iniRecente - 1} − média das semanas ${iniRecente} a ${SEMANAS}`,
        insumos: [
          { rotulo: `Média semanal, semanas ${iniAnterior} a ${iniRecente - 1}`, valor: antes, unidade: "BRL" },
          { rotulo: `Média semanal, semanas ${iniRecente} a ${SEMANAS}`, valor: agora, unidade: "BRL" },
          { rotulo: "Variação", valor: queda, unidade: "pct" },
          { rotulo: "Semanas seguidas sem pedido", valor: semPedido, unidade: "n" },
          { rotulo: "Não atendido na última semana", valor: perdido, unidade: "BRL" },
        ],
        recorte: `${pdv.nome} (${pdv.id}), ${bairro}, zona ${pdv.zona}`,
        periodo: `Semanas ${iniAnterior} a ${SEMANAS} (${rotuloSemana(iniAnterior).slice(0, 5)} a ${rotuloSemana(SEMANAS).slice(-5)})`,
        linhasLidas: (anterior.get(pdv.id)?.linhas ?? 0) + (s?.linhas ?? 0),
        pdvs: 1,
        confianca: {
          // Um PDV só é amostra pequena por definição; o que dá firmeza é o sinal ser inequívoco.
          nivel: motivo === "sem pedido" || motivo === "não atendido" ? "alta" : queda <= -0.5 ? "média" : confiancaDe(1).nivel,
          motivo:
            motivo === "queda"
              ? "um único PDV: a queda pode ser vaivém de pedido, vale confirmar na visita"
              : "fato observado direto nos pedidos do PDV, sem estimativa",
        },
      },
    });
  }
  return lista.sort((a, z) => z.emJogo - a.emJogo);
}

/** Soma do que está em jogo na lista, com a prova de quantos PDVs entram em cada motivo. */
export function resumoDaCarteira(lista: PdvEmRisco[], recorte = "toda a carteira"): Fato {
  const de = (m: Motivo) => lista.filter((x) => x.motivo === m);
  const soma = (xs: PdvEmRisco[]) => xs.reduce((a, x) => a + x.emJogo, 0);
  return {
    id: "C-total",
    titulo: `Receita semanal em jogo na carteira, ${recorte}`,
    valor: soma(lista),
    unidade: "BRL",
    formula: "Σ receita semanal em jogo de cada PDV com sinal de perda",
    insumos: [
      { rotulo: "PDVs na lista", valor: lista.length, unidade: "n" },
      { rotulo: "Sem pedido há 2 semanas ou mais", valor: soma(de("sem pedido")), unidade: "BRL" },
      { rotulo: "Compra em queda", valor: soma(de("queda")), unidade: "BRL" },
      { rotulo: "Pedido não atendido", valor: soma(de("não atendido")), unidade: "BRL" },
    ],
    recorte,
    periodo: lista[0]?.fato.periodo ?? "",
    linhasLidas: lista.reduce((a, x) => a + x.fato.linhasLidas, 0),
    pdvs: lista.length,
    confianca: confiancaDe(lista.length),
  };
}
