/** Seta e variação. A cor diz se a direção é boa ou ruim para a métrica; a seta diz a direção. */
export function Delta({ valor, texto, altaEhBom = true }: { valor: number; texto: string; altaEhBom?: boolean }) {
  const neutro = Math.abs(valor) < 1e-9;
  const sobe = valor > 0;
  const tom = neutro ? "neutro" : sobe === altaEhBom ? "bom" : "ruim";
  return (
    <span className={`delta delta-${tom}`}>
      {!neutro && (
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" className={sobe ? "seta sobe" : "seta"}>
          <path d="M5 1v8M1.5 5.5L5 9l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
      <span className="sr">{neutro ? "sem variação" : sobe ? "subiu" : "caiu"}</span>
      {texto.replace(/^[+−-]/, "")}
    </span>
  );
}
