import type { Metadata, Viewport } from "next";
import "@fontsource-variable/instrument-sans";
import "./globals.css";
import { Nav } from "@/components/Nav";
import { ProvaProvider } from "@/components/Prova";
import { Rodape } from "@/components/Rodape";

export const metadata: Metadata = {
  title: { default: "Praça: inteligência comercial para distribuidores", template: "%s | Praça" },
  description:
    "Demo de portal de analytics e IA para times comerciais de distribuição de bebidas. Dados 100% fictícios, cálculo auditável e IA com fontes e confiança.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <a href="#conteudo" className="pular">
          Pular para o conteúdo
        </a>
        <ProvaProvider>
          <Nav />
          <main id="conteudo">{children}</main>
          <Rodape />
        </ProvaProvider>
      </body>
    </html>
  );
}
