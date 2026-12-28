/** Contratos entre as rotas de API e as telas. */
import type { Fato } from "./fatos";

export interface SinalRedigido {
  id: string;
  texto: string;
  acao: string;
  /** "ia" se o texto do modelo passou no verificador; "regras" se foi trocado pelo texto de regra. */
  origem: "ia" | "regras";
  motivoTroca?: string;
}

export type RespostaBriefing =
  | { modo: "regras"; motivo: string }
  | { modo: "ia"; modelo: string; manchete: string; sinais: SinalRedigido[] };

export interface ChamadaFerramenta {
  ferramenta: string;
  entrada: unknown;
  fontes: string[];
}

export type RespostaAgente =
  | { ok: false; erro: string }
  | {
      ok: true;
      modelo: string;
      texto: string;
      fontes: Record<string, Fato>;
      chamadas: ChamadaFerramenta[];
      conferencia: { total: number; semFonte: string[] };
    };

export interface MensagemAgente {
  papel: "usuario" | "agente";
  texto: string;
}
