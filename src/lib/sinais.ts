/**
 * Detecção de sinais para o briefing.
 *
 * Regras fixas varrem a base e devolvem o que merece atenção, já com os fatos
 * que sustentam cada sinal. A IA recebe esta lista pronta: ela escolhe as
 * palavras, nunca os números nem quais sinais existem.
 */
import { SEMANAS, ZONAS, base, rotuloSemana, type Zona } from "./dados";
import { confiancaDe, fatoMetrica, formatar, formatarVariacao, menorNivel, type Fato, type Nivel } from "./fatos";
import { METRICAS, indicePreco, porDimensao, rotuloDe, serieSemanal, somar } from "./motor";
import { fatoPreco } from "./precos";

export type TipoSinal = "queda" | "margem" | "preço" | "cobertura" | "promoção";

export interface Sinal {
  id: string;
  tipo: TipoSinal;
  /** Se é um problema a tratar ou uma boa notícia. */
  tom: "atenção" | "positivo";
  titulo: string;
  /** Tamanho do efeito em R$, usado só para ordenar. */
  impacto: number;
  fatos: string[];
  /** Texto escrito por regra, usado quando não há LLM. */
  textoRegra: string;
  acaoRegra: string;
  confianca: Nivel;
}

export interface Briefing {
  semana: number;
  periodo: string;
  panorama: string[];
  sinais: Sinal[];
  fatos: Record<string, Fato>;
}

const LIMIAR_Z = 1.5;

export function montarBriefing(): Briefing {
  const b = base();
  const fatos: Record<string, Fato> = {};
  let n = 0;
  const novoId = () => `F${++n}`;
  const guardar = (f: Fato) => ((fatos[f.id] = f), f);
  const ref = (f: Fato) => `{{${f.id}}}`;
  const refVar = (f: Fato) => `{{${f.id}.var}}`;

  // Panorama: quatro números da operação inteira, sempre presentes.
  const panorama = (["receita", "volume", "margemPct", "rupturaPct"] as const).map(
    (m) => guardar(fatoMetrica(novoId(), m, {})).id,
  );

  const sinais: Sinal[] = [];
  const zonasComQueda = new Set<Zona>();

  // 1. Queda de receita em uma zona, com o SKU que mais puxou e a ruptura dele.
  for (const zona of ZONAS) {
    const rec = fatoMetrica(novoId(), "receita", { zona });
    if (!rec.variacao || (rec.variacao.z ?? 0) > -LIMIAR_Z) {
      n--;
      continue;
    }
    guardar(rec);
    zonasComQueda.add(zona);
    // Compara todo SKU que vendeu em qualquer das duas semanas: o que sumiu da semana atual também conta.
    const antes = new Map(porDimensao("sku", { zona }, SEMANAS - 1, SEMANAS - 1).map((g) => [g.chave, g.soma.receita]));
    const agora = new Map(porDimensao("sku", { zona }, SEMANAS, SEMANAS).map((g) => [g.chave, g.soma.receita]));
    const pior = [...new Set([...antes.keys(), ...agora.keys()])]
      .map((sku) => ({ sku, rotulo: rotuloDe("sku", sku), delta: (agora.get(sku) ?? 0) - (antes.get(sku) ?? 0) }))
      .sort((a, c) => a.delta - c.delta)[0];
    const recSku = guardar(fatoMetrica(novoId(), "receita", { zona, sku: pior.sku }));
    const rup = guardar(fatoMetrica(novoId(), "rupturaPct", { zona, sku: pior.sku }));
    const temRuptura = rup.valor >= 0.15;

    let perdido: Fato | undefined;
    if (temRuptura) {
      const s = somar({ zona, sku: pior.sku }, SEMANAS, SEMANAS);
      const preco = s.volume ? s.receita / s.volume : b.skus.find((x) => x.id === pior.sku)!.precoLista;
      perdido = guardar({
        id: novoId(),
        titulo: `Receita não realizada por falta de estoque, ${rup.recorte}`,
        valor: s.volumePerdido * preco,
        unidade: "BRL",
        formula: "Caixas não atendidas × preço líquido médio da semana",
        insumos: [
          { rotulo: "Caixas não atendidas", valor: s.volumePerdido, unidade: "cx" },
          { rotulo: "Preço líquido médio", valor: preco, unidade: "BRL" },
        ],
        recorte: rup.recorte,
        periodo: rup.periodo,
        linhasLidas: s.linhas,
        pdvs: s.pdvsComPedido,
        confianca: confiancaDe(s.pdvsComPedido),
      });
    }

    const usados = [rec, recSku, rup, ...(perdido ? [perdido] : [])];
    sinais.push({
      id: `queda-${zona}`,
      tipo: "queda",
      tom: "atenção",
      titulo: `Receita da zona ${zona} caiu ${formatarVariacao(rec).replace("−", "")}`,
      impacto: Math.abs(rec.variacao.delta),
      fatos: usados.map((f) => f.id),
      textoRegra:
        `A receita da zona ${zona} fechou a semana em ${ref(rec)}, uma variação de ${refVar(rec)} contra a semana anterior. ` +
        `O produto que mais puxou foi ${pior.rotulo}, que faturou ${ref(recSku)} e variou ${refVar(recSku)}.` +
        (perdido
          ? ` A ruptura desse produto na zona chegou a ${ref(rup)} e deixou ${ref(perdido)} em pedidos sem atender.`
          : ` A ruptura desse produto ficou em ${ref(rup)} e não aponta para falta de estoque.`),
      acaoRegra: temRuptura
        ? `Priorizar a reposição de ${pior.rotulo} na zona ${zona} e avisar os PDVs que ficaram sem atendimento.`
        : `Conversar com os vendedores da zona ${zona} para entender a queda de ${pior.rotulo}.`,
      // O sinal afirma uma queda: vale a amostra dos fatos e o quanto a queda foge do padrão.
      confianca: menorNivel([...usados.map((f) => f.confianca.nivel), rec.variacao.destaque?.nivel ?? "baixa"]),
    });
  }

  // 2. Margem % caindo nas últimas 4 semanas contra as 4 semanas anteriores, com o desconto que explica.
  for (const zona of ZONAS) {
    const serie = serieSemanal({ zona });
    const janela = (ate: number) => {
      const xs = serie.slice(ate - 4, ate);
      const r = xs.reduce((a, s) => a + s.receita, 0);
      const c = xs.reduce((a, s) => a + s.custo, 0);
      const rb = xs.reduce((a, s) => a + s.receitaBruta, 0);
      return { r, c, rb, margem: r ? (r - c) / r : 0, desc: rb ? (rb - r) / rb : 0, linhas: xs.reduce((a, s) => a + s.linhas, 0) };
    };
    const agora = janela(SEMANAS);
    const antes = janela(SEMANAS - 4);
    const delta = agora.margem - antes.margem;
    if (delta > -0.008) continue;

    const pdvs = somar({ zona }, SEMANAS - 3, SEMANAS).pdvsComPedido;
    const periodo = `Semanas ${SEMANAS - 3} a ${SEMANAS}, contra semanas ${SEMANAS - 7} a ${SEMANAS - 4}`;
    const margem = guardar({
      id: novoId(),
      titulo: `Margem bruta %, zona ${zona}, últimas 4 semanas`,
      valor: agora.margem,
      unidade: "pct",
      variacao: { anterior: antes.margem, delta },
      formula: METRICAS.margemPct.formula,
      insumos: [
        { rotulo: "Receita líquida", valor: agora.r, unidade: "BRL" },
        { rotulo: "Custo das caixas faturadas", valor: agora.c, unidade: "BRL" },
      ],
      recorte: `zona ${zona}`,
      periodo,
      linhasLidas: agora.linhas,
      pdvs,
      confianca: confiancaDe(pdvs),
    });

    // SKU em que a taxa de desconto mais subiu, pesada pela receita de lista: é o desconto
    // adicional em R$ que não se explica por ter vendido mais ao mesmo desconto.
    const taxaAntes = new Map(porDimensao("sku", { zona }, SEMANAS - 7, SEMANAS - 4).map((g) => [g.chave, METRICAS.descontoPct.calc(g.soma)]));
    const vilao = porDimensao("sku", { zona }, SEMANAS - 3, SEMANAS)
      .map((g) => ({ ...g, extra: (METRICAS.descontoPct.calc(g.soma) - (taxaAntes.get(g.chave) ?? 0)) * g.soma.receitaBruta }))
      .sort((a, c) => c.extra - a.extra)[0];
    // Sem desconto subindo em nenhum SKU, a queda de margem tem outra causa e este sinal não se aplica.
    if (!vilao || vilao.extra <= 0) continue;
    const sA = somar({ zona, sku: vilao.chave }, SEMANAS - 7, SEMANAS - 4);
    const sD = vilao.soma;
    const descAgora = METRICAS.descontoPct.calc(sD);
    const comum = { recorte: `${vilao.rotulo}, zona ${zona}`, periodo, linhasLidas: sD.linhas, pdvs: sD.pdvsComPedido, confianca: confiancaDe(sD.pdvsComPedido) };
    const desc = guardar({
      id: novoId(),
      titulo: `Desconto médio, ${vilao.rotulo}, zona ${zona}`,
      valor: descAgora,
      unidade: "pct",
      variacao: { anterior: METRICAS.descontoPct.calc(sA), delta: descAgora - METRICAS.descontoPct.calc(sA) },
      formula: METRICAS.descontoPct.formula,
      insumos: METRICAS.descontoPct.insumos(sD),
      ...comum,
    });
    const vol = guardar({
      id: novoId(),
      titulo: `Volume, ${vilao.rotulo}, zona ${zona}`,
      valor: sD.volume,
      unidade: "cx",
      variacao: { anterior: sA.volume, delta: sD.volume - sA.volume, deltaPct: sA.volume ? sD.volume / sA.volume - 1 : 0 },
      formula: METRICAS.volume.formula,
      insumos: METRICAS.volume.insumos(sD),
      ...comum,
    });
    const mAntes = sA.receita - sA.custo;
    const mAgora = sD.receita - sD.custo;
    const mar = guardar({
      id: novoId(),
      titulo: `Margem bruta em R$, ${vilao.rotulo}, zona ${zona}`,
      valor: mAgora,
      unidade: "BRL",
      variacao: { anterior: mAntes, delta: mAgora - mAntes, deltaPct: mAntes ? mAgora / mAntes - 1 : 0 },
      formula: METRICAS.margem.formula,
      insumos: METRICAS.margem.insumos(sD),
      ...comum,
    });

    const usados = [margem, desc, vol, mar];
    sinais.push({
      id: `margem-${zona}`,
      tipo: "margem",
      tom: "atenção",
      titulo: `Margem da zona ${zona} recuou ${formatar(Math.abs(delta), "pp")}`,
      impacto: Math.abs(delta) * agora.r,
      fatos: usados.map((f) => f.id),
      textoRegra:
        `A margem da zona ${zona} nas últimas 4 semanas ficou em ${ref(margem)}, uma variação de ${refVar(margem)} contra as 4 semanas anteriores. ` +
        `O desconto de ${vilao.rotulo} subiu ${refVar(desc)} e chegou a ${ref(desc)}. ` +
        `O volume respondeu com ${refVar(vol)} e a margem em reais do produto variou ${refVar(mar)}.`,
      acaoRegra:
        mAgora < mAntes
          ? `Rever o desconto de ${vilao.rotulo} na zona ${zona}: o volume a mais não paga o desconto. Vale simular um desconto menor.`
          : `Acompanhar o desconto de ${vilao.rotulo} na zona ${zona}: a margem em reais ainda se sustenta.`,
      confianca: menorNivel(usados.map((f) => f.confianca.nivel)),
    });
  }

  // 3. Preço acima do concorrente com volume em queda.
  for (const sku of b.skus) {
    for (const zona of ZONAS) {
      const idx = [0, 1, 2].map((d) => indicePreco(sku.id, zona, SEMANAS - d));
      if (!idx.every((i) => i.indice >= 105)) continue;
      const vAgora = somar({ sku: sku.id, zona }, SEMANAS - 3, SEMANAS);
      const vAntes = somar({ sku: sku.id, zona }, SEMANAS - 7, SEMANAS - 4);
      const dv = vAntes.volume ? vAgora.volume / vAntes.volume - 1 : 0;
      if (dv > -0.1) continue;
      const comum = { recorte: `${sku.nome}, zona ${zona}`, linhasLidas: vAgora.linhas, pdvs: vAgora.pdvsComPedido, confianca: confiancaDe(vAgora.pdvsComPedido) };
      const fi = guardar(fatoPreco(novoId(), sku.id, zona, SEMANAS, "; acima de 105 há 3 semanas seguidas"));
      const fv = guardar({
        id: novoId(),
        titulo: `Volume, ${sku.nome}, zona ${zona}, últimas 4 semanas`,
        valor: vAgora.volume,
        unidade: "cx",
        variacao: { anterior: vAntes.volume, delta: vAgora.volume - vAntes.volume, deltaPct: dv },
        formula: METRICAS.volume.formula,
        insumos: METRICAS.volume.insumos(vAgora),
        periodo: `Semanas ${SEMANAS - 3} a ${SEMANAS}, contra semanas ${SEMANAS - 7} a ${SEMANAS - 4}`,
        ...comum,
      });
      sinais.push({
        id: `preco-${sku.id}-${zona}`,
        tipo: "preço",
        tom: "atenção",
        titulo: `${sku.nome} está mais cara que o concorrente na zona ${zona}`,
        impacto: Math.abs(vAgora.receita - vAntes.receita),
        fatos: [fi.id, fv.id],
        textoRegra:
          `Na zona ${zona}, ${sku.nome} está com índice de preço ${ref(fi)} contra o concorrente (100 seria preço igual), acima de 105 há três semanas. ` +
          `O volume das últimas 4 semanas foi de ${ref(fv)}, uma variação de ${refVar(fv)} contra as 4 semanas anteriores.`,
        acaoRegra: `Avaliar um reposicionamento de preço de ${sku.nome} na zona ${zona} e simular o efeito antes de decidir.`,
        confianca: menorNivel([fi.confianca.nivel, fv.confianca.nivel]),
      });
    }
  }

  // 4. Cobertura crescendo (boa notícia).
  for (const zona of ZONAS) {
    if (zonasComQueda.has(zona)) continue;
    const agora = somar({ zona }, SEMANAS - 3, SEMANAS);
    const antes = somar({ zona }, SEMANAS - 7, SEMANAS - 4);
    if (agora.pdvs - antes.pdvs < 4) continue;
    const cob = guardar({
      id: novoId(),
      titulo: `PDVs com compra, zona ${zona}, últimas 4 semanas`,
      valor: agora.pdvs,
      unidade: "n",
      variacao: { anterior: antes.pdvs, delta: agora.pdvs - antes.pdvs, deltaPct: antes.pdvs ? agora.pdvs / antes.pdvs - 1 : 0 },
      formula: METRICAS.cobertura.formula,
      insumos: METRICAS.cobertura.insumos(agora),
      recorte: `zona ${zona}`,
      periodo: `Semanas ${SEMANAS - 3} a ${SEMANAS}, contra semanas ${SEMANAS - 7} a ${SEMANAS - 4}`,
      linhasLidas: agora.linhas,
      pdvs: agora.pdvs,
      confianca: confiancaDe(agora.pdvs),
    });
    const rec = guardar({
      id: novoId(),
      titulo: `Receita líquida, zona ${zona}, últimas 4 semanas`,
      valor: agora.receita,
      unidade: "BRL",
      variacao: { anterior: antes.receita, delta: agora.receita - antes.receita, deltaPct: antes.receita ? agora.receita / antes.receita - 1 : 0 },
      formula: METRICAS.receita.formula,
      insumos: METRICAS.receita.insumos(agora),
      recorte: cob.recorte,
      periodo: cob.periodo,
      linhasLidas: agora.linhas,
      pdvs: agora.pdvs,
      confianca: confiancaDe(agora.pdvs),
    });
    sinais.push({
      id: `cobertura-${zona}`,
      tipo: "cobertura",
      tom: "positivo",
      titulo: `Zona ${zona} ganhou ${agora.pdvs - antes.pdvs} PDVs compradores`,
      impacto: Math.abs(agora.receita - antes.receita) * 0.5,
      fatos: [cob.id, rec.id],
      textoRegra:
        `A zona ${zona} teve ${ref(cob)} PDVs com compra nas últimas 4 semanas, um avanço de ${refVar(cob)} contra as 4 semanas anteriores. ` +
        `A receita do período foi de ${ref(rec)} e variou ${refVar(rec)}.`,
      acaoRegra: `Garantir visita e mix completo nos PDVs novos da zona ${zona} enquanto a temporada dura.`,
      confianca: menorNivel([cob.confianca.nivel, rec.confianca.nivel]),
    });
  }

  // 5. Resultado de campanha encerrada nas últimas 3 semanas.
  for (const c of b.campanhas) {
    if (c.fim >= SEMANAS || c.fim < SEMANAS - 3) continue;
    const sku = b.skus.find((s) => s.id === c.sku)!;
    const dur = c.fim - c.inicio + 1;
    const durante = somar({ sku: c.sku, zona: c.zona }, c.inicio, c.fim);
    // Linha de base: até 8 semanas antes da campanha, sem vendas de outras campanhas.
    const iniBase = Math.max(1, c.inicio - 8);
    const semanasBase = c.inicio - iniBase;
    if (semanasBase < 1) continue;
    const antes = somar({ sku: c.sku, zona: c.zona, semPromo: true }, iniBase, c.inicio - 1);
    const volBase = (antes.volume / semanasBase) * dur;
    const margBase = ((antes.receita - antes.custo) / semanasBase) * dur;
    const marg = durante.receita - durante.custo;
    const comum = {
      recorte: `${sku.nome}, zona ${c.zona}`,
      periodo: `Semanas ${c.inicio} a ${c.fim}, contra a média das ${semanasBase} semanas anteriores`,
      linhasLidas: durante.linhas + antes.linhas,
      pdvs: durante.pdvsComPedido,
      confianca: confiancaDe(durante.pdvsComPedido),
    };
    const fv = guardar({
      id: novoId(),
      titulo: `Volume durante a campanha ${c.id}`,
      valor: durante.volume,
      unidade: "cx",
      variacao: { anterior: volBase, delta: durante.volume - volBase, deltaPct: volBase ? durante.volume / volBase - 1 : 0 },
      formula: "Σ caixas faturadas na campanha, contra média semanal das 8 semanas anteriores × duração",
      insumos: [
        { rotulo: "Caixas nas 8 semanas anteriores", valor: antes.volume, unidade: "cx" },
        { rotulo: "Desconto da campanha", valor: c.desconto, unidade: "pct" },
      ],
      ...comum,
    });
    const fm = guardar({
      id: novoId(),
      titulo: `Margem bruta durante a campanha ${c.id}`,
      valor: marg,
      unidade: "BRL",
      variacao: { anterior: margBase, delta: marg - margBase, deltaPct: margBase ? marg / margBase - 1 : 0 },
      formula: "Receita líquida − custo na campanha, contra média semanal das 8 semanas anteriores × duração",
      insumos: METRICAS.margem.insumos(durante),
      ...comum,
    });
    const deu = marg > margBase;
    sinais.push({
      id: `promo-${c.id}`,
      tipo: "promoção",
      tom: deu ? "positivo" : "atenção",
      titulo: `Campanha de ${sku.nome} na zona ${c.zona} ${deu ? "pagou o desconto" : "não pagou o desconto"}`,
      impacto: Math.abs(marg - margBase),
      fatos: [fv.id, fm.id],
      textoRegra:
        `A campanha de ${sku.nome} na zona ${c.zona} (${formatar(c.desconto, "pct")} de desconto, semanas ${c.inicio} a ${c.fim}) ` +
        `vendeu ${ref(fv)}, uma variação de ${refVar(fv)} contra a linha de base. A margem do período foi de ${ref(fm)} e variou ${refVar(fm)}.`,
      acaoRegra: deu
        ? `Considerar repetir a mecânica de ${sku.nome} em outra zona com perfil parecido.`
        : `Não repetir essa mecânica de ${sku.nome} sem rever a profundidade do desconto.`,
      confianca: menorNivel([fv.confianca.nivel, fm.confianca.nivel]),
    });
  }

  // Primeiro o que pede ação, depois as boas notícias; dentro de cada grupo, o maior efeito em R$.
  sinais.sort((a, c) => Number(a.tom === "positivo") - Number(c.tom === "positivo") || c.impacto - a.impacto);
  return { semana: SEMANAS, periodo: rotuloSemana(SEMANAS), panorama, sinais: sinais.slice(0, 5), fatos };
}
