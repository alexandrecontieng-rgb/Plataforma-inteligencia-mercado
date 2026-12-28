"use client";

import { useId } from "react";

interface Props<T extends string> {
  rotulo: string;
  opcoes: { valor: T; rotulo: string; desativado?: boolean; dica?: string }[];
  valor: T;
  aoMudar: (v: T) => void;
}

/** Controle segmentado em pílulas. É um grupo de rádios nativo, então teclado e leitor de tela funcionam. */
export function Segmentado<T extends string>({ rotulo, opcoes, valor, aoMudar }: Props<T>) {
  const nome = useId();
  return (
    <fieldset className="segmentado">
      <legend className="sr">{rotulo}</legend>
      {opcoes.map((o) => (
        <label key={o.valor} title={o.dica} className={o.desativado ? "desativado" : undefined}>
          <input type="radio" name={nome} checked={valor === o.valor} disabled={o.desativado} onChange={() => aoMudar(o.valor)} />
          <span>{o.rotulo}</span>
        </label>
      ))}
    </fieldset>
  );
}
