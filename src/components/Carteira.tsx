"use client";

import { useMemo, useState } from "react";
import { carteiraEmRisco, resumoDaCarteira, type Motivo } from "@/lib/carteira";
import { base } from "@/lib/dados";
import { formatar } from "@/lib/fatos";
import { Numero } from "./Prova";

const CURTA = 6;

const MOTIVO: Record<Motivo, string> = {
  "sem pedido": "Parou de pedir",
  queda: "Compra em queda",
  "não atendido": "Pedido não atendido",
};

/** Lista de visita: PDVs com sinal de perda, do maior valor em jogo para o menor. */
export function Carteira() {
  const vendedores = useMemo(() => [...new Set(base().pdvs.map((p) => p.vendedor))].sort((a, b) => a.localeCompare(b, "pt-BR")), []);
  const [vendedor, setVendedor] = useState("");
  const [tudo, setTudo] = useState(false);
  const lista = useMemo(() => carteiraEmRisco(vendedor ? { vendedor } : {}), [vendedor]);
  const resumo = useMemo(() => resumoDaCarteira(lista, vendedor ? `carteira de ${vendedor}` : "toda a carteira"), [lista, vendedor]);
  const visiveis = tudo ? lista : lista.slice(0, CURTA);

  return (
    <section aria-labelledby="carteira-titulo" className="bloco">
      <div className="bloco-topo">
        <h2 id="carteira-titulo">Quem visitar primeiro</h2>
        <label className="campo campo-linha">
          <span>Vendedor</span>
          <select value={vendedor} onChange={(e) => (setVendedor(e.target.value), setTudo(false))}>
            <option value="">Todos</option>
            {vendedores.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      </div>

      {lista.length === 0 ? (
        <p className="nota">Nenhum PDV desta carteira parou de pedir, caiu forte ou ficou sem atendimento nas últimas semanas.</p>
      ) : (
        <>
          <p className="nota" role="status">
            {lista.length} PDVs com sinal de perda somam <Numero fato={resumo}>{formatar(resumo.valor, "BRL")}</Numero> por semana em jogo.
          </p>
          <table className="tabela tabela-carteira">
            <thead>
              <tr>
                <th scope="col">PDV</th>
                <th scope="col">Vendedor</th>
                <th scope="col">Sinal</th>
                <th scope="col" className="num">Em jogo por semana</th>
              </tr>
            </thead>
            <tbody>
              {visiveis.map((x) => (
                <tr key={x.pdv.id}>
                  <th scope="row">
                    {x.pdv.nome}
                    <span className="sub">
                      {x.pdv.canal}, {x.bairro}, zona {x.pdv.zona}
                    </span>
                  </th>
                  <td data-rotulo="Vendedor">{x.pdv.vendedor}</td>
                  <td data-rotulo="Sinal">
                    {MOTIVO[x.motivo]}
                    <span className="sub">{x.descricao}</span>
                  </td>
                  <td className="num" data-rotulo="Em jogo por semana">
                    <Numero fato={x.fato}>{formatar(x.emJogo, "BRL")}</Numero>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {lista.length > CURTA && (
            <button type="button" className="botao-quieto" aria-expanded={tudo} onClick={() => setTudo(!tudo)}>
              {tudo ? "Mostrar só os primeiros" : `Mostrar os ${lista.length} PDVs`}
            </button>
          )}
        </>
      )}
    </section>
  );
}
