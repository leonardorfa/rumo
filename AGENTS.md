# AGENTS.md: regras para quem mexe neste projeto

Leia também o `HANDOFF.md` (contexto e pendências) e o `README.md` (como rodar).

## Regra de ouro: todo bug corrigido ganha um teste de regressão

1. Escreva o teste em `checks/selfcheck.ts`, no bloco "regressões" (ou perto do assunto). Ele tem que falhar sem a correção e passar com ela.
2. Rode `npm run check` e confirme que tudo passa.
3. Acrescente uma linha na tabela abaixo: data, o que quebrou, causa e o que o teste protege.
4. Só considere o bug resolvido depois dos três passos acima. Se for impossível automatizar, escreva aqui o motivo.

## Regras do projeto

- Nenhum dado pessoal no código nem no repositório (senha do PDF, nomes, CPF, nascimento, metas, treino, valores de CDB e cripto, locais de gasto). Esses dados ficam só em arquivos privados do usuário, importados no app.
- Só saem do aparelho: o CDI do Banco Central, a pergunta opcional ao Gemini, os prints do Strava que você escolher ler (também Gemini, com a sua chave), a cotação da Coinbase (só o símbolo da moeda, ligável em Mais) e os pedidos de imagem de satélite ao Esri (desligável no percurso).
- Nomes de exercício nunca se juntam sozinhos: juntar exige ação explícita. Renomear dentro de um treino muda só aquele treino por padrão.
- Série de aquecimento (`aq`) não conta como série válida (semana, recorde, evolução); use `validas()`.
- Abdômen foi retirado a pedido do usuário. Não recriar.
- Emoji: só a corrida fica sem (pedido do usuário). Nas outras telas, inclusive nas comparações de peso, pode.
- Campos de tempo são sempre separados (horas, minutos, segundos): o teclado numérico do iPhone não tem ":".
- Comparações de peso se revezam a cada dia (`sementeDoDia`), para não repetir sempre a mesma.
- Toda sessão do plano mostra o ritmo ideal de cada km (`kmDaSessao`, ritmos em `ritmosDe`, ajustáveis).
- Cartão da corrida em imagem: `lib/cartao.ts` (desenho próprio, sem marca de terceiros).
- Plano de corrida é sempre por distância (km e metros), nunca por minuto: pedido do usuário.
- Percurso novo só com caminho mapeado e conferido sobre o satélite; nunca o contorno do terreno.
- Corrida: contas em `lib/corrida.ts`, traçados em `lib/percursos.ts` (OpenStreetMap; o Guará II é a volta inteira pela Av. Contorno), mapa sem biblioteca em `components/MapaSat.tsx`.
- Tudo que for novo é personalizável e entra no backup (o backup é o objeto `Data` inteiro).
- Publicar com `npm run publicar` (GitHub Pages, endereço com prefixo `/rumo`). O Netlify não é mais usado.
- Sem caminhos absolutos para arquivos (`/fonts/...`): usar o prefixo `NEXT_PUBLIC_BASE_PATH`.
- Janelas (`Sheet`) vão para o `<body>` por portal; nunca prender uma janela fixa dentro de um cartão com animação.
- Visual (nov/2026): vidro escuro com brilho. Cores e vidros ficam em tokens em `app/globals.css` (`--card-glass`, `--line`, `--s1` a `--s6`); gráficos usam `<defs>` direto dentro do Recharts; a abertura do app (`components/Abertura.tsx`) respeita "reduzir movimento" e a preferência em Mais.
- Peças do painel reutilizáveis ficam em `components/Destaques.tsx` (`StatCard`, `RingTile`, `Ring`, `Pill`, `Brilho`): use nas telas novas em vez de recriar cartões.
- Não existem treinos pré-definidos: só o treino livre e as rotinas que o usuário criar (`lib/predefinidos.ts` tira os antigos). Não recriar modelos prontos.
- As cores do dinheiro (seu, quem te deve, pai) são do usuário: usar `--barra-meu`, `--barra-devem`, `--barra-pai` (`lib/cores.ts`), nunca cor fixa nessas partes.
- Antes de publicar: `npm run check` e `npm run build`.

## Registro de regressões

| Data | O que quebrou | Causa | Teste (em `checks/selfcheck.ts`) |
|---|---|---|---|
| 2026-11-29 | Não dava para digitar os segundos do tempo da corrida no iPhone | O tempo era um campo só ("25:30") com teclado numérico, que não tem dois-pontos | "o tempo tem campo próprio de segundos", "nenhum campo de corrida pede dois-pontos", "cada km tem minutos e segundos" |
| 2026-11-29 | Os emojis das comparações de peso e das outras telas sumiram | O pedido era tirar emoji só da corrida e foi aplicado no app todo | "toda comparação de peso tem desenho", "corrida sem emoji" |
| 2026-11-29 | Percursos de corrida cortavam mato, beira d'água e trilho do metrô; Águas Claras cruzava o próprio caminho | Os traçados eram o contorno do terreno no mapa (ou o contorno externo de toda a malha), não uma pista | "o traçado segue as curvas da pista", "parques sem pista mapeada ficam de fora", "volta precisa fechar" |
| 2026-11-29 | No computador, a lista aberta dos menus ficava em branco no tema escuro (só a opção sob o mouse aparecia) | As opções herdavam texto claro e o fundo translúcido `--fill`, que a lista nativa pinta como claro | "a lista dos menus tem fundo e texto do tema", "--card é cor sólida em todos os temas" |
| 2026-11-29 | Renomear um exercício num treino antigo mudava todos; criar um exercício forçava juntar com um parecido | O lápis do treino renomeava o histórico inteiro, nome já existente juntava sem confirmar e o botão de criar sumia quando havia parecido | "nome de outro exercício não junta sem confirmar", "dentro de um treino o padrão é trocar só nele", "criar exercício não pergunta para juntar nem esconde o botão Criar" |
| 2026-11-16 | Colunas do gráfico de categorias ficaram invisíveis no visual novo | Os degradês estavam dentro de um componente próprio e o Recharts ignora filhos desconhecidos (o `fill="url(#...)"` apontava para nada) | "defs dos gráficos não podem estar dentro de um componente" |
| 2026-11-16 | Marca de "feito" branca sobre o verde-água claro do tema escuro quase não aparecia | `bg-ok text-white` com a nova cor `--ok` | "bg-ok com texto branco" |
| 2026-11-15 | Com uma janela aberta, rolar fazia a página de trás rolar e a janela ficava torta (iPhone) | Nada travava a rolagem do `<body>` | "Sheet trava a rolagem da página de trás", "a janela não passa a rolagem para a página" |
| 2026-11-15 | Treino livre voltava com exercícios de um rascunho antigo e salvava rascunho e exercícios sem série | O rascunho usava a mesma chave para todo treino sem rotina e o treino livre guardava `pend` | `rascunhoChave` (null no livre), "treino livre começa sem exercícios" e "treino livre, objetivos e exercícios parecidos" |
| 2026-11-14 | Fatura do C6 sem total e sem vencimento, e o pagamento da fatura entrava como compra | A fatura atual traz "Data do vencimento: 01 de Novembro" (sem ano), o total como "Pagamento total" e o pagamento como "Inclusao de Pagamento" | "fatura formato atual do C6" |
| 2026-11-14 | Extrato novo não atualizava o saldo da conta e ganhava uma entrada falsa com o valor do saldo | O C6 mudou o formato ("Saldo no dia da exportação" e "15/10/2026 a 14/11/2026 R$ …"); o leitor só conhecia "Saldo do dia •" e leu a linha do período como transação | "extrato formato novo do C6" (saldo, data, sem entrada falsa e limpeza de quem já importou) |
| 2026-11-14 | Janela da senha do PDF aparecia no meio da página e escurecia só um cartão (iPhone) | A janela `fixed` ficava presa ao cartão animado | "Sheet precisa ir para o <body> (portal)" |
| 2026-11-14 | Fonte do app não carregava no GitHub Pages | `url("/fonts/...")` sem o prefixo do endereço | "CSS não pode ter url() absoluta", "a fonte precisa usar o prefixo" |
| 2026-11-14 | Calendário do iPhone não importava os lembretes | `.ics` sem quebra de linha no fim e sem `METHOD` | ".ics termina com CRLF", ".ics com METHOD:PUBLISH" |
| 2026-11-14 | Importar PDF travava para sempre no iPhone | Leitura sem limite de tempo e dependente de Web Worker | "pdfToText precisa ter limite de tempo geral", "leitura sem Web Worker", "o aviso de erro mostra a etapa" |
| 2026-11-14 | Janelas ficavam abertas ou escuras depois do seletor de arquivos | O iOS pausa os temporizadores que fechavam a janela | "Sheet limpa o que sobrou ao voltar do seletor de arquivos" |
| 2026-11-11 | Texto preto nos gráficos no modo escuro | Tooltip do Recharts usa preto sem `itemStyle` | "tooltip dos gráficos usa a cor do tema" |
| 2026-11-13 | Barra de limite do mês não mudava com o cenário (Econômico, Ritmo) | A barra usava só o teto | "teto, ritmo e econômico têm limites diferentes", "Metas e Início leem o mesmo cenário escolhido" |
| 2026-11-12 | Treino salvo perdia os exercícios sem série anotada | `saveWorkout` descartava exercícios sem repetições | "pend" em "água, treino, metas e cripto" e em "regressões" |
| 2026-11-10 | CDI mostrava "sem internet" quando o Banco Central ainda não tinha o dia novo | O 404 do BCB era tratado como falta de internet | "cdi bcb" |
| 2026-11-10 | Saldo e total contavam fatura paga e confundiam o sinal do crédito do pai | Fatura sempre descontada; sinal do pai ambíguo | "saldo e partes", "pai pendente" |
