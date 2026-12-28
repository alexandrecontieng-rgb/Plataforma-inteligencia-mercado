import { json } from "@/lib/protecao";
import { temChave } from "@/lib/ia";

/** Verificação de saúde para a hospedagem e o monitoramento. Não chama o modelo. */
export function GET(): Response {
  return json({ ok: true, modo: temChave() ? "ia" : "regras" });
}
