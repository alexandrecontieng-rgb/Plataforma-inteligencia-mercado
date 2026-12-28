"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { Barras } from "@/components/Barras";
import { Confianca } from "@/components/Confianca";
import { Numero } from "@/components/Prova";
import { Segmentado } from "@/components/Segmentado";
import { CANAIS, ZONAS, base, type Canal, type Zona } from "@/lib/dados";
import { formatar } from "@/lib/fatos";
import { PREMISSAS_PADRAO, curvaDesconto, simularPromo, verbaDeEmpate, type EntradaPromo, type ResultadoPromo } from "@/lib/promo";

const ETAPAS = ["Produto e praça", "Desconto", "Resultado", "Plano"] as const;

const INICIAL: EntradaPromo = { sku: "ALV600", zonas: ["Norte"], desconto: 0.08, semanas: 2, ...PREMISSAS_PADRAO };

export default function PaginaPromocao() {
  const b = base();
  const [etapa, setEtapa] = useState(0);
  const [e, setE] = useState<EntradaPromo>(INICIAL);
  const titulo = useRef<HTMLHeadingElement>(null);
  const r = useMemo(() => simularPromo(e), [e]);
  const sku = b.skus.find((s) => s.id === e.sku)!;
  const mudar = (p: Partial<EntradaPromo>) => setE((x) => ({ ...x, ...p }));

  const ir = (n: number) => {
    setEtapa(n);
    // Leva o foco para o título da etapa: quem usa teclado ou leitor de tela sabe que a tela mudou.
    requestAnimationFrame(() => titulo.current?.focus());
  };

  const podeAvancar = etapa === 0 ? e.zonas.length > 0 && r.linhaDeBase.volumeSemana > 0 : etapa === 1 ? r.viavel : true;

  return (
    <div className="pagina pagina-estreita">
      <div className="passos">
        <button className="icone-botao" onClick={() => ir(etapa - 1)} disabled={etapa === 0} aria-label="Voltar uma etapa">
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div className="progresso" role="progressbar" aria-valuemin={1} aria-valuemax={ETAPAS.length} aria-valuenow={etapa + 1} aria-valuetext={`Etapa ${etapa + 1} de ${ETAPAS.length}: ${ETAPAS[etapa]}`}>
          <span style={{ width: `${((etapa + 1) / ETAPAS.length) * 100}%` }} />
        </div>
        <span className="passos-conta">
          {etapa + 1} de {ETAPAS.length}
        </span>
      </div>

      {etapa === 0 && (
        <Etapa ref={titulo} titulo="Qual produto entra em promoção, e onde?" apoio="A linha de base usa as 8 últimas semanas desse recorte, sem contar vendas feitas em campanha.">
          <label className="campo">
            <span>Produto</span>
            <select value={e.sku} onChange={(ev) => mudar({ sku: ev.target.value })}>
              {b.skus.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome}
                </option>
              ))}
            </select>
          </label>
          <fieldset className="campo">
            <legend>Zonas</legend>
            <div className="pilulas">
              {ZONAS.map((z) => (
                <label key={z} className="pilula">
                  <input
                    type="checkbox"
                    checked={e.zonas.includes(z)}
                    onChange={() => mudar({ zonas: e.zonas.includes(z) ? e.zonas.filter((x) => x !== z) : ([...e.zonas, z] as Zona[]) })}
                  />
                  <span>{z}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <label className="campo">
            <span>Canal</span>
            <select value={e.canal ?? ""} onChange={(ev) => mudar({ canal: (ev.target.value || undefined) as Canal | undefined })}>
              <option value="">Todos os canais</option>
              {CANAIS.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          {e.zonas.length === 0 ? (
            <p className="aviso">Escolha ao menos uma zona.</p>
          ) : r.linhaDeBase.volumeSemana > 0 ? (
            <p className="resumo-base">
              Hoje esse recorte vende <Numero fato={r.fatos[0]}>{formatar(r.linhaDeBase.volumeSemana, "cx")}</Numero> por semana a{" "}
              {formatar(r.linhaDeBase.precoLiquido, "BRL", { preciso: true })} a caixa, em {r.linhaDeBase.pdvs} PDVs.
            </p>
          ) : (
            <p className="aviso">{r.motivoInviavel}</p>
          )}
        </Etapa>
      )}

      {etapa === 1 && (
        <Etapa ref={titulo} titulo="Quanto de desconto, e por quanto tempo?" apoio={`${sku.nome}. O desconto é adicional ao preço praticado hoje.`}>
          <p className="numero-grande" aria-hidden="true">
            {formatar(e.desconto, "pct")}
          </p>
          <Regua rotulo="Desconto para o PDV" valor={e.desconto * 100} min={1} max={25} passo={1} sufixo="%" aoMudar={(v) => mudar({ desconto: v / 100 })} />
          <p className="apoio centro">
            A caixa sai de {formatar(r.linhaDeBase.precoLiquido, "BRL", { preciso: true })} para {formatar(r.linhaDeBase.precoLiquido * (1 - e.desconto), "BRL", { preciso: true })} para o PDV.
          </p>

          <div className="campo">
            <span id="duracao">Duração</span>
            <Segmentado
              rotulo="Duração"
              valor={String(e.semanas)}
              aoMudar={(v) => mudar({ semanas: Number(v) })}
              opcoes={[1, 2, 3, 4, 6].map((n) => ({ valor: String(n), rotulo: n === 1 ? "1 semana" : `${n} semanas` }))}
            />
          </div>
          <Regua
            rotulo="Parte do desconto paga pela indústria"
            valor={e.verba * 100}
            min={0}
            max={100}
            passo={10}
            sufixo="%"
            mostrar
            aoMudar={(v) => mudar({ verba: v / 100 })}
          />
          <details className="premissas">
            <summary>Premissas do cálculo</summary>
            <p>
              Elasticidade-preço de {sku.elasticidade.toFixed(1).replace(".", ",").replace("-", "−")} para este produto: cada 1% de desconto traz cerca de {Math.abs(sku.elasticidade).toFixed(1).replace(".", ",")}% a mais de volume.
            </p>
            <Regua rotulo="Volume adicional que é só compra antecipada" valor={e.antecipacao * 100} min={0} max={50} passo={5} sufixo="%" mostrar aoMudar={(v) => mudar({ antecipacao: v / 100 })} />
            <Regua rotulo="Volume adicional que sai de outros produtos da categoria" valor={e.canibalizacao * 100} min={0} max={50} passo={5} sufixo="%" mostrar aoMudar={(v) => mudar({ canibalizacao: v / 100 })} />
          </details>
          {!r.viavel && <p className="aviso">{r.motivoInviavel}</p>}
        </Etapa>
      )}

      {etapa === 2 && <Resultado ref={titulo} r={r} e={e} aoMudar={mudar} />}

      {etapa === 3 && <Plano ref={titulo} r={r} e={e} nomeSku={sku.nome} />}

      <div className="rodape-etapa">
        {etapa < ETAPAS.length - 1 ? (
          <button className="botao" onClick={() => ir(etapa + 1)} disabled={!podeAvancar}>
            {etapa === 1 ? "Ver resultado" : etapa === 2 ? "Montar plano" : "Continuar"}
          </button>
        ) : (
          <button className="botao botao-secundario" onClick={() => (setE(INICIAL), ir(0))}>
            Simular outra promoção
          </button>
        )}
      </div>
    </div>
  );
}

function Etapa({ titulo, apoio, children, ref }: { titulo: string; apoio?: string; children: ReactNode; ref: React.Ref<HTMLHeadingElement> }) {
  return (
    <section className="etapa">
      <h1 ref={ref} tabIndex={-1}>
        {titulo}
      </h1>
      {apoio && <p className="apoio">{apoio}</p>}
      {children}
    </section>
  );
}

function Regua(p: { rotulo: string; valor: number; min: number; max: number; passo: number; sufixo: string; mostrar?: boolean; aoMudar: (v: number) => void }) {
  return (
    <label className="regua">
      <span>
        {p.rotulo}
        {p.mostrar && <output>{Math.round(p.valor)}{p.sufixo}</output>}
      </span>
      <input
        type="range"
        min={p.min}
        max={p.max}
        step={p.passo}
        value={Math.round(p.valor)}
        onChange={(ev) => p.aoMudar(Number(ev.target.value))}
        aria-valuetext={`${Math.round(p.valor)}${p.sufixo}`}
        style={{ "--preenchido": `${((p.valor - p.min) / (p.max - p.min)) * 100}%` } as React.CSSProperties}
      />
    </label>
  );
}

/** Resultado em margem para cada desconto possível, com o desconto atual e o de maior resultado marcados. */
function CurvaDesconto({ e, aoEscolher }: { e: EntradaPromo; aoEscolher: (p: Partial<EntradaPromo>) => void }) {
  const { pontos, melhor } = useMemo(() => curvaDesconto(e), [e]);
  const L = 640;
  const A = 190;
  const m = { cima: 26, baixo: 28, lado: 8 };
  const valores = pontos.map((p) => p.resultado);
  const max = Math.max(0, ...valores);
  const min = Math.min(0, ...valores);
  const x = (d: number) => m.lado + ((d * 100 - 1) / 29) * (L - 2 * m.lado);
  const y = (v: number) => m.cima + ((max - v) / (max - min || 1)) * (A - m.cima - m.baixo);
  const caminho = (ps: typeof pontos) => ps.map((p, i) => `${i ? "L" : "M"}${x(p.desconto).toFixed(1)} ${y(p.resultado).toFixed(1)}`).join(" ");
  const ultimoViavel = pontos.findLastIndex((p) => p.viavel);
  const atual = pontos.find((p) => Math.abs(p.desconto - e.desconto) < 0.001);
  const pct = (d: number) => `${Math.round(d * 100)}%`;
  const jaEhOMelhor = melhor && atual && melhor.desconto === atual.desconto;
  // Sem desconto que pague, a saída é negociar verba: quanto a indústria precisa bancar para empatar.
  const empate = useMemo(() => (melhor ? null : verbaDeEmpate(e)), [e, melhor]);
  // Arredonda para cima, no passo da régua de verba, para a simulação sair no positivo.
  const verbaSugerida = empate === null ? null : Math.min(1, Math.ceil(empate * 20 + 1e-9) / 20);

  return (
    <>
      <svg
        className="curva"
        viewBox={`0 0 ${L} ${A}`}
        role="img"
        aria-label={
          melhor
            ? `Resultado em margem para descontos de 1% a 30%. O maior resultado vem com ${pct(melhor.desconto)} de desconto; o desconto atual é ${pct(e.desconto)}.`
            : `Resultado em margem para descontos de 1% a 30%. Nenhum desconto dá resultado positivo neste recorte.`
        }
      >
        <line className="curva-eixo" x1={m.lado} x2={L - m.lado} y1={y(0)} y2={y(0)} />
        <text x={L - m.lado} y={y(0) - 6} textAnchor="end">Empate</text>
        <path className="curva-linha" d={caminho(pontos.slice(0, ultimoViavel + 1))} />
        {ultimoViavel < pontos.length - 1 && <path className="curva-linha curva-inviavel" d={caminho(pontos.slice(Math.max(0, ultimoViavel)))} />}
        {melhor && !jaEhOMelhor && (
          <g>
            <circle cx={x(melhor.desconto)} cy={y(melhor.resultado)} r="5" fill="var(--superficie)" stroke="var(--acento)" strokeWidth="2" />
            <text className="curva-rotulo" x={x(melhor.desconto)} y={y(melhor.resultado) - 12} textAnchor="middle">
              Melhor: {pct(melhor.desconto)}
            </text>
          </g>
        )}
        {atual && (
          <g>
            <circle cx={x(atual.desconto)} cy={y(atual.resultado)} r="6" fill="var(--acento)" stroke="var(--superficie)" strokeWidth="2" />
            <text className="curva-rotulo" x={x(atual.desconto)} y={y(atual.resultado) + (atual.resultado < 0 ? 22 : -12)} textAnchor="middle">
              {jaEhOMelhor ? `Atual e melhor: ${pct(atual.desconto)}` : `Atual: ${pct(atual.desconto)}`}
            </text>
          </g>
        )}
        {[1, 10, 20, 30].map((d) => (
          <text key={d} x={x(d / 100)} y={A - 6} textAnchor={d === 1 ? "start" : d === 30 ? "end" : "middle"}>
            {d}%
          </text>
        ))}
      </svg>
      <p className="curva-acao">
        {!melhor && verbaSugerida === null && "Neste recorte nenhum desconto dá resultado positivo, nem com a indústria bancando todo o desconto."}
        {!melhor && verbaSugerida !== null && (
          <>
            Com {pct(e.verba)} de verba nenhum desconto paga. Para {pct(e.desconto)} de desconto empatar, a indústria precisa bancar ao menos {pct(verbaSugerida)}.
            <button type="button" className="botao botao-secundario" onClick={() => aoEscolher({ verba: verbaSugerida })}>
              Simular com {pct(verbaSugerida)} de verba
            </button>
          </>
        )}
        {melhor && jaEhOMelhor && "Este é o desconto de maior resultado para este recorte."}
        {melhor && !jaEhOMelhor && (
          <>
            O resultado é maior com {pct(melhor.desconto)} de desconto.
            <button type="button" className="botao botao-secundario" onClick={() => aoEscolher({ desconto: melhor.desconto })}>
              Simular com {pct(melhor.desconto)}
            </button>
          </>
        )}
      </p>
      {ultimoViavel < pontos.length - 1 && <p className="nota">No trecho tracejado o preço efetivo fica abaixo do custo.</p>}
    </>
  );
}

function Resultado({ r, e, ref, aoMudar }: { r: ResultadoPromo; e: EntradaPromo; ref: React.Ref<HTMLHeadingElement>; aoMudar: (p: Partial<EntradaPromo>) => void }) {
  const paga = r.resultado > 0;
  const [, ganho, empate, resultado] = r.fatos;
  const empata = Number.isFinite(r.ganhoNecessario);
  const teto = Math.max(r.ganhoVolume, empata ? r.ganhoNecessario : 0, 0.01);
  return (
    <Etapa ref={ref} titulo={paga ? "A promoção se paga" : "A promoção não se paga"} apoio={`Resultado em margem bruta nas ${e.semanas} ${e.semanas === 1 ? "semana" : "semanas"}, contra não fazer nada.`}>
      <p className={`numero-grande ${paga ? "tom-bom" : "tom-ruim"}`}>
        <Numero fato={resultado}>{formatar(r.resultado, "BRL", { sinal: true })}</Numero>
      </p>
      <p className="centro">
        <Confianca nivel={r.confianca.nivel} />
      </p>

      <h2>O volume que vem contra o volume que precisa vir</h2>
      <div className="comparacao" role="img" aria-label={`Ganho de volume esperado ${formatar(r.ganhoVolume, "pct")}; ${empata ? `necessário para empatar ${formatar(r.ganhoNecessario, "pct")}` : "nenhum ganho de volume empata"}.`}>
        {[
          { rotulo: "Esperado", v: r.ganhoVolume, fato: ganho, classe: "" },
          { rotulo: "Para empatar", v: r.ganhoNecessario, fato: empate, classe: "neutra" },
        ].map((c) => (
          <div key={c.rotulo} className="coluna">
            <span className="coluna-valor">
              {Number.isFinite(c.v) ? <Numero fato={c.fato}>{formatar(c.v, "pct", { sinal: true })}</Numero> : "Não empata"}
            </span>
            <span className="coluna-trilho">
              <span className={`coluna-fio ${c.classe}`} style={{ height: `${Number.isFinite(c.v) ? Math.max(2, (c.v / teto) * 100) : 100}%` }} />
            </span>
            <span className="coluna-rotulo">{c.rotulo}</span>
          </div>
        ))}
      </div>

      <h2>De onde vem o resultado</h2>
      <Barras
        titulo="Composição do resultado em margem"
        itens={r.cascata
          .filter((c) => c.tipo === "delta")
          .map((c) => ({ chave: c.rotulo, rotulo: c.rotulo, valor: c.valor, texto: formatar(c.valor, "BRL", { sinal: true }) }))}
      />
      <p className="nota">
        Margem sem promoção {formatar(r.margemSem, "BRL")}; com promoção {formatar(r.margemCom, "BRL")}.
      </p>

      <h2>Qual desconto paga mais?</h2>
      <CurvaDesconto e={e} aoEscolher={aoMudar} />

      <h2>E se a elasticidade for outra?</h2>
      <table className="tabela">
        <thead>
          <tr>
            <th scope="col">Cenário</th>
            <th scope="col" className="num">Ganho de volume</th>
            <th scope="col" className="num">Resultado</th>
          </tr>
        </thead>
        <tbody>
          {r.cenarios.map((c) => (
            <tr key={c.nome}>
              <th scope="row">{c.nome}</th>
              <td className="num">{formatar(c.ganhoVolume, "pct", { sinal: true })}</td>
              <td className="num">{formatar(c.resultado, "BRL", { sinal: true })}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="nota">{r.confianca.motivo}.</p>
    </Etapa>
  );
}

function Plano({ r, e, nomeSku, ref }: { r: ResultadoPromo; e: EntradaPromo; nomeSku: string; ref: React.Ref<HTMLHeadingElement> }) {
  const [copiado, setCopiado] = useState(false);
  const paga = r.resultado > 0;
  const linhas = [
    `Promoção: ${nomeSku}`,
    `Praça: ${e.zonas.join(", ")}${e.canal ? `, canal ${e.canal}` : ""}`,
    `Mecânica: ${formatar(e.desconto, "pct")} de desconto por ${e.semanas} ${e.semanas === 1 ? "semana" : "semanas"}, com ${formatar(e.verba, "pct")} do desconto pago pela indústria`,
    `Linha de base: ${formatar(r.linhaDeBase.volumeSemana, "cx")} por semana em ${r.linhaDeBase.pdvs} PDVs (${r.linhaDeBase.semanasUsadas})`,
    `Ganho de volume esperado: ${formatar(r.ganhoVolume, "pct", { sinal: true })} (necessário para empatar: ${Number.isFinite(r.ganhoNecessario) ? formatar(r.ganhoNecessario, "pct", { sinal: true }) : "nenhum ganho empata"})`,
    `Investimento do distribuidor: ${formatar(r.investimento, "BRL")}`,
    `Resultado em margem: ${formatar(r.resultado, "BRL", { sinal: true })}`,
    `Confiança: ${r.confianca.nivel} (${r.confianca.motivo})`,
    `Premissas: ${formatar(e.antecipacao, "pct")} de antecipação, ${formatar(e.canibalizacao, "pct")} de canibalização, elasticidade ${r.elasticidade}`,
  ];
  const texto = linhas.join("\n");

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setCopiado(false);
    }
  };
  const baixar = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ entrada: e, resultado: { ...r, fatos: undefined } }, null, 2)], { type: "application/json" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `plano-promocao-${e.sku}.json` });
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Etapa ref={ref} titulo="Plano para levar à reunião" apoio={paga ? "Recomendação: seguir com a promoção nestas condições." : "Recomendação: não seguir nestas condições. Volte e teste um desconto menor ou mais verba da indústria."}>
      <dl className="plano">
        {linhas.map((l) => {
          const [k, ...v] = l.split(": ");
          return (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v.join(": ")}</dd>
            </div>
          );
        })}
      </dl>
      <div className="acoes">
        <button className="botao botao-secundario" onClick={copiar}>
          {copiado ? "Resumo copiado" : "Copiar resumo"}
        </button>
        <button className="botao botao-secundario" onClick={baixar}>
          Baixar plano em JSON
        </button>
      </div>
      <p className="sr" role="status">
        {copiado ? "Resumo copiado" : ""}
      </p>
    </Etapa>
  );
}
