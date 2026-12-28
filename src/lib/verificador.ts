/**
 * Verificador: a barreira entre o texto da IA e a tela.
 *
 * No briefing a IA escreve marcadores ({{F3}}, {{F3.var}}, {{F3.ant}}) no
 * lugar dos números, e é o código que os troca pelo valor do fato. Depois da
 * troca, qualquer número que sobrar no texto é conferido contra a lista de
 * números autorizados pelas fontes citadas.
 */
import { formatar, formatarVariacao, numerosAutorizados, type Fato } from "./fatos";

const MARCADOR = /\{\{\s*([A-Z]\d+)(?:\.(var|ant))?\s*\}\}/g;
// Número em formato brasileiro: milhar com ponto, decimal com vírgula. O ponto final de uma frase fica de fora.
const NUMERO = /\d+(?:\.\d{3})*(?:,\d+)?/g;

export interface Trecho {
  tipo: "texto" | "fato";
  texto: string;
  fato?: string;
}

export interface Verificacao {
  trechos: Trecho[];
  citados: string[];
  /** Marcadores que apontam para um fato que não existe. */
  marcadoresInvalidos: string[];
  /** Números escritos à mão que não batem com nenhuma fonte. */
  naoVerificados: string[];
  aprovado: boolean;
}

const nucleo = (s: string) => s.match(NUMERO) ?? [];

/** Troca os marcadores pelos valores dos fatos e confere o que sobrou. */
export function verificarTexto(texto: string, fatos: Record<string, Fato>, permitidos?: string[]): Verificacao {
  const trechos: Trecho[] = [];
  const citados = new Set<string>();
  const marcadoresInvalidos: string[] = [];
  let ultimo = 0;

  for (const m of texto.matchAll(MARCADOR)) {
    const [bruto, id, campo] = m;
    if (m.index > ultimo) trechos.push({ tipo: "texto", texto: texto.slice(ultimo, m.index) });
    ultimo = m.index + bruto.length;
    const f = fatos[id];
    const fora = permitidos && !permitidos.includes(id);
    if (!f || fora || (campo && !f.variacao)) {
      marcadoresInvalidos.push(bruto);
      trechos.push({ tipo: "texto", texto: "[sem fonte]" });
      continue;
    }
    citados.add(id);
    const valor =
      campo === "var" ? formatarVariacao(f) : campo === "ant" ? formatar(f.variacao!.anterior, f.unidade) : formatar(f.valor, f.unidade);
    trechos.push({ tipo: "fato", texto: valor, fato: id });
  }
  if (ultimo < texto.length) trechos.push({ tipo: "texto", texto: texto.slice(ultimo) });

  // Números autorizados: os dos fatos citados, mais os que aparecem em seus títulos, períodos e
  // fórmulas (nome de SKU como "600 ml", número da semana, datas, constantes como o 100 de um índice).
  const ok = new Set<string>();
  for (const id of permitidos ?? Object.keys(fatos)) {
    const f = fatos[id];
    if (!f) continue;
    for (const t of [...numerosAutorizados(f), f.titulo, f.periodo, f.recorte, f.formula]) for (const n of nucleo(t)) ok.add(n);
  }
  const naoVerificados: string[] = [];
  for (const t of trechos) {
    if (t.tipo !== "texto") continue;
    for (const n of nucleo(t.texto)) if (!ok.has(n)) naoVerificados.push(n);
  }

  return {
    trechos,
    citados: [...citados],
    marcadoresInvalidos,
    naoVerificados,
    aprovado: marcadoresInvalidos.length === 0 && naoVerificados.length === 0,
  };
}

/**
 * Confere uma resposta em texto livre (agente): todo número precisa existir em
 * alguma fonte consultada. Devolve quantos bateram e quais ficaram sem fonte.
 */
export function conferirNumeros(texto: string, fontes: string[]): { total: number; semFonte: string[] } {
  const ok = new Set<string>();
  for (const f of fontes) for (const n of nucleo(f)) ok.add(n);
  const achados = nucleo(texto);
  return { total: achados.length, semFonte: achados.filter((n) => !ok.has(n)) };
}
