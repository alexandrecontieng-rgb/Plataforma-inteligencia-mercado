import type { Metadata } from "next";
import { SEMANAS, base } from "@/lib/dados";

export const metadata: Metadata = { title: "Como funciona" };

const FLUXO = [
  ["Base", "Pedidos por PDV, produto e semana. Gerada por código com semente fixa."],
  ["Motor", "Funções puras somam a base e calculam cada indicador. Sem IA."],
  ["Fatos", "Cada número sai com fórmula, insumos, recorte e confiança."],
  ["Redação", "A IA recebe os fatos e escreve. No lugar dos números, usa marcadores."],
  ["Verificador", "O código troca marcadores por valores e barra número sem fonte."],
  ["Tela", "Todo número é um botão que abre a conta que o gerou."],
];

export default function PaginaMetodo() {
  const b = base();
  return (
    <div className="pagina pagina-estreita prosa">
      <header className="cabecalho">
        <h1>Como este portal funciona</h1>
        <p className="apoio">
          Praça é uma demonstração de portal de analytics e IA para o time comercial de uma distribuidora de bebidas. A ideia central: a conta é feita por código que
          qualquer pessoa pode auditar, e a IA só interpreta.
        </p>
      </header>

      <h2>Os dados são inventados</h2>
      <p>
        A distribuidora, a cidade, os {b.bairros.length} bairros, os {b.pdvs.length} pontos de venda, as marcas e os {b.skus.length} produtos não existem. A base tem{" "}
        {b.linhas.length.toLocaleString("pt-BR")} linhas de pedido em {SEMANAS} semanas e é gerada por um programa com semente fixa, então é idêntica em qualquer máquina.
        A data de referência também é fixa: a última semana termina em 20/12/2026.
      </p>
      <p>
        Cinco situações foram plantadas de propósito para o portal ter o que encontrar: falta de estoque de um produto em uma zona, um desconto que virou regra e corrói
        margem, um concorrente que baixou preço, PDVs de temporada abrindo no litoral e uma campanha encerrada.
      </p>

      <h2>O caminho de um número</h2>
      <ol className="fluxo">
        {FLUXO.map(([nome, desc]) => (
          <li key={nome}>
            <strong>{nome}</strong>
            <span>{desc}</span>
          </li>
        ))}
      </ol>

      <h2>O que a IA faz e o que ela não faz</h2>
      <p>
        No briefing, regras fixas decidem quais sinais existem e quais fatos sustentam cada um. O modelo recebe essa lista e escreve o texto usando marcadores como{" "}
        <code>{"{{F3}}"}</code> no lugar de cada número. O sistema troca o marcador pelo valor calculado. Se sobrar no texto qualquer algarismo que não esteja nas fontes
        daquele sinal, o texto do modelo é descartado e entra o texto de regras, com um aviso na tela.
      </p>
      <p>
        No agente, o modelo não enxerga a base. Ele só pode chamar seis consultas, que rodam no mesmo motor e devolvem fatos numerados. Depois da resposta, o sistema
        compara cada número escrito com os números das fontes e mostra quantos bateram.
      </p>
      <p>
        Sem chave de modelo configurada, o portal continua funcionando: o briefing usa o texto de regras e o agente oferece perguntas prontas. A tela sempre diz qual dos
        dois modos está valendo.
      </p>

      <h2>Como a confiança é calculada</h2>
      <p>É uma regra, não uma opinião do modelo. São duas perguntas separadas. A primeira diz se o valor é firme; a segunda, se a variação é notícia. Um sinal do briefing, que afirma uma mudança, leva a pior das duas.</p>
      <table className="tabela">
        <thead>
          <tr>
            <th scope="col">Pergunta</th>
            <th scope="col">Alta</th>
            <th scope="col">Média</th>
            <th scope="col">Baixa</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Quantos PDVs compraram no recorte?</th>
            <td>20 ou mais</td>
            <td>6 a 19</td>
            <td>menos de 6</td>
          </tr>
          <tr>
            <th scope="row">A variação se destaca do vaivém das 12 semanas anteriores?</th>
            <td>2 desvios ou mais</td>
            <td>1 a 2 desvios</td>
            <td>menos de 1 desvio</td>
          </tr>
        </tbody>
      </table>
      <p>No simulador de promoção entram também a estabilidade do volume de base e se os três cenários de elasticidade concordam no sinal do resultado.</p>

      <h2>Limites desta demo</h2>
      <ul>
        <li>A elasticidade de cada produto é um parâmetro da base fictícia. Em uma operação real ela seria estimada do histórico e teria incerteza própria.</li>
        <li>Antecipação de compra e canibalização são premissas ajustáveis no simulador, não medições.</li>
        <li>O verificador confere se um número existe nas fontes. Ele não confere se a frase em volta do número interpreta o fato corretamente.</li>
        <li>Não há login nem perfis de acesso. O limite de uso do agente é por endereço e existe só para proteger o custo da demo.</li>
      </ul>

      <h2>Feito com</h2>
      <p>
        Next.js, React e TypeScript, CSS escrito à mão e gráficos em SVG sem biblioteca. Testes do motor com Vitest. A redação e o agente usam a API da Anthropic. O
        projeto foi construído com Claude Code.
      </p>
    </div>
  );
}
