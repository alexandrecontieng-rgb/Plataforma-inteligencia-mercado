import { describe, expect, it } from "vitest";
import { executar } from "./ferramentas";
import { PERGUNTAS } from "./perguntas";
import { PREMISSAS_PADRAO, simularPromo } from "./promo";
import { montarBriefing } from "./sinais";
import { conferirNumeros, verificarTexto } from "./verificador";

describe("briefing", () => {
  const b = montarBriefing();

  it("encontra as histórias plantadas na base", () => {
    expect(b.sinais.map((s) => s.id)).toEqual(
      expect.arrayContaining(["queda-Leste", "margem-Centro", "preco-COL2L-Sul", "cobertura-Litoral"]),
    );
  });

  it("põe o que pede ação antes das boas notícias", () => {
    const tons = b.sinais.map((s) => s.tom);
    expect(tons.lastIndexOf("atenção")).toBeLessThan(tons.indexOf("positivo"));
  });

  it("todo texto de regra passa no próprio verificador", () => {
    for (const s of b.sinais) {
      for (const t of [s.textoRegra, s.acaoRegra]) {
        const v = verificarTexto(t, b.fatos, s.fatos);
        expect(v.aprovado, `${s.id}: ${[...v.naoVerificados, ...v.marcadoresInvalidos]}`).toBe(true);
      }
    }
  });
});

describe("verificador", () => {
  const b = montarBriefing();
  const s = b.sinais[0];
  const [f] = s.fatos;

  it("troca marcador pelo valor do fato", () => {
    const v = verificarTexto(`Fechou em {{${f}}}.`, b.fatos, s.fatos);
    expect(v.aprovado).toBe(true);
    expect(v.trechos[1]).toMatchObject({ tipo: "fato", fato: f });
  });

  it("barra número digitado que não está nas fontes", () => {
    const v = verificarTexto(`Fechou em {{${f}}}, cerca de R$ 999.999.`, b.fatos, s.fatos);
    expect(v.aprovado).toBe(false);
    expect(v.naoVerificados).toContain("999.999");
  });

  it("barra marcador de fato inexistente ou de outro sinal", () => {
    expect(verificarTexto("Fechou em {{F999}}.", b.fatos, s.fatos).aprovado).toBe(false);
    const alheio = Object.keys(b.fatos).find((id) => !s.fatos.includes(id))!;
    expect(verificarTexto(`Fechou em {{${alheio}}}.`, b.fatos, s.fatos).aprovado).toBe(false);
  });

  it("confere números de texto livre contra as fontes", () => {
    const c = conferirNumeros("A receita foi de R$ 107.781 e caiu 13%.", ["R$ 107.781", "−12,7%"]);
    expect(c.total).toBe(2);
    expect(c.semFonte).toEqual(["13"]);
  });
});

describe("simulador de promoção", () => {
  const entrada = { ...PREMISSAS_PADRAO, sku: "ALV600", zonas: ["Norte" as const], desconto: 0.1, semanas: 2 };

  it("a cascata fecha: margem sem + parcelas = margem com", () => {
    const r = simularPromo(entrada);
    const parcelas = r.cascata.filter((c) => c.tipo === "delta").reduce((a, c) => a + c.valor, 0);
    expect(r.margemSem + parcelas).toBeCloseTo(r.margemCom, 6);
    expect(parcelas).toBeCloseTo(r.resultado, 6);
  });

  it("sem perdas, empata exatamente quando o ganho é o necessário", () => {
    const r = simularPromo({ ...entrada, antecipacao: 0, canibalizacao: 0 });
    expect(Math.sign(r.resultado)).toBe(Math.sign(r.ganhoVolume - r.ganhoNecessario));
  });

  it("mais verba da indústria nunca piora o resultado", () => {
    const [a, b, c] = [0, 0.5, 1].map((verba) => simularPromo({ ...entrada, verba }).resultado);
    expect(b).toBeGreaterThan(a);
    expect(c).toBeGreaterThan(b);
  });

  it("recusa desconto que deixa o preço abaixo do custo", () => {
    const r = simularPromo({ ...entrada, desconto: 0.5, verba: 0 });
    expect(r.viavel).toBe(false);
    expect(r.motivoInviavel).toMatch(/abaixo do custo/);
  });
});

describe("ferramentas do agente", () => {
  let n = 0;
  const id = () => `A${++n}`;

  it("rejeita entrada fora do esquema com erro legível", () => {
    expect(() => executar("consultar_indicador", { indicador: "lucro" }, id)).toThrow();
    expect(() => executar("comparar_preco", { sku: "XXX", zona: "Sul" }, id)).toThrow(/SKU desconhecido/);
    expect(() => executar("apagar_base", {}, id)).toThrow(/desconhecida/);
  });

  it("ranking devolve um fato por posição, em ordem", () => {
    const fs = executar("ranking", { dimensao: "zona", indicador: "receita", ordem: "maiores", quantos: 3, zona: null, categoria: null, canal: null, sku: null }, id);
    expect(fs).toHaveLength(3);
    expect(fs[0].valor).toBeGreaterThanOrEqual(fs[1].valor);
  });

  it("as perguntas prontas respondem só com números das fontes", () => {
    for (const p of PERGUNTAS) {
      const { texto, fatos } = p.responder();
      expect(verificarTexto(texto, fatos).aprovado, p.id).toBe(true);
    }
  });
});
