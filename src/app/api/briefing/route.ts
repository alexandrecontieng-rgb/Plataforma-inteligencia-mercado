import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { MODELO, claude, limiteDoModelo, reserva, temChave } from "@/lib/ia";
import { ipDe, json, mesmaOrigem } from "@/lib/protecao";
import { resumir } from "@/lib/ferramentas";
import { montarBriefing } from "@/lib/sinais";
import type { RespostaBriefing, SinalRedigido } from "@/lib/tipos-api";
import { semNumeros, verificarTexto } from "@/lib/verificador";

const Saida = z.object({
  manchete: z.string().describe("Uma frase, sem números, com o que mais importa hoje."),
  sinais: z.array(
    z.object({
      id: z.string(),
      texto: z.string().describe("Dois a três períodos. Números só por marcador."),
      acao: z.string().describe("Uma ação concreta para hoje, sem números."),
    }),
  ),
});

const SISTEMA = `Você redige o briefing diário de um gerente comercial de uma distribuidora de bebidas no Brasil.
Ele lê isto às 7h, antes de falar com os vendedores, e quer saber o que mudou, por quê e o que fazer.

Você recebe sinais já detectados por regras, cada um com fatos calculados pelo sistema. Sua parte é a redação:
ordenar as ideias, ligar causa e efeito e dizer com clareza o que os fatos sustentam.

Como citar números. Você nunca escreve um algarismo. No lugar de cada número use um marcador, que o sistema troca pelo valor:
{{F3}} é o valor do fato F3, {{F3.var}} é a variação dele e {{F3.ant}} é o valor do período anterior.
Isso existe porque cada número na tela abre a sua prova de cálculo; um número digitado não teria prova e seria descartado.
Use apenas os fatos listados no próprio sinal. Nomes de produto como "Alvorada Pilsen 600 ml" podem ser escritos por extenso, como aparecem.

Como tratar a incerteza. Cada fato traz a confiança no valor (tamanho da amostra) e, quando há variação, se ela foge do padrão das semanas anteriores. Com confiança baixa no valor, ou variação dentro do vaivém normal, diga que é um indício e não uma conclusão.
Não afirme causa que os fatos não mostram: se os fatos mostram que duas coisas aconteceram juntas, diga isso.

Estilo: português do Brasil, direto, frases completas, sem jargão de consultoria, sem listas, sem negrito. Devolva um item para cada sinal recebido, com o mesmo id.`;

// A base é fixa, então o briefing também é: uma chamada ao modelo por processo basta.
let memo: Promise<RespostaBriefing> | null = null;

async function gerar(): Promise<RespostaBriefing> {
  const b = montarBriefing();
  const entrada = {
    semana: `Semana ${b.semana} (${b.periodo})`,
    panorama: b.panorama.map((id) => descrever(id)),
    sinais: b.sinais.map((s) => ({ id: s.id, tipo: s.tipo, tom: s.tom, titulo: s.titulo, fatos: s.fatos.map(descrever) })),
  };
  function descrever(id: string) {
    const { fonte, ...resto } = resumir(b.fatos[id]);
    return { id: fonte, ...resto };
  }

  const r = await claude().beta.messages.parse({
    model: MODELO,
    max_tokens: 8000,
    ...reserva(),
    system: SISTEMA,
    output_config: { effort: "low", format: zodOutputFormat(Saida) },
    messages: [{ role: "user", content: JSON.stringify(entrada, null, 1) }],
  });
  // Recusa, corte por tamanho ou saída fora do esquema: trata como falha, para tentar de novo depois da espera.
  if (r.stop_reason !== "end_turn" || !r.parsed_output) throw new Error(`saída inutilizável (${r.stop_reason})`);

  const porId = new Map(r.parsed_output.sinais.map((s) => [s.id, s]));
  const sinais: SinalRedigido[] = b.sinais.map((s) => {
    const regra: SinalRedigido = { id: s.id, texto: s.textoRegra, acao: s.acaoRegra, origem: "regras" };
    const ia = porId.get(s.id);
    if (!ia) return { ...regra, motivoTroca: "O modelo não redigiu este sinal." };
    const v = verificarTexto(ia.texto, b.fatos, s.fatos);
    const va = verificarTexto(ia.acao, b.fatos, s.fatos);
    if (!v.aprovado || !va.aprovado || v.citados.length === 0) {
      const sobras = [...v.naoVerificados, ...va.naoVerificados, ...v.marcadoresInvalidos, ...va.marcadoresInvalidos];
      return {
        ...regra,
        motivoTroca: sobras.length
          ? `O texto do modelo trazia número ou fonte sem prova (${sobras.join(", ")}).`
          : "O texto do modelo não citava nenhum fato.",
      };
    }
    return { id: s.id, texto: ia.texto, acao: ia.acao, origem: "ia" };
  });

  // A manchete não tem prova de cálculo, então não pode trazer número nem marcador.
  const manchete = semNumeros(r.parsed_output.manchete) ? r.parsed_output.manchete.trim().slice(0, 140) : "";
  return { modo: "ia", modelo: r.model, manchete, sinais };
}

const semIa = (motivo: string, status = 200) => json({ modo: "regras", motivo } satisfies RespostaBriefing, status);

/** Depois de uma falha, espera antes de tentar o modelo de novo: sem isso cada visita repetiria a chamada que falhou. */
const ESPERA_APOS_FALHA_MS = 60_000;
let falhouEm = 0;

export async function POST(req: Request): Promise<Response> {
  if (!mesmaOrigem(req)) return semIa("Pedido recusado: origem não permitida.", 403);
  if (!temChave()) return semIa("Esta instalação está sem chave de modelo.");

  if (!memo) {
    if (Date.now() - falhouEm < ESPERA_APOS_FALHA_MS) return semIa("O modelo não respondeu há pouco. Nova tentativa em um minuto.");
    if (!limiteDoModelo.tentar(ipDe(req)).ok) return semIa("Limite de uso da demo atingido.");
    memo = gerar().catch((e: unknown) => {
      memo = null; // Não guardar falha: uma visita depois da espera tenta de novo.
      falhouEm = Date.now();
      console.error("briefing:", e instanceof Error ? `${e.name}: ${e.message}` : e);
      return { modo: "regras", motivo: "O modelo não respondeu a tempo." } satisfies RespostaBriefing;
    });
  }
  return json(await memo);
}
