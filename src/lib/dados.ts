/**
 * Base de dados fictícia da demo.
 *
 * Tudo aqui é gerado por um gerador pseudoaleatório com semente fixa: a mesma
 * base nasce idêntica em qualquer máquina, no servidor e no navegador. Nenhum
 * nome de empresa, marca, bairro ou ponto de venda corresponde a algo real.
 */

export type Categoria = "Cerveja" | "Refrigerante" | "Água" | "Energético";
export type Canal = "Bar" | "Restaurante" | "Mercado" | "Adega" | "Conveniência";
export type Zona = "Norte" | "Centro" | "Leste" | "Oeste" | "Sul" | "Litoral";

export interface Sku {
  id: string;
  nome: string;
  marca: string;
  categoria: Categoria;
  /** Preço de lista por caixa, em R$. */
  precoLista: number;
  /** Custo por caixa, em R$. */
  custo: number;
  /** Elasticidade-preço usada tanto na geração quanto no simulador. */
  elasticidade: number;
  /** Peso relativo de volume. */
  base: number;
}

export interface Bairro {
  id: string;
  nome: string;
  zona: Zona;
  /** Posição no mapa em blocos (coluna, linha). */
  col: number;
  lin: number;
}

export interface Pdv {
  id: string;
  nome: string;
  canal: Canal;
  bairro: string;
  zona: Zona;
  /** Semana em que o PDV fez o primeiro pedido. */
  ativoDesde: number;
}

/** Uma linha = um PDV comprando (ou tentando comprar) um SKU em uma semana. */
export interface Linha {
  semana: number;
  pdv: number;
  sku: number;
  /** Caixas faturadas. */
  volume: number;
  /** Caixas pedidas e não atendidas por falta de estoque. */
  volumePerdido: number;
  /** Desconto sobre o preço de lista, de 0 a 1. */
  desconto: number;
  promo: boolean;
}

export interface Base {
  semanas: number;
  skus: Sku[];
  bairros: Bairro[];
  pdvs: Pdv[];
  linhas: Linha[];
  /** Preço médio do concorrente por [sku][zona][semana-1], em R$ por caixa. */
  concorrente: number[][][];
  /** Campanhas promocionais que aconteceram no período. */
  campanhas: Campanha[];
}

export interface Campanha {
  id: string;
  sku: string;
  zona: Zona;
  inicio: number;
  fim: number;
  desconto: number;
}

export const SEMANAS = 26;
export const ZONAS: Zona[] = ["Norte", "Centro", "Leste", "Oeste", "Sul", "Litoral"];
export const CATEGORIAS: Categoria[] = ["Cerveja", "Refrigerante", "Água", "Energético"];
export const CANAIS: Canal[] = ["Bar", "Restaurante", "Mercado", "Adega", "Conveniência"];

/** A semana 26 termina no domingo 20/12/2026. A data é fixa de propósito. */
const FIM_ULTIMA_SEMANA = Date.UTC(2026, 11, 20);

export function periodoDaSemana(semana: number): { inicio: Date; fim: Date } {
  const fim = new Date(FIM_ULTIMA_SEMANA - (SEMANAS - semana) * 7 * 86400000);
  const inicio = new Date(fim.getTime() - 6 * 86400000);
  return { inicio, fim };
}

export function rotuloSemana(semana: number): string {
  const { inicio, fim } = periodoDaSemana(semana);
  const f = (d: Date) =>
    `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  return `${f(inicio)} a ${f(fim)}`;
}

const SKUS: Sku[] = [
  { id: "ALV600", nome: "Alvorada Pilsen 600 ml", marca: "Alvorada", categoria: "Cerveja", precoLista: 78, custo: 52, elasticidade: -1.8, base: 1.0 },
  { id: "ALV350", nome: "Alvorada Pilsen lata 350 ml", marca: "Alvorada", categoria: "Cerveja", precoLista: 39, custo: 27, elasticidade: -2.0, base: 1.25 },
  { id: "PDL600", nome: "Pedra Lisa Puro Malte 600 ml", marca: "Pedra Lisa", categoria: "Cerveja", precoLista: 96, custo: 60, elasticidade: -1.5, base: 0.7 },
  { id: "PDL350", nome: "Pedra Lisa Puro Malte lata 350 ml", marca: "Pedra Lisa", categoria: "Cerveja", precoLista: 48, custo: 31, elasticidade: -1.6, base: 0.6 },
  { id: "TRG500", nome: "Trigal Weiss 500 ml", marca: "Trigal", categoria: "Cerveja", precoLista: 118, custo: 70, elasticidade: -1.1, base: 0.18 },
  { id: "GUA2L", nome: "Guaraci Guaraná 2 L", marca: "Guaraci", categoria: "Refrigerante", precoLista: 36, custo: 25, elasticidade: -1.4, base: 0.75 },
  { id: "GUA350", nome: "Guaraci Guaraná lata 350 ml", marca: "Guaraci", categoria: "Refrigerante", precoLista: 30, custo: 20, elasticidade: -1.5, base: 0.55 },
  { id: "COL2L", nome: "Cola Norte 2 L", marca: "Cola Norte", categoria: "Refrigerante", precoLista: 34, custo: 24, elasticidade: -1.6, base: 0.65 },
  { id: "LIM2L", nome: "Limonê 2 L", marca: "Limonê", categoria: "Refrigerante", precoLista: 31, custo: 22, elasticidade: -1.3, base: 0.3 },
  { id: "FTV500", nome: "Fonte Viva 500 ml", marca: "Fonte Viva", categoria: "Água", precoLista: 15, custo: 9, elasticidade: -0.8, base: 0.9 },
  { id: "FTVGAS", nome: "Fonte Viva com gás 500 ml", marca: "Fonte Viva", categoria: "Água", precoLista: 17, custo: 10, elasticidade: -0.9, base: 0.4 },
  { id: "FTV15", nome: "Fonte Viva 1,5 L", marca: "Fonte Viva", categoria: "Água", precoLista: 16, custo: 10, elasticidade: -0.8, base: 0.5 },
  { id: "FSC250", nome: "Faísca 250 ml", marca: "Faísca", categoria: "Energético", precoLista: 132, custo: 84, elasticidade: -1.3, base: 0.16 },
  { id: "FSCZER", nome: "Faísca Zero 250 ml", marca: "Faísca", categoria: "Energético", precoLista: 132, custo: 84, elasticidade: -1.2, base: 0.09 },
];

const BAIRROS: Bairro[] = [
  { id: "N1", nome: "Alto do Ipê", zona: "Norte", col: 2, lin: 0 },
  { id: "N2", nome: "Jardim Aroeira", zona: "Norte", col: 3, lin: 0 },
  { id: "N3", nome: "Vila Tamboril", zona: "Norte", col: 2, lin: 1 },
  { id: "N4", nome: "Parque Jatobá", zona: "Norte", col: 3, lin: 1 },
  { id: "O1", nome: "Chácara Sabiá", zona: "Oeste", col: 0, lin: 2 },
  { id: "O2", nome: "Vila Curió", zona: "Oeste", col: 1, lin: 2 },
  { id: "O3", nome: "Recanto Bem-te-vi", zona: "Oeste", col: 0, lin: 3 },
  { id: "O4", nome: "Jardim Tangará", zona: "Oeste", col: 1, lin: 3 },
  { id: "C1", nome: "Praça da Matriz", zona: "Centro", col: 2, lin: 2 },
  { id: "C2", nome: "Largo do Rosário", zona: "Centro", col: 3, lin: 2 },
  { id: "C3", nome: "Mercado Velho", zona: "Centro", col: 2, lin: 3 },
  { id: "C4", nome: "Estação", zona: "Centro", col: 3, lin: 3 },
  { id: "L1", nome: "Vila Pedreira", zona: "Leste", col: 4, lin: 1 },
  { id: "L2", nome: "Jardim Cascalho", zona: "Leste", col: 5, lin: 1 },
  { id: "L3", nome: "Olaria", zona: "Leste", col: 4, lin: 2 },
  { id: "L4", nome: "Parque Granito", zona: "Leste", col: 5, lin: 2 },
  { id: "S1", nome: "Vila Cafezal", zona: "Sul", col: 1, lin: 4 },
  { id: "S2", nome: "Jardim Canavial", zona: "Sul", col: 2, lin: 4 },
  { id: "S3", nome: "Engenho Novo", zona: "Sul", col: 1, lin: 5 },
  { id: "S4", nome: "Moenda", zona: "Sul", col: 2, lin: 5 },
  { id: "M1", nome: "Praia do Farol", zona: "Litoral", col: 4, lin: 3 },
  { id: "M2", nome: "Enseada", zona: "Litoral", col: 5, lin: 3 },
  { id: "M3", nome: "Barra Mansa", zona: "Litoral", col: 4, lin: 4 },
  { id: "M4", nome: "Ponta das Canoas", zona: "Litoral", col: 5, lin: 4 },
];

/** Afinidade de cada canal com cada categoria. */
const AFINIDADE: Record<Canal, Record<Categoria, number>> = {
  Bar: { Cerveja: 1.7, Refrigerante: 0.6, Água: 0.5, Energético: 0.9 },
  Restaurante: { Cerveja: 1.0, Refrigerante: 1.0, Água: 1.1, Energético: 0.2 },
  Mercado: { Cerveja: 1.0, Refrigerante: 1.5, Água: 1.2, Energético: 0.6 },
  Adega: { Cerveja: 1.5, Refrigerante: 0.3, Água: 0.3, Energético: 1.6 },
  Conveniência: { Cerveja: 0.7, Refrigerante: 1.0, Água: 1.3, Energético: 1.4 },
};

const MIX_CANAL: Record<Zona, Canal[]> = {
  Norte: ["Mercado", "Mercado", "Bar", "Adega", "Conveniência", "Restaurante"],
  Centro: ["Bar", "Bar", "Restaurante", "Restaurante", "Conveniência", "Mercado"],
  Leste: ["Bar", "Mercado", "Mercado", "Adega", "Bar", "Restaurante"],
  Oeste: ["Mercado", "Mercado", "Conveniência", "Bar", "Restaurante", "Adega"],
  Sul: ["Mercado", "Bar", "Mercado", "Conveniência", "Adega", "Restaurante"],
  Litoral: ["Bar", "Restaurante", "Conveniência", "Bar", "Adega", "Mercado"],
};

const NOMES: Record<Canal, string[]> = {
  Bar: ["Bar do Tico", "Boteco Esquina", "Bar Dois Irmãos", "Bar da Ladeira", "Boteco do Cais", "Bar Sete Portas", "Bar do Nonô", "Boteco Azulejo"],
  Restaurante: ["Cantina Fogo Brando", "Restaurante Panela Velha", "Sabor da Serra", "Grelha & Brasa", "Cozinha da Dona Zefa", "Restaurante Maré Alta"],
  Mercado: ["Mercado Boa Compra", "Mercadinho São Jorge", "Mercado Três Marias", "Empório do Bairro", "Mercado Bom Preço", "Mercearia Sol Nascente", "Mercado Econômico"],
  Adega: ["Adega do Zeca", "Adega Barril", "Adega Rolha Solta", "Adega Noite Clara", "Adega Tonel"],
  Conveniência: ["Conveniência 24", "Parada Rápida", "Ponto Certo", "Loja do Posto", "Empório Expresso"],
};

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gerar(): Base {
  const rnd = mulberry32(20261220);
  /** Ruído multiplicativo com mediana 1. */
  const ruido = (sigma: number) => {
    const u = Math.max(rnd(), 1e-9);
    const v = rnd();
    return Math.exp(sigma * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v));
  };

  const pdvs: Pdv[] = [];
  const porte: number[] = [];
  const descontoBase: number[] = [];
  const usados = new Map<string, number>();
  for (const b of BAIRROS) {
    for (let i = 0; i < 8; i++) {
      const canal = MIX_CANAL[b.zona][Math.floor(rnd() * 6)];
      const lista = NOMES[canal];
      const base = lista[Math.floor(rnd() * lista.length)];
      // Nome repetido ganha o bairro; repetido dentro do bairro ganha um numeral.
      const noBairro = `${base} ${b.nome}`;
      const n = (usados.get(base) ?? 0) + 1;
      const m = (usados.get(noBairro) ?? 0) + (n > 1 ? 1 : 0);
      usados.set(base, n);
      usados.set(noBairro, m);
      // No Litoral, parte dos PDVs só abre na temporada de verão (história de cobertura).
      const sazonal = b.zona === "Litoral" && i >= 5;
      pdvs.push({
        id: `P${String(pdvs.length + 1).padStart(3, "0")}`,
        nome: n === 1 ? base : m > 1 ? `${noBairro} ${"I".repeat(m)}` : noBairro,
        canal,
        bairro: b.id,
        zona: b.zona,
        ativoDesde: sazonal ? 21 + Math.floor(rnd() * 5) : 1,
      });
      porte.push(0.5 + rnd() * rnd() * 3.2);
      descontoBase.push(Math.round(rnd() * 6) / 100);
    }
  }

  const campanhas: Campanha[] = [
    { id: "CMP-01", sku: "FSC250", zona: "Norte", inicio: 24, fim: 25, desconto: 0.1 },
    { id: "CMP-02", sku: "GUA2L", zona: "Oeste", inicio: 15, fim: 16, desconto: 0.08 },
    // Desconto recorrente no Centro que virou regra: volume sobe pouco, margem cai.
    { id: "CMP-03", sku: "ALV350", zona: "Centro", inicio: 23, fim: 26, desconto: 0.12 },
  ];

  const concorrente: number[][][] = SKUS.map((s) =>
    ZONAS.map((z) => {
      const desvioZona = (rnd() - 0.5) * 0.05;
      return Array.from({ length: SEMANAS }, (_, i) => {
        const semana = i + 1;
        // Concorrente derruba o preço da cola no Sul a partir da semana 22.
        const ataque = s.id === "COL2L" && z === "Sul" && semana >= 22 ? -0.09 : 0;
        return +(s.precoLista * (0.975 + desvioZona + ataque) * (1 + (rnd() - 0.5) * 0.02)).toFixed(2);
      });
    }),
  );

  const linhas: Linha[] = [];
  for (let semana = 1; semana <= SEMANAS; semana++) {
    for (let p = 0; p < pdvs.length; p++) {
      const pdv = pdvs[p];
      if (semana < pdv.ativoDesde) continue;
      for (let s = 0; s < SKUS.length; s++) {
        const sku = SKUS[s];
        const afin = AFINIDADE[pdv.canal][sku.categoria];
        // Nem todo PDV trabalha todo SKU, e nem toda semana tem pedido.
        const trabalha = ((p * 31 + s * 17) % 10) / 10 < Math.min(0.95, 0.45 + afin * 0.3);
        if (!trabalha) continue;
        if (rnd() > 0.82) continue;

        const verao = sku.categoria === "Cerveja" || sku.categoria === "Água" ? 1 + 0.012 * semana : 1 + 0.004 * semana;
        const litoral = pdv.zona === "Litoral" ? 1 + 0.01 * Math.max(0, semana - 16) : 1;
        let demanda = 9 * porte[p] * sku.base * afin * verao * litoral * ruido(0.2);

        let desconto = descontoBase[p];
        let promo = false;
        for (const c of campanhas) {
          if (c.sku === sku.id && c.zona === pdv.zona && semana >= c.inicio && semana <= c.fim) {
            desconto = Math.min(0.3, desconto + c.desconto);
            promo = true;
          }
        }
        // Bares do Centro respondem pouco a preço: a elasticidade efetiva é menor.
        const elast = pdv.zona === "Centro" && sku.id === "ALV350" ? -0.7 : sku.elasticidade;
        demanda *= Math.pow(1 - (desconto - descontoBase[p]), elast);

        // Preço acima do concorrente no Sul derruba a cola aos poucos.
        if (sku.id === "COL2L" && pdv.zona === "Sul" && semana >= 22) {
          demanda *= 1 - 0.055 * (semana - 21);
        }

        let volume = Math.max(0, Math.round(demanda));
        let volumePerdido = 0;
        // Falta de estoque do puro malte 600 ml no Leste na última semana.
        const rupturaLeste = sku.id === "PDL600" && pdv.zona === "Leste" && semana === SEMANAS;
        if (rnd() < (rupturaLeste ? 0.62 : 0.018)) {
          volumePerdido = rupturaLeste ? volume : Math.ceil(volume * 0.5);
          volume -= volumePerdido;
        }
        if (volume === 0 && volumePerdido === 0) continue;
        linhas.push({ semana, pdv: p, sku: s, volume, volumePerdido, desconto, promo });
      }
    }
  }

  return { semanas: SEMANAS, skus: SKUS, bairros: BAIRROS, pdvs, linhas, concorrente, campanhas };
}

let cache: Base | null = null;

/** Devolve a base, gerada uma única vez por processo. */
export function base(): Base {
  if (!cache) cache = gerar();
  return cache;
}
