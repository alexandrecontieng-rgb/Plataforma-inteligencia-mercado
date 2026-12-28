/**
 * Meta do mês e projeção de fechamento.
 *
 * A meta é um dado de entrada (na vida real vem do planejamento comercial); a
 * projeção é conta do motor: o que já foi faturado no mês mais o ritmo recente
 * pelas semanas que faltam, com uma faixa que reflete o vaivém semanal.
 */
import { SEMANAS, ZONAS, rotuloSemana, type Zona } from "./dados";
import { formatar, type Fato, type Nivel } from "./fatos";
import { desvioPadrao, media, serieSemanal } from "./motor";
import { sqlMetrica } from "./sql";

/** Dezembro no calendário comercial: cinco semanas, de 30/11 a 03/01. As três primeiras já fecharam. */
export const MES = { nome: "dezembro", de: 24, ate: 28 };

/** Meta de receita líquida do mês por zona, em R$. Valores fictícios, definidos à mão como faria o planejamento. */
export const META_ZONA: Record<Zona, number> = {
  Norte: 620_000,
  Centro: 700_000,
  Leste: 680_000,
  Oeste: 580_000,
  Sul: 690_000,
  Litoral: 600_000,
};

export type Situacao = "no ritmo" | "em risco" | "abaixo";

export interface Projecao {
  zona: Zona | null;
  meta: number;
  realizado: number;
  /** Receita semanal média das semanas fechadas do mês. */
  ritmo: number;
  semanasRestantes: number;
  projetado: number;
  /** Faixa provável do fechamento. */
  minimo: number;
  maximo: number;
  /** Receita semanal necessária nas semanas que faltam para bater a meta. */
  necessarioPorSemana: number;
  situacao: Situacao;
  fato: Fato;
}

const SEMANAS_DE_VAIVEM = 8;

export function projetar(zona: Zona | null, id = `M-${zona ?? "total"}`): Projecao {
  const filtro = zona ? { zona } : {};
  const serie = serieSemanal(filtro);
  const fechadas = serie.slice(MES.de - 1, SEMANAS);
  const semanasRestantes = MES.ate - SEMANAS;
  const meta = zona ? META_ZONA[zona] : ZONAS.reduce((a, z) => a + META_ZONA[z], 0);

  const realizado = fechadas.reduce((a, s) => a + s.receita, 0);
  const ritmo = media(fechadas.map((s) => s.receita));
  const projetado = realizado + ritmo * semanasRestantes;
  // O erro de cada semana futura é tratado como independente: a faixa cresce com a raiz do número de semanas.
  const vaivem = desvioPadrao(serie.slice(SEMANAS - SEMANAS_DE_VAIVEM).map((s) => s.receita));
  const folga = vaivem * Math.sqrt(semanasRestantes);
  const minimo = projetado - folga;
  const maximo = projetado + folga;
  const necessarioPorSemana = semanasRestantes ? Math.max(0, meta - realizado) / semanasRestantes : 0;

  const situacao: Situacao = minimo >= meta ? "no ritmo" : maximo < meta ? "abaixo" : projetado >= meta ? "no ritmo" : "em risco";
  const largura = projetado ? folga / projetado : 1;
  const nivel: Nivel = largura <= 0.02 ? "alta" : largura <= 0.05 ? "média" : "baixa";
  const pdvs = Math.max(...fechadas.map((s) => s.pdvsComPedido));

  return {
    zona,
    meta,
    realizado,
    ritmo,
    semanasRestantes,
    projetado,
    minimo,
    maximo,
    necessarioPorSemana,
    situacao,
    fato: {
      id,
      titulo: `Projeção de fechamento de ${MES.nome}, ${zona ? `zona ${zona}` : "toda a operação"}`,
      valor: projetado,
      unidade: "BRL",
      formula: `Receita já faturada no mês + ritmo semanal × semanas que faltam. Faixa: ± desvio-padrão das últimas ${SEMANAS_DE_VAIVEM} semanas × √semanas que faltam`,
      insumos: [
        { rotulo: `Faturado nas semanas ${MES.de} a ${SEMANAS}`, valor: realizado, unidade: "BRL" },
        { rotulo: "Ritmo: média semanal do mês", valor: ritmo, unidade: "BRL" },
        { rotulo: "Semanas que faltam", valor: semanasRestantes, unidade: "n" },
        { rotulo: "Meta do mês", valor: meta, unidade: "BRL" },
        { rotulo: "Projeção ÷ meta", valor: meta ? projetado / meta : 0, unidade: "pct" },
        { rotulo: "Fechamento mínimo provável", valor: minimo, unidade: "BRL" },
        { rotulo: "Fechamento máximo provável", valor: maximo, unidade: "BRL" },
        { rotulo: "Necessário por semana para bater a meta", valor: necessarioPorSemana, unidade: "BRL" },
      ],
      recorte: zona ? `zona ${zona}` : "toda a operação",
      periodo: `Semanas ${MES.de} a ${MES.ate} (${rotuloSemana(MES.de).slice(0, 5)} a ${rotuloSemana(SEMANAS + semanasRestantes).slice(-5)}); fechadas até a ${SEMANAS}`,
      linhasLidas: fechadas.reduce((a, s) => a + s.linhas, 0),
      pdvs,
      confianca: {
        nivel,
        motivo: `a faixa provável é de ±${formatar(largura, "pct")} em torno da projeção, pelo vaivém das últimas ${SEMANAS_DE_VAIVEM} semanas`,
      },
      sql: sqlMetrica("receita", filtro, MES.de, SEMANAS),
    },
  };
}

/** Projeção da operação e de cada zona, da que está mais longe da meta para a mais perto. */
export function projecoes(): { total: Projecao; zonas: Projecao[] } {
  const zonas = ZONAS.map((z) => projetar(z)).sort((a, b) => a.projetado / a.meta - b.projetado / b.meta);
  return { total: projetar(null), zonas };
}
