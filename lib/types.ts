import type { SpecialExpense } from "./projections";
import type { CustomCat } from "./categories";
import type { Percurso } from "./percursos";

export interface Tx {
  id: string;
  date: string; // YYYY-MM-DD
  description: string;
  amount: number; // negativo = saída
  category: string;
  review: boolean; // precisa da sua revisão
  manual?: boolean; // lançado por você, não veio do extrato
  card?: boolean; // compra da fatura do cartão (não mexe no saldo da conta)
  installment?: string; // "3/10" quando é parcelado
  note?: string; // anotação sua
  splitFrom?: string; // pedaço de uma transação dividida (chave da original, para o extrato não duplicar)
}

export interface FatherEntry {
  id: string;
  txId?: string; // veio de um lançamento: o crédito acompanha o gasto dele
  date: string;
  description: string;
  amount: number; // + pai te passou crédito, − você usou em nome dele
  balanceAfter: number; // negativo = pai te deve
}

/** Regra de classificação. `pattern` já normalizado; `sign` 0 = qualquer. */
export interface Rule {
  pattern: string;
  category: string;
  sign: 1 | -1 | 0;
  learned?: boolean;
}

/** Conta fixa editável. `match` = palavra que aparece no extrato quando paga. */
export interface Bill {
  id: string;
  name: string;
  amount: number;
  match: string;
  atSource: boolean; // já sai do salário: não entra na projeção
  day?: number; // dia do vencimento (sem isso, o app descobre pelo extrato)
  from?: string; // YYYY-MM: parcelamento começa aqui
  until?: string; // YYYY-MM: última parcela (sem isso é conta fixa para sempre)
}

/** Tudo que é gosto seu: nada disso fica fixo no código. */
export interface Prefs {
  name: string; // como o app te chama
  hideOnStart: boolean; // abrir com os valores escondidos
  avgMonths: number; // meses usados nas médias ("seu ritmo", áreas)
  economyPct: number; // cenário Econômico: % abaixo do teto
  areasCount: number; // quantas áreas "Pela minha média" cria
  alertPct: number; // avisar quando a área passar desse % do plano
  backupDays: number; // lembrar do backup depois de tantos dias
  countReceivables: boolean; // o que te devem conta no "meu dinheiro"
  countInvoices: boolean; // a fatura do cartão em aberto desconta do "meu dinheiro"
  anim: boolean; // animações e gráficos 3D
  splash: boolean; // animação de abertura (planeta e órbita) ao abrir o app
  cores?: { meu?: string; devem?: string; pai?: string }; // cores (#rrggbb) que você escolheu para o dinheiro
  birth: string; // data de nascimento (YYYY-MM-DD), para as metas por idade
  returnPct: number; // retorno esperado ao ano, para as metas de longo prazo
  payday: number; // dia do salário (0 = descobrir pelo extrato)
  countCripto: boolean; // cripto entra no "meu dinheiro"
  autoCotacao: boolean; // atualiza os preços das moedas ao abrir a aba Cripto
  logos?: boolean; // mostra o logo das lojas no extrato (busca pela internet o ícone do site)
}

export interface Config {
  prefs: Prefs;
  lojas?: Record<string, string>; // descrição normalizada -> site que você escolheu para o logo ("" = sem logo)
  salary: number;
  bills: Bill[];
  goalAmount: number;
  goalDeadline: string; // YYYY-MM
  accountBalance: number; // saldo da conta (inclui o crédito do pai)
  balanceDate: string; // de quando é o saldo acima
  stmtDate?: string; // fechamento do último extrato importado (lançar na mão não mexe nele)
  rendaFixa: number; // valor acumulado do CDB na data abaixo
  rendaFixaDate: string; // quando esse valor foi conferido no app do C6
  cdb: {
    pctCdi: number; cdiAnnual: number; principal: number; since?: string; // principal e since valem na data da última conferência
    moves?: CdbMove[]; // aplicações e resgates depois da conferência, cada um rende a partir da sua data
    checks?: { date: string; app: number; c6: number; name?: string }[]; // o que o app calculou vs o que o C6 mostrou
    tranches?: CdbTranche[]; // aplicações (quando existem, mandam no cálculo)
  };
  cdiDaily: Record<string, number>; // CDI de cada dia útil (% ao dia), do Banco Central
  fatherCreditStart: number;
  salaryReceivedMonth: string; // YYYY-MM em que o salário já caiu
  specialExpenses: SpecialExpense[];
  customCats: CustomCat[]; // categorias que você criou
  envelopes: Envelope[]; // divisão do teto por categoria
  envelopeOverrides: Record<string, Record<string, number>>; // mês -> id -> valor
  billsPaid: Record<string, string[]>; // mês -> ids de contas marcadas como pagas
  lock: { on: boolean; pinHash: string; credId: string }; // trava do app
  dismissedRecurring: string[]; // sugestões de conta fixa que você recusou
  dismissedPrices?: string[]; // avisos de "conta mudou de preço" que você recusou ("id:valor")
  invoices: Invoice[]; // faturas do cartão importadas
}

/** Fatura do cartão: o total vira dívida até o pagamento aparecer no extrato. */
export interface Invoice {
  id: string;
  due: string; // vencimento YYYY-MM-DD
  total: number;
  paidManual?: boolean; // você marcou como paga
}

/** Envelope do teto: um pedaço do quanto dá para gastar no mês. */
export interface Envelope {
  id: string;
  label: string;
  cats: string[]; // vazio = tudo que não está em outro envelope
  share: number; // fatia do teto (0 a 1), usada quando não há ajuste do mês
}

/** Meta com prazo. `net` acompanha o "meu dinheiro", `weight` o peso, `count` um número que você atualiza. */
export interface Goal {
  id: string;
  title: string;
  icon: string;
  kind: "net" | "weight" | "count";
  unit: string; // "R$", "kg", "páginas"…
  start: number;
  startDate: string; // YYYY-MM-DD
  target: number;
  deadline: string; // YYYY-MM-DD
  log?: { date: string; value: number }[]; // count: progresso acumulado a cada atualização
  returnPct?: number; // net: retorno esperado ao ano (senão o padrão de Ajustes)
}

/** Uma coisa para comparar com o peso levantado. */
export interface Coisa { nome: string; plural: string; emoji: string; kg: number }
export interface Agua {
  metaMl: number; // por dia
  horarios: string[]; // "12:00": a meta do dia é dividida igual entre eles (lembretes)
  copoMl: number; // tamanho do botão rápido
  log: Record<string, number>; // dia -> ml bebidos
}
export interface Alvos {
  objetivo?: string; // "bulking_limpo", "cutting"... ou "personalizado" (ver OBJETIVOS em life.ts)
  cardioMin: number; // minutos de cardio por semana
  series: Record<string, number>; // grupo muscular -> séries por semana
}
export interface Cardio { tipo: string; min: number }
export interface Routine {
  id: string;
  name: string;
  exercises: string[];
  focus?: string; // ênfase do dia (ex.: peito)
  minutes?: number; // tempo que você tem para treinar
  cardio?: Cardio; // cardio previsto (ex.: bike 20 min)
  group?: string; // grupo muscular (senão sai do que a rotina treina)
}
export interface Workout {
  id: string;
  date: string;
  routineId?: string;
  note?: string;
  cardio?: Cardio; // o que você fez de cardio
  sets: { ex: string; kg: number; reps: number; aq?: boolean; dir?: { kg: number; reps: number } }[]; // aq = aquecimento: não conta como série válida; dir = lado direito no exercício unilateral (kg/reps ficam sendo o esquerdo)
  nome?: string; // nome do treino quando a rotina dele não existe mais
  pend?: string[]; // exercícios do treino que ainda não têm série anotada (continuam ali ao editar)
}
/** O que muda num dia da semana em relação à rotina (ex.: sábado com ênfase em ombro). */
export interface DayExtra { focus?: string; minutes?: number; cardio?: Cardio; extra?: string[] }

export interface Corrida {
  id: string;
  date: string;
  km: number;
  seg: number; // tempo em movimento, em segundos
  parciais?: number[]; // ritmo (segundos por km) de cada km; o último pode ser um km incompleto; 0 = não anotado
  elevKm?: number[]; // subida (+) ou descida (−) de cada km, m
  percursoId?: string;
  elev?: number; // ganho de elevação, m
  fc?: number; // batimentos médios
  fcMax?: number;
  segTotal?: number; // tempo total, contando as paradas
  kcal?: number;
  cad?: number; // cadência média, passos por minuto
  hora?: string; // "06:30"
  esforco?: number; // de 1 (muito leve) a 10 (no limite)
  nota?: string;
}
export interface PlanoCorrida {
  inicio?: string; // quando o plano começou
  prova?: string; // dia da meia maratona
  dias?: number[]; // dias da semana de corrida (0 domingo)
  destinos?: { nome: string; km: number }[];
  semSatelite?: boolean;
  ritmoLeve?: number; // seg/km que você escolheu (sem isso, sai das suas corridas)
  metaMeia?: number; // tempo que quer fazer na meia, em segundos
}

/** Treino: peso, agenda da semana, rotinas e o que você fez em cada dia. */
export interface Fit {
  weights: { date: string; kg: number }[];
  days: Record<string, string>; // "0" domingo … "6" sábado → id da rotina ("" = treino sem rotina); ausente = descanso
  dayExtra?: Record<string, DayExtra>; // ajustes de cada dia (ênfase, tempo, cardio, exercícios a mais)
  unilateral?: Record<string, boolean>; // exercício (nome normalizado) anotado com esquerdo e direito separados
  semPredefinidos?: boolean; // os treinos pré-definidos antigos já foram tirados
  coisas?: Coisa[]; // comparações de peso que você criou
  corridas?: Corrida[];
  corda?: { metaMin: number; log: { date: string; seg: number; pulos?: number }[] }; // pular corda, um registro por dia
  percursos?: Percurso[]; // percursos que você desenhou
  corrida?: PlanoCorrida; // prova, dias de corrida e comparações de distância
  exGroups?: Record<string, string>; // grupo muscular dos exercícios que você criou
  agua?: Agua; // meta de água e o que você bebeu
  alvos?: Alvos; // metas semanais de cardio e de séries por grupo muscular
  time: string; // "18:00", só para a agenda
  routines: Routine[];
  workouts: Workout[];
}

/**
 * Uma aplicação de renda fixa (CDB, LCI…), como aparece no C6: cada uma tem a sua data,
 * a sua taxa (% do CDI) e o seu imposto. O total é a soma delas.
 */
export interface CdbTranche {
  id: string;
  name: string; // "CDB C6 Limite Garantido"
  date: string; // dia da aplicação (esse dia já rende)
  principal: number; // quanto está aplicado nela
  pct: number; // % do CDI desta aplicação
  due?: string; // vencimento
  isento?: boolean; // LCI/LCA: sem imposto de renda
  checkDate?: string; // conferência com o C6: `checkValue` já inclui o CDI até este dia
  checkValue?: number;
  closed?: string; // resgatada por inteiro neste dia
  txId?: string; // lançamento que originou a aplicação
}

/** Dinheiro que entrou (+) ou saiu (−) do CDB numa data. */
export interface CdbMove { date: string; amount: number; txId?: string; principal?: number } // principal: quanto muda o total aplicado (no resgate é proporcional)

/** Alguém te deve. Os pagamentos vão abatendo até zerar. */
export interface Receivable {
  id: string;
  person: string;
  description: string;
  amount: number; // total devido
  date: string; // quando começou a dever
  payments: { date: string; amount: number; txId?: string }[];
}

/** Uma posição de preço variável: quanto você tem, o custo médio e o preço de agora. */
export interface Cripto {
  id: string;
  symbol: string; // "SOL"
  name: string; // "Solana"
  qty: number; // quantidade que você tem
  avgCost: number; // custo médio por unidade (R$), como o app da corretora mostra
  price?: number; // último preço por unidade (R$)
  priceAt?: string; // quando o preço foi atualizado (ISO)
  hist?: { date: string; value: number }[]; // valor da posição ao fim de cada dia atualizado
  desde?: string; // dia em que você pôs (a posição inicial)
  compras?: { id: string; date: string; qty: number; pago: number }[]; // compras depois da posição inicial
  alvo?: { lucroPct?: number; perdaPct?: number }; // avisar quando o resultado chegar nesses %
}

export interface Data {
  version: 1;
  txs: Tx[];
  father: FatherEntry[];
  receivables?: Receivable[]; // quem te deve (backup antigo não tem)
  goals?: Goal[]; // metas de vida
  fit?: Fit; // treino
  cripto?: Cripto[]; // criptomoedas e outros investimentos de preço variável
  rules: Rule[];
  config: Config;
  lastBackup: string | null;
}

// Formato devolvido pelo parser de texto.
export interface ParsedTransaction {
  date: string;
  description: string;
  amount: number;
}
