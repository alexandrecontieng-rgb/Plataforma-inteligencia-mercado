# Praça

Portal de analytics e IA para o time comercial de uma distribuidora de bebidas. É uma demonstração de portfólio: **todos os dados são fictícios** e o projeto não tem vínculo com nenhuma empresa.

A ideia que o projeto defende: a conta é feita por código determinístico que qualquer pessoa consegue auditar, e a IA só interpreta. Todo número na tela é um botão que abre a fórmula, os insumos, o recorte e o nível de confiança.

## O que tem

| Tela | O que faz |
| --- | --- |
| **Briefing** | Regras varrem a base e apontam o que mudou na semana. A IA redige; os números entram por marcadores e passam por um verificador. Traz também a meta do mês com projeção de fechamento por zona e a lista de PDVs para visitar primeiro, por vendedor. |
| **Indicadores** | Oito KPIs comerciais, escolha de quais acompanhar (salva no navegador), filtros e quebra por zona, categoria, canal ou SKU. |
| **Mapa** | Exploração geográfica por bairro, com ranking de PDVs. |
| **Preços** | Índice de preço contra o concorrente por SKU e zona, com evolução semanal. |
| **Simular promoção** | Ferramenta em quatro etapas: recorte, mecânica, resultado em margem e plano exportável. Considera verba da indústria, antecipação de compra e canibalização, mostra o resultado para cada desconto possível e, quando nenhum paga, quanto de verba é preciso negociar para empatar. |
| **Perguntar** | Agente analítico que só responde com o que consulta na base, cita as fontes e tem cada número conferido. |

## Como a IA é mantida honesta

```
Base ─▶ Motor ─▶ Fatos ─▶ IA redige ─▶ Verificador ─▶ Tela
        (TS puro)  (fórmula,   (só marcadores,  (troca marcador por
                    insumos,    nunca algarismos) valor; barra número
                    confiança)                    sem fonte)
```

- **Briefing.** `src/lib/sinais.ts` decide quais sinais existem e quais fatos sustentam cada um. O modelo recebe essa lista e escreve com marcadores como `{{F3}}`. `src/lib/verificador.ts` troca cada marcador pelo valor calculado e descarta o texto se sobrar algum número que não esteja nas fontes daquele sinal. Nesse caso entra o texto de regras, com aviso na tela.
- **Agente.** O modelo não enxerga a base. Ele chama seis ferramentas (`src/lib/ferramentas.ts`) que rodam no mesmo motor e devolvem fatos numerados. Depois da resposta, o sistema compara cada número do texto com os números das fontes e mostra quantos bateram.
- **Verificador.** Confere número com unidade e contexto: "semana 26" nas fontes não autoriza "caiu 26%", e "R$ 107.781" não autoriza "R$ 107.781 milhões". Algarismos de largura cheia e sobrescritos são normalizados antes da conferência.
- **Confiança.** É uma regra, não uma opinião do modelo, em duas medidas separadas: a confiança no valor (PDVs com pedido no recorte) e o destaque da variação frente às semanas anteriores. Um sinal do briefing, que afirma uma mudança, leva a pior das duas.
- **SQL equivalente.** A folha de prova mostra a mesma conta em SQL. Os testes carregam a base em SQLite e conferem que cada consulta devolve o mesmo número que o motor (`src/lib/sql.test.ts`).
- **Sem chave de modelo** o portal continua inteiro: o briefing usa o texto de regras e o agente oferece perguntas prontas. A tela sempre diz qual modo está valendo.

Limite conhecido: o verificador confere se um número existe nas fontes, não se a frase em volta dele interpreta o fato corretamente, e não reconhece números por extenso. A página **Como funciona** do portal lista os outros.

## Rodar

Precisa de Node 22 ou mais novo.

```bash
npm install
npm run dev        # http://localhost:3000
```

Para ligar a redação por IA e a pergunta livre, crie `.env.local`:

```bash
ANTHROPIC_API_KEY=...            # opcional
ANTHROPIC_MODEL=claude-opus-5-6  # opcional, este é o padrão
LIMITE_DIARIO=300                # opcional, teto de chamadas ao modelo por dia
```

```bash
npm test           # motor, verificador, simulador, proteção e rotas (modelo simulado)
npm run typecheck
npm run build
npm run test:e2e   # navegador, em desktop e celular, contra o build de produção
npm run verificar  # tudo acima, na ordem do CI
```

Na primeira vez, `npx playwright install chromium` baixa o navegador dos testes de ponta a ponta.

## Testes

| Camada | O que cobre |
|---|---|
| Motor e regras | Somas fecham, base determinística, simulador sem contradição entre veredito e ponto de empate, verificador contra textos adversariais, metas e carteira |
| SQL | Cada indicador, em vários recortes, calculado pelo motor e por SQLite com o mesmo resultado |
| Rotas de API | Laço de ferramentas do agente, queda para regras, limites e recusas, com o modelo simulado |
| Ponta a ponta | As 7 telas sem erro nem rolagem lateral, prova de cálculo, simulador até o plano, cabeçalhos |

O modelo é simulado nos testes de rota: eles provam a lógica em volta dele (o que roda, o que é barrado, o que cai para regras), não a qualidade do texto que ele escreve.

## Segurança

A demo é pública, não tem login e não guarda dado de ninguém. O que há para proteger é a chave do modelo e o custo dela.

- **Chave só no servidor.** O navegador nunca fala com o modelo; fala com duas rotas próprias.
- **Rotas só atendem a própria tela.** Pedido com origem de outro site é recusado (403).
- **Corpo validado antes de gastar.** Formato, tamanho (64 KB) e esquema são conferidos antes de qualquer chamada paga.
- **Limite de uso.** 12 chamadas por visitante a cada 10 minutos e um teto diário (`LIMITE_DIARIO`), com `Retry-After`.
- **Prazo e cancelamento.** A resposta do agente tem prazo total de 90 s e para se o visitante fechar a página.
- **Falha contida.** Erro do modelo vira mensagem genérica na tela e detalhe só no log; o briefing cai para o texto de regras e espera um minuto antes de tentar de novo.
- **Cabeçalhos.** Política de conteúdo restrita à própria origem, sem embutir em outros sites, HSTS, `nosniff`.
- **Ferramentas do agente só leem.** Uma instrução maliciosa na pergunta não tem o que alterar nem o que vazar.

Limites conhecidos, por escolha de escopo:

- O limite de uso vive na memória de cada instância. Em hospedagem que escala para várias, o teto diário não é global: defina também um teto de gasto no console do provedor do modelo.
- A política de conteúdo permite script embutido (`'unsafe-inline'`), que o Next usa nas páginas estáticas. Fechar isso exige nonce e renderização a cada pedido.
- Não há autenticação nem trilha de auditoria; em um produto com dados reais seriam os primeiros itens.

## Estrutura

```
src/lib/dados.ts        base fictícia, gerada com semente fixa
src/lib/motor.ts        somas e indicadores (funções puras)
src/lib/fatos.ts        fato = número + fórmula + insumos + confiança
src/lib/sinais.ts       detecção de sinais do briefing
src/lib/promo.ts        simulador de promoção, curva de desconto e verba de empate
src/lib/metas.ts        meta do mês e projeção de fechamento
src/lib/carteira.ts     PDVs em risco, por dinheiro em jogo
src/lib/sql.ts          a mesma conta do motor, em SQL
src/lib/verificador.ts  barreira entre o texto da IA e a tela
src/lib/ferramentas.ts  ferramentas do agente
src/lib/protecao.ts     origem, corpo e limite de uso das rotas
src/app/api/            rotas que falam com o modelo e verificação de saúde
e2e/                    testes de ponta a ponta
src/app/*/page.tsx      telas
src/components/         folha de prova, gráficos em SVG, controles
```

Sem biblioteca de gráficos nem de componentes: SVG e CSS escritos à mão, para o código gerado ficar legível de ponta a ponta.

## Publicar

Funciona em qualquer hospedagem de Next.js. Na Vercel: importar o repositório e, se quiser a IA ligada, definir `ANTHROPIC_API_KEY` nas variáveis de ambiente. `/api/saude` responde à verificação de saúde da hospedagem.

## Sobre o desenho

A interface segue práticas observadas na coleção de referências [open-ui](https://github.com/21ar/open-ui): superfície branca e arejada, um único acento, o valor em destaque que acompanha o cursor no gráfico em vez de uma caixa de dica, controles em pílula e um assistente com uma decisão por tela. Teclado, leitor de tela e movimento reduzido são tratados em todas as telas.

---

**In English.** Praça is a portfolio demo of an analytics and AI portal for the sales team of a beverage distributor, built on 100% synthetic data. All figures come from a deterministic, tested TypeScript engine; the language model only writes prose from pre-computed facts, cites its sources, and has every number checked by code before it reaches the screen. It runs fully without an API key, in a rules-only mode that the UI labels as such.
