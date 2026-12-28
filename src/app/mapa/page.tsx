"use client";

import { useMemo, useState } from "react";
import { Barras } from "@/components/Barras";
import { Confianca } from "@/components/Confianca";
import { Delta } from "@/components/Delta";
import { Numero } from "@/components/Prova";
import { Segmentado } from "@/components/Segmentado";
import { SEMANAS, base } from "@/lib/dados";
import { fatoMetrica, formatar, formatarVariacao } from "@/lib/fatos";
import { METRICAS, porDimensao, type MetricaId } from "@/lib/motor";

type NoMapa = Extract<MetricaId, "receita" | "margemPct" | "rupturaPct" | "cobertura">;
const FAIXAS = 5;

export default function PaginaMapa() {
  const [metrica, setMetrica] = useState<NoMapa>("receita");
  const [bairro, setBairro] = useState("L1");
  const b = base();
  const m = METRICAS[metrica];

  const valores = useMemo(() => {
    const mapa = new Map(porDimensao("bairro", {}, SEMANAS, SEMANAS).map((g) => [g.chave, m.calc(g.soma)]));
    const vs = [...mapa.values()];
    return { mapa, min: Math.min(...vs), max: Math.max(...vs) };
  }, [m]);

  const faixa = (v: number) => Math.min(FAIXAS - 1, Math.floor(((v - valores.min) / (valores.max - valores.min || 1)) * FAIXAS));

  const sel = b.bairros.find((x) => x.id === bairro)!;
  const fato = useMemo(() => fatoMetrica(`M-${bairro}-${metrica}`, metrica, { bairro }), [bairro, metrica]);
  const pdvs = useMemo(
    () =>
      porDimensao("pdv", { bairro }, SEMANAS, SEMANAS)
        .map((g) => {
          const p = b.pdvs.find((x) => x.id === g.chave)!;
          return { chave: g.chave, rotulo: g.rotulo, detalhe: p.canal, valor: g.soma.receita, texto: formatar(g.soma.receita, "BRL") };
        })
        .sort((a, c) => c.valor - a.valor),
    [bairro, b.pdvs],
  );

  return (
    <div className="pagina">
      <header className="cabecalho">
        <h1>Mapa da praça</h1>
        <p className="apoio">Cada bloco é um bairro. Quanto mais escuro, maior o valor na última semana. A cidade e os bairros são inventados.</p>
      </header>

      <Segmentado<NoMapa>
        rotulo="Indicador do mapa"
        valor={metrica}
        aoMudar={setMetrica}
        opcoes={[
          { valor: "receita", rotulo: "Receita" },
          { valor: "margemPct", rotulo: "Margem %" },
          { valor: "rupturaPct", rotulo: "Ruptura" },
          { valor: "cobertura", rotulo: "PDVs com compra" },
        ]}
      />

      <div className="mapa-grade">
        <div>
          <div className="mapa" role="group" aria-label={`Bairros por ${m.nome}`}>
            {b.bairros.map((x) => {
              const v = valores.mapa.get(x.id) ?? 0;
              return (
                <button
                  key={x.id}
                  className={`bloco-mapa faixa-${faixa(v)}`}
                  style={{ gridColumn: x.col + 1, gridRow: x.lin + 1 }}
                  aria-pressed={bairro === x.id}
                  onClick={() => setBairro(x.id)}
                >
                  <span className="bloco-zona">{x.zona}</span>
                  <span className="bloco-nome">{x.nome}</span>
                  <span className="bloco-valor">{formatar(v, m.unidade)}</span>
                </button>
              );
            })}
          </div>
          <div className="legenda-mapa" aria-hidden="true">
            <span>{formatar(valores.min, m.unidade)}</span>
            {Array.from({ length: FAIXAS }, (_, i) => (
              <i key={i} className={`faixa-${i}`} />
            ))}
            <span>{formatar(valores.max, m.unidade)}</span>
          </div>
        </div>

        <aside className="painel-lado" aria-live="polite">
          <p className="sobre">Zona {sel.zona}</p>
          <h2>{sel.nome}</h2>
          <p className="figura-rotulo">{m.nome} na semana {SEMANAS}</p>
          <p className="destaque-valor">
            <Numero fato={fato}>{formatar(fato.valor, fato.unidade)}</Numero>
          </p>
          <p className="figura-apoio">
            {fato.variacao && <Delta valor={fato.variacao.delta} texto={formatarVariacao(fato)} altaEhBom={m.altaEhBom} />} contra a semana anterior
          </p>
          <p>
            <Confianca nivel={fato.confianca.nivel} />
          </p>
          <h3>PDVs do bairro por receita</h3>
          {pdvs.length ? <Barras titulo={`Receita por PDV em ${sel.nome}`} itens={pdvs} /> : <p className="vazio">Nenhum PDV comprou neste bairro na última semana.</p>}
        </aside>
      </div>
    </div>
  );
}
