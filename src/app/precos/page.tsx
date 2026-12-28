"use client";

import { useMemo, useState } from "react";
import { Confianca } from "@/components/Confianca";
import { GraficoLinha } from "@/components/GraficoLinha";
import { Numero } from "@/components/Prova";
import { SEMANAS, ZONAS, base, type Zona } from "@/lib/dados";
import { formatar } from "@/lib/fatos";
import { indicePreco } from "@/lib/motor";
import { fatoPreco } from "@/lib/precos";

/** Faixas do índice. O meio é neutro de propósito: perto de 100 não há o que dizer. */
function faixa(indice: number): { classe: string; leitura: string } {
  if (!indice) return { classe: "sem", leitura: "sem venda" };
  if (indice >= 108) return { classe: "caro-2", leitura: "bem mais caro" };
  if (indice >= 103) return { classe: "caro-1", leitura: "mais caro" };
  if (indice > 97) return { classe: "par", leitura: "em linha" };
  if (indice > 92) return { classe: "barato-1", leitura: "mais barato" };
  return { classe: "barato-2", leitura: "bem mais barato" };
}

export default function PaginaPrecos() {
  const b = base();
  const [sel, setSel] = useState<{ sku: string; zona: Zona }>({ sku: "COL2L", zona: "Sul" });
  const [explorado, setExplorado] = useState<number | null>(null);

  const grade = useMemo(() => b.skus.map((s) => ({ sku: s, celulas: ZONAS.map((z) => ({ zona: z, ...indicePreco(s.id, z, SEMANAS) })) })), [b.skus]);
  const serie = useMemo(
    () => Array.from({ length: SEMANAS }, (_, i) => ({ rotulo: `S${i + 1}`, valor: indicePreco(sel.sku, sel.zona, i + 1).indice || 100 })),
    [sel],
  );
  const semana = (explorado ?? SEMANAS - 1) + 1;
  const fato = useMemo(() => fatoPreco(`I-${sel.sku}-${sel.zona}-${semana}`, sel.sku, sel.zona, semana), [sel, semana]);
  const nome = b.skus.find((s) => s.id === sel.sku)!.nome;

  return (
    <div className="pagina">
      <header className="cabecalho">
        <h1>Preços contra o concorrente</h1>
        <p className="apoio">
          Índice 100 significa preço igual ao do concorrente. Acima de 100, estamos mais caros. Valores da semana {SEMANAS}; escolha uma célula para ver a evolução.
        </p>
      </header>

      <ul className="legenda-indice" aria-label="Como ler as cores">
        {[
          ["barato-2", "Bem mais barato, até 92"],
          ["barato-1", "Mais barato, 92 a 97"],
          ["par", "Em linha, 97 a 103"],
          ["caro-1", "Mais caro, 103 a 108"],
          ["caro-2", "Bem mais caro, 108 ou mais"],
        ].map(([c, t]) => (
          <li key={c}>
            <i className={`indice-${c}`} aria-hidden="true" />
            {t}
          </li>
        ))}
      </ul>

      <div className="rolagem">
        <table className="tabela tabela-indice">
          <caption className="sr">Índice de preço por SKU e zona na semana {SEMANAS}</caption>
          <thead>
            <tr>
              <th scope="col">SKU</th>
              {ZONAS.map((z) => (
                <th key={z} scope="col" className="num">
                  {z}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grade.map(({ sku, celulas }) => (
              <tr key={sku.id}>
                <th scope="row">
                  {sku.nome}
                  <small>{sku.categoria}</small>
                </th>
                {celulas.map((c) => {
                  const f = faixa(c.indice);
                  const ativa = sel.sku === sku.id && sel.zona === c.zona;
                  return (
                    <td key={c.zona} className="num">
                      <button
                        className={`celula indice-${f.classe}`}
                        aria-pressed={ativa}
                        aria-label={`${sku.nome}, zona ${c.zona}: ${c.indice ? formatar(c.indice, "idx") : "sem venda"}, ${f.leitura}`}
                        onClick={() => (setSel({ sku: sku.id, zona: c.zona }), setExplorado(null))}
                        disabled={!c.indice}
                      >
                        {c.indice ? formatar(c.indice, "idx") : "–"}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section className="bloco" aria-labelledby="evolucao-titulo">
        <div className="destaque">
          <div>
            <h2 id="evolucao-titulo">
              {nome}, zona {sel.zona}
            </h2>
            <p className="destaque-valor" aria-live="polite">
              <Numero fato={fato}>{formatar(fato.valor, "idx")}</Numero>
            </p>
            <p className="figura-apoio">
              Semana {semana}: {faixa(fato.valor).leitura}{fato.valor > 97 && fato.valor < 103 ? " com" : " que"} o concorrente. Nosso preço {formatar(fato.insumos[0].valor, "BRL", { preciso: true })}, concorrente{" "}
              {formatar(fato.insumos[1].valor, "BRL", { preciso: true })}.
            </p>
            <p>
              <Confianca nivel={fato.confianca.nivel} />
            </p>
          </div>
        </div>
        <GraficoLinha
          titulo={`Índice de preço de ${nome} na zona ${sel.zona} por semana`}
          pontos={serie}
          formatar={(v) => formatar(v, "idx")}
          aoExplorar={setExplorado}
          referencia={{ valor: 100, rotulo: "Preço igual: 100" }}
        />
      </section>
    </div>
  );
}
