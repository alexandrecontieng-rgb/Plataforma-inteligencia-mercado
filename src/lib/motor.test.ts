import { describe, expect, it } from "vitest";
import { SEMANAS, ZONAS, base } from "./dados";
import { confiancaDe, fatoMetrica, formatar } from "./fatos";
import { METRICAS, porDimensao, serieSemanal, somar } from "./motor";

describe("base fictícia", () => {
  it("é determinística: gera sempre o mesmo total", () => {
    const b = base();
    expect(b.linhas.length).toBe(41889);
    expect(Math.round(somar({}, SEMANAS, SEMANAS).receita)).toBe(762189);
  });

  it("não repete nome de PDV", () => {
    const nomes = base().pdvs.map((p) => p.nome);
    expect(new Set(nomes).size).toBe(nomes.length);
  });
});

describe("motor", () => {
  it("as zonas somam o total da operação", () => {
    const total = somar({}, SEMANAS, SEMANAS);
    const zonas = porDimensao("zona", {}, SEMANAS, SEMANAS);
    expect(zonas).toHaveLength(ZONAS.length);
    expect(zonas.reduce((a, g) => a + g.soma.receita, 0)).toBeCloseTo(total.receita, 6);
    expect(zonas.reduce((a, g) => a + g.soma.volume, 0)).toBe(total.volume);
  });

  it("a série semanal bate com a soma do período", () => {
    const serie = serieSemanal({ zona: "Sul" });
    const periodo = somar({ zona: "Sul" }, 1, SEMANAS);
    expect(serie.reduce((a, s) => a + s.custo, 0)).toBeCloseTo(periodo.custo, 6);
  });

  it("receita líquida = receita de lista − descontos", () => {
    const s = somar({ categoria: "Cerveja" }, 20, SEMANAS);
    const [bruta, desconto] = METRICAS.receita.insumos(s).map((i) => i.valor);
    expect(bruta - desconto).toBeCloseTo(s.receita, 6);
    expect(s.receita).toBeLessThan(s.receitaBruta);
  });

  it("um filtro sem vendas devolve zeros, sem dividir por zero", () => {
    const s = somar({ zona: "Norte", bairro: "S1" }, 1, SEMANAS);
    expect(s.linhas).toBe(0);
    expect(METRICAS.margemPct.calc(s)).toBe(0);
    expect(METRICAS.rupturaPct.calc(s)).toBe(0);
  });
});

describe("fatos e confiança", () => {
  it("o fato carrega a conta inteira", () => {
    const f = fatoMetrica("T1", "margemPct", { zona: "Centro" });
    const [receita, custo] = f.insumos.map((i) => i.valor);
    expect((receita - custo) / receita).toBeCloseTo(f.valor, 10);
    expect(f.variacao!.delta).toBeCloseTo(f.valor - f.variacao!.anterior, 10);
  });

  it("vale a pior das duas respostas", () => {
    expect(confiancaDe(40, 2.5).nivel).toBe("alta");
    expect(confiancaDe(40, 0.3).nivel).toBe("baixa");
    expect(confiancaDe(8, 3).nivel).toBe("baixa");
    expect(confiancaDe(20, 2.5).nivel).toBe("média");
  });

  it("formata em português, com sinal tipográfico", () => {
    expect(formatar(-0.127, "pct", { sinal: true })).toBe("−12,7%");
    expect(formatar(0.014, "pp", { sinal: true })).toBe("+1,4 p.p.");
    expect(formatar(1234.5, "cx")).toBe("1.235 cx");
  });
});
