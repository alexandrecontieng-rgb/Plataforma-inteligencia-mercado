import { describe, expect, it } from "vitest";
import { Limite, inteiroDoAmbiente, ipDe, lerJson, mesmaOrigem } from "./protecao";

const pedido = (cabecalhos: Record<string, string>, corpo?: string) =>
  new Request("https://praca.exemplo/api/agente", { method: "POST", headers: cabecalhos, body: corpo });

describe("limite de uso", () => {
  const novo = (extra = {}) => {
    let t = Date.parse("2026-12-21T10:00:00Z");
    const limite = new Limite({ porChave: 2, janelaMs: 60_000, totalDia: 5, agora: () => t, ...extra });
    return { limite, avancar: (ms: number) => (t += ms) };
  };

  it("barra o visitante que passa da cota e diz quanto esperar", () => {
    const { limite } = novo();
    expect(limite.tentar("a")).toEqual({ ok: true });
    expect(limite.tentar("a")).toEqual({ ok: true });
    expect(limite.tentar("a")).toEqual({ ok: false, esperarSeg: 60 });
    expect(limite.tentar("b")).toEqual({ ok: true });
  });

  it("libera de novo quando a janela passa", () => {
    const { limite, avancar } = novo();
    limite.tentar("a");
    limite.tentar("a");
    avancar(60_000);
    expect(limite.tentar("a").ok).toBe(true);
  });

  it("o teto do dia vale para todos e zera à meia-noite UTC", () => {
    const { limite, avancar } = novo();
    for (const ip of ["a", "b", "c", "d", "e"]) expect(limite.tentar(ip).ok).toBe(true);
    expect(limite.tentar("f")).toEqual({ ok: false, esperarSeg: 14 * 3600 });
    avancar(14 * 3600_000);
    expect(limite.tentar("f").ok).toBe(true);
  });

  it("pedido recusado não consome a cota do dia", () => {
    const { limite } = novo();
    for (let i = 0; i < 10; i++) limite.tentar("a");
    for (const ip of ["b", "c", "d"]) expect(limite.tentar(ip).ok).toBe(true);
  });

  it("esquece o visitante mais antigo em vez de crescer sem fim", () => {
    const { limite } = novo({ totalDia: 100, maxChaves: 2 });
    limite.tentar("a");
    limite.tentar("a");
    limite.tentar("b");
    limite.tentar("c"); // "a" sai da memória
    expect(limite.tentar("a").ok).toBe(true);
  });
});

describe("origem do pedido", () => {
  it("aceita a própria tela e clientes sem cabeçalho de origem", () => {
    expect(mesmaOrigem(pedido({ host: "praca.exemplo", origin: "https://praca.exemplo", "sec-fetch-site": "same-origin" }))).toBe(true);
    expect(mesmaOrigem(pedido({ host: "praca.exemplo" }))).toBe(true);
  });

  it("recusa outro site, mesmo com origem forjada pela metade", () => {
    expect(mesmaOrigem(pedido({ host: "praca.exemplo", origin: "https://outro.exemplo" }))).toBe(false);
    expect(mesmaOrigem(pedido({ host: "praca.exemplo", "sec-fetch-site": "cross-site" }))).toBe(false);
    expect(mesmaOrigem(pedido({ host: "praca.exemplo", origin: "null" }))).toBe(false);
  });
});

describe("leitura do corpo", () => {
  const json = { "content-type": "application/json" };

  it("lê JSON válido", async () => {
    expect(await lerJson(pedido(json, '{"a":1}'), 100)).toEqual({ ok: true, dados: { a: 1 } });
  });

  it("recusa outro formato, JSON quebrado e corpo vazio", async () => {
    expect(await lerJson(pedido({ "content-type": "text/plain" }, "{}"), 100)).toEqual({ ok: false, status: 415 });
    expect(await lerJson(pedido(json, "{"), 100)).toEqual({ ok: false, status: 400 });
    expect(await lerJson(pedido(json), 100)).toEqual({ ok: false, status: 400 });
  });

  it("recusa corpo acima do teto, mesmo sem content-length", async () => {
    expect(await lerJson(pedido(json, JSON.stringify({ x: "a".repeat(200) })), 100)).toEqual({ ok: false, status: 413 });
    expect(await lerJson(pedido({ ...json, "content-length": "999" }, "{}"), 100)).toEqual({ ok: false, status: 413 });
  });
});

describe("apoio", () => {
  it("prefere o IP escrito pela plataforma ao que o cliente manda", () => {
    expect(ipDe(pedido({ "x-forwarded-for": "9.9.9.9, 1.1.1.1", "x-real-ip": "2.2.2.2" }))).toBe("2.2.2.2");
    expect(ipDe(pedido({ "x-forwarded-for": "9.9.9.9, 1.1.1.1" }))).toBe("9.9.9.9");
    expect(ipDe(pedido({}))).toBe("local");
  });

  it("ignora limite inválido na variável de ambiente", () => {
    expect(inteiroDoAmbiente("50", 300)).toBe(50);
    for (const v of [undefined, "", "abc", "-1", "0", "1.5"]) expect(inteiroDoAmbiente(v, 300)).toBe(300);
  });
});
