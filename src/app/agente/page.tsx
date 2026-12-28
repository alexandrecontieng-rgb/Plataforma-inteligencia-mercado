"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Numero, TextoComProva } from "@/components/Prova";
import { formatar, type Fato } from "@/lib/fatos";
import { PERGUNTAS } from "@/lib/perguntas";
import type { ChamadaFerramenta, MensagemAgente, RespostaAgente } from "@/lib/tipos-api";
import { verificarTexto } from "@/lib/verificador";

interface Turno {
  pergunta: string;
  estado: "pensando" | "pronto" | "erro";
  origem?: "ia" | "regras";
  modelo?: string;
  texto?: string;
  fontes?: Record<string, Fato>;
  chamadas?: ChamadaFerramenta[];
  conferencia?: { total: number; semFonte: string[] };
  erro?: string;
}

const NOME_FERRAMENTA: Record<string, string> = {
  consultar_indicador: "Consulta de indicador",
  ranking: "Ranking",
  comparar_preco: "Comparação de preço",
  simular_promocao: "Simulação de promoção",
};

export default function PaginaAgente() {
  const [disponivel, setDisponivel] = useState<boolean | null>(null);
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [rascunho, setRascunho] = useState("");
  const fim = useRef<HTMLDivElement>(null);
  const ocupado = turnos.some((t) => t.estado === "pensando");

  useEffect(() => {
    fetch("/api/agente")
      .then((r) => r.json() as Promise<{ disponivel: boolean }>)
      .then((d) => setDisponivel(d.disponivel))
      .catch(() => setDisponivel(false));
  }, []);

  useEffect(() => {
    fim.current?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [turnos]);

  const atualizarUltimo = (p: Partial<Turno>) => setTurnos((ts) => ts.map((t, i) => (i === ts.length - 1 ? { ...t, ...p } : t)));

  const responderPorRegra = (id: string) => {
    const p = PERGUNTAS.find((x) => x.id === id)!;
    const { texto, fatos } = p.responder();
    setTurnos((ts) => [...ts, { pergunta: p.pergunta, estado: "pronto", origem: "regras", texto, fontes: fatos }]);
  };

  const perguntar = async (pergunta: string) => {
    const historico: MensagemAgente[] = turnos
      .filter((t) => t.estado === "pronto" && t.origem === "ia" && t.texto)
      .slice(-3)
      .flatMap((t) => [
        { papel: "usuario" as const, texto: t.pergunta },
        { papel: "agente" as const, texto: t.texto! },
      ]);
    setTurnos((ts) => [...ts, { pergunta, estado: "pensando" }]);
    try {
      const resp = await fetch("/api/agente", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mensagens: [...historico, { papel: "usuario", texto: pergunta }] }),
      });
      const d = (await resp.json()) as RespostaAgente;
      if (!d.ok) return atualizarUltimo({ estado: "erro", erro: d.erro });
      atualizarUltimo({ estado: "pronto", origem: "ia", modelo: d.modelo, texto: d.texto, fontes: d.fontes, chamadas: d.chamadas, conferencia: d.conferencia });
    } catch {
      atualizarUltimo({ estado: "erro", erro: "Não foi possível falar com o servidor. Verifique a conexão e tente de novo." });
    }
  };

  const enviar = (ev: FormEvent) => {
    ev.preventDefault();
    const p = rascunho.trim();
    if (!p || ocupado || !disponivel) return;
    setRascunho("");
    void perguntar(p);
  };

  return (
    <div className="pagina pagina-estreita conversa">
      <header className="cabecalho">
        <h1>Pergunte sobre a operação</h1>
        <p className="apoio">
          {disponivel === false
            ? "Esta instalação está sem modelo de linguagem, então a pergunta livre está desligada. As perguntas prontas rodam as mesmas consultas e respondem por regra."
            : "O agente só responde com o que consulta na base. Cada número traz a fonte, e o sistema confere se ele bate."}
        </p>
      </header>

      <div className="prontas" role="group" aria-label="Perguntas prontas">
        {PERGUNTAS.map((p) => (
          <button key={p.id} className="pronta" disabled={ocupado} onClick={() => (disponivel ? void perguntar(p.pergunta) : responderPorRegra(p.id))}>
            {p.pergunta}
          </button>
        ))}
      </div>

      <div className="turnos" aria-live="polite">
        {turnos.map((t, i) => (
          <article key={i} className="turno">
            <p className="turno-pergunta">{t.pergunta}</p>
            {t.estado === "pensando" && (
              <p className="turno-pensando">
                <span className="pulso" aria-hidden="true" />
                Consultando a base
              </p>
            )}
            {t.estado === "erro" && <p className="aviso">{t.erro}</p>}
            {t.estado === "pronto" && t.texto && t.fontes && (
              <>
                <div className="turno-resposta">
                  {t.origem === "regras" ? (
                    <p>
                      <TextoComProva trechos={verificarTexto(t.texto, t.fontes).trechos} fatos={t.fontes} />
                    </p>
                  ) : (
                    t.texto.split(/\n{2,}/).map((par, j) => <p key={j}>{comCitacoes(par, t.fontes!)}</p>)
                  )}
                </div>
                <Rodape t={t} />
              </>
            )}
          </article>
        ))}
        <div ref={fim} />
      </div>

      <form className="compositor" onSubmit={enviar}>
        <label className="sr" htmlFor="pergunta">
          Sua pergunta
        </label>
        <input
          id="pergunta"
          value={rascunho}
          onChange={(e) => setRascunho(e.target.value)}
          maxLength={500}
          autoComplete="off"
          disabled={!disponivel}
          placeholder={disponivel === false ? "Pergunta livre indisponível sem modelo" : "Ex.: qual canal mais cresceu em energético?"}
        />
        <button className="botao" disabled={!disponivel || ocupado || !rascunho.trim()}>
          Perguntar
        </button>
      </form>
    </div>
  );
}

/** Troca os códigos [A1] do texto do agente por botões que abrem a prova. */
function comCitacoes(texto: string, fontes: Record<string, Fato>) {
  return texto.split(/(\[A\d+(?:,\s*A\d+)*\])/g).map((parte, i) => {
    if (!/^\[A\d/.test(parte)) return <span key={i}>{parte}</span>;
    const ids = parte.slice(1, -1).split(/,\s*/);
    return (
      <span key={i} className="citacoes">
        {ids.map((id) =>
          fontes[id] ? (
            <Numero key={id} fato={fontes[id]}>
              {id}
            </Numero>
          ) : (
            <span key={id} className="citacao-invalida" title="O agente citou uma fonte que não existe">
              {id}?
            </span>
          ),
        )}
      </span>
    );
  });
}

function Rodape({ t }: { t: Turno }) {
  const fontes = Object.values(t.fontes ?? {});
  const c = t.conferencia;
  return (
    <footer className="turno-rodape">
      {t.origem === "regras" ? (
        <p className="nota">Resposta montada por regras, sem modelo de linguagem.</p>
      ) : (
        c && (
          <p className={c.semFonte.length ? "aviso" : "nota"}>
            {c.semFonte.length
              ? `Atenção: ${c.semFonte.length} de ${c.total} números não foram encontrados nas fontes (${c.semFonte.join(", ")}). Confira antes de usar.`
              : `${c.total} de ${c.total} números conferidos com as fontes. Texto de ${t.modelo}.`}
          </p>
        )
      )}
      <details className="fontes">
        <summary>
          {fontes.length} {fontes.length === 1 ? "fonte consultada" : "fontes consultadas"}
        </summary>
        {t.chamadas?.map((ch, i) => (
          <p key={i} className="chamada">
            {NOME_FERRAMENTA[ch.ferramenta] ?? ch.ferramenta}: <code>{JSON.stringify(ch.entrada)}</code>
          </p>
        ))}
        <ul>
          {fontes.map((f) => (
            <li key={f.id}>
              <Numero fato={f}>{f.id}</Numero> {f.titulo}: {formatar(f.valor, f.unidade)}
            </li>
          ))}
        </ul>
      </details>
    </footer>
  );
}
