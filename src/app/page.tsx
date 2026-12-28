"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Carteira } from "@/components/Carteira";
import { Confianca } from "@/components/Confianca";
import { Delta } from "@/components/Delta";
import { MetaDoMes } from "@/components/MetaDoMes";
import { Numero, TextoComProva } from "@/components/Prova";
import { Segmentado } from "@/components/Segmentado";
import { formatar, formatarVariacao } from "@/lib/fatos";
import { METRICAS, type MetricaId } from "@/lib/motor";
import { montarBriefing, type Sinal } from "@/lib/sinais";
import type { RespostaBriefing } from "@/lib/tipos-api";
import { verificarTexto } from "@/lib/verificador";

const PANORAMA: MetricaId[] = ["receita", "volume", "margemPct", "rupturaPct"];

/** Para onde cada tipo de sinal leva quando o gerente quer agir. */
const DESTINO: Record<Sinal["tipo"], { href: string; rotulo: string }> = {
  queda: { href: "/mapa", rotulo: "Abrir no mapa" },
  margem: { href: "/promocao", rotulo: "Simular outro desconto" },
  preço: { href: "/precos", rotulo: "Ver preços" },
  cobertura: { href: "/mapa", rotulo: "Abrir no mapa" },
  promoção: { href: "/promocao", rotulo: "Simular de novo" },
};

type Redacao = "ia" | "regras";

export default function PaginaBriefing() {
  const b = useMemo(() => montarBriefing(), []);
  const [ia, setIa] = useState<RespostaBriefing | "carregando">("carregando");
  const [redacao, setRedacao] = useState<Redacao>("ia");

  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/briefing", { method: "POST", signal: ctrl.signal })
      .then((r) => r.json() as Promise<RespostaBriefing>)
      .then(setIa)
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === "AbortError") return;
        setIa({ modo: "regras", motivo: "Não foi possível falar com o servidor." });
      });
    return () => ctrl.abort();
  }, []);

  const iaPronta = ia !== "carregando" && ia.modo === "ia" ? ia : null;
  const semIa = ia !== "carregando" && ia.modo === "regras" ? ia : null;
  const usandoIa = redacao === "ia" && !semIa;
  const esperando = usandoIa && ia === "carregando";

  return (
    <div className="pagina">
      <header className="cabecalho">
        <p className="sobre">Segunda-feira, 21 de dezembro de 2026</p>
        <h1>{(usandoIa && iaPronta?.manchete) || "O que mudou na semana que fechou ontem"}</h1>
        <p className="apoio">
          Semana {b.semana}, de {b.periodo}. Todo número destacado abre a conta que o gerou.
        </p>
      </header>

      <section aria-label="Panorama da operação" className="panorama">
        {b.panorama.map((id, i) => {
          const f = b.fatos[id];
          const m = METRICAS[PANORAMA[i]];
          return (
            <div key={id} className="figura">
              <p className="figura-rotulo">{m.nome}</p>
              <p className="figura-valor">
                <Numero fato={f}>{formatar(f.valor, f.unidade)}</Numero>
              </p>
              {f.variacao && (
                <p className="figura-apoio">
                  <Delta valor={f.variacao.delta} texto={formatarVariacao(f)} altaEhBom={m.altaEhBom} /> na semana
                </p>
              )}
            </div>
          );
        })}
      </section>

      <MetaDoMes />

      <section aria-labelledby="sinais-titulo" className="bloco">
        <div className="bloco-topo">
          <h2 id="sinais-titulo">{b.sinais.length} pontos para hoje</h2>
          <Segmentado<Redacao>
            rotulo="Quem redige o texto"
            valor={usandoIa ? "ia" : "regras"}
            aoMudar={setRedacao}
            opcoes={[
              { valor: "ia", rotulo: "Redação da IA", desativado: Boolean(semIa), dica: semIa?.motivo },
              { valor: "regras", rotulo: "Redação por regras" },
            ]}
          />
        </div>
        <p className="nota" role="status">
          {esperando && "A IA está redigindo. Os números abaixo já são os definitivos."}
          {usandoIa && iaPronta && `Texto escrito por ${iaPronta.modelo}. Os números foram inseridos pelo sistema a partir dos fatos, e não pelo modelo.`}
          {!usandoIa && (semIa ? `${semIa.motivo} O texto abaixo foi montado por regras, sem modelo de linguagem.` : "Texto montado por regras, sem modelo de linguagem.")}
        </p>

        <ol className="sinais">
          {b.sinais.map((s) => {
            const red = usandoIa ? iaPronta?.sinais.find((x) => x.id === s.id) : undefined;
            const texto = red?.texto ?? s.textoRegra;
            const acao = red?.acao ?? s.acaoRegra;
            const v = verificarTexto(texto, b.fatos, s.fatos);
            const va = verificarTexto(acao, b.fatos, s.fatos);
            return (
              <li key={s.id} className="sinal">
                <div className="sinal-topo">
                  <span className={`etiqueta etiqueta-${s.tom === "positivo" ? "bom" : "atencao"}`}>
                    {s.tom === "positivo" ? "Boa notícia" : "Atenção"}
                  </span>
                  <Confianca nivel={s.confianca} />
                </div>
                <h3>{s.titulo}</h3>
                {esperando ? (
                  <div className="esqueleto" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </div>
                ) : (
                  <>
                    <p className="sinal-texto">
                      <TextoComProva trechos={v.trechos} fatos={b.fatos} />
                    </p>
                    <p className="sinal-acao">
                      <strong>O que fazer.</strong> <TextoComProva trechos={va.trechos} fatos={b.fatos} />
                    </p>
                    {usandoIa && red?.origem === "regras" && (
                      <p className="nota">Neste ponto o texto da IA foi descartado pelo verificador e trocado pelo de regras. {red.motivoTroca}</p>
                    )}
                  </>
                )}
                <Link href={DESTINO[s.tipo].href} className="link-acao">
                  {DESTINO[s.tipo].rotulo}
                </Link>
              </li>
            );
          })}
        </ol>
      </section>

      <Carteira />
    </div>
  );
}
