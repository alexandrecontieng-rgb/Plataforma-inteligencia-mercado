import { describe, expect, it } from "vitest";
import { carteiraEmRisco } from "./carteira";
import { SEMANAS, ZONAS, base } from "./dados";
import { executar } from "./ferramentas";
import { MES, META_ZONA, projecoes, projetar } from "./metas";
import { somar } from "./motor";
import { curvaDesconto, PREMISSAS_PADRAO, simularPromo, verbaDeEmpate } from "./promo";

describe("meta do mês", () => {
  const { total, zonas } = projecoes();

  it("o total é a soma das zonas, na meta, no realizado e na projeção", () => {
    const soma = (k: "meta" | "realizado" | "projetado") => zonas.reduce((a, z) => a + z[k], 0);
    expect(total.meta).toBe(ZONAS.reduce((a, z) => a + META_ZONA[z], 0));
    expect(total.realizado).toBeCloseTo(soma("realizado"), 4);
    expect(total.projetado).toBeCloseTo(soma("projetado"), 4);
    expect(total.realizado).toBeCloseTo(somar({}, MES.de, SEMANAS).receita, 4);
  });

  it("a projeção fica dentro da faixa e a faixa cresce com o vaivém", () => {
    for (const p of [total, ...zonas]) {
      expect(p.minimo).toBeLessThanOrEqual(p.projetado);
      expect(p.maximo).toBeGreaterThanOrEqual(p.projetado);
      expect(p.projetado).toBeCloseTo(p.realizado + p.ritmo * p.semanasRestantes, 4);
    }
  });

  it("a situação segue a faixa: só está no ritmo quem projeta bater a meta", () => {
    for (const p of zonas) {
      if (p.situacao === "no ritmo") expect(p.projetado).toBeGreaterThanOrEqual(p.meta);
      if (p.situacao === "abaixo") expect(p.maximo).toBeLessThan(p.meta);
      if (p.situacao === "em risco") expect(p.maximo).toBeGreaterThanOrEqual(p.meta);
    }
    // A ruptura da última semana deixa o Leste como a zona mais longe da meta.
    expect(zonas[0].zona).toBe("Leste");
    expect(zonas[0].situacao).toBe("abaixo");
  });

  it("o necessário por semana fecha a conta da meta", () => {
    const p = projetar("Leste");
    expect(p.realizado + p.necessarioPorSemana * p.semanasRestantes).toBeCloseTo(p.meta, 4);
  });
});

describe("carteira em risco", () => {
  const lista = carteiraEmRisco();

  it("encontra os clientes que pararam de comprar", () => {
    const parados = lista.filter((x) => x.motivo === "sem pedido");
    expect(parados.length).toBeGreaterThanOrEqual(4);
    for (const x of parados) {
      expect(somar({ bairro: x.pdv.bairro }, SEMANAS - 1, SEMANAS).pdvs).toBeGreaterThan(0);
      expect(x.fato.insumos.find((i) => i.rotulo === "Semanas seguidas sem pedido")!.valor).toBeGreaterThanOrEqual(2);
    }
  });

  it("liga a ruptura do Leste aos PDVs que ficaram sem atendimento", () => {
    const naoAtendidos = lista.filter((x) => x.motivo === "não atendido");
    expect(naoAtendidos.filter((x) => x.pdv.zona === "Leste").length).toBeGreaterThan(naoAtendidos.length / 2);
  });

  it("ordena pelo dinheiro em jogo e não repete PDV", () => {
    expect(lista.map((x) => x.emJogo)).toEqual([...lista.map((x) => x.emJogo)].sort((a, b) => b - a));
    expect(new Set(lista.map((x) => x.pdv.id)).size).toBe(lista.length);
  });

  it("filtra por zona e por vendedor", () => {
    expect(carteiraEmRisco({ zona: "Sul" }).every((x) => x.pdv.zona === "Sul")).toBe(true);
    const vendedor = base().pdvs[0].vendedor;
    expect(carteiraEmRisco({ vendedor }).every((x) => x.pdv.vendedor === vendedor)).toBe(true);
  });

  it("PDV de temporada, sem histórico, não entra como queda", () => {
    expect(lista.some((x) => x.pdv.ativoDesde > SEMANAS - 8)).toBe(false);
  });
});

describe("curva de desconto", () => {
  const entrada = { ...PREMISSAS_PADRAO, sku: "ALV600", zonas: [...ZONAS], desconto: 0.1, semanas: 2 };
  const curva = curvaDesconto(entrada);

  it("cada ponto é o mesmo resultado do simulador para aquele desconto", () => {
    for (const p of [curva.pontos[0], curva.pontos[9], curva.pontos.at(-1)!]) {
      expect(p.resultado).toBeCloseTo(simularPromo({ ...entrada, desconto: p.desconto }).resultado, 6);
    }
  });

  it("o melhor desconto é o ponto viável de maior resultado", () => {
    const viaveis = curva.pontos.filter((p) => p.viavel);
    const maior = Math.max(...viaveis.map((p) => p.resultado));
    if (curva.melhor) expect(curva.melhor.resultado).toBe(maior);
    else expect(maior).toBeLessThanOrEqual(0);
  });
});

describe("verba de empate", () => {
  const entrada = { ...PREMISSAS_PADRAO, sku: "ALV600", zonas: [...ZONAS], desconto: 0.1, semanas: 2 };

  it("com exatamente essa verba o resultado é zero", () => {
    const verba = verbaDeEmpate(entrada)!;
    expect(verba).toBeGreaterThan(0);
    expect(verba).toBeLessThan(1);
    expect(simularPromo({ ...entrada, verba }).resultado).toBeCloseTo(0, 4);
    expect(simularPromo({ ...entrada, verba: verba + 0.05 }).resultado).toBeGreaterThan(0);
  });

  it("devolve null quando nem a verba cheia paga", () => {
    expect(verbaDeEmpate({ ...entrada, antecipacao: 0.5, canibalizacao: 0.5, sku: "GUA350" })).toBeNull();
  });
});

describe("ferramentas novas do agente", () => {
  let n = 0;
  const id = () => `A${++n}`;

  it("meta do mês devolve a projeção com a meta entre os insumos", () => {
    const [f] = executar("meta_do_mes", { zona: "Leste" }, id);
    expect(f.valor).toBeCloseTo(projetar("Leste").projetado, 4);
    expect(f.insumos.some((i) => i.rotulo === "Meta do mês" && i.valor === META_ZONA.Leste)).toBe(true);
  });

  it("carteira em risco respeita a quantidade pedida e numera as fontes", () => {
    const fs = executar("carteira_em_risco", { zona: null, quantos: 3 }, id);
    expect(fs).toHaveLength(3);
    expect(new Set(fs.map((f) => f.id)).size).toBe(3);
    expect(() => executar("carteira_em_risco", { zona: null, quantos: 50 }, id)).toThrow();
  });
});
