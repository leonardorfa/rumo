# AGENTS.md: regras para quem mexe neste projeto

Leia também o `HANDOFF.md` (contexto e pendências) e o `README.md` (como rodar).

## Regra de ouro: todo bug corrigido ganha um teste de regressão

1. Escreva o teste em `checks/selfcheck.ts`, no bloco "regressões" (ou perto do assunto). Ele tem que falhar sem a correção e passar com ela.
2. Rode `npm run check` e confirme que tudo passa.
3. Acrescente uma linha na tabela abaixo: data, o que quebrou, causa e o que o teste protege.
4. Só considere o bug resolvido depois dos três passos acima. Se for impossível automatizar, escreva aqui o motivo.

## Regras do projeto

- Nenhum dado pessoal no código nem no repositório (senha do PDF, nomes, CPF, nascimento, metas, treino, valores de CDB e cripto, locais de gasto). Esses dados ficam só em arquivos privados do usuário, importados no app.
- Só saem do aparelho: o CDI do Banco Central, a pergunta opcional ao Gemini, os prints do Strava que você escolher ler (também Gemini, com a sua chave), a cotação da Coinbase (só o símbolo da moeda, ligável em Mais), os pedidos de imagem de satélite ao Esri (desligável no percurso) e os logos das lojas, pedidos ao serviço de ícones do Google só com o domínio da marca (desligável em Mais > Configurações).
- Logo de loja nunca em PIX ou transferência para pessoa (`lib/lojas.ts`); você corrige ou tira o logo na própria transação.
- Nomes de exercício nunca se juntam sozinhos: juntar exige ação explícita. Renomear dentro de um treino muda só aquele treino por padrão.
- Recorde (`recordesDe`): carga maior que a de antes, ou mais repetições numa carga já feita (ou maior); os dois juntos contam os dois. A corrida e a aba Corrida ficam; a aba Treino não mostra água nem cardio semanal.
- Exercício unilateral: `dir` guarda o lado direito e `kg`/`reps` o esquerdo; um par conta como uma série. Volume e recordes usam `volumeDe` e `ladosDe`, nunca `kg * reps` direto.
- Série de aquecimento (`aq`) não conta como série válida (semana, recorde, evolução); use `validas()`.
- Abdômen foi retirado a pedido do usuário. Não recriar.
- Modo fantasia (Mais > Personalizar, `lib/demo.ts`, `fantasiaOn`/`setFantasia` em `lib/store.ts`): troca todos os dados por números inventados só na memória; nada é gravado, não entra em ponto de volta nem em backup/planilha, e a trava (PIN) e as cores continuam as do usuário. Toda tela nova precisa ler dados por `getData`/`useData` para entrar no modo.
- Pular corda (aba Corda no Treino): contas em `lib/corda.ts`, tela em `components/Corda.tsx`, dados em `fit.corda`. Os widgets do iPhone são do app do Claude e não leem os dados do Órbita.
- Emoji: a corrida fica sem (pedido do usuário) e nas comparações de peso eles ficam. No visual do redesenho, categorias, navegação e botões usam desenhos de linha (`components/Icones.tsx`); emoji que o usuário escolher para categoria ou meta é respeitado.
- Campos de tempo são sempre separados (horas, minutos, segundos): o teclado numérico do iPhone não tem ":".
- Comparações de peso se revezam a cada dia (`sementeDoDia`), para não repetir sempre a mesma.
- Toda sessão do plano mostra o ritmo ideal de cada km (`kmDaSessao`, ritmos em `ritmosDe`, ajustáveis).
- Cartão da corrida em imagem: `lib/cartao.ts` (desenho próprio, sem marca de terceiros).
- Plano de corrida é sempre por distância (km e metros), nunca por minuto: pedido do usuário.
- Percurso novo só com caminho mapeado e conferido sobre o satélite; nunca o contorno do terreno.
- Corrida: contas em `lib/corrida.ts`, traçados em `lib/percursos.ts` (OpenStreetMap; o Guará II é a volta inteira pela Av. Contorno), mapa sem biblioteca em `components/MapaSat.tsx`.
- Tudo que for novo é personalizável e entra no backup (o backup é o objeto `Data` inteiro).
- Publicar com `npm run publicar` (GitHub Pages, endereço com prefixo `/rumo`). O Netlify não é mais usado.
- O projeto se chama Órbita (pasta `orbita`, pacote `orbita`). O endereço `/rumo` e as chaves `financas:v1` e `rumo-*` do `localStorage` ficam: mudar apaga os dados e o app instalado no iPhone.
- Sem caminhos absolutos para arquivos (`/fonts/...`): usar o prefixo `NEXT_PUBLIC_BASE_PATH`.
- Janelas (`Sheet`) vão para o `<body>` por portal; nunca prender uma janela fixa dentro de um cartão com animação.
- Visual (redesenho): azul-marinho calmo, cartões sólidos sem borda luminosa; azul e violeta só como destaque. Cores e vidros ficam em tokens em `app/globals.css` (`--card-glass`, `--line`, `--s1` a `--s6`); gráficos usam `<defs>` direto dentro do Recharts; a abertura do app (`components/Abertura.tsx`) respeita "reduzir movimento" e a preferência em Mais.
- Número digitado passa sempre por `lerNumero` (`lib/format.ts`); mudança de dados feita por toque usa `act` (com Desfazer), e `update` só para digitação contínua.
- O botão + (`AcoesFab`) lança dinheiro e treino (`LancarTreino`: rotina, livre, corrida, corda e peso). Botão fixo no pé de janela usa a classe `.rodape`.
- Comparação com o mês anterior usa `mesAnterior` (até o mesmo dia quando o mês está andando).
- Peças do painel reutilizáveis ficam em `components/Destaques.tsx` (`StatCard`, `RingTile`, `Ring`, `Pill`, `Brilho`): use nas telas novas em vez de recriar cartões.
- O código não traz valores pessoais: `DEFAULT_CONFIG` começa zerado; os testes usam dados fictícios próprios.
- Conferir telas também com 320 px de largura e no tema claro.
- Não existem treinos pré-definidos: só o treino livre e as rotinas que o usuário criar (`lib/predefinidos.ts` tira os antigos). Não recriar modelos prontos.
- As cores do dinheiro (seu, quem te deve, pai) são do usuário: usar `--barra-meu`, `--barra-devem`, `--barra-pai` (`lib/cores.ts`), nunca cor fixa nessas partes.
- Antes de publicar: `npm run check` e `npm run build`.

## Registro de regressões

| Data | O que quebrou | Causa | Teste (em `checks/selfcheck.ts`) |
|---|---|---|---|
| 2026-12-22 | “Desfazer” tocado depois de sair do modo fantasia gravava os números inventados por cima dos reais | O desfazer guardava o estado sem saber em que modo estava | "desfazer não grava a fantasia nos dados reais" |
| 2026-12-22 | Se os dados gravados não abrissem, o app começava vazio e a primeira alteração apagava tudo | `read()` engolia o erro; uma transação sem descrição já bastava | "dados que não abrem são guardados e volta a última cópia boa", "transação sem descrição e lista faltando não derrubam os dados" |
| 2026-12-22 | Com o app aberto em duas abas, uma apagava o que a outra gravou | A memória nunca era relida quando outra aba salvava | "outra aba gravou: esta relê antes de gravar por cima" |
| 2026-12-22 | 12.5 digitado com ponto virava 125 (peso, valor, taxa) | Treze campos tiravam todo ponto como se fosse milhar | "número com ponto decimal não vira milhar" |
| 2026-12-22 | Duas compras iguais no mesmo dia viravam uma; lançamento manual igual ao do extrato sumia dos dois lados | A importação comparava por existência, não por quantidade, e incluía os manuais que ela mesma ia tirar | "duas compras iguais...", "compra dividida não volta...", "lançamento manual igual ao do extrato..." |
| 2026-12-22 | Toda compra da fatura ganhava uma parcela falsa (12/11) | A data era lida como número da parcela | "a data da compra na fatura não vira parcela" |
| 2026-12-22 | Apagar ou corrigir a entrada de quem pagou deixava a dívida quitada | O pagamento por pessoa não guardava qual entrada era | "apagar a entrada de quem pagou reabre a dívida, e corrigir acompanha" |
| 2026-12-22 | O gráfico do patrimônio dava um salto falso no mês atual | Meses passados não contavam cripto nem o que te deviam | "patrimônio dos meses passados conta cripto e o que te deviam" |
| 2026-12-22 | No começo do mês todo gasto parecia ter caído | Mês pela metade comparado com o anterior inteiro | "mês andando compara com o anterior até o mesmo dia" |
| 2026-12-22 | Trocar a categoria para CDB fazia o dinheiro sumir do total | Só a importação criava a aplicação | "trocar a categoria para CDB cria a aplicação..." |
| 2026-12-22 | CDB parava de render depois de 400 dias úteis sem CDI novo | A contagem de dias tinha um limite fixo | "CDB com mais de 400 dias úteis continua rendendo" |
| 2026-12-22 | Segundo treino do dia não comparava com o primeiro e repetia o dia no gráfico | Só contava como “antes” o dia anterior | "segundo treino do dia olha o primeiro..." |
| 2026-12-22 | Juntar exercícios perdia o esquerdo/direito; o grupo mudava com maiúscula ou acento | As duas listas eram procuradas pelo nome exato | "juntar exercícios leva a marca...", "o grupo do exercício não depende..." |
| 2026-12-22 | Fechar um treino editado perdia as mudanças sem avisar; desligar E/D apagava o lado direito ao salvar | A confirmação só valia para treino novo; o lado direito dependia só do botão | "treino editado pergunta antes de fechar e o lado direito digitado não some" |
| 2026-12-22 | Modo fantasia: a busca do CDI atrasava a dos dados reais, listas fora de ordem e a faixa cobria os títulos | A hora da busca é compartilhada; os exemplos saíam do mais novo para o mais velho; faixa fixa sem espaço | "modo fantasia não busca o CDI...", "a faixa do modo fantasia não cobre os títulos" |
| 2026-12-22 | Lançar gasto, parcela, voz e crédito do pai não tinham “Desfazer”; quem só anota treino não via o botão + | Usavam `update` direto; “vazio” só olhava dinheiro | "lançar gasto, parcela, voz... têm Desfazer", "quem só tem treino também vê o botão +" |
| 2026-12-22 | Seta dos menus sumida, conteúdo aparecendo embaixo do botão fixo das janelas, legenda da meta sobre o eixo, eixo com números quebrados, rosca somando 99%, textos fracos no tema claro | Regra de CSS posterior; o `sticky` para antes do respiro da janela; escala sem arredondar; cores claras demais | "a seta dos menus...", "rodapé das janelas...", "eixo dos gráficos...", "texto do tema claro tem contraste..." |
| 2026-12-22 | Peso do aquecimento não era salvo; série nova não repetia o lado direito (e copiava o aquecimento); exercício E/D podia voltar como lado único; o Progresso não mostrava as cargas por treino nem o histórico do peso | Série sem repetições era descartada ao salvar; `+ série` copiava só kg/reps do último item; o aviso E/D dependia só do botão; a tabela do Progresso só tinha maior carga, 1RM e volume | "aquecimento só com o peso é salvo", "série nova repete esquerdo e direito", "série nova copia a última série válida", "salvar com os dois lados marca o exercício...", "o progresso mostra as cargas de cada treino", "o progresso mostra o histórico do peso" |
| 2026-12-08 | Ao abrir um treino não dava para saber qual recorde ele bateu; o histórico de cargas não aparecia ao tocar no exercício no Plano | O troféu só mostrava a contagem; a janela do exercício no Plano só editava o nome | "abrir um treino mostra quais recordes ele bateu", "no Plano, tocar no exercício mostra as cargas" |
| 2026-12-05 | Recorde só olhava a carga; a janela de escolher exercício deixava a página aparecer embaixo (iPhone com teclado); "Cardio 0 de 90" e água sobrando na aba Treino | Recorde comparava só o maior kg; a janela tinha a altura da área visível e o teclado deixava uma faixa sem fundo; painel e metas traziam cardio e água | "carga maior ... é recorde", "mesma carga com mais repetições é recorde", "subiu carga e repetições", "a janela cobre a tela toda", "a aba Treino não mostra água nem cardio 0 de 90" |
| 2026-11-29 | Na tela pequena os valores do cartão principal, as contas fixas e a legenda da rosca se atropelavam; título longo espremia o "Fechar"; a seta de abrir parecia a letra v | Colunas fixas e estreitas demais; seta escrita como caractere que a fonte não tem | "quatro partes do dinheiro viram duas colunas", "valor e situação da conta fixa ficam um sobre o outro", "título comprido não espreme o Fechar", "a seta de abrir é um desenho" |
| 2026-11-29 | A janela de uma corrida rolava para o lado | Um trecho final mais rápido que o km mais rápido fazia a barra passar de 100% | "nunca passa de 100%" |
| 2026-11-29 | Queda aparecia como "▼ -7%" | Seta e sinal de menos juntos | "depois da seta para baixo vai o número sem o sinal" |
| 2026-11-29 | Cada tecla relia todas as cópias antigas (travadas) e, sem espaço no aparelho, o salvamento falhava | `setData` abria a lista de pontos de volta a cada alteração e não abria mão deles quando faltava espaço | "salvar não relê os pontos de volta a cada alteração", "sem espaço, abre mão de um ponto de volta antes de desistir" |
| 2026-11-29 | A meta aparecia sempre como "Meta de dezembro" | Mês escrito fixo no texto | "o mês da meta não é fixo" |
| 2026-11-29 | A trava podia trancar o app para sempre; PIN de 7 ou 8 números acusava erro antes de terminar | Dava para ligar a trava sem PIN nem Face ID; a conferência acusava erro no 6º número | "ligada sem PIN e sem Face ID não tranca", "ainda não acusa erro", "ligar a trava sem PIN pede para criar o PIN" |
| 2026-11-29 | Rotina criada com nome de treino antigo ("Perna") sumia ao reabrir | A limpeza dos treinos prontos rodava em instalações novas | "a rotina criada por você continua depois de reabrir" |
| 2026-11-29 | Restaurar backup substituía treino e metas sem perguntar; o código público trazia valores pessoais como padrão | A confirmação só olhava transações; `DEFAULT_CONFIG` tinha números reais | "só treino também conta: restaurar pergunta antes", bloco "início neutro e restauração" |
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
