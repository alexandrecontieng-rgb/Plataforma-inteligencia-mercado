import { SEMANAS, base, rotuloSemana } from "@/lib/dados";

/** Situação da base: o que um usuário de portal de dados confere antes de confiar no número. */
export function Rodape() {
  const b = base();
  const n = (v: number) => v.toLocaleString("pt-BR");
  return (
    <footer className="rodape">
      <dl>
        <div>
          <dt>Base fictícia:</dt>
          <dd>
            {n(b.linhas.length)} linhas de pedido, {n(b.pdvs.length)} PDVs, {n(b.skus.length)} produtos
          </dd>
        </div>
        <div>
          <dt>Cobertura:</dt>
          <dd>
            semanas 1 a {SEMANAS}, até {rotuloSemana(SEMANAS).slice(-5)}/2026
          </dd>
        </div>
        <div>
          <dt>Última carga:</dt>
          <dd>segunda-feira, 21/12/2026, 05:40</dd>
        </div>
      </dl>
    </footer>
  );
}
