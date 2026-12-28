import type { Nivel } from "@/lib/fatos";

const BARRAS: Record<Nivel, number> = { baixa: 1, média: 2, alta: 3 };

/** Selo de confiança: três barras e o nome do nível, nunca só a cor. */
export function Confianca({ nivel, rotulo = "Confiança" }: { nivel: Nivel; rotulo?: string }) {
  return (
    <span className={`confianca confianca-${BARRAS[nivel]}`}>
      <svg width="14" height="12" viewBox="0 0 14 12" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <rect key={i} x={i * 5} y={8 - i * 4} width="3.4" height={4 + i * 4} rx="1" className={i < BARRAS[nivel] ? "on" : "off"} />
        ))}
      </svg>
      {rotulo} {nivel === "alta" && rotulo === "Destaque" ? "alto" : nivel === "baixa" && rotulo === "Destaque" ? "baixo" : nivel === "média" && rotulo === "Destaque" ? "médio" : nivel}
    </span>
  );
}
