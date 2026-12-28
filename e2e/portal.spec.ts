import { expect, test, type Page } from "@playwright/test";

const PAGINAS = [
  ["/", "O que mudou na semana que fechou ontem"],
  ["/painel", null],
  ["/mapa", null],
  ["/precos", null],
  ["/promocao", null],
  ["/agente", "Pergunte sobre a operação"],
  ["/metodo", null],
] as const;

/** Falha o teste se a página registrar erro de execução ou de console (inclui violação da política de conteúdo). */
function vigiar(page: Page): string[] {
  const erros: string[] = [];
  page.on("pageerror", (e) => erros.push(e.message));
  page.on("console", (m) => m.type() === "error" && erros.push(m.text()));
  return erros;
}

for (const [rota, titulo] of PAGINAS) {
  test(`${rota} carrega sem erro e sem rolagem lateral`, async ({ page }) => {
    const erros = vigiar(page);
    await page.goto(rota, { waitUntil: "networkidle" });
    const h1 = page.getByRole("heading", { level: 1 });
    await expect(h1).toBeVisible();
    if (titulo) await expect(h1).toHaveText(titulo);
    const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(sobra).toBe(0);
    expect(erros).toEqual([]);
  });
}

test("todo número do briefing abre a prova de cálculo", async ({ page }) => {
  await page.goto("/");
  await page.locator("button.numero").first().click();
  const prova = page.getByRole("dialog");
  await expect(prova).toBeVisible();
  await expect(prova).toContainText("De onde vem este número");
  await page.keyboard.press("Escape");
  await expect(prova).toBeHidden();
});

test("sem chave, o briefing avisa que o texto é por regras", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("sem chave de modelo")).toBeVisible();
});

test("sem chave, o agente responde pelas perguntas prontas", async ({ page }) => {
  await page.goto("/agente");
  await page.getByRole("group", { name: "Perguntas prontas" }).getByRole("button").first().click();
  await expect(page.locator("button.numero").first()).toBeVisible();
});

test("página inexistente mostra o caminho de volta", async ({ page }) => {
  const r = await page.goto("/nao-existe");
  expect(r?.status()).toBe(404);
  await page.getByRole("link", { name: "Voltar ao briefing" }).click();
  await expect(page).toHaveURL("/");
});

test("as respostas saem com os cabeçalhos de segurança", async ({ request }) => {
  const h = (await request.get("/")).headers();
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["x-powered-by"]).toBeUndefined();
});

test("a API recusa pedido de outro site e corpo fora do formato", async ({ request }) => {
  const deFora = await request.post("/api/briefing", { headers: { origin: "https://outro.exemplo" } });
  expect(deFora.status()).toBe(403);
  const semChave = await request.post("/api/agente", { data: { mensagens: [{ papel: "usuario", texto: "oi" }] } });
  expect(semChave.status()).toBe(503);
  expect((await request.get("/api/saude")).ok()).toBe(true);
});

test("o simulador de promoção vai do recorte ao plano exportável", async ({ page }) => {
  const erros = vigiar(page);
  await page.goto("/promocao");
  await page.getByRole("button", { name: "Continuar" }).click();

  const desconto = page.getByRole("slider").first();
  await desconto.focus();
  await page.keyboard.press("ArrowRight");
  await page.getByRole("button", { name: "Ver resultado" }).click();
  await expect(page.getByRole("heading", { name: "De onde vem o resultado" })).toBeVisible();

  await page.getByRole("button", { name: "Montar plano" }).click();
  const [arquivo] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Baixar plano em JSON" }).click(),
  ]);
  const plano = JSON.parse((await (await arquivo.createReadStream()).toArray()).join(""));
  expect(Object.keys(plano).length).toBeGreaterThan(0);

  await page.getByRole("button", { name: "Voltar uma etapa" }).click();
  await expect(page.getByRole("button", { name: "Montar plano" })).toBeVisible();
  expect(erros).toEqual([]);
});

test("a prova de cálculo mostra a mesma conta em SQL", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("table", { name: /Projeção de fechamento por zona/ }).getByRole("button").first().click();
  const prova = page.getByRole("dialog");
  await prova.getByText("Ver a mesma conta em SQL").click();
  await expect(prova.locator("pre")).toContainText("FROM vendas v");
  await expect(prova.locator("pre")).toContainText("p.zona = 'Leste'");
});

test("a lista de visita filtra por vendedor e abre a prova de cada PDV", async ({ page }) => {
  await page.goto("/");
  const secao = page.getByRole("region", { name: "Quem visitar primeiro" });
  await secao.getByLabel("Vendedor").selectOption("Caio Bragança");
  const linhas = secao.getByRole("row");
  await expect(linhas.nth(1)).toContainText("Caio Bragança");
  await expect(secao.getByRole("cell", { name: "Marina Tavares" })).toHaveCount(0);
  await linhas.nth(1).getByRole("button").click();
  await expect(page.getByRole("dialog")).toContainText("Receita semanal em jogo");
});

test("sem desconto que pague, o simulador sugere a verba de empate", async ({ page }) => {
  await page.goto("/promocao");
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("button", { name: "Ver resultado" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("A promoção não se paga");
  await page.getByRole("button", { name: /Simular com \d+% de verba/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("A promoção se paga");
});
