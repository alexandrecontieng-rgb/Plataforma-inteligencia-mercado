"use client";

import { useMemo } from "react";
import { formatar } from "@/lib/fatos";
import { MES, projecoes, type Projecao, type Situacao } from "@/lib/metas";
import { Confianca } from "./Confianca";
import { Numero } from "./Prova";

const ROTULO: Record<Situacao, { texto: string; classe: string; icone: string }> = {
  "no ritmo": { texto: "No ritmo", classe: "etiqueta-bom", icone: "M3 8.5l3 3 7-7" },
  "em risco": { texto: "Em risco", classe: "etiqueta-atencao", icone: "M8 3v6M8 12v.5" },
  abaixo: { texto: "Abaixo da meta", classe: "etiqueta-ruim", icone: "M8 3v9M4 8.5l4 4 4-4" },
};

function Selo({ situacao }: { situacao: Situacao }) {
  const r = ROTULO[situacao];
  return (
    <span className={`etiqueta etiqueta-icone ${r.classe}`}>
      <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true">
        <path d={r.icone} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {r.texto}
    </span>
  );
}

/** Barra de meta: faturado, projeção com faixa provável e a marca da meta, na mesma escala. */
function BarraMeta({ p, teto }: { p: Projecao; teto: number }) {
  const pct = (v: number) => `${Math.max(0, Math.min(100, (v / teto) * 100))}%`;
  return (
    <div
      className="meta-barra"
      role="img"
      aria-label={`Faturado ${formatar(p.realizado, "BRL")}; projeção ${formatar(p.projetado, "BRL")}, entre ${formatar(p.minimo, "BRL")} e ${formatar(p.maximo, "BRL")}; meta ${formatar(p.meta, "BRL")}.`}
    >
      <span className="meta-projecao" style={{ width: pct(p.projetado) }} />
      <span className="meta-feito" style={{ width: pct(p.realizado) }} />
      <span className="meta-faixa" style={{ left: pct(p.minimo), width: `calc(${pct(p.maximo)} - ${pct(p.minimo)})` }} />
      <span className="meta-alvo" style={{ left: pct(p.meta) }} />
    </div>
  );
}

export function MetaDoMes() {
  const { total, zonas } = useMemo(projecoes, []);
  // Uma escala só para a barra grande; cada zona usa a própria meta como referência.
  const teto = (p: Projecao) => Math.max(p.meta, p.maximo) * 1.04;
  const falta = total.meta - total.projetado;

  return (
    <section aria-labelledby="meta-titulo" className="bloco">
      <div className="bloco-topo">
        <h2 id="meta-titulo">Meta de {MES.nome}</h2>
        <Selo situacao={total.situacao} />
      </div>

      <div className="meta-resumo">
        <div>
          <p className="figura-rotulo">Fechamento projetado</p>
          <p className="figura-valor">
            <Numero fato={total.fato}>{formatar(total.projetado, "BRL")}</Numero>
          </p>
          <p className="figura-apoio">
            {formatar(total.projetado / total.meta, "pct")} da meta de {formatar(total.meta, "BRL")} <Confianca nivel={total.fato.confianca.nivel} />
          </p>
        </div>
        <p className="meta-leitura">
          Faltam {total.semanasRestantes} semanas. {falta > 0 ? `No ritmo atual o mês fecha ${formatar(falta, "BRL")} abaixo da meta.` : "No ritmo atual a meta é batida."} Para
          chegar lá é preciso faturar {formatar(total.necessarioPorSemana, "BRL")} por semana; a média do mês está em {formatar(total.ritmo, "BRL")}.
        </p>
      </div>

      <BarraMeta p={total} teto={teto(total)} />
      <ul className="meta-legenda" aria-hidden="true">
        <li><span className="amostra meta-feito" /> Faturado</li>
        <li><span className="amostra meta-projecao" /> Projeção</li>
        <li><span className="amostra amostra-faixa" /> Faixa provável</li>
        <li><span className="amostra amostra-alvo" /> Meta</li>
      </ul>

      <div className="rolagem">
        <table className="tabela tabela-meta">
          <caption className="sr">Projeção de fechamento por zona, da mais distante da meta para a mais próxima</caption>
          <thead>
            <tr>
              <th scope="col">Zona</th>
              <th scope="col" className="col-barra"><span className="sr">Barra de meta</span></th>
              <th scope="col" className="num">Projeção</th>
              <th scope="col" className="num">Da meta</th>
              <th scope="col">Situação</th>
            </tr>
          </thead>
          <tbody>
            {zonas.map((p) => (
              <tr key={p.zona}>
                <th scope="row">{p.zona}</th>
                <td className="col-barra"><BarraMeta p={p} teto={teto(p)} /></td>
                <td className="num"><Numero fato={p.fato}>{formatar(p.projetado, "BRL")}</Numero></td>
                <td className="num">{formatar(p.projetado / p.meta, "pct")}</td>
                <td><Selo situacao={p.situacao} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
