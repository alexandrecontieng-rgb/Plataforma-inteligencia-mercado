/**
 * Perguntas prontas do modo sem LLM. Cada uma roda as mesmas ferramentas que o
 * agente usaria e monta a resposta por regra, com marcadores de fato.
 */
import type { Fato } from "./fatos";
import { executar } from "./ferramentas";

export interface PerguntaPronta {
  id: string;
  pergunta: string;
  responder: () => { texto: string; fatos: Record<string, Fato> };
}

function consulta(passos: [string, unknown][]) {
  let n = 0;
  const fatos: Record<string, Fato> = {};
  const grupos = passos.map(([nome, entrada]) => {
    const fs = executar(nome, entrada, () => `A${++n}`);
    for (const f of fs) fatos[f.id] = f;
    return fs;
  });
  return { fatos, grupos };
}

const semFiltro = { zona: null, categoria: null, canal: null, sku: null };

export const PERGUNTAS: PerguntaPronta[] = [
  {
    id: "leste",
    pergunta: "Por que a receita da zona Leste caiu na última semana?",
    responder: () => {
      const { fatos, grupos } = consulta([
        ["consultar_indicador", { indicador: "receita", ...semFiltro, zona: "Leste", semana: null }],
        ["consultar_indicador", { indicador: "receita", ...semFiltro, zona: "Leste", sku: "PDL600", semana: null }],
        ["consultar_indicador", { indicador: "rupturaPct", ...semFiltro, zona: "Leste", sku: "PDL600", semana: null }],
      ]);
      const [[rec], [sku], [rup]] = grupos;
      return {
        fatos,
        texto:
          `A receita da zona Leste fechou em {{${rec.id}}}, uma variação de {{${rec.id}.var}} contra a semana anterior. ` +
          `A maior parte da queda está em Pedra Lisa Puro Malte 600 ml, que faturou {{${sku.id}}} e variou {{${sku.id}.var}}. ` +
          `A ruptura desse produto na zona foi de {{${rup.id}}} porque os PDVs pediram e não havia estoque. É um problema de abastecimento, não de demanda.`,
      };
    },
  },
  {
    id: "margem",
    pergunta: "Qual zona tem a pior margem e qual a melhor?",
    responder: () => {
      const base = { dimensao: "zona", indicador: "margemPct", quantos: 1, ...semFiltro };
      const { fatos, grupos } = consulta([
        ["ranking", { ...base, ordem: "menores" }],
        ["ranking", { ...base, ordem: "maiores" }],
      ]);
      const [[pior], [melhor]] = grupos;
      return {
        fatos,
        texto:
          `A menor margem da última semana está em ${pior.recorte}, com {{${pior.id}}} e variação de {{${pior.id}.var}} na semana. ` +
          `A maior está em ${melhor.recorte}, com {{${melhor.id}}} e variação de {{${melhor.id}.var}}.`,
      };
    },
  },
  {
    id: "cola",
    pergunta: "A Cola Norte 2 L está cara em relação ao concorrente no Sul?",
    responder: () => {
      const { fatos, grupos } = consulta([
        ["comparar_preco", { sku: "COL2L", zona: "Sul" }],
        ["consultar_indicador", { indicador: "volume", ...semFiltro, zona: "Sul", sku: "COL2L", semana: null }],
      ]);
      const [[idx], [vol]] = grupos;
      return {
        fatos,
        texto:
          `Sim. O índice de preço da Cola Norte 2 L no Sul está em {{${idx.id}}}, e qualquer valor acima de 100 significa que estamos mais caros que o concorrente. ` +
          `O volume da última semana foi de {{${vol.id}}} e variou {{${vol.id}.var}} contra a semana anterior.`,
      };
    },
  },
  {
    id: "promo",
    pergunta: "Vale a pena dar 10% de desconto em Alvorada Pilsen 600 ml no Norte por 2 semanas?",
    responder: () => {
      const { fatos, grupos } = consulta([
        ["simular_promocao", { sku: "ALV600", zonas: ["Norte"], desconto_pct: 10, semanas: 2, verba_industria_pct: null }],
      ]);
      const [, ganho, empate, resultado] = grupos[0];
      const paga = resultado.valor > 0;
      return {
        fatos,
        texto:
          `Com metade do desconto bancada pela indústria, o volume esperado sobe {{${ganho.id}}} e o necessário para empatar é {{${empate.id}}}. ` +
          `O resultado estimado em margem é de {{${resultado.id}}}. ` +
          (paga ? "A promoção se paga nessas condições." : "A promoção não se paga nessas condições.") +
          " No simulador dá para testar outros descontos e outra participação da indústria.",
      };
    },
  },
];
