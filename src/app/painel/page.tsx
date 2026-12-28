"use client";

import { useEffect, useMemo, useState } from "react";
import { Barras } from "@/components/Barras";
import { Delta } from "@/components/Delta";
import { GraficoLinha, Mini } from "@/components/GraficoLinha";
import { Numero } from "@/components/Prova";
import { Segmentado } from "@/components/Segmentado";
import { CANAIS, CATEGORIAS, SEMANAS, ZONAS, rotuloSemana, type Canal, type Categoria, type Zona } from "@/lib/dados";
import { fatoMetrica, formatar, formatarVariacao } from "@/lib/fatos";
import { LISTA_METRICAS, METRICAS, porDimensao, serieSemanal, type Dimensao, type Filtro, type MetricaId } from "@/lib/motor";

const PADRAO: MetricaId[] = ["receita", "margemPct", "volume", "rupturaPct"];
const CHAVE = "praca.indicadores";
type Quebra = Extract<Dimensao, "zona" | "categoria" | "canal" | "sku">;

export default function PaginaPainel() {
  const [fixados, setFixados] = useState<MetricaId[]>(PADRAO);
  const [aberto, setAberto] = useState<MetricaId>("receita");
  const [filtro, setFiltro] = useState<Filtro>({});
  const [quebra, setQuebra] = useState<Quebra>("zona");
  const [explorado, setExplorado] = useState<number | null>(null);
  const [editando, setEditando] = useState(false);

  // A escolha de indicadores fica guardada no navegador de quem usa.
  useEffect(() => {
    try {
      // O que vem do navegador não é confiável: só valem ids conhecidos, sem repetição.
      const bruto: unknown = JSON.parse(localStorage.getItem(CHAVE) ?? "null");
      const salvo = Array.isArray(bruto) ? [...new Set(bruto)].filter((id): id is MetricaId => typeof id === "string" && Object.hasOwn(METRICAS, id)) : [];
      if (salvo.length) {
        setFixados(salvo);
        setAberto((a) => (salvo.includes(a) ? a : salvo[0]));
      }
    } catch {
      // Sem armazenamento local, segue com o padrão.
    }
  }, []);

  const alternar = (id: MetricaId) => {
    const novo = fixados.includes(id) ? fixados.filter((x) => x !== id) : [...fixados, id];
    if (!novo.length) return;
    setFixados(novo);
    if (!novo.includes(aberto)) setAberto(novo[0]);
    try {
      localStorage.setItem(CHAVE, JSON.stringify(novo));
    } catch {
      // Idem.
    }
  };

  const serie = useMemo(() => serieSemanal(filtro), [filtro]);
  const m = METRICAS[aberto];
  const semana = (explorado ?? SEMANAS - 1) + 1;
  const fato = useMemo(() => fatoMetrica(`K-${aberto}-${semana}`, aberto, filtro, semana), [aberto, filtro, semana]);
  const pontos = useMemo(() => serie.map((s, i) => ({ rotulo: `S${i + 1}`, valor: m.calc(s) })), [serie, m]);

  const quebras = useMemo(
    () =>
      porDimensao(quebra, filtro, SEMANAS, SEMANAS)
        .map((g) => ({ chave: g.chave, rotulo: g.rotulo, valor: m.calc(g.soma), texto: formatar(m.calc(g.soma), m.unidade) }))
        .sort((a, c) => c.valor - a.valor)
        .slice(0, 8),
    [quebra, filtro, m],
  );

  const definir = <K extends keyof Filtro>(k: K, v: string) => setFiltro((f) => ({ ...f, [k]: v || undefined }));

  return (
    <div className="pagina">
      <header className="cabecalho">
        <h1>Indicadores</h1>
        <p className="apoio">Escolha o que acompanhar. A seleção fica salva neste navegador.</p>
      </header>

      <div className="filtros" role="group" aria-label="Filtros">
        <Seletor rotulo="Zona" valor={filtro.zona} opcoes={ZONAS} aoMudar={(v) => definir("zona", v as Zona)} />
        <Seletor rotulo="Categoria" valor={filtro.categoria} opcoes={CATEGORIAS} aoMudar={(v) => definir("categoria", v as Categoria)} />
        <Seletor rotulo="Canal" todos="Todos" valor={filtro.canal} opcoes={CANAIS} aoMudar={(v) => definir("canal", v as Canal)} />
        <button className="botao-quieto" onClick={() => setEditando((e) => !e)} aria-expanded={editando}>
          {editando ? "Concluir" : "Escolher indicadores"}
        </button>
      </div>

      {editando && (
        <fieldset className="escolha">
          <legend>Indicadores visíveis</legend>
          {LISTA_METRICAS.map((x) => (
            <label key={x.id} className="marcavel">
              <input type="checkbox" checked={fixados.includes(x.id)} onChange={() => alternar(x.id)} disabled={fixados.length === 1 && fixados[0] === x.id} />
              <span>{x.nome}</span>
            </label>
          ))}
        </fieldset>
      )}

      <div className="cartoes-kpi" role="group" aria-label="Indicador em detalhe">
        {fixados.map((id) => {
          const mm = METRICAS[id];
          const vals = serie.map((s) => mm.calc(s));
          const f = fatoMetrica(`K-${id}`, id, filtro);
          return (
            <button key={id} aria-pressed={aberto === id} className="kpi" onClick={() => (setAberto(id), setExplorado(null))}>
              <span className="figura-rotulo">{mm.nome}</span>
              <span className="kpi-valor">{formatar(f.valor, f.unidade)}</span>
              <span className="kpi-base">
                {f.variacao && <Delta valor={f.variacao.delta} texto={formatarVariacao(f)} altaEhBom={mm.altaEhBom} />}
                <Mini valores={vals.slice(-13)} />
              </span>
            </button>
          );
        })}
      </div>

      <section className="bloco" aria-labelledby="detalhe-titulo">
        <div className="destaque">
          <div>
            <h2 id="detalhe-titulo">{m.nome}</h2>
            <p className="destaque-valor" aria-live="polite">
              <Numero fato={fato}>{formatar(fato.valor, fato.unidade)}</Numero>
            </p>
            <p className="figura-apoio">
              {fato.variacao && <Delta valor={fato.variacao.delta} texto={formatarVariacao(fato)} altaEhBom={m.altaEhBom} />} Semana {semana}, {rotuloSemana(semana)}
            </p>
          </div>
          <p className="dica-scrub">Passe o cursor ou use as setas no gráfico para voltar no tempo.</p>
        </div>
        <GraficoLinha titulo={`${m.nome} por semana`} pontos={pontos} formatar={(v) => formatar(v, m.unidade)} aoExplorar={setExplorado} />
      </section>

      <section className="bloco" aria-labelledby="quebra-titulo">
        <div className="bloco-topo">
          <h2 id="quebra-titulo">{m.nome} na última semana</h2>
          <Segmentado<Quebra>
            rotulo="Quebrar por"
            valor={quebra}
            aoMudar={setQuebra}
            opcoes={[
              { valor: "zona", rotulo: "Zona" },
              { valor: "categoria", rotulo: "Categoria" },
              { valor: "canal", rotulo: "Canal" },
              { valor: "sku", rotulo: "SKU" },
            ]}
          />
        </div>
        {quebras.length ? (
          <Barras titulo={`${m.nome} por ${quebra}`} itens={quebras} />
        ) : (
          <p className="vazio">Nenhuma venda neste recorte. Remova um filtro para ver dados.</p>
        )}
      </section>
    </div>
  );
}

function Seletor({ rotulo, valor, opcoes, aoMudar, todos = "Todas" }: { rotulo: string; valor?: string; opcoes: readonly string[]; aoMudar: (v: string) => void; todos?: string }) {
  return (
    <label className="seletor">
      <span>{rotulo}</span>
      <select value={valor ?? ""} onChange={(e) => aoMudar(e.target.value)}>
        <option value="">{todos}</option>
        {opcoes.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}
