import { somar } from "./motor";
import { describe, expect, it } from "vitest";
import { executar } from "./ferramentas";
import { PERGUNTAS } from "./perguntas";
import { PREMISSAS_PADRAO, simularPromo } from "./promo";
import { montarBriefing } from "./sinais";
import { conferirNumeros, semNumeros, verificarTexto } from "./verificador";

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
    expect(v.naoVerificados).toContain("R$ 999.999");
  });

  it("barra marcador de fato inexistente ou de outro sinal", () => {
    expect(verificarTexto("Fechou em {{F999}}.", b.fatos, s.fatos).aprovado).toBe(false);
    const alheio = Object.keys(b.fatos).find((id) => !s.fatos.includes(id))!;
    expect(verificarTexto(`Fechou em {{${alheio}}}.`, b.fatos, s.fatos).aprovado).toBe(false);
  });

  it("confere números de texto livre contra as fontes", () => {
    const c = conferirNumeros("A receita foi de R$ 107.781 e caiu 13%.", { valores: ["R$ 107.781", "−12,7%"], contexto: [] });
    expect(c.total).toBe(2);
    expect(c.semFonte).toEqual(["13%"]);
  });

  it("número de contexto não vira valor: a semana 26 não autoriza 'caiu 26%'", () => {
    const fontes = { valores: ["R$ 107.781", "−12,7%"], contexto: ["Semana 26 (14/12 a 20/12)", "Pedra Lisa Puro Malte 600 ml", "31 PDVs"] };
    const ok = (t: string) => conferirNumeros(t, fontes).semFonte;
    expect(ok("Na semana 26, o Puro Malte 600 ml caiu 12,7% em 31 PDVs, de 14/12 a 20/12.")).toEqual([]);
    expect(ok("A receita caiu 26% e a margem recuou 12 pontos.")).toEqual(["26%", "12"]);
    expect(ok("A ruptura chegou a 20% em 14 PDVs.")).toEqual(["20%", "14"]);
    expect(ok("Vendeu 600 cx.")).toEqual(["600 cx"]);
  });

  it("barra troca de unidade, grandeza e algarismo disfarçado", () => {
    const fontes = { valores: ["R$ 107.781", "625 cx"], contexto: [] };
    const ok = (t: string) => conferirNumeros(t, fontes).semFonte;
    expect(ok("Faturou R$ 107.781 e vendeu 625 cx.")).toEqual([]);
    expect(ok("Faturou 107.781 reais.")).toEqual([]);
    expect(ok("Faturou R$ 107.781 milhões.")).toEqual(["R$ 107.781 milhões"]);
    expect(ok("Vendeu 107.781 cx.")).toEqual(["107.781 cx"]);
    expect(ok("Perdeu １２３ caixas.")).toEqual(["123"]);
    expect(ok("Caiu ²⁵ por cento.")).toEqual(["25"]);
    expect(ok("Código ALV600 e versão 2.1 da regra.")).toEqual(["2"]);
  });

  it("grandeza colada em um marcador reprova o texto", () => {
    const v = verificarTexto(`Fechou em {{${f}}} mil.`, b.fatos, s.fatos);
    expect(v.aprovado).toBe(false);
  });

  it("a manchete não aceita número nem marcador", () => {
    expect(semNumeros("A semana pede atenção à ruptura no Leste.")).toBe(true);
    expect(semNumeros("Leste perde 26% de receita.")).toBe(false);
    expect(semNumeros("Receita fecha em {{F1}}.")).toBe(false);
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

  it("o veredito e o ganho necessário nunca se contradizem, com qualquer premissa", () => {
    for (const desconto of [0.03, 0.08, 0.15, 0.25])
      for (const verba of [0, 0.5, 1])
        for (const antecipacao of [0, 0.15, 0.5])
          for (const canibalizacao of [0, 0.2, 0.5]) {
            const r = simularPromo({ ...entrada, desconto, verba, antecipacao, canibalizacao });
            if (!r.viavel) continue;
            expect(r.resultado > 0, JSON.stringify({ desconto, verba, antecipacao, canibalizacao })).toBe(r.ganhoVolume > r.ganhoNecessario);
          }
  });

  it("semana inteira em campanha não entra como zero na linha de base", () => {
    // ALV350 no Centro está em campanha nas semanas 23 a 26: a base são as quatro semanas anteriores.
    const r = simularPromo({ ...entrada, sku: "ALV350", zonas: ["Centro"] });
    const semCampanha = somar({ sku: "ALV350", zona: "Centro" }, 19, 22).volume / 4;
    expect(r.linhaDeBase.volumeSemana).toBeCloseTo(semCampanha, 6);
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
