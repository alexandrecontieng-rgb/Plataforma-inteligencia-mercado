"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const ITENS = [
  { href: "/", rotulo: "Briefing" },
  { href: "/painel", rotulo: "Indicadores" },
  { href: "/mapa", rotulo: "Mapa" },
  { href: "/precos", rotulo: "Preços" },
  { href: "/promocao", rotulo: "Simular promoção" },
  { href: "/agente", rotulo: "Perguntar" },
];

export function Nav() {
  const atual = usePathname();
  const lista = useRef<HTMLUListElement>(null);

  // No celular o menu rola na horizontal: mantém a seção atual à vista.
  useEffect(() => {
    lista.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [atual]);

  return (
    <header className="topo">
      <Link href="/" className="marca" aria-label="Praça, página inicial">
        <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
          <rect width="22" height="22" rx="7" fill="var(--acento)" />
          <path d="M6 14.5l3.2-4 2.6 2.4L16 7.5" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Praça
      </Link>
      <nav aria-label="Seções">
        <ul ref={lista}>
          {ITENS.map((i) => (
            <li key={i.href}>
              <Link href={i.href} aria-current={atual === i.href ? "page" : undefined}>
                {i.rotulo}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <Link href="/metodo" className="selo-ficticio" aria-current={atual === "/metodo" ? "page" : undefined}>
        Dados fictícios. Como funciona
      </Link>
    </header>
  );
}
