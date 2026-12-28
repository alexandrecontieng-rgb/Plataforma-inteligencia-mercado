/**
 * Prova de que o SQL mostrado na folha de prova é a mesma conta do motor:
 * carrega a base fictícia em um SQLite em memória e compara os dois resultados.
 */
import { DatabaseSync } from "node:sqlite";
import { beforeAll, describe, expect, it } from "vitest";
import { CANAIS, CATEGORIAS, SEMANAS, ZONAS, base } from "./dados";
import { fatoMetrica } from "./fatos";
import { LISTA_METRICAS, METRICAS, somar, type Filtro } from "./motor";
import { fatoPreco } from "./precos";
import { ESQUEMA, sqlMetrica } from "./sql";

let db: DatabaseSync;
const valor = (sql: string) => Number((db.prepare(sql).get() as { valor: number | null } | undefined)?.valor ?? 0);

beforeAll(() => {
  const b = base();
  db = new DatabaseSync(":memory:");
  db.exec(ESQUEMA);
  db.exec("BEGIN");
  const sku = db.prepare("INSERT INTO skus VALUES (?, ?, ?, ?, ?)");
  for (const s of b.skus) sku.run(s.id, s.nome, s.categoria, s.precoLista, s.custo);
  const pdv = db.prepare("INSERT INTO pdvs VALUES (?, ?, ?, ?, ?, ?)");
  for (const p of b.pdvs) pdv.run(p.id, p.nome, p.canal, p.bairro, p.zona, p.vendedor);
  const venda = db.prepare("INSERT INTO vendas VALUES (?, ?, ?, ?, ?, ?, ?)");
  for (const l of b.linhas) venda.run(l.semana, b.pdvs[l.pdv].id, b.skus[l.sku].id, l.volume, l.volumePerdido, l.desconto, l.promo ? 1 : 0);
  const preco = db.prepare("INSERT INTO precos_concorrente VALUES (?, ?, ?, ?)");
  b.concorrente.forEach((porZona, s) => porZona.forEach((porSemana, z) => porSemana.forEach((p, i) => preco.run(i + 1, b.skus[s].id, ZONAS[z], p))));
  db.exec("COMMIT");
});

describe("SQL equivalente", () => {
  const recortes: [Filtro, number, number][] = [
    [{}, SEMANAS, SEMANAS],
    [{}, 1, SEMANAS],
    [{ semPromo: true }, 19, SEMANAS],
    [{ zona: "Leste", sku: "PDL600" }, SEMANAS, SEMANAS],
    [{ bairro: "C1", canal: "Bar" }, 10, 14],
    [{ zona: "Norte", categoria: "Energético" }, 3, 3], // recorte pequeno: pode não ter venda
    ...ZONAS.map((zona): [Filtro, number, number] => [{ zona }, SEMANAS - 3, SEMANAS]),
    ...CATEGORIAS.map((categoria): [Filtro, number, number] => [{ categoria }, 13, 13]),
    ...CANAIS.map((canal): [Filtro, number, number] => [{ canal }, 1, 8]),
  ];

  it.each(LISTA_METRICAS.map((m) => m.id))("%s: a consulta devolve o mesmo que o motor em todos os recortes", (id) => {
    for (const [f, de, ate] of recortes) {
      const motor = METRICAS[id].calc(somar(f, de, ate));
      expect(valor(sqlMetrica(id, f, de, ate)), JSON.stringify([f, de, ate])).toBeCloseTo(motor, 6);
    }
  });

  it("o SQL que acompanha cada fato reproduz o valor do fato", () => {
    for (const m of LISTA_METRICAS) {
      const f = fatoMetrica("T", m.id, { zona: "Sul" }, 20);
      expect(valor(f.sql!), m.id).toBeCloseTo(f.valor, 6);
    }
    const p = fatoPreco("T", "COL2L", "Sul");
    expect(valor(p.sql!)).toBeCloseTo(p.valor, 6);
  });

  it("valores do filtro entram como texto escapado", () => {
    expect(sqlMetrica("receita", { sku: "x' OR '1'='1" }, 1, 1)).toContain("'x'' OR ''1''=''1'");
  });
});
