/**
 * A mesma conta do motor, escrita em SQL.
 *
 * O portal calcula em TypeScript sobre a base em memória. Para quem audita, a
 * folha de prova mostra também a consulta equivalente, no esquema abaixo. Não
 * é enfeite: os testes carregam a base em um SQLite e conferem que cada
 * consulta devolve o mesmo número que o motor (ver sql.test.ts).
 */
import type { Filtro, MetricaId } from "./motor";

export const ESQUEMA = `
CREATE TABLE skus (id TEXT PRIMARY KEY, nome TEXT, categoria TEXT, preco_lista REAL, custo REAL);
CREATE TABLE pdvs (id TEXT PRIMARY KEY, nome TEXT, canal TEXT, bairro_id TEXT, zona TEXT, vendedor TEXT);
CREATE TABLE vendas (
  semana INTEGER, pdv_id TEXT REFERENCES pdvs(id), sku_id TEXT REFERENCES skus(id),
  caixas INTEGER, caixas_nao_atendidas INTEGER, desconto REAL, em_campanha INTEGER
);
CREATE TABLE precos_concorrente (semana INTEGER, sku_id TEXT, zona TEXT, preco REAL);
`;

const LISTA = "SUM(v.caixas * s.preco_lista)";
const LIQUIDA = "SUM(v.caixas * s.preco_lista * (1 - v.desconto))";
const CUSTO = "SUM(v.caixas * s.custo)";
const COM_COMPRA = "COUNT(DISTINCT CASE WHEN v.caixas > 0 THEN v.pdv_id END)";

/** Expressão de cada indicador. É a tradução literal da fórmula em motor.ts. */
export const EXPRESSAO: Record<MetricaId, string> = {
  receita: LIQUIDA,
  volume: "SUM(v.caixas)",
  margem: `${LIQUIDA} - ${CUSTO}`,
  margemPct: `(${LIQUIDA} - ${CUSTO}) / NULLIF(${LIQUIDA}, 0)`,
  descontoPct: `(${LISTA} - ${LIQUIDA}) / NULLIF(${LISTA}, 0)`,
  rupturaPct: "SUM(v.caixas_nao_atendidas) * 1.0 / NULLIF(SUM(v.caixas + v.caixas_nao_atendidas), 0)",
  cobertura: COM_COMPRA,
  ticket: `${LIQUIDA} / NULLIF(${COM_COMPRA}, 0)`,
};

const texto = (v: string) => `'${v.replaceAll("'", "''")}'`;

function onde(f: Filtro, de: number, ate: number): string[] {
  const c = [de === ate ? `v.semana = ${de}` : `v.semana BETWEEN ${de} AND ${ate}`];
  if (f.zona) c.push(`p.zona = ${texto(f.zona)}`);
  if (f.bairro) c.push(`p.bairro_id = ${texto(f.bairro)}`);
  if (f.canal) c.push(`p.canal = ${texto(f.canal)}`);
  if (f.categoria) c.push(`s.categoria = ${texto(f.categoria)}`);
  if (f.sku) c.push(`v.sku_id = ${texto(f.sku)}`);
  if (f.semPromo) c.push("v.em_campanha = 0");
  return c;
}

const DE = "FROM vendas v\nJOIN pdvs p ON p.id = v.pdv_id\nJOIN skus s ON s.id = v.sku_id";

/** Consulta de um indicador em um recorte e intervalo de semanas. */
export function sqlMetrica(metrica: MetricaId, f: Filtro, de: number, ate: number): string {
  return `SELECT ${EXPRESSAO[metrica]} AS valor\n${DE}\nWHERE ${onde(f, de, ate).join("\n  AND ")}`;
}

/** Consulta do índice de preço contra o concorrente. */
export function sqlIndicePreco(sku: string, zona: string, semana: number): string {
  return `SELECT ${LIQUIDA} / SUM(v.caixas) / c.preco * 100 AS valor
${DE}
JOIN precos_concorrente c ON c.semana = v.semana AND c.sku_id = v.sku_id AND c.zona = p.zona
WHERE v.semana = ${semana}
  AND v.sku_id = ${texto(sku)}
  AND p.zona = ${texto(zona)}
GROUP BY c.preco`;
}
