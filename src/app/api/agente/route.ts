import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { Fato } from "@/lib/fatos";
import { numerosAutorizados } from "@/lib/fatos";
import { DEFINICOES, catalogo, executar, resumir } from "@/lib/ferramentas";
import { MODELO, claude, limiteDoModelo, reserva, temChave } from "@/lib/ia";
import { ipDe, json, lerJson, mesmaOrigem } from "@/lib/protecao";
import type { ChamadaFerramenta, RespostaAgente } from "@/lib/tipos-api";
import { conferirNumeros } from "@/lib/verificador";

type Bloco = Anthropic.Beta.Messages.BetaContentBlock;
type Mensagem = Anthropic.Beta.Messages.BetaMessageParam;

const Entrada = z.object({
  mensagens: z
    .array(z.object({ papel: z.enum(["usuario", "agente"]), texto: z.string().min(1).max(2000) }))
    .min(1)
    .max(12),
});

const MAX_RODADAS = 6;
/** 12 mensagens de até 2.000 caracteres cabem com folga; o resto é recusado antes de ser lido. */
const MAX_CORPO = 64 * 1024;
/** Prazo da resposta inteira, somando todas as rodadas de consulta. */
const PRAZO_MS = 90_000;

const SISTEMA = `Você é o analista comercial de uma distribuidora de bebidas no Brasil e responde a perguntas do time de vendas.

Você não conhece nenhum número de cabeça. Tudo o que você sabe sobre a operação vem das ferramentas, que consultam a base e devolvem fatos com um código de fonte (A1, A2...). Consulte antes de responder, e consulte de novo se a primeira resposta levantar um porquê.

Toda afirmação com número leva o código da fonte logo depois, entre colchetes, assim: a receita foi de R$ 107.781 [A1]. Copie os números exatamente como a ferramenta devolveu, sem arredondar nem recalcular: o sistema confere cada número da sua resposta contra as fontes e avisa o usuário quando um não bate. Se precisar de um número derivado, peça à ferramenta em vez de fazer a conta.

Cada fonte traz um nível de confiança. Quando for baixa, diga que é um indício. Não afirme causa que as fontes não mostram.

Se a pergunta não puder ser respondida com as ferramentas, ou não for sobre a operação comercial, diga isso em uma frase e sugira o que você consegue responder.

Responda em português do Brasil, em até três parágrafos curtos, começando pela resposta. Sem títulos, sem listas, sem negrito.

Catálogo da base:
${catalogo()}`;

const falha = (erro: string, status: number, cabecalhos?: Record<string, string>) =>
  json({ ok: false, erro } satisfies RespostaAgente, status, cabecalhos);

/** Diz à tela se há modelo disponível, para ela escolher entre conversa livre e perguntas prontas. */
export function GET(): Response {
  return json({ disponivel: temChave(), modelo: MODELO });
}

export async function POST(req: Request): Promise<Response> {
  if (!mesmaOrigem(req)) return falha("Pedido recusado: origem não permitida.", 403);
  if (!temChave()) return falha("Esta instalação está sem chave de modelo. Use as perguntas prontas.", 503);

  const lido = await lerJson(req, MAX_CORPO);
  if (!lido.ok) return falha(lido.status === 413 ? "Pergunta longa demais." : "Pedido em formato inválido.", lido.status);
  const corpo = Entrada.safeParse(lido.dados);
  if (!corpo.success) return falha("Pergunta inválida ou longa demais.", 400);

  // O limite só conta pedidos que de fato vão ao modelo.
  const permissao = limiteDoModelo.tentar(ipDe(req));
  if (!permissao.ok) {
    return falha("Limite de perguntas da demo atingido. Tente de novo em alguns minutos.", 429, {
      "retry-after": String(permissao.esperarSeg),
    });
  }

  const mensagens: Mensagem[] = corpo.data.mensagens.map((m) => ({
    role: m.papel === "usuario" ? "user" : "assistant",
    content: m.texto,
  }));
  if (mensagens.at(-1)!.role !== "user") return falha("A última mensagem precisa ser uma pergunta.", 400);

  const fontes: Record<string, Fato> = {};
  const chamadas: ChamadaFerramenta[] = [];
  let n = 0;
  const novoId = () => `A${++n}`;
  // Para de gastar se o visitante fechar a página ou se o prazo total estourar.
  const sinal = AbortSignal.any([req.signal, AbortSignal.timeout(PRAZO_MS)]);

  try {
    for (let rodada = 0; rodada < MAX_RODADAS; rodada++) {
      const r = await claude().beta.messages.create({
        model: MODELO,
        max_tokens: 4000,
        ...reserva(),
        system: SISTEMA,
        output_config: { effort: "low" },
        tools: DEFINICOES,
        messages: mensagens,
      }, { signal: sinal });

      if (r.stop_reason === "end_turn") {
        const texto = r.content
          .filter((b): b is Extract<Bloco, { type: "text" }> => b.type === "text")
          .map((b) => b.text)
          .join("")
          .trim();
        const autorizados = Object.values(fontes).flatMap((f) => [...numerosAutorizados(f), f.titulo, f.periodo, f.recorte]);
        // Os códigos de fonte ([A1]) e de SKU não são números a conferir.
        const semCodigos = texto.replace(/\[A\d+(?:,\s*A\d+)*\]/g, "");
        return json({
          ok: true,
          modelo: r.model,
          texto,
          fontes,
          chamadas,
          conferencia: conferirNumeros(semCodigos, autorizados),
        } satisfies RespostaAgente);
      }

      // Qualquer outra parada (recusa, corte por tamanho) pode deixar chamadas que não devem rodar.
      if (r.stop_reason !== "tool_use") return falha("O modelo não concluiu a resposta. Tente reformular a pergunta.", 502);

      mensagens.push({ role: "assistant", content: r.content });
      const resultados: Anthropic.Beta.Messages.BetaToolResultBlockParam[] = [];
      for (const b of r.content) {
        if (b.type !== "tool_use") continue;
        try {
          const fatos = executar(b.name, b.input, novoId);
          for (const f of fatos) fontes[f.id] = f;
          chamadas.push({ ferramenta: b.name, entrada: b.input, fontes: fatos.map((f) => f.id) });
          resultados.push({ type: "tool_result", tool_use_id: b.id, content: JSON.stringify(fatos.map(resumir)) });
        } catch (e) {
          const msg = e instanceof z.ZodError ? z.prettifyError(e) : e instanceof Error ? e.message : "Erro na consulta.";
          resultados.push({ type: "tool_result", tool_use_id: b.id, content: msg, is_error: true });
        }
      }
      mensagens.push({ role: "user", content: resultados });
    }
    return falha("A pergunta exigiu consultas demais. Tente uma pergunta mais específica.", 502);
  } catch (e) {
    if (req.signal.aborted) return falha("Pedido cancelado.", 499);
    console.error("agente:", e instanceof Error ? `${e.name}: ${e.message}` : e);
    return falha("O modelo não respondeu. Tente de novo em instantes.", 502);
  }
}
