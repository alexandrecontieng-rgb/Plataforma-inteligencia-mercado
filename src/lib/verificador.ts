/**
 * Verificador: a barreira entre o texto da IA e a tela.
 *
 * No briefing a IA escreve marcadores ({{F3}}, {{F3.var}}, {{F3.ant}}) no
 * lugar dos números, e é o código que os troca pelo valor do fato. Depois da
 * troca, qualquer número que sobrar no texto é conferido contra o que os fatos
 * permitidos naquele trecho autorizam, com unidade e contexto.
 *
 * Limite conhecido: números por extenso ("doze por cento") e algarismos
 * romanos não são reconhecidos como números.
 */
import { formatar, formatarVariacao, numerosAutorizados, type Fato } from "./fatos";

const MARCADOR = /\{\{\s*([A-Z]\d+)(?:\.(var|ant))?\s*\}\}/g;

/**
 * Um número no texto, com o que lhe dá sentido: "R$" antes, unidade depois.
 * Datas (14/12) contam como um item só. O olhar para trás impede que códigos
 * como ALV600 ou o resto de "2.1" virem números.
 */
const ITEM =
  /(?<![\p{L}\p{Nd}.,/])(?:(R\$)\s?)?(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\d+(?:\.\d{3})*(?:,\d+)?)(?:\s?(%|p\.p\.|cx\b|ml\b|L\b|reais\b))?/gu;
/** Palavra de grandeza logo depois de um número muda o valor ("107 mil", "3 milhões"). */
const GRANDEZA = /^\s?(mil\b|milh[ãa]o\b|milhões\b|milhares\b|bilh[ãa]o\b|bilhões\b|bi\b|mi\b|k\b|M\b)/u;
const PALAVRA_ANTES = /([\p{L}]+)[^\p{L}\p{Nd}]*$/u;
const PALAVRA_DEPOIS = /^[^\p{L}\p{Nd}]*([\p{L}]+)/u;

interface Item {
  /** Como aparece no texto, para mostrar ao usuário. */
  bruto: string;
  /** Número com unidade: "R$|107.781", "12,7|%", "625|cx". Sem unidade: "|26". */
  tipado: string;
  temUnidade: boolean;
  /** Pares com a palavra vizinha, para números de contexto: "semana>26", "4<semana". */
  vizinhos: string[];
  grandeza?: string;
}

const palavra = (p?: string) => p?.toLowerCase().replace(/s$/, "");

function itens(texto: string): Item[] {
  // NFKC traz algarismos de largura cheia e sobrescritos para o ASCII, onde a conferência enxerga.
  const t = texto.normalize("NFKC");
  return [...t.matchAll(ITEM)].map((m) => {
    const [bruto, moeda, numero, sufixo] = m;
    const unidade = moeda || sufixo === "reais" ? "R$" : (sufixo ?? "");
    const fim = m.index + bruto.length;
    const antes = palavra(t.slice(0, m.index).match(PALAVRA_ANTES)?.[1]);
    const depois = palavra(t.slice(fim).match(PALAVRA_DEPOIS)?.[1]);
    return {
      bruto: bruto.trim(),
      tipado: unidade === "R$" ? `R$|${numero}` : `${numero}|${unidade}`,
      temUnidade: Boolean(unidade) || numero.includes("/"),
      vizinhos: [antes && `${antes}>${numero}`, depois && `${numero}<${depois}`].filter((x): x is string => Boolean(x)),
      grandeza: t.slice(fim).match(GRANDEZA)?.[1],
    };
  });
}

/**
 * O que as fontes autorizam. Valores (formatados pelo motor) valem pelo número
 * com a unidade. Números de contexto (semana, data, tamanho da embalagem) só
 * valem ao lado da mesma palavra com que aparecem na fonte: "semana 26"
 * autoriza "semana 26", e não "caiu 26%".
 */
export interface Fontes {
  valores: string[];
  contexto: string[];
  /** Texto que pode ser repetido livremente, como a pergunta do usuário. */
  livre?: string[];
}

function autorizados(f: Fontes) {
  const tipados = new Set<string>();
  const vizinhos = new Set<string>();
  for (const v of [...f.valores, ...(f.livre ?? [])]) for (const i of itens(v)) tipados.add(i.tipado);
  for (const c of f.contexto) for (const i of itens(c)) (i.temUnidade ? tipados.add(i.tipado) : null), i.vizinhos.forEach((x) => vizinhos.add(x));
  return (i: Item) => !i.grandeza && (tipados.has(i.tipado) || (!i.temUnidade && i.vizinhos.some((x) => vizinhos.has(x))));
}

/** Fontes de um conjunto de fatos: valores e insumos de um lado, textos descritivos do outro. */
export function fontesDe(fatos: Fato[]): Fontes {
  return {
    valores: fatos.flatMap(numerosAutorizados),
    contexto: fatos.flatMap((f) => [f.titulo, f.periodo, f.recorte, f.formula, `${f.pdvs} PDVs`, f.confianca.motivo, f.variacao?.destaque?.motivo ?? ""]),
  };
}

/** Algarismos fora do ASCII que sobraram depois da normalização (outros sistemas de escrita). */
const ALGARISMO_ESTRANHO = /[^\P{Nd}0-9]+/gu;

function semFonte(texto: string, ok: (i: Item) => boolean): string[] {
  const estranhos = texto.normalize("NFKC").match(ALGARISMO_ESTRANHO) ?? [];
  return [...itens(texto).filter((i) => !ok(i)).map((i) => (i.grandeza ? `${i.bruto} ${i.grandeza}` : i.bruto)), ...estranhos];
}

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

  const ok = autorizados(fontesDe((permitidos ?? Object.keys(fatos)).map((id) => fatos[id]).filter(Boolean)));
  const naoVerificados: string[] = [];
  trechos.forEach((t, i) => {
    if (t.tipo !== "texto") return;
    naoVerificados.push(...semFonte(t.texto, ok));
    // Grandeza colada em um marcador: "{{F3}} mil" mudaria o valor do fato.
    const grandeza = i > 0 && trechos[i - 1].tipo === "fato" ? t.texto.match(GRANDEZA)?.[1] : undefined;
    if (grandeza) naoVerificados.push(`${trechos[i - 1].texto} ${grandeza}`);
  });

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
export function conferirNumeros(texto: string, fontes: Fontes): { total: number; semFonte: string[] } {
  return { total: itens(texto).length, semFonte: semFonte(texto, autorizados(fontes)) };
}

/** Texto que não pode trazer número nenhum, nem marcador (a manchete do briefing). */
export function semNumeros(texto: string): boolean {
  return !/\p{Nd}|\{\{/u.test(texto.normalize("NFKC"));
}
