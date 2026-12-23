import { localDay } from "./format";
import type { Data, Tx } from "./types";

/**
 * Modo fantasia: números inventados em todas as áreas, para mostrar o app a alguém sem expor os seus valores.
 * Nada daqui vai para o aparelho: fica só na memória e some ao desligar. Só a trava (PIN) e as preferências
 * visuais continuam as suas, para o app não abrir sem a trava e para manter as suas cores.
 */
const iso = (off: number) => { const d = new Date(); d.setDate(d.getDate() + off); return localDay(d); };

export function demoData(real: Data): Data {
  const hoje = localDay();
  const mes = hoje.slice(0, 7);
  let n = 0;
  const id = (p: string) => `demo-${p}${++n}`;
  const tx = (off: number, description: string, amount: number, category: string): Tx => ({ id: id("t"), date: iso(off), description, amount, category, review: false });

  const txs: Tx[] = [];
  for (const m of [0, 30, 60]) {
    txs.push(tx(-m - 2, "SALARIO EMPRESA EXEMPLO", 5200, "income_salary"));
    txs.push(tx(-m - 3, "STREAMING EXEMPLO", -39.9, "fixed_streaming"));
    txs.push(tx(-m - 4, "ACADEMIA EXEMPLO", -99, "fixed_smartfit"));
    txs.push(tx(-m - 5, "MERCADO BOM PRECO", -312.4, "var_food"));
    txs.push(tx(-m - 7, "POSTO EXEMPLO", -180, "var_fuel"));
    txs.push(tx(-m - 8, "RESTAURANTE SABOR", -86.5, "var_delivery"));
    txs.push(tx(-m - 10, "APLICATIVO DE TRANSPORTE", -34.2, "var_transport"));
    txs.push(tx(-m - 12, "BAR DA ESQUINA", -118, "var_bar"));
    txs.push(tx(-m - 14, "FARMACIA SAUDE", -62.9, "var_health"));
    txs.push(tx(-m - 16, "MERCADO BOM PRECO", -254.8, "var_food"));
    txs.push(tx(-m - 18, "INGRESSO SHOW", -140, "var_show"));
    txs.push(tx(-m - 20, "LOJA DE ROUPAS", -189.9, "var_clothes"));
    txs.push(tx(-m - 22, "CONTA DE LUZ", -145.3, "var_home"));
    txs.push(tx(-m - 24, "APLICACAO CDB", -500, "savings_cdb"));
  }

  let saldoPai = 0;
  const father = [
    [-50, "Crédito que o pai passou", 600], [-38, "Combustível do pai", -180], [-25, "Farmácia do pai", -75.5], [-12, "Mercado do pai", -210], [-4, "Crédito que o pai passou", 300],
  ].map(([off, description, amount]) => {
    saldoPai = Math.round((saldoPai + (amount as number)) * 100) / 100;
    return { id: id("p"), date: iso(off as number), description: description as string, amount: amount as number, balanceAfter: saldoPai };
  });

  const ex = { peito: ["Supino reto", "Crucifixo", "Tríceps corda"], costas: ["Puxada alta", "Remada curvada", "Rosca direta", "Rosca unilateral"], pernas: ["Agachamento", "Leg press", "Cadeira extensora"] };
  const rot = [
    { id: "demo-r1", name: "Peito e tríceps", exercises: ex.peito, focus: "peito", minutes: 60 },
    { id: "demo-r2", name: "Costas e bíceps", exercises: ex.costas, focus: "costas", minutes: 60 },
    { id: "demo-r3", name: "Pernas", exercises: ex.pernas, focus: "pernas", minutes: 60 },
  ];
  const workouts = [] as NonNullable<Data["fit"]>["workouts"];
  for (let sem = 5; sem >= 0; sem--) {
    const base = -sem * 7;
    const prog = 5 - sem; // a carga sobe com o tempo
    workouts.push({ id: id("w"), date: iso(base - 6), routineId: "demo-r1", sets: [
      { ex: "Supino reto", kg: 20, reps: 12, aq: true }, ...[0, 1, 2].map(() => ({ ex: "Supino reto", kg: 40 + prog * 2.5, reps: 10 })),
      ...[0, 1, 2].map(() => ({ ex: "Crucifixo", kg: 14 + prog, reps: 12 })), ...[0, 1, 2].map(() => ({ ex: "Tríceps corda", kg: 25 + prog, reps: 12 })),
    ] });
    workouts.push({ id: id("w"), date: iso(base - 4), routineId: "demo-r2", sets: [
      ...[0, 1, 2].map(() => ({ ex: "Puxada alta", kg: 45 + prog * 2.5, reps: 10 })), ...[0, 1, 2].map(() => ({ ex: "Remada curvada", kg: 35 + prog * 2, reps: 10 })),
      ...[0, 1].map(() => ({ ex: "Rosca unilateral", kg: 10 + prog * 0.5, reps: 10, dir: { kg: 10 + prog * 0.5, reps: 9 } })),
    ] });
    workouts.push({ id: id("w"), date: iso(base - 2), routineId: "demo-r3", sets: [
      { ex: "Agachamento", kg: 30, reps: 12, aq: true }, ...[0, 1, 2].map(() => ({ ex: "Agachamento", kg: 60 + prog * 5, reps: 8 })),
      ...[0, 1, 2].map(() => ({ ex: "Leg press", kg: 120 + prog * 10, reps: 12 })),
    ] });
  }
  const weights = Array.from({ length: 10 }, (_, i) => ({ date: iso(-63 + i * 7), kg: Math.round((82 - i * 0.6) * 10) / 10 }));
  const corridas = [-1, -3, -6, -8, -10, -13].map((off, i) => ({ id: id("c"), date: iso(off), km: [5, 6.2, 4.5, 7, 5.5, 8][i], seg: [1650, 2050, 1480, 2380, 1830, 2760][i] })).reverse();
  const corda = { metaMin: 10, log: [-1, -2, -3, -5, -6].map((off) => ({ date: iso(off), seg: 600 - (off % 3) * 60, pulos: 900 })).reverse() };

  return {
    ...real,
    txs,
    father,
    receivables: [{ id: id("a"), person: "Amigo", description: "Jantar", amount: 120, date: iso(-15), payments: [{ date: iso(-5), amount: 40 }] }],
    goals: [
      { id: id("g"), title: "Viagem", icon: "🏝️", kind: "net", unit: "R$", start: 0, startDate: iso(-120), target: 15000, deadline: iso(240) },
      { id: id("g"), title: "Peso", icon: "⚖️", kind: "weight", unit: "kg", start: 82, startDate: iso(-63), target: 76, deadline: iso(120) },
      { id: id("g"), title: "Livros do ano", icon: "📚", kind: "count", unit: "livros", start: 0, startDate: `${mes.slice(0, 4)}-01-01`, target: 12, deadline: `${mes.slice(0, 4)}-12-31`, log: [{ date: iso(-60), value: 3 }, { date: iso(-10), value: 6 }] },
    ],
    fit: { weights, days: { "1": "demo-r1", "3": "demo-r2", "5": "demo-r3" }, time: "18:00", routines: rot, workouts, corridas, corda },
    cripto: [
      { id: id("k"), symbol: "BTC", name: "Bitcoin", qty: 0.01, avgCost: 250000, price: 262000, priceAt: new Date().toISOString(), desde: iso(-200) },
      { id: id("k"), symbol: "SOL", name: "Solana", qty: 4, avgCost: 280, price: 322, priceAt: new Date().toISOString(), desde: iso(-150) },
    ],
    rules: [],
    config: {
      ...real.config,
      prefs: { ...real.config.prefs, name: "Alex", birth: "1996-05-10" },
      lojas: {},
      salary: 5200,
      bills: [
        { id: "demo-b1", name: "Streaming", amount: 39.9, match: "STREAMING", atSource: false, day: 8 },
        { id: "demo-b2", name: "Academia", amount: 99, match: "ACADEMIA", atSource: false, day: 10 },
        { id: "demo-b3", name: "Internet", amount: 110, match: "INTERNET", atSource: false, day: 15 },
      ],
      goalAmount: 15000,
      goalDeadline: `${mes.slice(0, 4)}-12`,
      accountBalance: 3480.55,
      balanceDate: hoje,
      stmtDate: hoje,
      rendaFixa: 0,
      rendaFixaDate: hoje,
      cdb: { pctCdi: 101.5, cdiAnnual: 15, principal: 0, tranches: [
        { id: "demo-c1", name: "CDB Exemplo", date: iso(-220), principal: 5000, pct: 100 },
        { id: "demo-c2", name: "CDB Exemplo 2", date: iso(-90), principal: 3000, pct: 102 },
      ] },
      cdiDaily: real.config.cdiDaily,
      fatherCreditStart: 0,
      salaryReceivedMonth: mes,
      specialExpenses: [],
      customCats: [],
      envelopeOverrides: {},
      billsPaid: {},
      dismissedRecurring: [],
      invoices: [],
    },
    lastBackup: new Date().toISOString(),
  };
}
