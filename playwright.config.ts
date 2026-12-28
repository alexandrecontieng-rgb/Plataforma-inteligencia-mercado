import { defineConfig, devices } from "@playwright/test";

const PORTA = 3210;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: `http://localhost:${PORTA}`, locale: "pt-BR" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "celular", use: { ...devices["Pixel 7"] } },
  ],
  // Roda contra o build de produção, sem chave: o mesmo modo de regras de quem clona o repositório.
  webServer: {
    command: `npm run start -- -p ${PORTA}`,
    url: `http://localhost:${PORTA}/api/saude`,
    reuseExistingServer: !process.env.CI,
    env: { ANTHROPIC_API_KEY: "" },
  },
});
