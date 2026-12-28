"use client";

import { useEffect } from "react";

/** Erro inesperado em uma tela: mostra o que houve e deixa tentar de novo sem perder o menu. */
export default function Erro({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="pagina pagina-estreita" role="alert">
      <header className="cabecalho">
        <h1>Esta tela não carregou</h1>
        <p className="apoio">
          Houve um erro ao montar a página. Os dados não foram alterados.
          {error.digest ? ` Código do erro: ${error.digest}.` : ""}
        </p>
      </header>
      <button type="button" className="botao" onClick={reset}>
        Tentar de novo
      </button>
    </div>
  );
}
