"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { formatar, formatarVariacao, type Fato } from "@/lib/fatos";
import { Confianca } from "./Confianca";

const Ctx = createContext<(f: Fato) => void>(() => {});

/** Abre a folha "De onde vem este número" para um fato. */
export const useProva = () => useContext(Ctx);

export function ProvaProvider({ children }: { children: ReactNode }) {
  const [fato, setFato] = useState<Fato | null>(null);
  const ref = useRef<HTMLDialogElement>(null);
  const abrir = useCallback((f: Fato) => setFato(f), []);

  useEffect(() => {
    const d = ref.current;
    if (fato && d && !d.open) d.showModal();
  }, [fato]);

  const fechar = () => ref.current?.close();

  return (
    <Ctx.Provider value={abrir}>
      {children}
      <dialog
        ref={ref}
        className="folha"
        aria-labelledby="folha-titulo"
        onClose={() => setFato(null)}
        onClick={(e) => e.target === ref.current && fechar()}
      >
        {fato && (
          <div className="folha-corpo">
            <div className="folha-topo">
              <p className="folha-sobre">De onde vem este número</p>
              <button className="icone-botao" onClick={fechar} aria-label="Fechar">
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </button>
            </div>
            <h2 id="folha-titulo">{fato.titulo}</h2>
            <p className="folha-valor">
              {formatar(fato.valor, fato.unidade, { preciso: fato.unidade === "BRL" && Math.abs(fato.valor) < 1000 })}
              {fato.variacao && <span className="folha-var">{formatarVariacao(fato)} contra {formatar(fato.variacao.anterior, fato.unidade)}</span>}
            </p>

            <dl className="folha-lista">
              <div>
                <dt>Fórmula</dt>
                <dd>{fato.formula}</dd>
              </div>
              <div>
                <dt>Insumos</dt>
                <dd>
                  <table className="tabela-insumos">
                    <tbody>
                      {fato.insumos.map((i) => (
                        <tr key={i.rotulo}>
                          <th scope="row">{i.rotulo}</th>
                          <td>{formatar(i.valor, i.unidade, { preciso: i.unidade === "BRL" && Math.abs(i.valor) < 1000 })}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </dd>
              </div>
              <div>
                <dt>Recorte</dt>
                <dd>{fato.recorte}</dd>
              </div>
              <div>
                <dt>Período</dt>
                <dd>{fato.periodo}</dd>
              </div>
              <div>
                <dt>Base lida</dt>
                <dd>
                  {fato.linhasLidas.toLocaleString("pt-BR")} linhas de pedido, {fato.pdvs} PDVs
                </dd>
              </div>
              {fato.variacao?.destaque && (
                <div>
                  <dt>A variação é fora do padrão?</dt>
                  <dd>
                    <Confianca nivel={fato.variacao.destaque.nivel} rotulo="Destaque" />
                    <span className="folha-motivo">{fato.variacao.destaque.motivo}</span>
                  </dd>
                </div>
              )}
              <div>
                <dt>Confiança no valor</dt>
                <dd>
                  <Confianca nivel={fato.confianca.nivel} />
                  <span className="folha-motivo">{fato.confianca.motivo}</span>
                </dd>
              </div>
            </dl>
            {fato.sql && <ConsultaSql sql={fato.sql} />}
            <p className="folha-rodape">Código do fato: {fato.id}. Calculado pelo motor, sem IA.</p>
          </div>
        )}
      </dialog>
    </Ctx.Provider>
  );
}

/** A mesma conta em SQL, para quem quer conferir na própria base. */
function ConsultaSql({ sql }: { sql: string }) {
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(sql);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      // Sem permissão de área de transferência: o texto continua selecionável na tela.
    }
  };
  return (
    <details className="folha-sql">
      <summary>Ver a mesma conta em SQL</summary>
      <pre tabIndex={0}>
        <code>{sql}</code>
      </pre>
      <div className="folha-sql-rodape">
        <button type="button" className="botao-quieto" onClick={copiar}>
          {copiado ? "Consulta copiada" : "Copiar consulta"}
        </button>
        <span role="status" className="sr">
          {copiado ? "Consulta copiada" : ""}
        </span>
        <span>Os testes rodam esta consulta em SQLite e conferem com o motor.</span>
      </div>
    </details>
  );
}

/** Número clicável que abre sua prova. */
export function Numero({ fato, children }: { fato: Fato; children: ReactNode }) {
  const abrir = useProva();
  return (
    <button className="numero" onClick={() => abrir(fato)} title="Ver de onde vem este número">
      {children}
    </button>
  );
}

/** Renderiza trechos já verificados, com os números como botões de prova. */
export function TextoComProva({
  trechos,
  fatos,
}: {
  trechos: { tipo: "texto" | "fato"; texto: string; fato?: string }[];
  fatos: Record<string, Fato>;
}) {
  const nodes = useMemo(
    () =>
      trechos.map((t, i) =>
        t.tipo === "fato" && t.fato && fatos[t.fato] ? (
          <Numero key={i} fato={fatos[t.fato]}>
            {t.texto}
          </Numero>
        ) : (
          <span key={i}>{t.texto}</span>
        ),
      ),
    [trechos, fatos],
  );
  return <>{nodes}</>;
}
