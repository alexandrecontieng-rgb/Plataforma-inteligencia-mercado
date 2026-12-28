/** Fato do índice de preço contra o concorrente. Usado pelo monitor, pelo briefing e pelo agente. */
import { SEMANAS, base, rotuloSemana, type Zona } from "./dados";
import { confiancaDe, type Fato } from "./fatos";
import { indicePreco } from "./motor";
import { sqlIndicePreco } from "./sql";

export function fatoPreco(id: string, skuId: string, zona: Zona, semana = SEMANAS, notaPeriodo = ""): Fato {
  const sku = base().skus.find((s) => s.id === skuId);
  if (!sku) throw new Error(`SKU desconhecido: ${skuId}. Use um código do catálogo.`);
  const i = indicePreco(skuId, zona, semana);
  return {
    id,
    titulo: `Índice de preço contra o concorrente, ${sku.nome}, zona ${zona}`,
    valor: i.indice,
    unidade: "idx",
    formula: "Nosso preço líquido médio ÷ preço médio do concorrente × 100. Acima de 100, estamos mais caros",
    insumos: [
      { rotulo: "Nosso preço líquido médio", valor: i.nosso, unidade: "BRL" },
      { rotulo: "Preço médio do concorrente", valor: i.concorrente, unidade: "BRL" },
    ],
    recorte: `${sku.nome}, zona ${zona}`,
    periodo: `Semana ${semana} (${rotuloSemana(semana)})${notaPeriodo}`,
    linhasLidas: i.linhas,
    pdvs: i.pdvs,
    confianca: confiancaDe(i.pdvs),
    sql: sqlIndicePreco(skuId, zona, semana),
  };
}
