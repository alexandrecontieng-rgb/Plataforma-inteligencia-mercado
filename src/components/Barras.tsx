"use client";

export interface Barra {
  chave: string;
  rotulo: string;
  valor: number;
  /** Texto do valor, já formatado. */
  texto: string;
  detalhe?: string;
}

interface Props {
  titulo: string;
  itens: Barra[];
  selecionada?: string;
  aoEscolher?: (chave: string) => void;
}

/**
 * Barras horizontais com o valor na ponta. A lista já é a tabela: cada linha
 * tem rótulo e número em texto, então não depende de cor nem de passar o mouse.
 */
export function Barras({ titulo, itens, selecionada, aoEscolher }: Props) {
  const max = Math.max(...itens.map((i) => Math.abs(i.valor)), 1e-9);
  return (
    <ul className="barras" aria-label={titulo}>
      {itens.map((i) => {
        const conteudo = (
          <>
            <span className="barras-rotulo">
              {i.rotulo}
              {i.detalhe && <small>{i.detalhe}</small>}
            </span>
            <span className="barras-trilho" aria-hidden="true">
              <span className={i.valor < 0 ? "barras-fio negativo" : "barras-fio"} style={{ width: `${(Math.abs(i.valor) / max) * 100}%` }} />
            </span>
            <span className="barras-valor">{i.texto}</span>
          </>
        );
        return (
          <li key={i.chave}>
            {aoEscolher ? (
              <button className="barras-linha" aria-pressed={selecionada === i.chave} onClick={() => aoEscolher(i.chave)}>
                {conteudo}
              </button>
            ) : (
              <div className="barras-linha">{conteudo}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
