"use client";

import { useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

export interface Ponto {
  rotulo: string;
  valor: number;
}

interface Props {
  titulo: string;
  pontos: Ponto[];
  formatar: (v: number) => string;
  /** Índice destacado pelo usuário, ou null quando ele não está explorando. */
  aoExplorar?: (i: number | null) => void;
  altura?: number;
  /** Linha de referência horizontal, como uma meta ou um ponto de paridade. */
  referencia?: { valor: number; rotulo: string };
}

const L = 720;
const MARGEM = { topo: 16, base: 28, lado: 8 };

/**
 * Gráfico de linha de uma série. Sem eixo Y: o valor do ponto explorado aparece
 * no cabeçalho de quem usa o gráfico (padrão "scrub"). Setas do teclado movem o ponto.
 */
export function GraficoLinha({ titulo, pontos, formatar, aoExplorar, altura = 220, referencia }: Props) {
  const [ativo, setAtivo] = useState<number | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const idTabela = useId();

  const { caminho, area, xs, ys, yRef } = useMemo(() => {
    const vals = pontos.map((p) => p.valor);
    const min = Math.min(...vals, referencia?.valor ?? Infinity);
    const max = Math.max(...vals, referencia?.valor ?? -Infinity);
    const folga = (max - min || Math.abs(max) || 1) * 0.12;
    const y0 = min - folga;
    const y1 = max + folga;
    const xs = pontos.map((_, i) => MARGEM.lado + (i * (L - 2 * MARGEM.lado)) / Math.max(1, pontos.length - 1));
    const escalaY = (v: number) => MARGEM.topo + (1 - (v - y0) / (y1 - y0)) * (altura - MARGEM.topo - MARGEM.base);
    const ys = vals.map(escalaY);
    const caminho = xs.map((x, i) => `${i ? "L" : "M"}${x.toFixed(1)},${ys[i].toFixed(1)}`).join(" ");
    const chao = altura - MARGEM.base;
    const area = `${caminho} L${xs[xs.length - 1].toFixed(1)},${chao} L${xs[0].toFixed(1)},${chao} Z`;
    return { caminho, area, xs, ys, yRef: referencia ? escalaY(referencia.valor) : null };
  }, [pontos, altura, referencia]);

  const escolher = (i: number | null) => {
    setAtivo(i);
    aoExplorar?.(i);
  };

  const aoMover = (e: PointerEvent<SVGSVGElement>) => {
    const r = svg.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * L;
    let melhor = 0;
    for (let i = 1; i < xs.length; i++) if (Math.abs(xs[i] - x) < Math.abs(xs[melhor] - x)) melhor = i;
    if (melhor !== ativo) escolher(melhor);
  };

  const aoTeclar = (e: KeyboardEvent<SVGSVGElement>) => {
    const ult = pontos.length - 1;
    const atual = ativo ?? ult;
    const prox =
      e.key === "ArrowLeft" ? Math.max(0, atual - 1) : e.key === "ArrowRight" ? Math.min(ult, atual + 1) : e.key === "Home" ? 0 : e.key === "End" ? ult : null;
    if (e.key === "Escape") return escolher(null);
    if (prox === null) return;
    e.preventDefault();
    escolher(prox);
  };

  const foco = ativo ?? pontos.length - 1;
  // Rótulos do eixo X: primeiro, meio e último, para não poluir.
  const marcas = [0, Math.floor((pontos.length - 1) / 2), pontos.length - 1];

  return (
    <figure className="grafico">
      <svg
        ref={svg}
        // A chave refaz o traço quando a série muda, para a linha se redesenhar.
        key={caminho}
        viewBox={`0 0 ${L} ${altura}`}
        role="img"
        tabIndex={0}
        aria-label={`${titulo}. ${pontos.length} semanas. Use as setas para percorrer. Ponto atual: ${pontos[foco].rotulo}, ${formatar(pontos[foco].valor)}.`}
        onPointerMove={aoMover}
        onPointerDown={aoMover}
        onPointerLeave={() => escolher(null)}
        onKeyDown={aoTeclar}
        onBlur={() => escolher(null)}
      >
        {!referencia && <path d={area} className="grafico-area" />}
        {referencia && yRef !== null && (
          <>
            <line x1={MARGEM.lado} x2={L - MARGEM.lado} y1={yRef} y2={yRef} className="grafico-ref" />
            <text x={L - MARGEM.lado} y={yRef - 6} textAnchor="end" className="grafico-eixo">
              {referencia.rotulo}
            </text>
          </>
        )}
        <path d={caminho} className="grafico-linha" pathLength={1} />
        {ativo !== null && <line x1={xs[ativo]} x2={xs[ativo]} y1={MARGEM.topo - 8} y2={altura - MARGEM.base} className="grafico-guia" />}
        <circle cx={xs[foco]} cy={ys[foco]} r="6" className="grafico-ponto" />
        {marcas.map((i) => (
          <text key={i} x={xs[i]} y={altura - 6} textAnchor={i === 0 ? "start" : i === pontos.length - 1 ? "end" : "middle"} className="grafico-eixo">
            {pontos[i].rotulo}
          </text>
        ))}
      </svg>
      <details className="ver-tabela">
        <summary>Ver como tabela</summary>
        <table id={idTabela} className="tabela">
          <caption className="sr">{titulo}</caption>
          <thead>
            <tr>
              <th scope="col">Semana</th>
              <th scope="col" className="num">
                Valor
              </th>
            </tr>
          </thead>
          <tbody>
            {pontos.map((p) => (
              <tr key={p.rotulo}>
                <th scope="row">{p.rotulo}</th>
                <td className="num">{formatar(p.valor)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** Linha miniatura sem interação, para acompanhar um número. */
export function Mini({ valores, largura = 96, altura = 28 }: { valores: number[]; largura?: number; altura?: number }) {
  const min = Math.min(...valores);
  const max = Math.max(...valores);
  const d = valores
    .map((v, i) => {
      const x = 2 + (i * (largura - 4)) / Math.max(1, valores.length - 1);
      const y = 3 + (1 - (v - min) / (max - min || 1)) * (altura - 6);
      return `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg width={largura} height={altura} viewBox={`0 0 ${largura} ${altura}`} aria-hidden="true" className="mini">
      <path d={d} />
    </svg>
  );
}
