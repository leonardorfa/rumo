// npm run check — falha alto se a lógica de dinheiro quebrar.
import assert from "assert";
import { parseStatementText } from "../lib/text-parser";
import { classify, normalize, prettyName } from "../lib/classifier";
import { parseInvoiceText } from "../lib/invoice";
import { typeOf } from "../lib/categories";
import { forecast30, netWorthHistory, priceChanges, recurringSuggestions, safeToSpend, savingsRate, categoryTable } from "../lib/insights";
import { toCsv } from "../lib/backup";
import { addParcelamento, billActive, cdbNet, irRate, parcela, projectionInput, rendaFixaNow } from "../lib/store";
import { DEFAULT_CONFIG as CONFIG_DO_APP, addManual, deleteTx, editManual, splitTx, envelopeBudgets, fatherBalance, fatherMove, fatherSet, importInvoice, importParsed, myMoney, parseBackup, recategorize, resetEnvelopes, setEnvelopeAmount, toggleBillPaid } from "../lib/store";
import type { Data } from "../lib/types";

// Configuração fictícia dos testes: o app começa neutro, e as contas precisam de números para serem conferidas.
const DEFAULT_CONFIG: Data["config"] = {
  ...CONFIG_DO_APP,
  salary: 2270,
  goalAmount: 15000,
  goalDeadline: "2026-12",
  bills: [
    { id: "spotify", name: "Streaming", amount: 40.9, match: "SPOTIFY", atSource: false },
    { id: "claude", name: "Assinatura", amount: 120, match: "ANTHROPIC", atSource: false },
    { id: "academia", name: "Academia", amount: 149.05, match: "EVOLVE", atSource: false },
  ],
  specialExpenses: [{ month: 10, amount: 100, description: "Anuidade" }],
  envelopes: [
    { id: "bar", label: "Bar e saídas", cats: ["var_bar"], share: 0.36 },
    { id: "shows", label: "Shows e eventos", cats: ["var_show"], share: 0.16 },
    { id: "comida", label: "Comida e delivery", cats: ["var_food", "var_delivery"], share: 0.16 },
    { id: "igreja", label: "Igreja e doações", cats: ["var_church"], share: 0.1 },
    { id: "amigos", label: "Transferência p/ amigos", cats: ["var_friends"], share: 0.08 },
    { id: "barbearia", label: "Barbearia", cats: ["var_barber"], share: 0.06 },
    { id: "resto", label: "Resto", cats: [], share: 0.08 },
  ],
};

// Trecho no formato do PDF do C6 (nomes inventados).
const C6 = `Período • 11 de dezembro de 2025 até 10 de janeiro de 2026
Saldo do dia • 10 de janeiro de 2026 • R$ 6.684,70
Dezembro 2025 ( 11/12/2025 - 31/12/2025 ) Entradas: R$ 5.195,00 • Saídas: R$ 2.620,14
Data Data
lançamento contábil Tipo Descrição Valor
11/12 11/12 Saída PIX Pix enviado para ACADEMIA X -R$ 303,07
Saldo do dia 11/12/25 R$ 6.981,93
12/12 12/12 Entrada PIX Pix recebido de FULANO PAI R$ 3.000,00
16/12 18/12 Débito de Cartão EBN*SPOTIFY CURITIBA BRA -R$ 40,90
20/12 20/12 Saída PIX Pix enviado para AMIGA Y -R$ 360,00
20/12 20/12 Devolução PIX Devol recebida pix de AMIGA Y R$ 360,00
Janeiro 2026 ( 01/01/2026 - 10/01/2026 ) Entradas: R$ 0,00 • Saídas: R$ 155,00
05/01 05/01 Débito de Cartão BAR DO ZE BRASILIA BRA -R$ 85,00
06/01 06/01 Débito de Cartão LOJA NOVA LTDA BRASILIA BRA -R$ 50,00
07/01 07/01 Débito de Cartão LOJA NOVA LTDA BRASILIA BRA -R$ 20,00`;

const p = parseStatementText(C6);
assert.equal(p.closingBalance, 6684.7, "saldo do dia do cabeçalho");
assert.equal(p.statementDate, "2026-01-10", "data do fim do período");
assert.equal(p.transactions.length, 8, "resumo e saldos diários não viram transação");
assert.equal(p.transactions[0].date, "2025-12-11", "dezembro fica no ano anterior ao fim do período");
assert.equal(p.transactions[5].date, "2026-01-05");
assert.equal(p.transactions[0].amount, -303.07);
assert.equal(p.transactions[1].amount, 3000);
assert.ok(!/\d{2}\/\d{2}/.test(p.transactions[2].description), "segunda data some da descrição");

assert.equal(normalize("16/12 Débito de Cartão EBN*SPOTIFY CURITIBA BRA"), "EBN*SPOTIFY CURITIBA");
assert.equal(prettyName("Débito de Cartão BREAD KING UBERABA UBERABA BRA"), "Bread King Uberaba");
assert.equal(classify("Pix enviado para PAROQUIA SAO JOSE", -9, []).category, "var_church");
assert.equal(classify("Devol recebida pix de AMIGA", 360, []).category, "income_refund");
const pai = { pattern: "FULANO PAI", category: "income_fathers", sign: 1 as const };
assert.equal(classify("Pix recebido de FULANO PAI", 3000, [pai]).category, "income_fathers");
assert.equal(classify("Pix enviado para FULANO PAI", -10, [pai]).review, true, "regra respeita o sinal");

// Importação: saldo do dia vira o saldo da conta; reimportar não duplica.
let d: Data = { version: 1, txs: [], father: [], rules: [pai], config: { ...DEFAULT_CONFIG }, lastBackup: null };
let r = importParsed(d, p.transactions, p.closingBalance, p.statementDate);
d = r.data;
assert.equal(d.config.accountBalance, 6684.7);
assert.equal(d.config.balanceDate, "2026-01-10");
// Extrato mais antigo não rebaixa o saldo mais novo.
const old = importParsed(d, [{ date: "2025-11-03", description: "Pix enviado para X", amount: -10 }], 100, "2025-11-05");
assert.equal(old.data.config.accountBalance, 6684.7, "extrato antigo não sobrescreve saldo");
assert.equal(old.stats.closingApplied, false);
assert.equal(old.stats.imported, 1, "mas entra como histórico");
assert.equal(r.stats.imported, 8);
assert.equal(d.txs.find((t) => t.amount === 3000)!.category, "income_fathers");
assert.equal(d.txs.filter((t) => t.category === "passthrough").length, 2, "360 enviado e devolvido = repasse");
r = importParsed(d, parseStatementText(C6).transactions, null);
assert.equal(r.stats.imported, 0, "reimportar o mesmo extrato não duplica");

// Autodidata: corrigir uma aplica nas iguais e vale para a próxima.
const loja = d.txs.find((t) => t.amount === -50)!;
const rc = recategorize(d, loja.id, "var_shopping", true);
assert.equal(rc.applied, 1, "aplicou na outra compra da mesma loja");
assert.equal(classify("08/01 Débito de Cartão LOJA NOVA LTDA BRASILIA BRA", -9, rc.data.rules).category, "var_shopping");

// Crédito do pai negativo soma ao meu dinheiro.
d = { ...d, config: { ...d.config, accountBalance: 1000, rendaFixa: 500 } };
d = fatherSet(d, 300);
assert.equal(myMoney(d), 1000 - 300 + 500);
d = fatherMove(d, -800, "Usei em nome dele");
assert.equal(myMoney(d), 1000 + 500 + 500, "pai deve 500: soma");

// Senha do PDF no backup volta à parte e não fica dentro dos dados.
const b = parseBackup(JSON.stringify({ ...d, pdfPassword: "123" }));
assert.equal(b.pdfPassword, "123");
assert.ok(!("pdfPassword" in b.data), "senha não entra nos dados nem em backups futuros");

// ---- fatura do cartão ----
const FATURA = `Fatura do cartão C6
Vencimento 10/10/2026
Total da fatura R$ 1.234,56
Limite disponível R$ 3.000,00
Data Descrição Valor
12 SET UBER *TRIP SAO PAULO R$ 24,50
15/09 IFD*IFOOD R$ 38,90
18 SET AMAZON BR 3/10 R$ 120,00
20 SET ESTORNO COMPRA -R$ 10,00
PAGAMENTO RECEBIDO -R$ 500,00`;
const inv = parseInvoiceText(FATURA);
assert.equal(inv.dueDate, "2026-10-10", "vencimento");
assert.equal(inv.total, 1234.56, "total da fatura");
assert.equal(inv.purchases.length, 4, "resumo e pagamento recebido não são compra");
assert.equal(inv.purchases[0].date, "2026-09-12", "data 12 SET");
assert.equal(inv.purchases[0].amount, -24.5, "compra é saída");
assert.equal(inv.purchases[2].installment, "3/10", "parcela lida");
assert.equal(inv.purchases[3].amount, 10, "estorno é entrada");

// Compras da fatura entram sem mexer no saldo da conta.
const antes = d.config.accountBalance;
const inv2 = importInvoice(d, inv.purchases);
assert.equal(inv2.data.config.accountBalance, antes, "fatura não mexe no saldo");
assert.equal(inv2.imported, 4);
assert.ok(inv2.data.txs.every((t) => !t.card || t.amount !== 0));
assert.equal(importInvoice(inv2.data, inv.purchases).imported, 0, "reimportar fatura não duplica");
// Pagar a fatura não conta como gasto novo (senão contava duas vezes).
assert.equal(classify("PGTO FAT CARTAO C6", -1234.56, []).category, "pay_card");
assert.equal(typeOf("pay_card"), "passthrough");

// ---- envelopes ----
let e = inv2.data;
const teto = 600;
assert.equal(Object.values(envelopeBudgets(e, "2026-09", teto)).reduce((a, b) => a + b, 0), 600, "fatias somam o teto");
e = setEnvelopeAmount(e, "2026-09", "shows", 0, teto);
e = setEnvelopeAmount(e, "2026-09", "bar", 312, teto);
assert.equal(envelopeBudgets(e, "2026-09", teto).shows, 0, "tirou tudo de shows");
assert.equal(envelopeBudgets(e, "2026-09", teto).bar, 312, "e pôs em bar");
assert.equal(envelopeBudgets(e, "2026-10", teto).shows, Math.round(600 * 0.16), "outro mês fica no padrão");
e = resetEnvelopes(e, "2026-09");
assert.equal(envelopeBudgets(e, "2026-09", teto).shows, Math.round(600 * 0.16), "voltou ao padrão");

// ---- conta fixa marcada na mão ----
e = toggleBillPaid(e, "2026-09", "spotify");
assert.deepEqual(e.config.billsPaid["2026-09"], ["spotify"]);
e = toggleBillPaid(e, "2026-09", "spotify");
assert.deepEqual(e.config.billsPaid["2026-09"], [], "desmarca também");

// ---- gasto do pai desconta do crédito dele sozinho ----
let f: Data = { version: 1, txs: [], father: [], rules: [], lastBackup: null,
  config: { ...DEFAULT_CONFIG, accountBalance: 1000, fatherCreditStart: 0 } };
f = fatherSet(f, 300, "Pai me passou");
const meuAntes = myMoney(f);
f = addManual(f, { date: "2026-09-10", description: "Boleto do pai", amount: -200, category: "fathers_expense" });
assert.equal(fatherBalance(f), 100, "gasto do pai sai do crédito dele");
assert.equal(f.config.accountBalance, 800, "e sai da conta");
assert.equal(myMoney(f), meuAntes, "meu dinheiro não muda: era dinheiro dele");

// sem crédito sobrando, o pai passa a dever (crédito meu)
f = addManual(f, { date: "2026-09-11", description: "Outro boleto do pai", amount: -500, category: "fathers_expense" });
assert.equal(fatherBalance(f), -400, "estourou o crédito: ele fica devendo");
assert.equal(myMoney(f), meuAntes, "o que ele deve continua sendo meu");

// entrada do pai soma ao crédito
f = addManual(f, { date: "2026-09-12", description: "Pix do pai", amount: 1000, category: "income_fathers" });
assert.equal(fatherBalance(f), 600, "entrada do pai vira crédito dele");
assert.equal(myMoney(f), meuAntes, "entrada dele não é minha");

// apagar o lançamento desfaz o crédito
const alvo = f.txs.find((t) => t.description === "Pix do pai")!;
f = deleteTx(f, alvo.id);
assert.equal(fatherBalance(f), -400, "apagou o lançamento, sumiu do crédito");

// reclassificar para gasto do pai também mexe no crédito, e voltar atrás desfaz
f = addManual(f, { date: "2026-09-13", description: "Mercado", amount: -100, category: "var_market" });
const mercado = f.txs.find((t) => t.description === "Mercado")!;
f = recategorize(f, mercado.id, "fathers_expense", false).data;
assert.equal(fatherBalance(f), -500, "virou gasto do pai");
f = recategorize(f, mercado.id, "var_market", false).data;
assert.equal(fatherBalance(f), -400, "voltou a ser meu");
assert.equal(f.father.filter((e) => e.txId === mercado.id).length, 0, "não sobra lançamento órfão");

// compra na fatura não mexe no crédito (quem debita é o pagamento da fatura)
const fCard = importInvoice(f, [{ date: "2026-09-14", description: "Farmácia do pai", amount: -90 }]).data;
assert.equal(fatherBalance(fCard), -400, "compra no cartão fica fora do crédito");

// ---- apagar lançamento manual devolve o dinheiro; editar corrige ----
let g: Data = { version: 1, txs: [], father: [], rules: [], lastBackup: null,
  config: { ...DEFAULT_CONFIG, accountBalance: 1000, bills: [], fatherCreditStart: 0 } };
g = addManual(g, { date: "2026-09-10", description: "Almoço", amount: -50, category: "var_food" });
assert.equal(g.config.accountBalance, 950);
g = editManual(g, g.txs[0].id, { date: "2026-09-10", description: "Almoço", amount: -80, category: "var_food", note: "com a galera" });
assert.equal(g.config.accountBalance, 920, "editar troca o valor sem contar duas vezes");
assert.equal(g.txs.length, 1);
assert.equal(g.txs[0].note, "com a galera");
g = deleteTx(g, g.txs[0].id);
assert.equal(g.config.accountBalance, 1000, "apagar devolve o dinheiro");

// ---- dividir: parte minha, parte do pai ----
let h = importParsed(g, [{ date: "2026-09-12", description: "Pix enviado para LOJA X", amount: -300 }], null).data;
const orig = h.txs.find((t) => t.amount === -300)!;
const saldoAntes = h.config.accountBalance;
h = splitTx(h, orig.id, [{ amount: -100, category: "var_shopping" }, { amount: -200, category: "fathers_expense" }]);
assert.equal(h.txs.filter((t) => t.splitFrom).length, 2, "virou dois pedaços");
assert.equal(h.config.accountBalance, saldoAntes, "dividir não mexe no saldo");
assert.equal(fatherBalance(h), -200, "a parte do pai foi para o crédito dele");
assert.throws(() => splitTx(h, h.txs[0].id, [{ amount: -1, category: "var_food" }, { amount: -1, category: "var_food" }]), "pedaços têm que somar o total");
const reimport = importParsed(h, [{ date: "2026-09-12", description: "Pix enviado para LOJA X", amount: -300 }], null);
assert.equal(reimport.stats.imported, 0, "o extrato não traz a original de volta");

// ---- dá para gastar: o menor entre teto e conta ----
const hoje = new Date(2026, 8, 20);
let s1: Data = { ...g, txs: [], config: { ...g.config, accountBalance: 300, bills: [{ id: "x", name: "Academia", amount: 100, match: "ACADEMIA", atSource: false }] } };
let st = safeToSpend(s1, 800, hoje);
assert.equal(st.livre, 200, "teto 800, mas na conta só 300 − 100 da academia");
assert.ok(st.pelaConta);
s1 = { ...s1, config: { ...s1.config, accountBalance: 5000 } };
st = safeToSpend(s1, 800, hoje);
assert.equal(st.livre, 800, "com dinheiro sobrando, manda o teto");
assert.equal(st.dias, 11);

// ---- recorrência ----
const tx = (date: string, description: string, amount: number, category = "var_shopping") =>
  ({ id: date + description, date, description, amount, category, review: false });
let rr: Data = { ...g, txs: [
  tx("2026-07-08", "NETFLIX.COM", -39.9), tx("2026-08-08", "NETFLIX.COM", -39.9), tx("2026-09-08", "NETFLIX.COM", -44.9),
  ...[1, 8, 15, 22].flatMap((dd) => ["07", "08"].map((m) => tx(`2026-${m}-${String(dd).padStart(2, "0")}`, "UBER TRIP", -18))),
  tx("2026-09-05", "RESTAURANTE Y", -80),
], config: { ...g.config, bills: [] } };
const rec = recurringSuggestions(rr, "2026-09");
assert.deepEqual(rec.map((x) => x.name), ["Netflix.com"], "Netflix sim, Uber semanal e gasto único não");
assert.equal(rec[0].amount, 44.9, "sugere o valor mais recente");
rr = { ...rr, config: { ...rr.config, bills: [{ id: "n", name: "Netflix", amount: 39.9, match: "NETFLIX", atSource: false }] } };
assert.equal(recurringSuggestions(rr, "2026-09").length, 0, "já é conta fixa: não sugere");
assert.deepEqual(priceChanges(rr, "2026-09").map((p) => p.novo), [44.9], "avisa que a Netflix subiu");
// recusar o aviso de preço: some, e só volta se o valor mudar de novo
{
  const recusado = require("../lib/store").dismissPrice(rr, "n", 44.9) as Data;
  assert.equal(priceChanges(recusado, "2026-09").length, 0, "aviso de preço recusado não volta");
  const outroPreco = { ...recusado, txs: [...recusado.txs, tx("2026-09-20", "NETFLIX.COM", -49.9)] };
  assert.deepEqual(priceChanges(outroPreco, "2026-09").map((p) => p.novo), [49.9], "avisa de novo se o preço mudar outra vez");
}

// ---- próximos 30 dias ----
let fc: Data = { ...g, txs: [tx("2026-08-05", "SALARIO", 2270, "income_salary")],
  config: { ...g.config, accountBalance: 1000, salary: 2270, specialExpenses: [], bills: [{ id: "n", name: "Netflix", amount: 40, match: "NETFLIX", atSource: false }] } };
const f30 = forecast30(fc, 0, hoje);
assert.equal(f30.points.length, 31);
assert.equal(f30.points[0].value, 1000, "começa no que é seu hoje");
assert.deepEqual(f30.events.map((e) => [e.date, e.label]), [["2026-10-05", "Salário"], ["2026-10-10", "Netflix"]], "salário dia 5, conta dia 10");
assert.equal(f30.points[30].value, 1000 + 2270 - 40, "com teto zero, só entram salário e conta");

// ---- categorias, patrimônio, poupança, planilha ----
const ct = categoryTable([tx("2026-09-02", "A", -50, "var_bar"), tx("2026-08-02", "B", -20, "var_bar")], "2026-09");
assert.deepEqual(ct, [{ key: "var_bar", value: 50, prev: 20 }]);
const nw = netWorthHistory(fc, 3, hoje);
assert.equal(nw[nw.length - 1].value, Math.round(myMoney(fc)), "o último ponto é o de hoje");
assert.equal(nw[0].value, Math.round(myMoney(fc)), "sem nada depois de julho, julho = hoje");
assert.equal(savingsRate([tx("2026-09-05", "S", 2000, "income_salary"), tx("2026-09-06", "B", -500, "var_bar")], "2026-09").pct, 75);
assert.ok(toCsv(h).split("\n")[1].startsWith("12/09/2026;"), "planilha em dd/mm/aaaa");

function localIso(base: Date, deltaDays: number) {
  const x = new Date(base.getFullYear(), base.getMonth(), base.getDate() + deltaDays);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}

// ---- CDB: CDI real do Banco Central + IR regressivo ----
let c: Data = { ...g, config: { ...g.config, accountBalance: 0, rendaFixa: 10000, rendaFixaDate: "2026-09-18",
  cdb: { pctCdi: 100, cdiAnnual: 13.65, principal: 10000, since: localIso(new Date(2026, 8, 24), -100) },
  cdiDaily: { "2026-09-21": 0.05, "2026-09-22": 0.05 } } };
const qui = new Date(2026, 8, 24, 10);
// seg e ter com a taxa do BC; qua (23) ainda sem taxa publicada usa a última; hoje (24) não conta
assert.equal(rendaFixaNow(c, qui), Math.round(10000 * 1.0005 ** 3 * 100) / 100, "CDI real + último conhecido");
assert.equal(rendaFixaNow(c, new Date(2026, 8, 19, 10)), 10000, "no dia seguinte à conferência (sábado) ainda não rendeu");
assert.deepEqual([180, 181, 360, 361, 720, 721].map(irRate), [22.5, 20, 20, 17.5, 17.5, 15], "tabela do IR");
const net = cdbNet(c, qui);
assert.equal(net.aliquota, 22.5, "100 dias: 22,5%");
assert.equal(net.ir, Math.round((net.bruto - 10000) * 0.225 * 100) / 100, "IR só sobre o rendimento");
assert.equal(net.liquido, Math.round((net.bruto - net.ir) * 100) / 100);
c = { ...c, config: { ...c.config, cdb: { ...c.config.cdb, since: undefined } } };
assert.equal(cdbNet(c, qui).aliquota, 22.5, "sem data: a alíquota mais alta");

// ---- parcelamento ----
let pc: Data = { ...g, txs: [], config: { ...g.config, bills: [], specialExpenses: [], accountBalance: 5000, goalDeadline: "2026-12" } };
pc = addParcelamento(pc, { name: "Celular", parcela: 100, from: "2026-09", until: "2026-12", match: "MAGALU" });
const cel = pc.config.bills[0];
assert.ok(billActive(cel, "2026-12") && !billActive(cel, "2027-01") && !billActive(cel, "2026-08"), "só entre a primeira e a última");
assert.deepEqual(parcela(cel, "2026-10"), { n: 2, total: 4 });
const pin = projectionInput(pc, new Date(2026, 8, 20));
assert.equal(pin.fixedCosts, 0, "parcela não é conta fixa para sempre");
assert.equal(pin.specialExpenses.filter((e) => e.description === "Celular").length, 4, "set a dez na projeção");
assert.equal(safeToSpend(pc, 8000, hoje).aPagar, 100, "a parcela do mês fica separada");
assert.ok(forecast30(pc, 0, hoje).events.some((e) => e.label === "Celular (2/4)"), "aparece nos próximos 30 dias");

console.log("selfcheck ok");

// ---- lançar falando ----
{
  const { parseFala, learnFromFala } = require("../lib/voice") as typeof import("../lib/voice");
  const qua = new Date(2026, 9, 1, 12);
  const f1 = parseFala("Gastei 50 reais em sorvete", [], [], qua)!;
  assert.deepEqual([f1.amount, f1.description, f1.category, f1.date], [-50, "Sorvete", "var_food", "2026-10-01"]);
  assert.equal(parseFala("gastei R$ 32,90 no ifood ontem", [], [], qua)!.category, "var_delivery");
  assert.equal(parseFala("gastei R$ 32,90 no ifood ontem", [], [], qua)!.date, "2026-09-30");
  assert.equal(parseFala("paguei 1.250 reais e 50 centavos de aluguel", [], [], qua)!.amount, -1250.5);
  assert.equal(parseFala("gastei 99 reais numa coisa", [], [], qua)!.category, null, "99 reais não é Uber 99");
  const f2 = parseFala("recebi 200 do meu pai", [], [], qua)!;
  assert.deepEqual([f2.amount, f2.category], [200, "income_fathers"]);
  assert.equal(parseFala("paguei 80 de remédio pro meu pai", [], [], qua)!.category, "fathers_expense");
  assert.equal(parseFala("uber 18 reais", [], [], qua)!.amount, -18);
  assert.equal(parseFala("gastei 2 mil numa viagem", [], [], qua)!.amount, -2000);
  assert.equal(parseFala("oi tudo bem", [], [], qua), null, "sem valor não lança");
  const f3 = parseFala("comprei um celular de 1200 reais em 12 vezes", [], [], qua)!;
  assert.deepEqual([f3.parcelas, f3.description, f3.category], [{ n: 12, total: 1200, parcela: 100 }, "Celular", "var_tech"]);
  assert.equal(parseFala("paguei 80 de remédio", [], [], qua)!.description, "Remédio", "mantém acento");
  assert.deepEqual(parseFala("tênis em 5x, parcela de 80", [], [], qua)!.parcelas, { n: 5, total: 400, parcela: 80 });
  // aprende: "sorvete" corrigido para Bar passa a cair em Bar
  const regras = learnFromFala([], "Sorvete", -50, "var_bar");
  assert.equal(parseFala("gastei 12 em sorvete", regras, [], qua)!.category, "var_bar");
}
console.log("fala ok");
{
  // CDB sem data (versão antiga) passa a render a partir de hoje
  const { parseBackup: pb } = require("../lib/store") as typeof import("../lib/store");
  const semData = JSON.stringify({ version: 1, txs: [], father: [], rules: [], lastBackup: null, config: { rendaFixa: 17000 } });
  assert.ok(pb(semData).data.config.rendaFixaDate, "CDB sem data ganha data");
}
console.log("cdb sem data ok");
{
  // ---- fatura do cartão: compra vira dívida na hora, pagamento quita ----
  const S = require("../lib/store") as typeof import("../lib/store");
  let fz: import("../lib/types").Data = { version: 1, txs: [], father: [], rules: [], lastBackup: null,
    config: { ...DEFAULT_CONFIG, accountBalance: 1000, bills: [], fatherCreditStart: 0, rendaFixa: 0, prefs: { ...S.DEFAULT_PREFS, countInvoices: true } } };
  const antes = S.myMoney(fz);
  fz = S.importInvoice(fz, [{ date: "2026-09-20", description: "LOJA A", amount: -300 }, { date: "2026-09-22", description: "LOJA B", amount: -100 }],
    { due: "2026-10-10", total: 400 }).data;
  assert.equal(S.myMoney(fz), antes - 400, "fatura nova já sai do meu dinheiro");
  assert.equal(fz.config.accountBalance, 1000, "mas a conta só muda quando paga");
  // reimportar a mesma fatura não duplica a dívida
  fz = S.importInvoice(fz, [{ date: "2026-09-20", description: "LOJA A", amount: -300 }], { due: "2026-10-10", total: 400 }).data;
  assert.equal(S.cardDebt(fz), 400);
  // pagamento aparece no extrato: sai da conta e a dívida some (sem contar duas vezes)
  fz = S.importParsed(fz, [{ date: "2026-10-09", description: "PGTO FAT CARTAO C6", amount: -400 }], null).data;
  assert.equal(S.cardDebt(fz), 0, "paga");
  assert.equal(S.myMoney(fz), antes - 400, "o total continua certo depois de pagar");
  // pagamento parcial deixa o resto em aberto; marcar como paga zera
  let pz = S.importInvoice({ ...fz, txs: [] }, [{ date: "2026-10-20", description: "LOJA C", amount: -500 }], { due: "2026-11-10", total: 500 }).data;
  pz = S.importParsed(pz, [{ date: "2026-11-08", description: "PGTO FAT CARTAO C6", amount: -200 }], null).data;
  assert.equal(S.invoiceOpen(pz, pz.config.invoices.find((i) => i.due === "2026-11-10")!), 300, "pagou parte");
  pz = S.toggleInvoicePaid(pz, pz.config.invoices.find((i) => i.due === "2026-11-10")!.id);
  assert.equal(S.invoiceOpen(pz, pz.config.invoices.find((i) => i.due === "2026-11-10")!), 0, "marcada paga");
}
console.log("fatura ok");
{
  // ---- projeção: gasto do mês não conta duas vezes; simulador por área ----
  const S = require("../lib/store") as typeof import("../lib/store");
  const P = require("../lib/projections") as typeof import("../lib/projections");
  const out = new Date(2026, 9, 3, 12);
  const tx = (date: string, amount: number, category: string) => ({ id: date + category + amount, date, description: category, amount, category, review: false });
  let pj: import("../lib/types").Data = { version: 1, father: [], rules: [], lastBackup: null, txs: [
      tx("2026-07-10", -600, "var_bar"), tx("2026-07-12", -200, "var_food"),
      tx("2026-08-10", -900, "var_bar"), tx("2026-08-12", -300, "var_food"),
      tx("2026-09-10", -600, "var_bar"), tx("2026-09-12", -100, "var_food"), tx("2026-09-15", -50, "var_barber"),
    ], config: { ...DEFAULT_CONFIG, accountBalance: 10000, bills: [], specialExpenses: [], salary: 2000, goalAmount: 12000, goalDeadline: "2026-12", fatherCreditStart: 0, rendaFixa: 0 } };
  const teto0 = P.computeScenarios(S.projectionInput(pj, out))[0];
  assert.ok(Math.abs(teto0.finalBalance - 12000) <= 4, "gastando o teto, fecha na meta");
  // gastou 300 hoje: sai do saldo, mas o teto do mês continua o mesmo
  const pj2 = S.addManual(pj, { date: "2026-10-03", description: "Bar", amount: -300, category: "var_bar" });
  const teto1 = P.computeScenarios(S.projectionInput(pj2, out))[0];
  assert.equal(teto1.monthlyVariable, teto0.monthlyVariable, "gasto do mês não derruba o teto duas vezes");
  assert.ok(Math.abs(teto1.finalBalance - 12000) <= 4);
  assert.equal(S.recentVariableAvg(pj, "2026-10"), Math.round((800 + 1200 + 750) / 3), "seu ritmo = média de 3 meses");
  assert.equal(P.computeScenarios(S.projectionInput(pj, out))[1].monthlyVariable, 917);
  // áreas pela média
  const av = S.categoryAverages(pj, "2026-10");
  assert.deepEqual(av, { var_bar: 700, var_food: 200, var_barber: 17 });
  const ev = S.envelopesFromHistory(pj, "2026-10").config.envelopes;
  assert.equal(ev[0].id, "var_bar", "a área onde mais gasta vem primeiro");
  assert.ok(Math.abs(ev.reduce((a, e) => a + e.share, 0) - 1) < 1e-9, "fatias somam 100%");
  assert.equal(ev[ev.length - 1].cats.length, 0, "tem a área 'Outros'");
  // plano = a média de cada área (o resto do teto fica guardado); acima do teto, corta na proporção
  const pm = S.envelopesFromHistory(pj, "2026-10", 5000);
  assert.deepEqual(S.envelopeBudgets(pm, "2026-11", 5000), { var_bar: 700, var_food: 200, var_barber: 17, resto: 0 });
  const corte = S.envelopesFromHistory(pj, "2026-10", 458.5);
  assert.equal(S.envelopeBudgets(corte, "2026-12", 458.5).var_bar, 350, "acima do teto: metade para todos");
}
console.log("projecao ok");
{
  // ---- personalização: médias, econômico, áreas, dia do salário e da conta ----
  const S = require("../lib/store") as typeof import("../lib/store");
  const P = require("../lib/projections") as typeof import("../lib/projections");
  const I = require("../lib/insights") as typeof import("../lib/insights");
  const tx = (date: string, amount: number, category: string) => ({ id: date + category + amount, date, description: category, amount, category, review: false });
  const base = { version: 1 as const, father: [], rules: [], lastBackup: null, txs: [
    tx("2026-04-10", -1200, "var_bar"), tx("2026-07-10", -600, "var_bar"), tx("2026-08-10", -900, "var_bar"), tx("2026-09-10", -600, "var_bar")],
    config: { ...DEFAULT_CONFIG, accountBalance: 10000, bills: [{ id: "b", name: "Academia", amount: 100, match: "", atSource: false, day: 22 }], specialExpenses: [], fatherCreditStart: 0, rendaFixa: 0 } };
  assert.equal(S.recentVariableAvg(base, "2026-10"), 700, "3 meses por padrão");
  const seis = { ...base, config: { ...base.config, prefs: { ...S.DEFAULT_PREFS, avgMonths: 6, economyPct: 50, payday: 7 } } };
  assert.equal(S.recentVariableAvg(seis, "2026-10"), 825, "6 meses: só conta mês que teve gasto");
  const sc = P.computeScenarios(S.projectionInput(seis, new Date(2026, 9, 3)));
  assert.equal(sc[2].monthlyVariable, Math.round(sc[0].monthlyVariable * 0.5), "econômico com o % escolhido");
  assert.equal(I.payday(seis), 7, "dia do salário escolhido");
  assert.equal(S.billDay(base, base.config.bills[0]), 22, "dia da conta escolhido");
}
console.log("prefs ok");
{
  const P = require("../lib/projections") as typeof import("../lib/projections");
  const inp = { effectiveBalance: 10000, salary: 2000, fixedCosts: 0, remainingMonths: 3, specialExpenses: [], goalAmount: 20000, startYear: 2026, startMonth: 10, skipFirstMonthSalary: false };
  assert.ok(P.calculateCeilingVariable(inp) < 0, "meta que não cabe");
  assert.equal(P.computeScenarios(inp)[0].monthlyVariable, 0, "teto nunca fica negativo (gasto negativo somaria dinheiro)");
  assert.equal(P.computeScenarios(inp)[0].finalBalance, 16000, "sem gastar: 10.000 + 3 salários");
  assert.equal(P.monthsToGoal(inp, 0), 5, "sem gastar: 5 meses de 2.000");
  assert.equal(P.monthsToGoal(inp, 1000), 10, "gastando 1.000: 10 meses");
  assert.equal(P.monthsToGoal(inp, 2000), null, "gasta tudo que ganha: nunca");
}
console.log("meta inviavel ok");
{
  // ---- a receber ----
  const S = require("../lib/store") as typeof import("../lib/store");
  const V = require("../lib/voice") as typeof import("../lib/voice");
  let r: import("../lib/types").Data = { version: 1, txs: [], father: [], rules: [], lastBackup: null,
    config: { ...DEFAULT_CONFIG, accountBalance: 1000, bills: [], fatherCreditStart: 0, rendaFixa: 0 } };
  const m0 = S.myMoney(r);
  // emprestou 100: sai da conta, mas continua sendo seu (alguém te deve)
  r = S.addReceivable(r, { person: "João", description: "Pizza", amount: 100, date: "2026-10-05", saiuDaConta: true });
  assert.equal(r.config.accountBalance, 900);
  assert.equal(S.myMoney(r), m0, "emprestar não diminui o que é seu");
  assert.equal(S.receivablesOpen(r), 100);
  // pagou 60: entra na conta e abate a dívida
  const id = r.receivables![0].id;
  r = S.payReceivable(r, id, { amount: 60, date: "2026-10-06", entrouNaConta: true });
  assert.equal(r.config.accountBalance, 960);
  assert.equal(S.receivableLeft(r.receivables![0]), 40, "faltam 40");
  assert.equal(S.myMoney(r), m0, "receber de volta também não muda o que é seu");
  assert.equal(r.txs.find((t) => t.category === "income_debt")!.description, "João pagou: Pizza");
  // não conta como renda nem gasto
  const { typeOf } = require("../lib/categories") as typeof import("../lib/categories");
  assert.equal(typeOf("income_debt"), "receivable");
  assert.equal(typeOf("lend_out"), "receivable");
  assert.equal(S.openReceivableOf(r, "joao").length, 1, "acha sem acento");
  // voz
  const q = new Date(2026, 9, 6, 12);
  const f1 = V.parseFala("o João me deve 50 reais da pizza", [], [], q)!;
  assert.deepEqual([f1.receber, f1.amount, f1.description], [{ tipo: "deve", person: "João" }, 50, "Pizza"]);
  const f2 = V.parseFala("emprestei 200 pro Pedro", [], [], q)!;
  assert.deepEqual([f2.receber, f2.amount], [{ tipo: "emprestei", person: "Pedro" }, 200]);
  const f3 = V.parseFala("o joão me pagou 40", [], [], q, ["João"])!;
  assert.deepEqual(f3.receber, { tipo: "pagou", person: "João" });
  assert.equal(V.parseFala("o pedro me pagou 40", [], [], q, ["João"])!.receber, undefined, "quem não deve é entrada normal");
}
console.log("a receber ok");
{
  // ---- CDB: cada movimento rende a partir da sua data (sem contar dobrado) ----
  const S = require("../lib/store") as typeof import("../lib/store");
  const mk = (extra: Partial<import("../lib/types").Config> = {}): import("../lib/types").Data => ({ version: 1, txs: [], father: [], rules: [], lastBackup: null,
    config: { ...DEFAULT_CONFIG, accountBalance: 5000, bills: [], fatherCreditStart: 0, rendaFixa: 10000, rendaFixaDate: "2026-10-01",
      cdb: { pctCdi: 100, cdiAnnual: 13.65, principal: 10000, moves: [] },
      cdiDaily: Object.fromEntries(["2026-10-02", "2026-10-05", "2026-10-06", "2026-10-07", "2026-10-08", "2026-10-09"].map((k) => [k, 0.05])), ...extra } });
  const dia = (n: number) => new Date(2026, 9, n, 12);
  // sem movimento: 5 dias úteis (02,05,06,07,08) até o dia 9 (hoje não conta)
  assert.equal(S.rendaFixaNow(mk(), dia(9)), Math.round(10000 * 1.0005 ** 5 * 100) / 100);
  // aplicou 1.000 no dia 6 (depois da conferência): rende só a partir daí
  let c = S.addManual(mk(), { date: "2026-10-06", description: "CDB", amount: -1000, category: "savings_cdb" });
  assert.equal(c.config.cdb.moves!.length, 1);
  const esperado = Math.round((10000 * 1.0005 ** 3 + 1000) * 1.0005 ** 2 * 100) / 100; // 02,05,06 antes; 07,08 depois
  assert.equal(S.rendaFixaNow(c, dia(9)), esperado, "a aplicação não rende antes da data dela");
  assert.equal(S.cdbPrincipalNow(c, dia(9)), 11000);
  // lançar aplicação com data antiga não dobra o rendimento (bug antigo)
  const semMov = S.rendaFixaNow(mk(), dia(9));
  assert.ok(S.rendaFixaNow(c, dia(9)) - semMov < 1010, "não infla");
  // apagar o lançamento tira a aplicação
  c = S.deleteTx(c, c.txs[0].id);
  assert.equal(S.rendaFixaNow(c, dia(9)), semMov, "apagou: volta ao que era");
  // extrato com aplicação ANTERIOR à conferência: já está no valor conferido, não entra de novo
  const antiga = S.importParsed(mk(), [{ date: "2026-09-20", description: "APLICACAO CDB", amount: -500 }], null).data;
  assert.equal(antiga.config.cdb.moves!.length, 0, "aplicação anterior à conferência é ignorada");
  const nova = S.importParsed(mk(), [{ date: "2026-10-07", description: "APLICACAO CDB", amount: -500 }], null).data;
  assert.equal(nova.config.cdb.moves!.length, 1, "posterior entra");
  // conferir no C6 recomeça e guarda a diferença
  const conf = S.conferirCdb(c, 10050, 10000, dia(9));
  assert.equal(S.rendaFixaNow(conf, dia(9)), 10050);
  assert.deepEqual([conf.config.cdb.checks![0].app, conf.config.cdb.checks![0].c6], [semMov, 10050]);
}
console.log("cdb movimentos ok");
{
  // ---- metas de vida e treino ----
  const L = require("../lib/life") as typeof import("../lib/life");
  const S = require("../lib/store") as typeof import("../lib/store");
  let v: import("../lib/types").Data = { version: 1, txs: [], father: [], rules: [], lastBackup: null,
    config: { ...DEFAULT_CONFIG, accountBalance: 20000, bills: [], fatherCreditStart: 0, rendaFixa: 0, salary: 2270 } };
  const hoje = new Date(2026, 10, 8, 12);
  assert.equal(L.ageText("2005-03-15", hoje), "21 anos e 7 meses");
  assert.equal(L.birthdayAt("2005-03-15", 25), "2030-03-15");
  assert.equal(L.ageAt("2005-03-15", "2030-03-14"), 24);
  // 500 mil aos 25: aporte mensal a juros compostos
  const meta500 = { id: "m", title: "500 mil", icon: "🎯", kind: "net" as const, unit: "R$", start: 20000, startDate: "2026-11-08", target: 500000, deadline: "2031-06-15" };
  v = L.saveGoal(v, meta500);
  const pl = L.moneyPlan(v, meta500, hoje);
  assert.equal(pl.v0, 20000);
  assert.equal(pl.n, 55, "55 meses até 15/06/2031");
  // confere: guardando o aporte a 10% a.a., chega no alvo
  const i = 1.1 ** (1 / 12) - 1;
  const fim = 20000 * (1 + i) ** 55 + pl.aporte * (((1 + i) ** 55 - 1) / i);
  assert.ok(Math.abs(fim - 500000) < 55 * 0.6 + 5, `aporte fecha o alvo (${fim})`);
  assert.deepEqual(pl.marcos.map((m) => m.ano), [2026, 2027, 2028, 2029, 2030, 2031], "um marco por ano");
  assert.equal(pl.marcos[5].valor, 500000, "o último marco é a meta");
  assert.ok(pl.marcos[0].valor < pl.marcos[1].valor, "marcos crescem");
  // retorno zero: divide igualmente
  const z = L.moneyPlan(v, { ...meta500, returnPct: 0 }, hoje);
  assert.equal(z.aporte, Math.round((500000 - 20000) / 55));
  // peso: 65 → 70 até 31/12, está em 66
  let w = L.saveGoal(v, { id: "p", title: "70 kg", icon: "🏋️", kind: "weight", unit: "kg", start: 65, startDate: "2026-09-10", target: 70, deadline: "2026-12-31" });
  w = L.logWeight(w, 65, "2026-09-10"); w = L.logWeight(w, 66, "2026-11-08");
  const gs = L.goalStatus(w, w.goals!.find((g) => g.id === "p")!, hoje);
  assert.equal(gs.atual, 66);
  assert.equal(gs.pct, 20);
  assert.ok(gs.naFrente === false, "esperado em 8/11 é ~67,3: está atrás");
  assert.equal(gs.diasRest, 53);
  assert.ok(gs.porSemana > 0.5 && gs.porSemana < 0.55, `precisa de ~0,53 kg/semana (${gs.porSemana})`);
  // tendência do peso: +1 kg em 4 semanas
  let tr = L.logWeight(L.logWeight(L.logWeight(v, 65, "2026-10-11"), 65.5, "2026-10-25"), 66, "2026-11-08");
  assert.equal(L.weightTrend(tr, hoje), 0.25);
  // contador
  let c = L.saveGoal(v, { id: "c", title: "Páginas", icon: "📖", kind: "count", unit: "páginas", start: 0, startDate: "2026-11-01", target: 300, deadline: "2026-12-01" });
  c = L.logGoal(c, "c", 40, "2026-11-04"); c = L.logGoal(c, "c", 90, "2026-11-08"); c = L.logGoal(c, "c", 95, "2026-11-08");
  assert.equal(L.goalCurrent(c, c.goals!.find((g) => g.id === "c")!), 95, "o último valor do dia vale");
  // treino: carga, recorde, última vez, semana
  let f = L.saveRoutine(v, { id: "A", name: "Peito", exercises: ["Supino reto", " ", "Crucifixo"] });
  assert.deepEqual(L.fitOf(f).routines[0].exercises, ["Supino reto", "Crucifixo"]);
  for (const [dia, kg] of [["2026-11-03", 60], ["2026-11-05", 62.5], ["2026-11-06", 65]] as const) {
    f = L.saveWorkout(f, { id: "", date: dia, routineId: "A", sets: [{ ex: "Supino reto", kg, reps: 8 }, { ex: "Supino reto", kg: kg - 5, reps: 10 }, { ex: "x", kg: 1, reps: 0 }] });
  }
  assert.equal(L.fitOf(f).workouts.length, 3);
  assert.equal(L.fitOf(f).workouts[0].sets.length, 2, "série sem repetição é descartada");
  assert.deepEqual(L.lastSets(f, "supino  RETO"), { date: "2026-11-06", sets: [{ kg: 65, reps: 8 }, { kg: 60, reps: 10 }] }, "acha sem diferença de maiúscula");
  assert.deepEqual(L.recordsOf(f, L.fitOf(f).workouts[2]), ["Supino reto"], "65 > 62,5: recorde");
  assert.deepEqual(L.recordsOf(f, L.fitOf(f).workouts[0]), [], "o primeiro treino não é recorde (não tinha antes)");
  const h = L.exerciseHistory(f, "Supino reto");
  assert.deepEqual([h.length, h[2].kg, h[2].volume, h[2].rm], [3, 65, 65 * 8 + 60 * 10, 82.33]);
  f = L.setTrainingDay(L.setTrainingDay(L.setTrainingDay(f, 2, "A"), 4, "A"), 0, "");
  const ws = L.weekStats(f, new Date(2026, 10, 6, 12)); // sexta 06/11
  assert.deepEqual([ws.previstos, ws.feitos], [3, 3], "ter, qui e dom previstos; 3, 5 e 6 feitos");
  assert.equal(L.weekDates("2026-11-08")[0], "2026-11-02", "semana começa na segunda");
  // agenda
  f = L.setTrainingTime(f, "19:30");
  const ics = L.buildIcs(f, hoje);
  assert.equal((ics.match(/BEGIN:VEVENT/g) ?? []).length, 3);
  assert.ok(ics.includes("RRULE:FREQ=WEEKLY;BYDAY=TU") && ics.includes("DTSTART:20261110T193000"), "terça 10/11 às 19:30");
  assert.ok(ics.includes("SUMMARY:Treino · Peito"));
  // configuração inicial por arquivo não duplica
  const base = { ...v };
  const imp = L.importSetup(base, { prefs: { birth: "2005-03-15" }, goals: [meta500], fit: { weights: [{ date: "2026-09-10", kg: 65 }], days: { "2": "" }, time: "19:00" } });
  assert.deepEqual([imp.metas, imp.pesos, imp.data.config.prefs.birth], [0, 1, "2005-03-15"], "meta com mesmo id não duplica");
  assert.equal(L.importSetup(imp.data, { goals: [], fit: { weights: [{ date: "2026-09-10", kg: 65 }] } }).pesos, 0, "importar de novo não duplica");
}
console.log("metas de vida e treino ok");
{
  // ---- aba CDB: aplicar, resgatar, projeção, faixa de IR ----
  const S = require("../lib/store") as typeof import("../lib/store");
  const C = require("../lib/cdb") as typeof import("../lib/cdb");
  const base: import("../lib/types").Data = { version: 1, txs: [], father: [], rules: [], lastBackup: null,
    config: { ...DEFAULT_CONFIG, accountBalance: 5000, bills: [], fatherCreditStart: 0, rendaFixa: 10000, rendaFixaDate: "2026-10-01",
      cdb: { pctCdi: 100, cdiAnnual: 13.65, principal: 9000, since: "2026-06-01", moves: [] },
      cdiDaily: Object.fromEntries(["2026-10-02", "2026-10-05", "2026-10-06", "2026-10-07", "2026-10-08", "2026-10-09"].map((k) => [k, 0.05])) } };
  const dia = new Date(2026, 9, 9, 12);
  const ap = C.registrarCdb(base, { tipo: "aplicar", valorCdb: 1000, valorConta: 1000, date: "2026-10-06" }, dia);
  assert.equal(ap.config.accountBalance, 4000, "aplicar tira da conta");
  assert.equal(S.cdbPrincipalNow(ap, dia), 10000, "total aplicado sobe");
  const antes = S.rendaFixaNow(ap, dia);
  // resgate de 2.000 do CDB: na conta caem 1.950 (IR retido de 50)
  const rs = C.registrarCdb(ap, { tipo: "resgatar", valorCdb: 2000, valorConta: 1950, date: "2026-10-09" }, dia);
  assert.equal(rs.config.accountBalance, 4000 + 1950);
  assert.ok(Math.abs(S.rendaFixaNow(rs, dia) - (antes - 2000)) < 0.05, "o CDB cai o valor bruto do resgate");
  assert.ok(S.cdbPrincipalNow(rs, dia) < 10000 && S.cdbPrincipalNow(rs, dia) > 8000, "total aplicado cai na proporção");
  // projeção: 12 meses a 0,05%/dia útil, com aporte
  const p0 = C.cdbProjecao(base, 12, 0, dia), p1 = C.cdbProjecao(base, 12, 500, dia);
  assert.equal(p0.length, 13);
  assert.ok(p1[12].bruto > p0[12].bruto + 6000, "aporte de 500 por 12 meses soma 6.000 e rende");
  assert.ok(p0[12].liquido < p0[12].bruto, "líquido menor que bruto");
  assert.ok(Math.abs(p0[12].bruto / p0[0].bruto - 1.0005 ** (21 * 12)) < 0.003, "rende 21 dias úteis por mês");
  // faixa de IR: aplicou em 01/06 → 130 dias: faixa de 22,5% até o dia 180
  const f = C.proximaFaixa(base, dia)!;
  assert.equal(f.ultima, false);
  if (!f.ultima) { assert.equal(f.aliquota, 22.5); assert.equal(f.nova, 20); assert.equal(f.em, 181 - 130); assert.ok(f.ganho > 0); }
  assert.equal(C.cdbSerie(base, dia)[0].bruto, 10000, "a série começa na conferência");
  assert.ok(C.cdbSerie(base, dia).at(-1)!.bruto > 10000);
  const r = C.cdbRende(base, dia);
  assert.equal(r[0].rotulo, "Por dia útil");
  assert.ok(r[0].liquido < r[0].bruto && r[2].bruto > r[0].bruto * 20);
}
console.log("aba cdb ok");
{
  // ---- extrato: lançamento seu de hoje não pode travar o saldo do extrato novo ----
  const S = require("../lib/store") as typeof import("../lib/store");
  let e: import("../lib/types").Data = { version: 1, txs: [], father: [], rules: [], lastBackup: null,
    config: { ...DEFAULT_CONFIG, accountBalance: 1000, balanceDate: "2026-10-01", bills: [], fatherCreditStart: 0, rendaFixa: 0 } };
  // extrato de 25/10 com saldo 800
  e = S.importParsed(e, [{ date: "2026-10-20", description: "MERCADO", amount: -200 }], 800, "2026-10-25").data;
  assert.equal(e.config.accountBalance, 800);
  // você lança 50 de hoje (05/11): move o balanceDate para 05/11
  e = S.addManual(e, { date: "2026-11-05", description: "Almoço", amount: -50, category: "var_food" });
  assert.equal(e.config.accountBalance, 750);
  // chega o extrato de 31/10 (anterior ao lançamento, posterior ao último extrato): tem que valer
  e = S.importParsed(e, [{ date: "2026-10-28", description: "FARMACIA", amount: -100 }], 650, "2026-10-31").data;
  assert.equal(e.config.accountBalance, 600, "saldo do extrato (650) menos o lançamento de 05/11 (50)");
  assert.equal(e.config.stmtDate, "2026-10-31");
  // extrato mais velho que o último não rebaixa o saldo
  const velho = S.importParsed(e, [{ date: "2026-10-10", description: "X", amount: -5 }], 9999, "2026-10-12");
  assert.equal(velho.data.config.accountBalance, 600);
  assert.equal(velho.stats.closingApplied, false);

  // ---- meu dinheiro em partes ----
  const base: import("../lib/types").Data = { version: 1, txs: [], father: [], rules: [], lastBackup: null,
    config: { ...DEFAULT_CONFIG, accountBalance: 10000, bills: [], fatherCreditStart: 3000, rendaFixa: 5000, rendaFixaDate: "2026-11-01",
      cdb: { pctCdi: 100, cdiAnnual: 13.65, principal: 5000, moves: [] } } };
  let m = S.moneyParts(base, new Date(2026, 10, 1, 12));
  assert.equal(m.disponivel, 7000, "10.000 na conta menos 3.000 do pai");
  assert.equal(m.aReceber, 0);
  assert.equal(m.total, Math.round((m.disponivel + m.cdb + m.aReceber) * 100) / 100, "total = disponível + CDB + a receber");
  // pai passa a dever 500: entra em a receber
  const deve = S.fatherSet(base, -500, "ajuste");
  m = S.moneyParts(deve, new Date(2026, 10, 1, 12));
  assert.equal(m.disponivel, 10000, "tudo na conta é seu");
  assert.equal(m.doPai, 500);
  assert.equal(m.total, 10000 + m.cdb + 500, "o que o pai deve conta no total");
  // pessoas que devem + fatura em aberto
  const comFatura = { ...deve, config: { ...deve.config, prefs: { ...deve.config.prefs, countInvoices: true } } };
  const mais = S.importInvoice(S.addReceivable(comFatura, { person: "Ana", description: "", amount: 200, date: "2026-11-01", saiuDaConta: false }),
    [{ date: "2026-10-20", description: "LOJA", amount: -300 }], { due: "2026-11-10", total: 300 }).data;
  m = S.moneyParts(mais, new Date(2026, 10, 1, 12));
  assert.deepEqual([m.pessoas, m.aReceber, m.fatura, m.disponivel], [200, 700, 300, 9700], "a receber = pai + pessoas; disponível desconta a fatura");
  assert.equal(m.total, Math.round((m.disponivel + m.cdb + m.aReceber) * 100) / 100);
  // com a opção desligada (padrão) a fatura não desconta de nada
  const desl = S.importInvoice(deve, [{ date: "2026-10-20", description: "LOJA", amount: -300 }], { due: "2026-11-10", total: 300 }).data;
  assert.equal(S.cardDebt(desl), 0, "fatura não desconta por padrão");
  assert.equal(S.moneyParts(desl, new Date(2026, 10, 1, 12)).disponivel, 10000);
  assert.equal(S.DEFAULT_PREFS.countInvoices, false);
  // guardar dinheiro do pai: aparece como "guardado" e não entra no total
  assert.equal(S.moneyParts(base, new Date(2026, 10, 1, 12)).paiGuardado, 3000);
}
console.log("saldo e partes ok");
{
  // ---- 3 treinos, ajustes por dia, reorganizar por arquivo ----
  const L = require("../lib/life") as typeof import("../lib/life");
  const S = require("../lib/store") as typeof import("../lib/store");
  let v: import("../lib/types").Data = { version: 1, txs: [], father: [], rules: [], lastBackup: null,
    config: { ...DEFAULT_CONFIG, bills: [], fatherCreditStart: 0, rendaFixa: 0 } };
  // estado antigo: 4 rotinas
  v = L.saveRoutine(v, { id: "rot-ter", name: "Peito (terça)", exercises: ["Crucifixo"] });
  v = L.saveRoutine(v, { id: "rot-sab", name: "Peito (sábado)", exercises: ["Crucifixo", "Supino na máquina"] });
  v = L.setTrainingDay(L.setTrainingDay(v, 2, "rot-ter"), 6, "rot-sab");
  v = L.saveWorkout(v, { id: "w1", date: "2026-11-03", routineId: "rot-ter", sets: [{ ex: "Crucifixo", kg: 20, reps: 10 }] });
  const arq = { fit: { replace: true, remap: { "rot-ter": "r-a", "rot-sab": "r-a" },
    routines: [{ id: "r-a", name: "Treino A", exercises: ["Supino na máquina", "Crucifixo"], cardio: { tipo: "Bike", min: 20 } }, { id: "r-b", name: "Treino B", exercises: ["Leg press"] }],
    days: { "2": "r-a", "6": "r-a", "4": "r-b" },
    dayExtra: { "6": { focus: "Ombro", minutes: 90, extra: ["Elevação lateral com halter", "Crucifixo"] }, "2": { minutes: 60 } } } };
  const r = L.importSetup(v, arq).data;
  assert.deepEqual(L.fitOf(r).routines.map((x) => x.name), ["Treino A", "Treino B"], "ficam só as 3 rotinas do arquivo");
  assert.equal(L.fitOf(r).workouts[0].routineId, "r-a", "o treino já feito vai para a rotina nova");
  const sab = L.planForDay(r, 6)!;
  assert.deepEqual([sab.name, sab.focus, sab.minutes, sab.cardio?.min], ["Treino A", "Ombro", 90, 20]);
  assert.deepEqual(sab.exercises, ["Supino na máquina", "Crucifixo", "Elevação lateral com halter"], "extras do dia entram sem repetir");
  const ter = L.planForDay(r, 2)!;
  assert.deepEqual([ter.focus, ter.minutes, ter.exercises.length], [undefined, 60, 2], "terça: 60 min, sem extra");
  assert.equal(L.planForDay(r, 1), null, "segunda: descanso");
  // mudar o ajuste de um dia pela tela
  const m = L.setDayExtra(r, 6, { focus: "  ", minutes: 0, extra: [] });
  assert.equal(L.fitOf(m).dayExtra!["6"], undefined, "ajuste vazio some");
  // agenda: duração por dia e descrição com \n literal
  const ics = L.buildIcs(L.setTrainingTime(r, "19:00"), new Date(2026, 10, 8, 12));
  assert.ok(ics.includes("DTSTART:20261110T190000") && ics.includes("DTEND:20261110T200000"), "terça: 60 min");
  assert.ok(ics.includes("DTEND:20261107T203000") || ics.includes("DTEND:20261114T203000"), "sábado: 90 min");
  assert.ok(!/DESCRIPTION:[^\r\n]*\r?\n[A-Za-z]/.test(ics.replace(/BEGIN:VALARM[\s\S]*?END:VALARM/g, "")), "descrição não quebra linha");
  assert.ok(ics.includes("Ênfase: Ombro\\nSupino na máquina"), "linhas separadas por \n do ICS");
}
console.log("treino em 3 divisões ok");
{
  // ---- CDI do Banco Central: 404 "não encontrado" é "nada novo", não falta de internet ----
  const { interpretaCdi } = require("../lib/cdi") as typeof import("../lib/cdi");
  const vazio = interpretaCdi(404, '{"erro":{"statusCode":404,"detail":"SGSNegocioException: Value(s) not found"}}');
  assert.equal(vazio.ok, true, "período sem dia publicado não é erro");
  assert.deepEqual(vazio.dias, {});
  const ok = interpretaCdi(200, '[{"data":"05/11/2026","valor":"0.050788"},{"data":"06/11/2026","valor":"0.050788"}]');
  assert.deepEqual([ok.ok, ok.dias["2026-11-05"], Object.keys(ok.dias).length], [true, 0.050788, 2]);
  assert.equal(interpretaCdi(503, "").ok, false, "fora do ar é erro");
  assert.equal(interpretaCdi(200, "<html>").ok, false, "resposta estranha é erro");
  assert.ok(/fora do ar/.test(interpretaCdi(500, "").msg));
}
console.log("cdi bcb ok");
{
  // ---- CDB por aplicação, conferido contra as telas do C6 de 10/11/2026 ----
  const S = require("../lib/store") as typeof import("../lib/store");
  const C = require("../lib/cdb") as typeof import("../lib/cdb");
  const fs = require("fs") as typeof import("fs");
  const path = require("path") as typeof import("path");
  const rows: { data: string; valor: string }[] = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../checks/fixtures/cdi-bcb.json"), "utf8"));
  const cdiDaily = Object.fromEntries(rows.map((r) => [r.data.split("/").reverse().join("-"), parseFloat(r.valor)]));
  const ap = (name: string, date: string, principal: number, pct: number) => ({ id: name, name, date, principal, pct });
  const mkc = (tr: import("../lib/types").CdbTranche[]): import("../lib/types").Data => ({ version: 1, txs: [], father: [], rules: [], lastBackup: null,
    config: { ...DEFAULT_CONFIG, accountBalance: 1000, bills: [], fatherCreditStart: 0, cdiDaily, cdb: { pctCdi: 101.5, cdiAnnual: 13.65, principal: 0, tranches: tr } } });
  const quatro = [ap("A", "2026-05-06", 133, 102), ap("B", "2026-06-09", 2500, 102), ap("C", "2026-08-28", 10000, 101.5), ap("D", "2026-08-31", 4890, 101.5)];
  const dia10 = new Date(2026, 10, 10, 12);
  const itens = S.cdbItens(mkc(quatro), dia10);
  const c6 = { A: [142.5, 1.9], B: [2645.26, 32.68], C: [10256.92, 57.8], D: [5013.0, 27.67] } as Record<string, number[]>;
  for (const i of itens) {
    assert.ok(Math.abs(i.value - c6[i.t.id][0]) <= 0.02, `${i.t.id}: app ${i.value} vs C6 ${c6[i.t.id][0]}`);
    assert.ok(Math.abs(i.ir - c6[i.t.id][1]) <= 0.01, `IR ${i.t.id}: app ${i.ir} vs C6 ${c6[i.t.id][1]}`);
  }
  const tot = S.cdbNet(mkc(quatro), dia10);
  assert.ok(Math.abs(tot.bruto - 18057.68) <= 0.06, `total bruto ${tot.bruto}`);
  assert.equal(S.cdbPrincipalNow(mkc(quatro), dia10), 17523, "total investido");
  assert.ok(Math.abs(tot.ir - 120.05) <= 0.03 && Math.abs(tot.liquido - 17937.63) <= 0.08, `IR ${tot.ir}, líquido ${tot.liquido}`);
  assert.deepEqual(itens.map((i) => i.aliquota), [20, 22.5, 22.5, 22.5], "a de 06/05 já passou de 180 dias: 20%");
  assert.equal(itens[0].proxima!.nova, 17.5, "a de maio cai para 17,5% aos 361 dias");
  // conferir no C6 recomeça dali e continua rendendo só em dia útil
  let c = mkc(quatro);
  for (const [id, v] of [["A", 142.5], ["B", 2645.26], ["C", 10256.92], ["D", 5013]] as const) c = C.conferirAplicacao(c, id, v, dia10);
  assert.ok(Math.abs(S.cdbNet(c, dia10).bruto - 18057.68) <= 0.01, "logo depois de conferir, bate exato");
  assert.equal(c.config.cdb.checks!.length, 4, "cada conferência registra a diferença");
  const amanha = new Date(2026, 10, 11, 12);
  assert.ok(S.cdbNet(c, amanha).bruto > S.cdbNet(c, dia10).bruto + 9, "no dia seguinte rende ~R$ 9,5 (CDI de 10/11 entra)");
  // sábado e domingo não rendem
  const sab = S.cdbNet(c, new Date(2026, 10, 14, 12)).bruto, dom = S.cdbNet(c, new Date(2026, 10, 15, 12)).bruto, seg = S.cdbNet(c, new Date(2026, 10, 16, 12)).bruto;
  assert.ok(dom === sab || dom - sab < 0.01, "domingo não rende além de sábado (ontem = sexta/sábado)");
  assert.ok(seg - dom < 0.01, "segunda ainda mostra até sexta: o CDI de segunda só entra na terça");
  assert.ok(S.cdbNet(c, new Date(2026, 10, 17, 12)).bruto > seg + 9, "terça já tem o rendimento de segunda");
  // aplicar: nova aplicação rende a partir do próprio dia e sai da conta
  const nova = C.aplicarCdb(c, { name: "CDB teste", date: "2026-11-10", valor: 1000, pct: 100, saiuDaConta: true }, dia10);
  assert.equal(nova.config.accountBalance, 0, "1000 saiu da conta");
  assert.equal(S.cdbTranches(nova).length, 5);
  assert.ok(Math.abs(S.cdbPrincipalNow(nova, dia10) - 18523) < 0.01);
  // resgate parcial: 1.000 brutos da C; líquido 995; o principal cai na proporção
  const rs = C.resgatarAplicacao(c, "C", { bruto: 1000, liquido: 995, date: "2026-11-10", entrouNaConta: true }, dia10);
  assert.equal(rs.config.accountBalance, 1000 + 995);
  const cInfo = S.cdbItens(rs, dia10).find((i) => i.t.id === "C")!;
  assert.ok(Math.abs(cInfo.value - 9256.92) < 0.02 && Math.abs(cInfo.t.principal - 10000 * (1 - 1000 / 10256.92)) < 0.1, `parcial: ${cInfo.value} / ${cInfo.t.principal}`);
  const fim = C.resgatarAplicacao(rs, "C", { bruto: 99999, liquido: 9000, date: "2026-11-10", entrouNaConta: false }, dia10);
  assert.equal(S.cdbTranches(fim).length, 3, "resgate total fecha a aplicação");
  // extrato: aplicação já conhecida não vira outra; manual substituído passa o vínculo
  const m = S.addManual(c, { date: "2026-11-10", description: "CDB", amount: -500, category: "savings_cdb" });
  assert.equal(S.cdbTranches(m).length, 5, "aplicação manual vira uma aplicação");
  const aposExtrato = S.importParsed(m, [{ date: "2026-11-10", description: "APLICACAO CDB", amount: -500 }, { date: "2026-08-28", description: "APLICACAO CDB", amount: -10000 }], null, "2026-11-10").data;
  assert.equal(S.cdbTranches(aposExtrato).length, 5, "nem a manual duplica nem a antiga (28/08) vira outra");
  assert.ok(S.cdbTranches(aposExtrato).filter((t) => t.txId).length >= 2, "as duas ficam ligadas aos lançamentos do extrato");
  // migração do modelo antigo (valor único) para aplicações
  const velho: import("../lib/types").Data = { ...mkc([]), config: { ...mkc([]).config, rendaFixa: 17743.79, rendaFixaDate: "2026-09-20", cdb: { pctCdi: 101.5, cdiAnnual: 13.65, principal: 17523, since: "2026-06-01", moves: [{ date: "2026-10-01", amount: 500 }] } } };
  const mig = S.migrarParaAplicacoes(velho);
  assert.deepEqual(S.cdbTranches(mig).map((t) => t.principal), [17523, 500]);
  assert.ok(S.rendaFixaNow(mig, dia10) > 18000, "continua rendendo depois da migração");
  // LCI/LCA sem IR
  const lci = S.trancheInfo(mkc([{ ...ap("L", "2026-06-01", 1000, 90), isento: true }]), { ...ap("L", "2026-06-01", 1000, 90), isento: true }, dia10);
  assert.equal(lci.ir, 0);
  // projeção por aplicação: sobe, líquido < bruto, aporte soma
  const p0 = C.cdbProjecao(c, 12, 0, dia10), p1 = C.cdbProjecao(c, 12, 500, dia10);
  assert.ok(p0[12].bruto > p0[0].bruto * 1.1 && p0[12].liquido < p0[12].bruto);
  assert.ok(p1[12].bruto > p0[12].bruto + 6000);
  const pf = C.proximaFaixa(c, dia10)!;
  assert.equal(pf.ultima, false);
  if (!pf.ultima) { assert.equal(pf.em, 181 - 154, "a primeira a cair de faixa é a de 09/06 (154 dias, 20% aos 181)"); assert.equal(pf.nova, 20); }
}
console.log("cdb por aplicação ok");
{
  // ---- gasto do pai que ficou fora do crédito (é o que faz "ele me deve" não aparecer) ----
  const S = require("../lib/store") as typeof import("../lib/store");
  const tx = (id: string, date: string, amount: number, category: string) => ({ id, date, description: id, amount, category, review: false });
  let p: import("../lib/types").Data = { version: 1, father: [], rules: [], lastBackup: null,
    txs: [tx("a", "2026-10-02", -500, "fathers_expense"), tx("b", "2026-10-03", 200, "income_fathers"), tx("c", "2026-10-04", -50, "var_food")],
    config: { ...DEFAULT_CONFIG, accountBalance: 1000, bills: [], fatherCreditStart: 0, rendaFixa: 0 } };
  assert.deepEqual(S.fatherPending(p).map((t) => t.id), ["a", "b"], "lançamentos do pai sem crédito aparecem como pendentes");
  assert.equal(S.moneyParts(p).doPai, 0, "enquanto pendentes, o crédito não reflete");
  p = S.syncFather(p, S.fatherPending(p));
  assert.equal(S.fatherPending(p).length, 0);
  assert.equal(S.fatherBalance(p), -300, "500 gastos e 200 recebidos: ele me deve 300");
  assert.equal(S.moneyParts(p).doPai, 300, "agora conta no total");
  // um ajuste de hoje reconcilia tudo que veio antes
  const aj = S.fatherSet({ ...p, father: [] }, 700, "ajuste");
  assert.equal(S.fatherPending(aj).length, 0, "ajuste dado depois dos lançamentos já os cobre");
}
console.log("pai pendente ok");

{
  // o rendimento do CDB entra na projeção: o teto sobe e a meta chega antes
  const P = require("../lib/projections") as typeof import("../lib/projections");
  const base = { effectiveBalance: 10000, salary: 3000, fixedCosts: 1000, remainingMonths: 4, specialExpenses: [], goalAmount: 12000, startYear: 2026, startMonth: 9, skipFirstMonthSalary: false };
  const sem = P.calculateCeilingVariable(base);
  const com = P.calculateCeilingVariable({ ...base, cdbMonthly: 120 });
  assert.equal(com - sem, Math.floor((3 * 120) / 4 + (sem % 1)) , "3 meses de rendimento (o 1º não conta) divididos em 4 meses");
  const fim = (i: typeof base & { cdbMonthly?: number }) => P.buildMonthlyProjection(i, 500).at(-1)!.projectedBalance;
  assert.equal(fim({ ...base, cdbMonthly: 100 }) - fim(base), 300, "o rendimento soma 3 vezes (não no mês atual)");
}
console.log("cdb na projeção ok");

{
  const L = require("../lib/life") as typeof import("../lib/life");
  const d0 = { txs: [], goals: [], config: DEFAULT_CONFIG, fit: undefined } as unknown as Data;
  assert.equal(L.grupoDe(d0, "Supino reto"), "Peito");
  assert.equal(L.grupoDe(d0, "Crucifixo inverso"), "Ombro", "inverso é ombro, não peito");
  assert.equal(L.grupoDe(d0, "Tríceps corda"), "Tríceps");
  assert.equal(L.grupoDe(d0, "Rosca martelo"), "Bíceps");
  assert.equal(L.grupoDe(d0, "Remada baixa"), "Costas");
  assert.equal(L.grupoDe(d0, "Leg press"), "Perna");
  assert.equal(L.grupoDe(d0, "Coisa nova"), "Outros");
  const d1 = L.setExGroup(d0, "Coisa nova", "Perna");
  assert.equal(L.grupoDe(d1, "Coisa nova"), "Perna", "o grupo escolhido vale mais que o nome");
  const rot = { id: "r", name: "x", exercises: ["Supino reto", "Supino inclinado", "Tríceps corda"] };
  assert.equal(L.grupoDaRotina(d0, rot), "Peito");
  assert.equal(L.grupoDaRotina(d0, { ...rot, group: "Costas" }), "Costas");
  assert.deepEqual(L.agrupar(["Leg press", "Supino reto"], (x) => L.grupoDe(d0, x)).map((g) => g.grupo), ["Peito", "Perna"]);
}
console.log("grupos musculares ok");

{
  const L = require("../lib/life") as typeof import("../lib/life");
  const C = require("../lib/cripto") as typeof import("../lib/cripto");
  const d0 = { txs: [], father: [], goals: [], config: DEFAULT_CONFIG, fit: undefined } as unknown as Data;
  // água: 3 L em 3 horários = 1 L, 2 L, 3 L acumulados; nunca negativa
  assert.deepEqual(L.aguaMarcos(d0).map((m) => [m.ate, m.ml, m.parte]), [["12:00", 1000, 1000], ["16:00", 2000, 1000], ["20:00", 3000, 1000]]);
  let a = L.addAgua(d0, 250, "2026-11-11"); a = L.addAgua(a, 500, "2026-11-12"); a = L.addAgua(a, -9999, "2026-11-13");
  assert.equal(L.aguaOf(a).log["2026-11-13"], 0, "não fica negativa");
  assert.equal(L.aguaSemana(a, "2026-11-12").ml, 750, "soma a semana de segunda a domingo");
  const ics = L.buildAguaIcs(a, new Date(2026, 10, 12));
  assert.ok(ics.includes("SUMMARY:Tomar 1 L de água até 12:00") && ics.split("BEGIN:VEVENT").length === 4 && ics.includes("RRULE:FREQ=DAILY"));
  // treino: série sem repetição some, mas o exercício fica no treino ao salvar (pend)
  let t = L.saveWorkout(d0, { id: "", date: "2026-11-12", sets: [{ ex: "Supino reto", kg: 40, reps: 10 }, { ex: "Supino reto", kg: 40, reps: 8 }, { ex: "Crucifixo", kg: 10, reps: 12 }], pend: ["Tríceps corda"] });
  const w = L.fitOf(t).workouts[0];
  assert.deepEqual(w.pend, ["Tríceps corda"]);
  // metas e volume
  const f = L.feitoNaSemana(t, "2026-11-12");
  assert.equal(f.series["Peito"], 3);
  const pv = L.pesoLevantado(t, "2026-11-12");
  assert.equal(pv.dia, 40 * 10 + 40 * 8 + 10 * 12);
  assert.equal(pv.semana, pv.dia); assert.equal(pv.ano, pv.dia); assert.equal(pv.mes, pv.dia);
  assert.equal(L.pesoLevantado(t, "2026-11-20").dia, 0);
  assert.equal(L.alvosOf(L.setAlvos(t, { cardioMin: 90 })).cardioMin, 90);
  // cripto: custo médio, perda e compra com média ponderada
  let c = C.salvarCripto(d0, { id: "s", symbol: "sol", name: "Solana", qty: 0.02, avgCost: 1000 });
  c = C.definirPreco(c, "s", 500, new Date(2026, 10, 12));
  const p = C.posicao(C.criptoOf(c)[0]);
  assert.equal(p.investido, 20); assert.equal(p.valor, 10); assert.equal(p.resultado, -10); assert.equal(p.pct, -50);
  c = C.comprarCripto(c, "s", 1, 1000);
  assert.ok(Math.abs(C.criptoOf(c)[0].avgCost - (0.02 * 1000 + 1000) / 1.02) < 1e-9, "média ponderada");
  c = C.venderCripto(c, "s", 5);
  assert.equal(C.criptoOf(c)[0].qty, 0, "vender mais que tem zera, não fica negativo");
  assert.equal((require("../lib/store") as typeof import("../lib/store")).moneyParts({ ...c, config: { ...c.config, prefs: { ...c.config.prefs, countCripto: false } } }).cripto, 0, "o botão desliga cripto do total");
}
console.log("água, treino, metas e cripto ok");

{
  const C = require("../lib/cripto") as typeof import("../lib/cripto");
  const d0 = { txs: [], father: [], goals: [], config: DEFAULT_CONFIG } as unknown as Data;
  let c = C.salvarCripto(d0, { id: "x", symbol: "abc", name: "Abc", qty: 2, avgCost: 100, price: 100, desde: "2026-01-10", alvo: { lucroPct: 20, perdaPct: 50 } });
  const antes = c;
  c = C.comprarCripto(c, "x", 1, 150, "2026-06-01"); // 3 moedas por 350 no total
  c = C.definirPreco(c, "x", 130, new Date(2026, 10, 12));
  const h = C.historicoDe(C.criptoOf(c)[0]);
  assert.equal(h.length, 2);
  assert.deepEqual([h[0].qty, h[0].pago, h[0].valor, h[0].pct], [2, 200, 260, 30], "posição inicial: pôs 200, vale 260");
  assert.deepEqual([h[1].qty, h[1].pago, h[1].valor, h[1].pct], [1, 150, 130, -13.33], "compra: pôs 150, vale 130");
  // meta de lucro: avisa só ao atravessar, não a cada atualização
  const sobe = C.definirPreco(antes, "x", 125);
  assert.equal(C.alvosAtingidos(antes, sobe).map((a) => a.tipo).join(), "lucro");
  assert.equal(C.alvosAtingidos(sobe, C.definirPreco(sobe, "x", 130)).length, 0, "já estava acima: não repete");
  assert.equal(C.alvosAtingidos(antes, C.definirPreco(antes, "x", 40)).map((a) => a.tipo).join(), "perda");
  assert.equal(C.noLucroAlvo(sobe).length, 1);
}
console.log("histórico e alvos de cripto ok");

// ---- regressões: cada bug que já apareceu e não pode voltar (ver AGENTS.md) ----
{
  const fs = require("fs") as typeof import("fs");
  const L = require("../lib/life") as typeof import("../lib/life");
  const P = require("../lib/projections") as typeof import("../lib/projections");
  const src = (f: string) => fs.readFileSync(f, "utf8");
  const d0 = { txs: [], father: [], goals: [], config: DEFAULT_CONFIG, fit: undefined } as unknown as Data;

  // 2026-11-14: janela da senha aparecia no meio da página e escurecia só o cartão (ficava presa ao cartão animado no iPhone)
  assert.ok(/createPortal\(/.test(src("components/ui.tsx")) && /document\.body/.test(src("components/ui.tsx")), "Sheet precisa ir para o <body> (portal)");

  // 2026-11-14: fonte sem o prefixo do endereço (/rumo) deixava a fonte padrão no GitHub Pages
  assert.ok(!/url\(["']?\/[a-z]/i.test(src("app/globals.css")), "CSS não pode ter url() absoluta: quebra com prefixo de endereço");
  assert.ok(/\$\{base\}\/fonts\/pjs\.woff2/.test(src("app/layout.tsx")), "a fonte precisa usar o prefixo do endereço");

  // 2026-11-14: .ics sem quebra de linha no fim e sem METHOD não era importado pelo iPhone
  for (const ics of [L.buildAguaIcs(d0, new Date(2026, 10, 14)), L.buildIcs({ ...d0, fit: { weights: [], days: { "1": "" }, time: "18:00", routines: [], workouts: [] } }, new Date(2026, 10, 14))]) {
    assert.ok(ics.endsWith("END:VCALENDAR\r\n"), ".ics termina com CRLF");
    assert.ok(ics.includes("METHOD:PUBLISH"), ".ics com METHOD:PUBLISH");
  }

  // 2026-11-14: leitura de PDF podia ficar esperando para sempre no iPhone
  const pdf = src("lib/pdf.ts");
  assert.ok(/Promise\.race\(\[lerPdf/.test(pdf) && /LeituraDemorou/.test(pdf), "pdfToText precisa ter limite de tempo geral");
  assert.ok(/pdfjsWorker/.test(pdf), "leitura sem Web Worker");
  assert.ok(/etapaPdf/.test(src("components/Mais.tsx")), "o aviso de erro mostra a etapa em que parou");

  // 2026-11-14: janelas ficavam abertas/escuras depois de voltar do seletor de arquivos (timers pausados pelo iOS)
  assert.ok(/visibilitychange/.test(src("components/ui.tsx")), "Sheet limpa o que sobrou ao voltar do seletor de arquivos");

  // 2026-11-11: texto preto nos gráficos do modo escuro (tooltip do Recharts usa #000 sem itemStyle)
  assert.ok(/itemStyle:\s*\{\s*color:\s*"var\(--ink\)"/.test(src("components/charts.tsx")), "tooltip dos gráficos usa a cor do tema");

  // 2026-11-13: a barra de limite do mês precisa mudar com o cenário escolhido
  const sc = P.computeScenarios({ effectiveBalance: 10000, salary: 3000, fixedCosts: 1000, remainingMonths: 4, specialExpenses: [], goalAmount: 12000, startYear: 2026, startMonth: 9, skipFirstMonthSalary: false, recentAvg: 700, economyPct: 30 });
  assert.equal(new Set(sc.map((s) => s.monthlyVariable)).size, 3, "teto, ritmo e econômico têm limites diferentes");
  assert.ok(/cenario-meta/.test(src("components/Metas.tsx")) && /cenario-meta/.test(src("components/Home.tsx")), "Metas e Início leem o mesmo cenário escolhido");

  // 2026-11-12: treino salvo perdia os exercícios ainda sem série
  const t = L.saveWorkout(d0, { id: "", date: "2026-11-12", sets: [{ ex: "Supino reto", kg: 40, reps: 10 }], pend: ["Tríceps corda", "Crucifixo"] });
  assert.deepEqual(L.fitOf(t).workouts[0].pend, ["Tríceps corda", "Crucifixo"]);
}
console.log("regressões ok");

{
  const L = require("../lib/life") as typeof import("../lib/life");
  const d0 = { txs: [], father: [], goals: [], config: DEFAULT_CONFIG, fit: undefined } as unknown as Data;
  // quinta-feira 12/11/2026 tem treino previsto (rotina) e foi feito; sexta só prevista; água anotada na quinta
  let d = L.saveRoutine(d0, { id: "r1", name: "Perna", exercises: ["Leg press"] });
  d = L.setTrainingDay(d, 4, "r1"); d = L.setTrainingDay(d, 5, "r1");
  d = L.saveWorkout(d, { id: "", date: "2026-11-12", sets: [{ ex: "Leg press", kg: 100, reps: 10 }, { ex: "Leg press", kg: 100, reps: 8 }], pend: ["Stiff"] });
  d = L.addAgua(d, 2250, "2026-11-12");
  const q = L.resumoDoDia(d, "2026-11-12", "2026-11-14");
  assert.deepEqual([q.feito, q.previsto, q.passou, q.hoje, q.series, q.volume, q.aguaMl], [true, true, true, false, 2, 1800, 2250]);
  const s = L.resumoDoDia(d, "2026-11-13", "2026-11-14");
  assert.deepEqual([s.feito, s.previsto, s.passou], [false, true, true], "previsto e não feito = perdido");
  const dom = L.resumoDoDia(d, "2026-11-15", "2026-11-14");
  assert.deepEqual([dom.feito, dom.previsto, dom.passou, dom.aguaMl], [false, false, false, 0], "descanso no futuro");
  assert.deepEqual(L.exerciciosDoTreino(q.treinos[0]), [{ ex: "Leg press", sets: [{ kg: 100, reps: 10 }, { kg: 100, reps: 8 }] }, { ex: "Stiff", sets: [] }]);
}
console.log("calendário de treino ok");

// ---- regressão 2026-11-14: extrato no formato novo do C6 não lia o saldo e criava uma entrada falsa ----
{
  const S = require("../lib/store") as typeof import("../lib/store");
  const NOVO = [
    "Extrato da conta",
    "Exportado em 14/11/26 às 11:40",
    "Período da Exportação Saldo no dia da exportação",
    "15/10/2026 a 14/11/2026 R$ 1.234,56",
    "Outubro 2026 ( 15/10/2026 - 31/10/2026 ) Entradas: R$ 4,00 • Saídas: R$ 40,90",
    "Data Data",
    "da transação de processamento Tipo Descrição Valor",
    "15/10 15/10 Entradas CASHBACK BOLETOS R$ 4,00",
    "Saldo contábil do dia 15/10/26 R$ 1.000,00",
    "16/10 16/10 Débito de Cartão LOJA EXEMPLO -R$ 40,90",
    "Novembro 2026 ( 01/11/2026 - 14/11/2026 ) Entradas: R$ 0,00 • Saídas: R$ 10,00",
    "13/11 13/11 Pix Pix enviado para FULANO -R$ 10,00",
    "Saldo contábil do dia 13/11/26 R$ 1.234,56",
  ].join("\n");
  const r = parseStatementText(NOVO);
  assert.equal(r.closingBalance, 1234.56, "formato novo: saldo no dia da exportação");
  assert.equal(r.statementDate, "2026-11-14", "formato novo: data do fim do período");
  assert.ok(!r.transactions.some((t) => /^a \d/.test(t.description)), "a linha do período não vira transação");
  assert.deepEqual(r.transactions.map((t) => [t.date, t.amount]), [["2026-10-15", 4], ["2026-10-16", -40.9], ["2026-11-13", -10]]);
  // quem já importou com o defeito: a entrada falsa some ao abrir o app (backup restaurado passa pelo mesmo caminho)
  const sujo = JSON.stringify({ version: 1, txs: [
    { id: "x", date: "2026-10-15", description: "a 14/11/2026", amount: 3839.63, category: "income_other", review: true },
    { id: "y", date: "2026-10-15", description: "CASHBACK", amount: 4, category: "income_other", review: false },
  ], father: [], rules: [], config: DEFAULT_CONFIG, lastBackup: null });
  assert.deepEqual(S.parseBackup(sujo).data.txs.map((t) => t.id), ["y"], "entrada falsa removida");
}
console.log("extrato formato novo do C6 ok");

// ---- regressão 2026-11-14: fatura atual do C6 sem total, sem vencimento e com o pagamento contado como compra ----
{
  const FATURA_NOVA = [
    "Data do vencimento: 01 de Novembro",
    "Limite total: R$ 5.000,00",
    "1. Pagamento total Recomendado 2. Pagamento mínimo ou parcial 3. Parcelamento em 3x",
    "Vencimento: 01 de Novembro Débito automático: Desativado FULANO",
    "1. Pagamento total Recomendado R$ 876,54",
    "26/09 LOJA EXEMPLO - Parcela 1/6 R$ 50,00",
    "05/10 ASSINATURA EXEMPLO R$ 120,00",
    "01/10 Inclusao de Pagamento -R$ 700,00",
  ].join("\n");
  const f = parseInvoiceText(FATURA_NOVA, 2026);
  assert.equal(f.dueDate, "2026-11-01", "vencimento sem ano");
  assert.equal(f.total, 876.54, "total vem de 'Pagamento total'");
  assert.deepEqual(f.purchases.map((p) => p.date), ["2026-09-26", "2026-10-05"], "o pagamento da fatura não é compra");
}
console.log("fatura formato atual do C6 ok");

// ---- 2026-11-15: treino livre, objetivos e exercícios de nome parecido ----
{
  const L = require("../lib/life") as typeof import("../lib/life");
  const d0 = { txs: [], father: [], goals: [], config: DEFAULT_CONFIG, fit: undefined } as unknown as Data;

  // treino livre não guarda nem devolve rascunho; treino de rotina guarda
  assert.equal(L.rascunhoChave(undefined), null, "treino livre não tem rascunho");
  assert.equal(L.rascunhoChave(""), null);
  assert.equal(L.rascunhoChave("r1"), "treino-rascunho-r1");

  // séries que faltam na semana (para o treino livre fechar)
  let d = L.setAlvos(d0, { series: { Peito: 12, Costas: 12, Ombro: 0 } });
  d = L.saveWorkout(d, { id: "", date: "2026-11-12", sets: [1, 2, 3, 4, 5].map(() => ({ ex: "Supino reto", kg: 40, reps: 10 })) });
  const f = L.seriesFaltando(d, "2026-11-12");
  assert.deepEqual(f.find((x) => x.grupo === "Peito"), { grupo: "Peito", alvo: 12, feito: 5, falta: 7 });
  assert.ok(!f.some((x) => x.grupo === "Ombro"), "meta 0 não aparece");
  assert.equal(L.seriesFaltando(d, "2026-11-20").find((x) => x.grupo === "Peito")?.falta, 12, "semana nova zera");

  // objetivos: cada um muda cardio e séries; braços e abdômen são proporcionais
  const cut = L.alvosOf(L.aplicarObjetivo(d0, "cutting"));
  assert.deepEqual([cut.objetivo, cut.cardioMin, cut.series.Peito, cut.series.Tríceps, cut.series.Abdômen], ["cutting", 200, 10, 7, undefined]);
  const man = L.alvosOf(L.aplicarObjetivo(d0, "manutencao"));
  assert.deepEqual([man.cardioMin, man.series.Peito, man.series.Bíceps], [150, 6, 5]);
  assert.ok(L.alvosOf(L.aplicarObjetivo(d0, "bulking_sujo")).cardioMin < L.alvosOf(L.aplicarObjetivo(d0, "bulking_limpo")).cardioMin, "bulking sujo tem menos cardio que o limpo");
  assert.equal(L.alvosOf(L.aplicarObjetivo(d0, "nao_existe")).objetivo, "recomposicao", "objetivo desconhecido não muda nada");
  assert.ok(L.OBJETIVOS.length >= 6 && L.OBJETIVOS.every((o) => o.nota.length > 40), "cada objetivo explica de onde vêm os números");

  // exercícios de nome parecido: só sugerir; juntar é sempre escolha sua
  assert.ok(L.exParecidos("Elevação anilha", "Elevação de ombro anilha"), "o exemplo do usuário");
  assert.ok(L.exParecidos("Elevação lateral", "Elevação lateral com halter"));
  assert.ok(!L.exParecidos("Supino reto", "Supino inclinado"), "variações diferentes não são parecidas");
  assert.ok(!L.exParecidos("Remada", "Remada baixa"), "uma palavra só é pouco para afirmar");
  assert.ok(!L.exParecidos("Tríceps corda", "Tríceps francês"));
  let e = L.saveRoutine(d0, { id: "r", name: "Ombro", exercises: ["Elevação anilha", "Elevação de ombro anilha", "Leg press"] });
  e = L.saveWorkout(e, { id: "", date: "2026-11-12", sets: [{ ex: "Elevação de ombro anilha", kg: 5, reps: 12 }, { ex: "Elevação anilha", kg: 4, reps: 12 }] });
  assert.deepEqual(L.parecidosCom(e, "Elevação ombro anilha").sort(), ["Elevação anilha", "Elevação de ombro anilha"]);
  const junto = L.juntarExercicios(e, "Elevação de ombro anilha", "Elevação anilha");
  assert.deepEqual(L.fitOf(junto).routines[0].exercises, ["Elevação anilha", "Leg press"], "a rotina não repete o exercício");
  assert.deepEqual(L.fitOf(junto).workouts[0].sets.map((s) => s.ex), ["Elevação anilha", "Elevação anilha"], "o histórico passa para o nome escolhido");
}
console.log("treino livre, objetivos e exercícios parecidos ok");

// ---- regressões 2026-11-15 ----
{
  const fs = require("fs") as typeof import("fs");
  const ui = fs.readFileSync("components/ui.tsx", "utf8");
  // janela aberta: a página de trás rolava junto e a janela ficava torta no iPhone
  assert.ok(/travarRolagem\(\)/.test(ui) && /position = "fixed"/.test(ui) && /soltarRolagem/.test(ui), "Sheet trava a rolagem da página de trás");
  assert.ok(/overscroll-contain/.test(ui), "a janela não passa a rolagem para a página");
  // treino livre voltava com exercícios de um rascunho antigo e salvava rascunho
  const tr = fs.readFileSync("components/Treino.tsx", "utf8");
  assert.ok(/rascunhoChave\(routineId\)/.test(tr) && !/treino-rascunho-\$\{routineId \?\? ""\}/.test(tr), "o rascunho vem de rascunhoChave (null no treino livre)");
  assert.ok(/livre \? \[\]/.test(tr), "treino livre começa sem exercícios");
}
console.log("regressões de 15/11 ok");

// ---- fluxo de caixa do mês (cartões de destaque e gráfico do Início) ----
{
  const St = require("../lib/stats") as typeof import("../lib/stats");
  const tx = (date: string, amount: number, category: string) => ({ id: date + category + amount, date, description: "x", amount, category, review: false });
  const txs = [
    tx("2026-10-02", 3000, "income_salary"), tx("2026-10-02", -100, "var_food"), tx("2026-10-05", -50, "fixed_rent"),
    tx("2026-10-05", -999, "fathers_expense"), tx("2026-10-06", -300, "pay_card"), tx("2026-10-09", 500, "income_fathers"),
  ] as import("../lib/types").Tx[];
  const f = St.fluxoDoMes(txs, "2026-10", false);
  assert.equal(f.entradas, 3000, "só renda sua entra (pai fica de fora)");
  assert.equal(f.saidas, 150, "só gasto variável e fixo (pai e pagamento de fatura ficam de fora)");
  assert.equal(f.sobra, 2850);
  assert.deepEqual(f.dias.slice(0, 5).map((d) => [d.entradas, d.saidas]), [[0, 0], [3000, 100], [3000, 100], [3000, 100], [3000, 150]], "acumula dia a dia");
  assert.equal(f.dias.length, 31);
}
console.log("fluxo do mês ok");

// ---- abertura (planeta e órbita) e visual ----
{
  const fs = require("fs") as typeof import("fs");
  assert.equal((require("../lib/store") as typeof import("../lib/store")).DEFAULT_PREFS.splash, true, "a abertura vem ligada");
  const lay = fs.readFileSync("app/layout.tsx", "utf8");
  assert.ok(/prefers-reduced-motion: reduce/.test(lay) && /orbita-splash/.test(lay) && /orbita-splash-visto/.test(lay), "a abertura respeita reduzir movimento, a preferência e aparece uma vez por sessão");
  assert.ok(/html\[data-splash="off"\] \.abertura/.test(fs.readFileSync("app/globals.css", "utf8")), "o CSS esconde a abertura quando desligada");
  // texto branco sobre o verde-água claro do tema escuro some: o fundo --ok leva texto escuro
  for (const f of ["components/Home.tsx", "components/Treino.tsx", "components/CalendarioTreino.tsx"]) assert.ok(!/bg-ok text-white/.test(fs.readFileSync(f, "utf8")), f + ": bg-ok com texto branco");
  // gráficos do Recharts não aceitam componentes próprios como filho: os degradês entram como <defs> direto
  assert.ok(!/<Gradientes/.test(fs.readFileSync("components/charts.tsx", "utf8")), "defs dos gráficos não podem estar dentro de um componente (as colunas ficavam invisíveis)");
}
console.log("abertura e visual ok");

// ---- 2026-11-26: sem treinos pré-definidos, corrigir nome de exercício e peso equivalente ----
{
  const L = require("../lib/life") as typeof import("../lib/life");
  const P = require("../lib/predefinidos") as typeof import("../lib/predefinidos");
  const W = require("../lib/pesos") as typeof import("../lib/pesos");
  const St = require("../lib/store") as typeof import("../lib/store");
  const d0 = { version: 1, txs: [], father: [], rules: [], config: DEFAULT_CONFIG, lastBackup: null } as unknown as Data;
  // os três treinos prontos saem; os seus ficam; os dias continuam de treino (livre); o histórico guarda o nome
  let d = L.saveRoutine(d0, { id: "rot-peito", name: "Peito, tríceps e ombro", exercises: ["Crucifixo"] });
  d = L.saveRoutine(d, { id: "x1", name: "Perna", exercises: ["Leg press"] });
  d = L.saveRoutine(d, { id: "meu", name: "Meu treino de sábado", exercises: ["Remada baixa"] });
  d = L.setTrainingDay(L.setTrainingDay(d, 2, "rot-peito"), 6, "meu");
  d = L.setDayExtra(d, 2, { focus: "Peito" });
  d = L.saveWorkout(d, { id: "w", date: "2026-11-10", routineId: "rot-peito", sets: [{ ex: "Crucifixo", kg: 20, reps: 10 }] });
  d = { ...d, fit: { ...L.fitOf(d), semPredefinidos: false } }; // dados de antes da limpeza
  const limpo = P.semPredefinidos(d);
  const f = L.fitOf(limpo);
  assert.deepEqual(f.routines.map((r) => r.id), ["meu"]);
  assert.deepEqual(f.days, { "2": "", "6": "meu" }, "o dia continua de treino, como livre");
  assert.equal(f.dayExtra?.["2"], undefined, "o ajuste do treino pronto sai junto");
  assert.deepEqual([f.workouts[0].routineId, f.workouts[0].nome], [undefined, "Peito, tríceps e ombro"]);
  // só uma vez: uma rotina que você criar depois com esses nomes fica
  const depois = L.saveRoutine(limpo, { id: "novo", name: "Perna", exercises: [] });
  assert.equal(L.fitOf(P.semPredefinidos(depois)).routines.length, 2, "não apaga o que você criar depois");
  // restaurar backup antigo também tira; importar o arquivo de metas antigo não traz de volta
  assert.deepEqual(L.fitOf(St.parseBackup(JSON.stringify({ ...d, version: 1 })).data).routines.map((r) => r.id), ["meu"]);
  const arq = { fit: { replace: true, routines: [{ id: "rot-costas", name: "Costas e bíceps", exercises: ["Remada baixa"] }], days: { "5": "rot-costas" } } };
  const imp = L.importSetup(limpo, arq).data;
  assert.deepEqual([L.fitOf(imp).routines.length, L.fitOf(imp).days["5"]], [0, ""]);
  assert.ok(!("MODELOS" in L), "não existem mais modelos prontos");

  // corrigir o nome de uma máquina: muda no histórico e nas rotinas, inclusive só a maiúscula
  let e = L.saveRoutine(d0, { id: "r", name: "R", exercises: ["Maquina errada"] });
  e = L.saveWorkout(e, { id: "w", date: "2026-11-10", sets: [{ ex: "Maquina errada", kg: 10, reps: 10 }] });
  e = L.setExGroup(e, "Maquina errada", "Perna");
  const certo = L.juntarExercicios(e, "Maquina errada", "Cadeira adutora");
  assert.deepEqual([L.fitOf(certo).workouts[0].sets[0].ex, L.fitOf(certo).routines[0].exercises[0], L.fitOf(certo).exGroups?.["Cadeira adutora"]], ["Cadeira adutora", "Cadeira adutora", "Perna"]);
  const caixa = L.juntarExercicios(e, "Maquina errada", "Máquina errada");
  assert.deepEqual([L.fitOf(caixa).workouts[0].sets[0].ex, L.fitOf(caixa).routines[0].exercises, L.fitOf(caixa).exGroups?.["Máquina errada"]], ["Máquina errada", ["Máquina errada"], "Perna"]);

  // equivalências de peso
  const c = W.coisasOf(d0);
  assert.ok(c.every((x, i) => !i || x.kg >= c[i - 1].kg), "em ordem de peso");
  assert.equal(W.equivalente(c, 3).coisa, null);
  assert.equal(W.equivalente(c, 6000).frase, "1 elefante africano");
  assert.equal(W.equivalente(c, 12000).frase, "1 ônibus");
  assert.equal(W.equivalente(c, 3000).frase, "1,3 rinoceronte", "plural só a partir de 2");
  assert.equal(W.equivalente(c, 70000).frase, "1,7 avião de passageiros (vazio)");
  assert.equal(W.equivalente(c, 1000).prox?.nome, "hipopótamo");
  assert.equal(W.equivalente(c, 1000).falta, 500);
  assert.equal(W.fmtPeso(740), "740 kg");
  assert.equal(W.fmtPeso(3450), "3,45 t");
  const com = W.salvarCoisa(d0, { nome: "moto", plural: "motos", emoji: "🏍️", kg: 150 });
  assert.equal(W.equivalente(W.coisasOf(com), 160).frase, "1,1 moto", "comparação sua entra na lista");
  assert.equal(W.coisasOf(W.apagarCoisa(com, "moto")).length, W.COISAS.length);
}
console.log("treinos prontos, nomes e pesos ok");

// ---- 2026-11-26: cores do dinheiro ----
{
  const K = require("../lib/cores") as typeof import("../lib/cores");
  assert.deepEqual(K.coresVars(undefined), { "--barra-meu": null, "--barra-devem": null, "--barra-pai": null, "--pai": null }, "sem escolha vale o tema");
  assert.deepEqual(K.coresVars({ meu: "#112233", pai: "#abcdef", devem: "vermelho" }), { "--barra-meu": "#112233", "--barra-devem": null, "--barra-pai": "#abcdef", "--pai": "#abcdef" }, "cor inválida é ignorada");
  // conta 1000, 300 são do pai, outros devem 200
  assert.deepEqual(K.fatiasDoDinheiro(1000, 300, 200).map((f) => [f.k, f.valor]), [["meu", 700], ["pai", 300], ["devem", 200]]);
  // pai deve 500: tudo na conta é seu e a dívida dele aparece à parte
  assert.deepEqual(K.fatiasDoDinheiro(1000, -500, 0).map((f) => [f.k, f.valor, f.quem]), [["meu", 1000, "meu"], ["paiDeve", 500, "pai"]]);
  assert.deepEqual(K.fatiasDoDinheiro(100, 300, 0).map((f) => [f.k, f.valor]), [["meu", 0], ["pai", 300]], "conta menor que o dinheiro do pai não fica negativa");
}
console.log("cores do dinheiro ok");

// ---- 2026-11-26: juntar vários exercícios de uma vez ----
{
  const L = require("../lib/life") as typeof import("../lib/life");
  const d0 = { version: 1, txs: [], father: [], rules: [], config: DEFAULT_CONFIG, lastBackup: null } as unknown as Data;
  let d = L.saveRoutine(d0, { id: "r", name: "R", exercises: ["Leg 45", "Leg press", "Legpress", "Stiff"] });
  d = L.saveWorkout(d, { id: "a", date: "2026-11-01", sets: [{ ex: "Leg press", kg: 100, reps: 10 }, { ex: "Leg press", kg: 100, reps: 8 }, { ex: "Leg 45", kg: 90, reps: 10 }] });
  d = L.saveWorkout(d, { id: "b", date: "2026-11-08", sets: [{ ex: "Legpress", kg: 110, reps: 6 }, { ex: "Stiff", kg: 40, reps: 10 }], pend: ["Leg 45"] });
  d = L.setExGroup(d, "Leg press", "Perna");
  assert.equal(L.seriesDoExercicio(d, "Leg press"), 2);
  const j = L.juntarVarios(d, ["Leg 45", "Leg press", "Legpress"], "Leg press");
  assert.deepEqual(L.knownExercises(j), ["Leg press", "Stiff"]);
  assert.equal(L.seriesDoExercicio(j, "Leg press"), 4, "nenhuma série se perde");
  assert.deepEqual(L.fitOf(j).routines[0].exercises, ["Leg press", "Stiff"], "a rotina não repete");
  assert.equal(L.fitOf(j).exGroups?.["Leg press"], "Perna");
  assert.equal(L.fitOf(j).workouts[0].sets.reduce((a, s) => a + s.kg * s.reps, 0), 2700, "o peso levantado não muda");
  // nome novo, escrito por você: leva o grupo do escolhido
  const n = L.juntarVarios(d, ["Leg 45", "Leg press"], "Leg press 45 graus", "Leg press");
  assert.deepEqual([L.knownExercises(n).includes("Leg press 45 graus"), L.knownExercises(n).includes("Leg 45"), L.fitOf(n).exGroups?.["Leg press 45 graus"]], [true, false, "Perna"]);
  assert.equal(L.juntarVarios(d, ["Leg 45"], "  "), d, "nome vazio não muda nada");
}
console.log("juntar vários exercícios ok");

// ---- 2026-11-29: renomear e adicionar exercício juntavam sozinhos ----
{
  const L = require("../lib/life") as typeof import("../lib/life");
  const fs = require("fs") as typeof import("fs");
  const d0 = { version: 1, txs: [], father: [], rules: [], config: DEFAULT_CONFIG, lastBackup: null } as unknown as Data;
  let d = L.saveRoutine(d0, { id: "r", name: "R", exercises: ["Supino reto", "Supino inclinado"] });
  d = L.saveWorkout(d, { id: "a", date: "2026-11-10", sets: [{ ex: "Supino reto", kg: 40, reps: 10 }, { ex: "Supino inclinado", kg: 30, reps: 10 }] });
  d = L.saveWorkout(d, { id: "b", date: "2026-11-17", sets: [{ ex: "Supino reto", kg: 42, reps: 8 }] });
  assert.equal(L.renomearExercicio(d, "Supino reto", "Supino inclinado"), d, "nome de outro exercício não junta sem confirmar");
  assert.equal(L.renomearExercicio(d, "Supino reto", "supino INCLINADO"), d, "nem mudando maiúscula");
  assert.deepEqual(L.knownExercises(L.renomearExercicio(d, "Supino reto", "Supino inclinado", true)), ["Supino inclinado"]);
  assert.deepEqual(L.knownExercises(L.renomearExercicio(d, "Supino reto", "Supino máquina")), ["Supino inclinado", "Supino máquina"]);
  const blocos = [{ ex: "Supino reto", sets: [1] }, { ex: "Stiff", sets: [2] }];
  assert.deepEqual(L.trocarNoTreino(blocos, "Supino reto", "Supino na máquina").map((b) => b.ex), ["Supino na máquina", "Stiff"]);
  assert.deepEqual(L.trocarNoTreino(blocos, "Supino reto", "Stiff"), [{ ex: "Stiff", sets: [1, 2] }]);
  // quem já teve os nomes juntados recupera com um backup de antes
  const junto = L.juntarExercicios(d, "Supino inclinado", "Supino reto");
  const comNovo = L.saveWorkout(junto, { id: "c", date: "2026-11-24", sets: [{ ex: "Supino reto", kg: 44, reps: 8 }] });
  const rec = L.recuperarNomes(comNovo, d);
  assert.equal(rec.treinos, 1);
  assert.deepEqual(L.fitOf(rec.data).workouts.map((w) => w.sets.map((s) => s.ex)), [["Supino reto", "Supino inclinado"], ["Supino reto"], ["Supino reto"]]);
  assert.deepEqual(L.fitOf(rec.data).routines[0].exercises, ["Supino reto", "Supino inclinado"]);
  assert.equal(L.recuperarNomes(d, d).data, d);
  const tr = fs.readFileSync("components/Treino.tsx", "utf8");
  assert.ok(/noTreino \? "treino" : "tudo"/.test(tr), "dentro de um treino o padrão é trocar só nele");
  assert.ok(!/É o mesmo, usar este|ParecidosCard|!parecidos\.length &&/.test(tr), "criar exercício não pergunta para juntar nem esconde o botão Criar");
}
console.log("nomes de exercício não se juntam sozinhos ok");

// ---- séries de aquecimento e fim do abdômen ----
{
  const L = require("../lib/life") as typeof import("../lib/life");
  const d0 = { version: 1, txs: [], father: [], rules: [], config: DEFAULT_CONFIG, lastBackup: null } as unknown as Data;
  let d = L.saveWorkout(d0, { id: "a", date: "2026-11-17", sets: [{ ex: "Supino reto", kg: 40, reps: 8 }] });
  d = L.saveWorkout(d, { id: "b", date: "2026-11-24", sets: [{ ex: "Supino reto", kg: 90, reps: 3, aq: true }, { ex: "Supino reto", kg: 40, reps: 8 }] });
  assert.equal(L.feitoNaSemana(d, "2026-11-24").series.Peito, 1, "aquecimento não conta na semana");
  assert.equal(L.resumoDoDia(d, "2026-11-24", "2026-11-24").series, 1);
  assert.deepEqual(L.recordsOf(d, L.fitOf(d).workouts[1]), [], "aquecimento não vira recorde");
  assert.equal(L.exerciseHistory(d, "Supino reto")[1].kg, 40);
  assert.equal(L.lastSets(d, "Supino reto")?.sets[0].aq, true, "a marca volta no próximo treino");
  assert.equal(L.exerciciosDoTreino(L.fitOf(d).workouts[1])[0].sets[0].aq, true);
  assert.ok(!(L.GRUPOS as readonly string[]).includes("Abdômen") && !L.SUGESTOES.includes("Abdominal"));
  const velho = { ...d0, fit: { ...L.fitOf(d0), alvos: { cardioMin: 150, series: { Abdômen: 6 } }, exGroups: { Prancha: "Abdômen" } } };
  assert.equal(L.alvosOf(velho).series.Abdômen, undefined, "meta antiga de abdômen some");
  assert.equal(L.grupoDe(velho, "Prancha"), "Outros");
}
console.log("aquecimento e abdômen ok");

// ---- corrida ----
{
  const C = require("../lib/corrida") as typeof import("../lib/corrida");
  const L = require("../lib/life") as typeof import("../lib/life");
  const P = require("../lib/percursos") as typeof import("../lib/percursos");
  const d0 = { version: 1, txs: [], father: [], rules: [], config: DEFAULT_CONFIG, lastBackup: null } as unknown as Data;
  assert.deepEqual([C.parseTempo("25:30"), C.parseTempo("1:02:03"), C.parseTempo("32")], [1530, 3723, 1920]);
  assert.ok(Number.isNaN(C.parseTempo("7:99")) && Number.isNaN(C.parseTempo("")) && Number.isNaN(C.parseTempo("abc")));
  assert.equal(C.fmtTempo(3723), "1:02:03");
  const ps = C.parciais({ id: "", date: "2026-12-02", km: 2.5, seg: 1050, parciais: [400, 430, 440] });
  assert.deepEqual(ps.map((x) => [x.km, x.seg, x.estimado]), [[1, 400, false], [1, 430, false], [0.5, 220, false]]);
  assert.deepEqual(C.parciais({ id: "", date: "2026-12-02", km: 2, seg: 800 }).map((x) => [x.pace, x.estimado]), [[400, true], [400, true]]);
  // posição de cada km: volta recomeça, trecho aberto vai e volta
  const reta: [number, number][] = [[0, 0], [0, 0.009]];
  const L1 = C.comprimento(reta);
  assert.ok(Math.abs(C.pontoNoKm({ pts: reta, volta: false }, L1 * 1.5)[1] - 0.0045) < 1e-6);
  assert.ok(Math.abs(C.pontoNoKm({ pts: reta, volta: true }, L1 * 1.5)[1] - 0.0045) < 1e-6);
  assert.ok(Math.abs(C.pontoNoKm({ pts: reta, volta: false }, L1 * 1.8)[1] - 0.0018) < 1e-6);
  assert.ok(P.PERCURSOS.length >= 14 && new Set(P.PERCURSOS.map((p) => p.id)).size === P.PERCURSOS.length);
  const g = P.PERCURSOS.find((p) => p.id === "guara2")!;
  assert.ok(g.volta && Math.abs(C.comprimento(g.pts) - 7.8) < 0.3, "a volta no Guará II inteiro dá cerca de 7,8 km");
  for (const p of P.PERCURSOS) assert.ok(p.pts.every(([a, o]) => a < -15.6 && a > -15.95 && o < -47.75 && o > -48.12), p.id + " fora do DF");
  // salvar, resumo e cardio da semana
  const d = C.saveCorrida(d0, { id: "", date: "2026-12-02", km: 3, seg: 1500 });
  assert.equal(C.saveCorrida(d, { id: "", date: "2026-12-02", km: 0, seg: 100 }), d);
  assert.equal(L.feitoNaSemana(d, "2026-12-03").cardio, 25, "corrida conta como cardio");
  assert.deepEqual([C.resumoCorridas(d, "2026-12-03").semana, C.resumoCorridas(d, "2026-12-03").melhorPace], [3, 500]);
  const dia = L.resumoDoDia(d, "2026-12-02", "2026-12-03");
  assert.deepEqual([dia.feito, dia.corridas.length], [false, 1], "corrida aparece no dia sem contar como treino de academia");
  const e = C.ateOnde(C.destinosOf(d0), 2.5);
  assert.ok(e.chegou && e.prox && e.chegou.km <= 2.5 && e.prox.km > 2.5);
  // plano: quarta e domingo, termina na prova, longão cresce devagar e descansa antes
  assert.equal(C.provaPadrao("2026-11-29"), "2027-07-25");
  const pl = C.gerarPlano("2026-11-29", "2027-07-25", [0, 3]);
  const todas = pl.semanas.flatMap((s) => s.sessoes);
  assert.equal(pl.semanas.length, 34);
  assert.equal(todas[0].date, "2026-12-02");
  assert.deepEqual([todas[todas.length - 1].date, todas[todas.length - 1].km], ["2027-07-25", 21.1]);
  assert.ok(todas.every((x) => [0, 3].includes(new Date(x.date + "T12:00:00").getDay())));
  const longos = pl.semanas.slice(9, -1).map((s) => s.sessoes[s.sessoes.length - 1].km!);
  assert.equal(Math.max(...longos), 18);
  assert.ok(pl.semanas[9].sessoes[1].km! - pl.semanas[8].sessoes[1].km! <= 1.5, "a passagem para a fase de base é suave");
  assert.ok(longos.every((k, i) => !i || k - Math.max(...longos.slice(0, i)) <= 1.5), "o longão nunca salta mais de 1,5 km sobre o maior já feito");
  const sabado = C.gerarPlano("2026-11-29", "2027-07-24", [0, 3]).semanas;
  assert.equal(sabado[sabado.length - 1].sessoes.filter((x) => x.km === 21.1).length, 1, "prova no sábado continua no plano");
  assert.ok(todas.every((x) => x.km! > 0 && /km/.test(x.titulo + (x.km === 21.1 ? "km" : "")) && !/\bmin\b/.test(x.titulo + " " + x.detalhe)), "o plano é todo por quilômetro, nunca por minuto");
  assert.ok(C.gerarPlano("2026-11-29", "2027-02-01").aviso && !C.gerarPlano("2026-11-29", "2027-02-01").semanas.length);
  assert.ok(!C.gerarPlano("2026-11-29", "").semanas.length);
  // perna na véspera e cardio no dia da corrida viram aviso
  let a = L.saveRoutine(d0, { id: "p", name: "Perna", exercises: ["Leg press"], cardio: { tipo: "Bike", min: 20 } });
  a = L.setTrainingDay(L.setTrainingDay(a, 2, "p"), 0, "p");
  const av = C.avisosCorrida(a, [0, 3]);
  assert.ok(av.some((x) => /véspera da corrida de quarta/.test(x)) && av.some((x) => /Domingo tem Bike/.test(x)));
  // leitura dos prints: confere antes de aceitar
  const ok = C.conferirStrava({ data: "2026-11-29", distanciaKm: 2.5, tempo: "17:30", parciais: ["6:40", "7:10", "7:20"], fcMedia: 150 }, "2026-11-29");
  assert.deepEqual([ok.km, ok.seg, ok.parciais, ok.alertas], [2.5, 1050, [400, 430, 440], []]);
  const ruim = C.conferirStrava({ data: "2030-01-01", distanciaKm: "muito", tempo: "x", parciais: ["1:00"] }, "2026-11-29");
  assert.deepEqual([ruim.km, ruim.seg, ruim.date, ruim.parciais], [undefined, undefined, undefined, undefined]);
  assert.ok(ruim.alertas.length >= 3);
  assert.ok(C.conferirStrava(null).alertas.length > 0);
}
console.log("corrida ok");

// ---- 2026-11-29: lista dos menus ilegível no tema escuro ----
{
  const css = (require("fs") as typeof import("fs")).readFileSync("app/globals.css", "utf8");
  assert.ok(/select option, select optgroup \{ background-color: var\(--card\); color: var\(--ink\); \}/.test(css), "a lista dos menus tem fundo e texto do tema");
  const cards = css.match(/--card: [^;]+;/g) ?? [];
  assert.ok(cards.length >= 3 && cards.every((c) => /^--card: #[0-9a-f]{6};$/i.test(c)), "--card é cor sólida em todos os temas");
}
console.log("menus legíveis ok");

// ---- 2026-11-29: trajetos que cortavam mato, água e trilho de metrô ----
{
  const C = require("../lib/corrida") as typeof import("../lib/corrida");
  const P = require("../lib/percursos") as typeof import("../lib/percursos");
  // os traçados antigos eram o contorno do terreno: poucos pontos e retas longas fora de qualquer pista
  assert.ok(!P.PERCURSOS.some((p) => p.id === "saburo" || p.id === "central-aguas-claras"), "parques sem pista mapeada ficam de fora");
  for (const id of ["aguas-claras", "guara", "olhos-dagua", "garcas", "dom-bosco", "taguaparque", "eixo-monumental"]) {
    const p = P.PERCURSOS.find((x) => x.id === id)!;
    const densidade = p.pts.length / C.comprimento(p.pts);
    assert.ok(densidade >= 8, `${id}: o traçado segue as curvas da pista (${densidade.toFixed(1)} pontos por km)`);
  }
  for (const p of P.PERCURSOS) if (p.volta) assert.ok(C.distKm(p.pts[0], p.pts[p.pts.length - 1]) < 0.05, p.id + ": volta precisa fechar");
}
console.log("trajetos ok");

// ---- 2026-11-29: não dava para digitar os segundos da corrida no iPhone ----
{
  const C = require("../lib/corrida") as typeof import("../lib/corrida");
  const fs = require("fs") as typeof import("fs");
  assert.equal(C.juntaTempo("", "26", "10"), 1570);
  assert.equal(C.juntaTempo("1", "02", "05"), 3725);
  assert.equal(C.juntaTempo("", "75", ""), 4500, "sem horas, os minutos podem passar de 59");
  for (const [h, m, s] of [["", "", ""], ["", "10", "60"], ["1", "70", "0"], ["", "2:5", ""]]) assert.ok(Number.isNaN(C.juntaTempo(h, m, s)), `${h}:${m}:${s}`);
  assert.deepEqual(C.separaTempo(3725), { h: "1", m: "2", s: "05" });
  assert.deepEqual(C.separaTempo(undefined), { h: "", m: "", s: "" });
  const tela = fs.readFileSync("components/Corrida.tsx", "utf8");
  assert.ok(/\["h", "horas"\], \["m", "min"\], \["s", "seg"\]/.test(tela) && /Tempo em movimento/.test(tela), "o tempo tem campo próprio de segundos");
  assert.ok(!/placeholder="25:30"|placeholder="7:10, 7:25/.test(tela), "nenhum campo de corrida pede dois-pontos");
  assert.ok(/: minutos`/.test(tela) && /: segundos`/.test(tela), "cada km tem minutos e segundos");
  // km anotado só em parte: o resto divide o tempo que sobra
  const ps = C.parciais({ id: "", date: "2026-12-02", km: 3, seg: 1320, parciais: [400, 0, 0] });
  assert.deepEqual(ps.map((x) => [x.pace, x.estimado]), [[400, false], [460, true], [460, true]]);
  // dados completos: guarda, resume e lê dos prints
  const d0 = { version: 1, txs: [], father: [], rules: [], config: DEFAULT_CONFIG, lastBackup: null } as unknown as Data;
  const d = C.saveCorrida(d0, { id: "", date: "2026-12-02", km: 2, seg: 905, segTotal: 960, parciais: [450, 455], elevKm: [5, -3], elev: 5, kcal: 160, fc: 150, fcMax: 172, cad: 158, hora: "06:30", esforco: 6 });
  const g = C.corridasOf(d)[0];
  assert.deepEqual([g.seg, g.segTotal, g.fcMax, g.cad, g.hora, g.esforco, g.elevKm], [905, 960, 172, 158, "06:30", 6, [5, -3]]);
  const r = C.resumoCorridas(d, "2026-12-03");
  assert.deepEqual([r.tempo, r.paceGeral, r.melhorKm, r.subida, r.kcal], [905, 452.5, 450, 5, 160]);
  assert.ok(Math.abs(C.previsao({ km: 5, seg: 1800 }, 10) - 3753) < 2);
  const l = C.conferirStrava({ distanciaKm: 2, tempo: "15:05", tempoTotal: "16:00", hora: "06:30", parciais: ["7:30", "7:35"], elevacaoParciais: [5, -3], calorias: 160, fcMedia: 150, fcMax: 172, cadencia: 158, data: "2026-11-29" }, "2026-11-29");
  assert.deepEqual([l.seg, l.segTotal, l.hora, l.kcal, l.fcMax, l.cad, l.elevKm, l.alertas], [905, 960, "06:30", 160, 172, 158, [5, -3], []]);
}
console.log("tempo com segundos e dados completos ok");

// ---- comparações de peso se revezam; emoji só fora da corrida ----
{
  const W = require("../lib/pesos") as typeof import("../lib/pesos");
  const fs = require("fs") as typeof import("fs");
  const c = W.COISAS;
  assert.ok(c.every((x, i) => !i || x.kg >= c[i - 1].kg) && new Set(c.map((x) => x.nome)).size === c.length, "em ordem de peso e sem repetir");
  assert.ok(c.every((x) => x.emoji), "toda comparação de peso tem desenho");
  const dias = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"].map((x) => W.equivalente(c, 12000, W.sementeDoDia(x)));
  assert.equal(new Set(dias.map((e) => e.coisa!.nome)).size, 4, "dias seguidos mostram coisas diferentes");
  assert.ok(dias.every((e) => e.qtd >= 1 && e.qtd <= 15));
  assert.equal(W.sementeDoDia("2026-12-02") - W.sementeDoDia("2026-12-01"), 1);
  assert.equal(W.equivalente(c, 12000).frase, "1 ônibus", "sem semente continua a maior que cabe");
  assert.equal(W.equivalente(c, 3, 7).coisa, null);
  for (const f of ["components/Corrida.tsx", "components/MapaSat.tsx", "lib/corrida.ts", "lib/percursos.ts", "lib/cartao.ts", "components/CartaoCorrida.tsx"])
    assert.ok(!/(?![©])\p{Extended_Pictographic}/u.test(fs.readFileSync(f, "utf8")), f + ": corrida sem emoji");
}
console.log("comparações revezando ok");

// ---- ritmo ideal por km e cartão da corrida ----
{
  const C = require("../lib/corrida") as typeof import("../lib/corrida");
  const K = require("../lib/cartao") as typeof import("../lib/cartao");
  const d0 = { version: 1, txs: [], father: [], rules: [], config: DEFAULT_CONFIG, lastBackup: null } as unknown as Data;
  const r0 = C.ritmosDe(d0, "2026-12-01");
  assert.deepEqual([r0.origem, r0.leve, r0.longo, r0.forte, r0.prova], ["inicial", 480, 495, 435, 460]);
  // sai das suas corridas (a do próprio dia não muda a meta dele)
  let d = C.saveCorrida(d0, { id: "", date: "2026-11-29", km: 3, seg: 1350 });
  assert.deepEqual([C.ritmosDe(d, "2026-12-02").origem, C.ritmosDe(d, "2026-12-02").leve, C.ritmosDe(d, "2026-11-29").origem], ["corridas", 460, "inicial"]);
  assert.equal(C.ritmosPara(d, "2026-12-02", "2026-11-29").leve, 460, "a corrida de hoje já ajusta a próxima sessão");
  assert.equal(C.ritmosPara(d, "2027-07-25", "2026-11-30").leve, 460, "sessão distante usa as corridas recentes");
  assert.equal(C.ritmosPara(d, "2026-11-29", "2026-11-29").origem, "inicial");
  d = C.setPlano(d, { ritmoLeve: 420, metaMeia: 8862 });
  assert.deepEqual([C.ritmosDe(d, "2026-12-02").origem, C.ritmosDe(d, "2026-12-02").leve, C.ritmosDe(d, "2026-12-02").prova], ["meu", 420, 420]);
  // toda sessão do plano tem ritmo para cada km, somando a distância dela
  const pl = C.gerarPlano("2026-11-29", "2027-07-25", [0, 3]);
  for (const x of pl.semanas.flatMap((w) => w.sessoes)) {
    const kms = C.kmDaSessao(x.trechos, r0);
    assert.ok(Math.abs(kms.reduce((a, k) => a + k.km, 0) - x.km!) < 0.02, `${x.date} ${x.titulo}: os km somam a sessão`);
    assert.equal(kms.length, Math.ceil(x.km! - 0.005), x.titulo);
    assert.ok(kms.every((k) => k.pace >= 360 && k.pace <= 700), x.titulo + ": ritmo possível");
  }
  const alterna = C.kmDaSessao([{ m: 500, r: "leve" }, { m: 500, r: "andar" }], r0);
  assert.equal(alterna[0].pace, (480 + r0.andar) / 2, "km que alterna é a média");
  const longao = C.kmDaSessao(pl.semanas[12].sessoes[1].trechos, r0);
  assert.ok(longao[0].pace > longao[1].pace && longao[1].pace > longao[2].pace, "começa mais solto e chega no alvo");
  const prova = C.kmDaSessao(pl.semanas[33].sessoes[1].trechos, r0);
  assert.deepEqual([prova.length, prova[0].pace, prova[5].pace, prova[20].pace], [22, 472, 460, 455]);
  assert.ok(C.metaDoDia(C.setPlano(d0, { inicio: "2026-11-29", prova: "2027-07-25" }), "2026-12-02")!.length === 3);
  assert.equal(C.metaDoDia(d0, "2026-12-02"), null);
  // cartão
  const c = { id: "x", date: "2026-11-29", hora: "06:30", km: 3.42, seg: 1607, elev: 22, kcal: 265 };
  assert.equal(K.tituloDaCorrida(c), "Corrida de domingo de manhã");
  assert.equal(K.tituloDaCorrida({ ...c, hora: undefined }), "Corrida de domingo");
  assert.deepEqual(K.numerosDoCartao(c).principais.map((x) => x[1]), ["3,42 km", "7:50 /km", "26:47"]);
  assert.deepEqual(K.numerosDoCartao(c).extras.map((x) => x[0]), ["Subida", "Calorias"]);
  const fs = require("fs") as typeof import("fs");
  assert.ok(/crossOrigin = "anonymous"/.test(fs.readFileSync("lib/cartao.ts", "utf8")), "sem crossOrigin a imagem do cartão não salva");
}
console.log("ritmo por km e cartão ok");

// ---- 2026-11-29: a trava podia trancar o app para sempre ----
{
  const K = require("../lib/lock") as typeof import("../lib/lock");
  const fs = require("fs") as typeof import("fs");
  assert.equal(K.travaValida({ on: true, pinHash: "", credId: "" }), false, "ligada sem PIN e sem Face ID não tranca");
  assert.equal(K.travaValida({ on: true, pinHash: "abc", credId: "" }), true);
  assert.equal(K.travaValida({ on: false, pinHash: "abc", credId: "x" }), false);
  for (const n of [4, 5, 6, 7, 8]) {
    for (let i = 1; i < n; i++) assert.equal(K.avaliarPin(i, false), "espera", `PIN de ${n}: com ${i} números ainda não acusa erro`);
    assert.equal(K.avaliarPin(n, true), "abre", `PIN de ${n} números abre`);
  }
  assert.equal(K.avaliarPin(8, false), "erro");
  assert.equal(K.avaliarPin(5, false, true), "erro", "no botão Entrar, acusa erro");
  const tela = fs.readFileSync("components/Mais.tsx", "utf8");
  assert.ok(/e\.target\.checked && !lock\.pinHash/.test(tela), "ligar a trava sem PIN pede para criar o PIN");
  assert.ok(/travaValida\(d\.config\.lock\)/.test(fs.readFileSync("app/page.tsx", "utf8")), "o app só tranca com chave que abra");
}
console.log("trava por PIN ok");

// ---- 2026-11-29: rotina sua chamada "Perna" sumia numa instalação nova ----
{
  const L = require("../lib/life") as typeof import("../lib/life");
  const W = require("../lib/pesos") as typeof import("../lib/pesos");
  const St = require("../lib/store") as typeof import("../lib/store");
  const novo = { version: 1, txs: [], father: [], rules: [], config: DEFAULT_CONFIG, lastBackup: null } as unknown as Data;
  for (const base of [L.saveRoutine(novo, { id: "", name: "Perna", exercises: [] }),
    L.saveRoutine(W.salvarCoisa(novo, { nome: "moto", plural: "motos", emoji: "x", kg: 150 }), { id: "", name: "Costas e bíceps", exercises: [] })]) {
    assert.equal(L.fitOf(St.parseBackup(JSON.stringify(base)).data).routines.length, 1, "a rotina criada por você continua depois de reabrir");
  }
}
console.log("rotina nova não some ok");

// ---- 2026-11-29: o código não traz valores pessoais; o app começa neutro ----
{
  const c = CONFIG_DO_APP;
  assert.deepEqual([c.salary, c.bills.length, c.specialExpenses.length, c.accountBalance], [0, 0, 0, 0]);
  assert.ok(Math.abs(c.envelopes.reduce((a, e) => a + e.share, 0) - 1) < 1e-9, "as áreas iniciais somam o teto");
  const B = require("../lib/backup") as typeof import("../lib/backup");
  const vazio = { version: 1, txs: [], father: [], rules: [], config: c, lastBackup: null } as unknown as Data;
  assert.equal(B.temDados(vazio), false);
  assert.equal(B.temDados({ ...vazio, fit: { weights: [{ date: "2026-11-01", kg: 70 }], days: {}, time: "18:00", routines: [], workouts: [] } }), true, "só treino também conta: restaurar pergunta antes");
}
console.log("início neutro e restauração ok");

// ---- 2026-11-29: cada tecla relia todas as cópias antigas; sem espaço, o salvamento falhava ----
{
  const St = require("../lib/store") as typeof import("../lib/store");
  const g = globalThis as unknown as { localStorage?: unknown; alert?: unknown };
  const antes = { ls: g.localStorage, al: g.alert };
  const mem = new Map<string, string>();
  let leituras = 0, limite = Infinity, avisos = 0;
  g.localStorage = {
    getItem: (k: string) => { if (k === "rumo-snaps") leituras++; return mem.get(k) ?? null; },
    setItem: (k: string, v: string) => {
      const resto = [...mem].reduce((a, [kk, vv]) => a + (kk === k ? 0 : vv.length), 0);
      if (resto + v.length > limite) throw new Error("QuotaExceededError");
      mem.set(k, v);
    },
    removeItem: (k: string) => void mem.delete(k),
  };
  g.alert = () => { avisos++; };
  const base = { version: 1, txs: [], father: [], rules: [], config: CONFIG_DO_APP, lastBackup: null } as unknown as Data;
  St.setData(base); St.setData(base); St.setData(base);
  leituras = 0;
  for (let i = 0; i < 20; i++) St.setData(base);
  assert.equal(leituras, 0, "salvar não relê os pontos de volta a cada alteração");
  St.snapshotNow(base); St.snapshotNow(base);
  const total = [...mem.values()].reduce((a, v) => a + v.length, 0);
  limite = total + 50;
  St.setData({ ...base, config: { ...base.config, prefs: { ...base.config.prefs, name: "x".repeat(400) } } });
  assert.equal(avisos, 0, "sem espaço, abre mão de um ponto de volta antes de desistir");
  assert.ok(mem.get("financas:v1")!.includes("x".repeat(400)), "os dados novos foram salvos");
  g.localStorage = antes.ls; g.alert = antes.al;
}
console.log("salvar sem travar ok");

// ---- logos das lojas: reconhece marcas, nunca em transferência para pessoa, e você manda ----
{
  const Lo = require("../lib/lojas") as typeof import("../lib/lojas");
  const d = { config: CONFIG_DO_APP } as unknown as Data;
  assert.equal(Lo.siteDaLoja(d, "IFOOD *Restaurante"), "ifood.com.br");
  assert.equal(Lo.siteDaLoja(d, "Pix enviado para Uber Pereira"), null, "pessoa não vira marca");
  assert.equal(Lo.siteDaLoja(d, "Loja sem marca conhecida"), null);
  assert.equal(Lo.limparSite("https://www.Exemplo.com.br/pagina?x=1"), "exemplo.com.br");
  assert.equal(Lo.limparSite("não é site"), "");
  assert.ok(Lo.urlDoLogo("ifood.com.br").includes("ifood.com.br"));
  const meu = (site: string | undefined) => { const c = { config: { ...CONFIG_DO_APP } } as unknown as Data; return Lo.definirSite(c, "Padaria do Bairro", site); };
  assert.equal(Lo.siteDaLoja(meu("padaria.com.br"), "Padaria do Bairro"), "padaria.com.br");
  assert.equal(Lo.siteDaLoja(meu(""), "Padaria do Bairro"), null, "sem logo vale mais que o automático");
}
console.log("logos das lojas ok");

// ---- resumo do período do extrato e metas em um formato só ----
{
  const E = require("../lib/stats") as typeof import("../lib/stats");
  const tx = (date: string, amount: number) => ({ id: date + amount, date, amount, description: "x", category: "var_food" }) as unknown as Data["txs"][number];
  const txs = [tx("2026-10-05", -100), tx("2026-10-25", -900), tx("2026-11-03", -150), tx("2026-11-04", 500)];
  const r = E.resumoPeriodo(txs, "2026-11", "mes", new Date("2026-11-10T12:00:00"));
  assert.deepEqual([r.saidas, r.anterior, r.variacao], [150, 100, 50], "mês em andamento compara até o mesmo dia");
  assert.equal(r.porDia[9].atual, 150);
  assert.equal(r.porDia[10].atual, null);
  const tres = E.resumoPeriodo(txs, "2026-11", "tres", new Date("2026-11-30T12:00:00"));
  assert.deepEqual([tres.meses.length, tres.saidas, tres.variacao], [3, 1150, null]);
  assert.equal(E.resumoPeriodo(txs, "2026-11", "ano", new Date("2026-11-30T12:00:00")).meses.length, 11);
  const M = require("../lib/metas") as typeof import("../lib/metas");
  const d = { version: 1, txs: [], father: [], rules: [], lastBackup: null, config: { ...CONFIG_DO_APP, goalAmount: 1000, goalDeadline: "2027-03", accountBalance: 250 } } as unknown as Data;
  const m = M.metasResumo(d, new Date("2026-11-29T12:00:00"))[0];
  assert.deepEqual([m.pct, m.area, m.titulo.includes("março")], [25, "financeiras", true], "a meta principal usa o mês do prazo");
  const fs = require("fs") as typeof import("fs");
  assert.ok(!/Meta de dezembro/.test(fs.readFileSync("components/Home.tsx", "utf8")), "o mês da meta não é fixo");
}
console.log("período do extrato e metas ok");

// ---- 2026-11-29: queda aparecia com dois sinais ("▼ -7%") ----
{
  const fs = require("fs") as typeof import("fs");
  for (const [f, v] of [["Extrato", "resumo.variacao"], ["Home", "variacao"], ["Investimentos", "pct"], ["Treino", "tend"]]) {
    const linha = fs.readFileSync(`components/${f}.tsx`, "utf8").split("\n").find((l) => l.includes("▼") && l.includes(v))!;
    assert.ok(linha.includes(`Math.abs(${v})`), `${f}: depois da seta para baixo vai o número sem o sinal`);
  }
}
console.log("setas sem sinal repetido ok");

// ---- 2026-11-29: trecho final rápido esticava a barra do km e a janela rolava para o lado ----
{
  const C = require("../lib/corrida") as typeof import("../lib/corrida");
  assert.equal(C.larguraBarra(395, 80), 100, "nunca passa de 100%");
  assert.equal(C.larguraBarra(300, 400), 75);
  assert.equal(C.larguraBarra(300, 9000), 12, "sempre dá para ver a barra");
  const fs = require("fs") as typeof import("fs");
  assert.ok(/larguraBarra\(rapido\.pace, x\.pace\)/.test(fs.readFileSync("components/Corrida.tsx", "utf8")));
}
console.log("barra do km ok");

// ---- 2026-11-29: na tela de 320 px os textos se atropelavam (achado vendo as telas) ----
{
  const fs = require("fs") as typeof import("fs");
  const ler = (f: string) => fs.readFileSync(f, "utf8");
  const home = ler("components/Home.tsx"), ui = ler("components/ui.tsx");
  assert.ok(/partes\.length === 3 \? "grid-cols-3" : "grid-cols-2"/.test(home), "quatro partes do dinheiro viram duas colunas");
  assert.ok(/shrink-0 text-right">\s*<Money v=\{b\.amount\}/.test(home), "valor e situação da conta fixa ficam um sobre o outro");
  assert.ok(/<h2 className="min-w-0 /.test(ui) && /shrink-0 text-link font-semibold h-9 px-2">Fechar/.test(ui), "título comprido não espreme o Fechar");
  assert.ok(!ui.includes("⌄") && /<Icone n="abrir"/.test(ui), "a seta de abrir é um desenho (o caractere aparecia como a letra v)");
  assert.ok(/max-\[359px\]:grid-cols-1/.test(ler("components/charts.tsx")), "a legenda da rosca vai para baixo na tela estreita");
}
console.log("tela pequena ok");

// ---- 2026-12-05: recordes só olhavam a carga; janela deixava a página aparecer sob o teclado; cardio 0 de 90 sobrando ----
{
  const L = require("../lib/life") as typeof import("../lib/life");
  const fs = require("fs") as typeof import("fs");
  const base = { ...L.fitOf({} as never), workouts: [] } as never;
  let d = { fit: base } as never as import("../lib/types").Data;
  const treino = (dia: string, sets: [number, number][], aq: number[] = []) =>
    (d = L.saveWorkout(d, { id: "", date: dia, sets: sets.map(([kg, reps], i) => ({ ex: "Supino", kg, reps, ...(aq.includes(i) ? { aq: true } : {}) })) }));
  treino("2026-12-01", [[40, 10], [40, 8]]);
  const ws = () => L.fitOf(d).workouts;
  treino("2026-12-02", [[42.5, 5]]);
  assert.deepEqual(L.recordesDe(d, ws()[1]).map((r) => r.tipo), ["carga"], "carga maior (mesmo com menos repetições) é recorde");
  treino("2026-12-03", [[42.5, 7]]);
  assert.deepEqual(L.recordesDe(d, ws()[2]).map((r) => r.tipo), ["repetições"], "mesma carga com mais repetições é recorde");
  treino("2026-12-04", [[45, 6], [42.5, 9]]);
  assert.deepEqual(L.recordesDe(d, ws()[3]).map((r) => r.tipo), ["carga e repetições"], "subiu carga e repetições: conta os dois");
  treino("2026-12-05", [[45, 6], [20, 5]]);
  assert.deepEqual(L.recordesDe(d, ws()[4]), [], "igual ao que já fez não é recorde");
  treino("2026-12-06", [[60, 12]], [0]);
  assert.deepEqual(L.recordesDe(d, ws()[5]), [], "aquecimento não é recorde");
  assert.deepEqual(L.melhorSerie(d, "supino"), { kg: 45, reps: 6, date: "2026-12-04" });
  assert.deepEqual(L.sessoesDe(d, "Supino", "2026-12-03").map((s) => s.kg), [40, 42.5], "histórico só traz o que veio antes");
  const ui = fs.readFileSync("components/ui.tsx", "utf8"), tr = fs.readFileSync("components/Treino.tsx", "utf8"), hb = fs.readFileSync("components/Habitos.tsx", "utf8");
  assert.ok(!/height: vv\.h \}/.test(ui) && /style=\{\{ top: 0, bottom: 0 \}\}/.test(ui), "a janela cobre a tela toda, a página não aparece embaixo");
  assert.ok(/vv\.baixo > 0 && <div[^>]*bg-\[var\(--sheet\)\]/.test(ui), "a faixa do teclado é pintada com a cor da janela");
  assert.ok(!tr.includes("<AguaCard") && !tr.includes("Água hoje") && !tr.includes('t: "Cardio"'), "a aba Treino não mostra água nem cardio 0 de 90");
  assert.ok(!hb.includes("{feito.cardio} de {al.cardioMin} min"), "metas da semana sem a barra de cardio");
  assert.ok(tr.includes("<CorridaDeHoje") && tr.includes("<HistoricoDeCargas"), "corrida de hoje fica; histórico de cargas aparece no exercício");
}
console.log("recordes e treino ok");

// ---- 2026-12-08: unilateral, recordes visíveis, histórico no Plano e no peso, CDB mês a mês ----
{
  const L = require("../lib/life") as typeof import("../lib/life");
  const fs = require("fs") as typeof import("fs");
  let d = { fit: { ...L.fitOf({} as never), workouts: [] } } as never as import("../lib/types").Data;
  d = L.saveWorkout(d, { id: "", date: "2026-12-01", sets: [{ ex: "Rosca", kg: 10, reps: 10, dir: { kg: 10, reps: 8 } }] });
  d = L.saveWorkout(d, { id: "", date: "2026-12-03", sets: [{ ex: "Rosca", kg: 0, reps: 0, dir: { kg: 12, reps: 8 } }] });
  const ws = L.fitOf(d).workouts;
  assert.equal(ws.length, 2, "série só com o lado direito não some ao salvar");
  assert.equal(L.ehUnilateral(d, "rosca"), true, "quem já anotou lado a lado continua unilateral");
  assert.equal(L.ehUnilateral(L.setUnilateral(d, "Rosca", false), "Rosca"), false, "dá para desligar");
  assert.equal(L.volumeDe(ws[0].sets[0]), 180, "o peso levantado soma os dois lados");
  assert.equal(L.fmtSerie(ws[0].sets[0]), "E 10×10 · D 10×8");
  assert.deepEqual(L.recordesDe(d, ws[1]).map((r) => [r.tipo, r.kg, r.antes.kg]), [["carga", 12, 10]], "recorde olha cada lado e diz o que era antes");
  assert.deepEqual(L.lastSets(d, "Rosca", "2026-12-02")!.sets[0].dir, { kg: 10, reps: 8 }, "a última vez traz o lado direito para preencher");
  assert.equal(L.weeklyVolume(d, 1, new Date("2026-12-04T12:00:00"))[0].volume, 276);
  const tr = fs.readFileSync("components/Treino.tsx", "utf8");
  assert.ok(/\{w && <RecordesDoTreino w=\{w\} \/>\}/.test(tr), "abrir um treino mostra quais recordes ele bateu");
  assert.ok(/<HistoricoDeCargas ex=\{nome\} todos \/>/.test(tr), "no Plano, tocar no exercício mostra as cargas");
  assert.ok(tr.includes("<HistoricoDoPeso />"), "o peso tem histórico");
  assert.ok(fs.readFileSync("components/Cdb.tsx", "utf8").includes("Próximos meses"), "CDB mostra os próximos meses");
}
console.log("unilateral e históricos ok");

// ---- 2026-12-17: aba de pular corda ----
{
  const C = require("../lib/corda") as typeof import("../lib/corda");
  let d = {} as never as import("../lib/types").Data;
  d = C.registrarCorda(d, "2026-12-15", 600, 800);
  d = C.registrarCorda(d, "2026-12-16", 300);
  d = C.registrarCorda(d, "2026-12-16", 330, 400);
  assert.deepEqual(C.cordaOf(d).log, [{ date: "2026-12-15", seg: 600, pulos: 800 }, { date: "2026-12-16", seg: 630, pulos: 400 }], "duas sessões no dia somam");
  assert.equal(C.sequenciaCorda(d, "2026-12-17"), 2, "hoje sem pular ainda não quebra a sequência");
  assert.equal(C.sequenciaCorda(d, "2026-12-18"), 0, "um dia inteiro sem pular quebra");
  assert.equal(C.registrarCorda(d, "2026-12-17", 0), d, "sem tempo nem pulos não anota");
  assert.deepEqual(C.semanaCorda(d, "2026-12-17").map((x) => x.feito), [false, false, false, false, true, true, false]);
  assert.equal(C.cordaOf(C.apagarCorda(d, "2026-12-15")).log.length, 1);
  const B = require("../lib/backup") as typeof import("../lib/backup");
  assert.ok(B.temDados({ txs: [], father: [], config: { cdb: {} }, fit: { workouts: [], routines: [], weights: [], corda: C.cordaOf(d) } } as never), "só corda também conta: restaurar pergunta antes");
}
console.log("pular corda ok");

// ---- 2026-12-22: aquecimento com peso, série nova repete, E/D lembrado, progresso por série, modo fantasia ----
{
  const L = require("../lib/life") as typeof import("../lib/life");
  const S = require("../lib/store") as typeof import("../lib/store");
  const fs2 = require("fs") as typeof import("fs");
  let d = { version: 1, txs: [], father: [], rules: [], config: CONFIG_DO_APP, lastBackup: null } as Data;
  d = L.saveWorkout(d, { id: "", date: "2026-12-20", sets: [{ ex: "Supino", kg: 20, reps: 0, aq: true }, { ex: "Supino", kg: 40, reps: 10 }] });
  const ws = L.fitOf(d).workouts[0].sets;
  assert.equal(ws.length, 2, "aquecimento só com o peso (sem repetições) é salvo");
  assert.equal(L.fmtSerie(ws[0]), "20 kg", "aquecimento sem repetições aparece só com o peso");
  assert.equal(L.validas(ws).length, 1, "o aquecimento continua fora das séries válidas");
  assert.equal(L.lastSets(d, "Supino")!.sets[0].kg, 20, "o peso do aquecimento volta na próxima vez");
  assert.deepEqual(L.novaSerie([{ kg: "40", reps: "10", kgD: "38", repsD: "9" }]), { kg: "40", reps: "10", kgD: "38", repsD: "9" }, "série nova repete esquerdo e direito");
  assert.deepEqual(L.novaSerie([{ kg: "40", reps: "10" }, { kg: "20", reps: "", aq: true }]), { kg: "40", reps: "10" }, "série nova copia a última série válida, não o aquecimento");
  const tr = fs2.readFileSync("components/Treino.tsx", "utf8");
  assert.ok(tr.includes("setUnilateral(a, e, true)"), "salvar com os dois lados marca o exercício como esquerdo e direito");
  assert.ok(tr.includes("porDia.get(x.date)"), "o progresso mostra as cargas de cada treino");
  assert.ok(/pesos\.length >= 2 && <HistoricoDoPeso \/>/.test(tr), "o progresso mostra o histórico do peso");
  S.setFantasia(true);
  const fake = S.getData();
  assert.ok(fake.txs.length > 20 && (fake.fit?.workouts.length ?? 0) > 10, "modo fantasia traz números inventados em todas as áreas");
  assert.equal(fake.config.lock, S.DEFAULT_CONFIG.lock, "a trava continua a sua no modo fantasia");
  S.setData({ ...fake, txs: [] });
  S.setFantasia(false);
  assert.equal(S.getData().txs.length, 0, "desligar volta aos dados reais e o que se mexeu na fantasia não fica");
}
console.log("aquecimento, série nova e fantasia ok");

// ---- 2026-12-22: curadoria completa. Cada item roda separado: se vários quebrarem, aparecem todos. ----
{
  const S = require("../lib/store") as typeof import("../lib/store");
  const L = require("../lib/life") as typeof import("../lib/life");
  const F = require("../lib/format") as typeof import("../lib/format");
  const I = require("../lib/insights") as typeof import("../lib/insights");
  const fs = require("fs") as typeof import("fs");
  const ler = (f: string) => fs.readFileSync(f, "utf8");
  const base = (x: Partial<Data> = {}): Data => ({ version: 1, txs: [], father: [], rules: [], receivables: [], config: CONFIG_DO_APP, lastBackup: null, ...x } as Data);
  const compra = (description: string, amount: number, date = "2026-11-10") => ({ date, description, amount });
  const comMemoria = (inicio: Record<string, string>, fn: (mem: Map<string, string>) => void) => {
    const g = globalThis as unknown as { localStorage?: unknown };
    const antes = g.localStorage, mem = new Map(Object.entries(inicio));
    g.localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
    try { S.recarregar(null); fn(mem); } finally { g.localStorage = antes; S.recarregar(null); S.leitura.defeito = false; }
  };
  const casos: [string, () => void][] = [
    ["desfazer não grava a fantasia nos dados reais", () => comMemoria({}, (mem) => {
      S.setData(base({ txs: [{ id: "real", date: "2026-11-01", description: "REAL", amount: -1, category: "var_bar" }] as never }));
      S.setFantasia(true);
      const desfaz = S.desfazerPara(S.getData());
      S.setFantasia(false);
      assert.equal(desfaz(), false);
      assert.deepEqual(S.getData().txs.map((t) => t.id), ["real"]);
      assert.ok(mem.get("financas:v1")!.includes("REAL"));
      assert.ok(/desfazerPara\(getData\(\)\)/.test(ler("components/ui.tsx")));
    })],
    ["dados que não abrem são guardados e volta a última cópia boa", () => comMemoria({
      "financas:v1": "{quebrado", "rumo-snaps": JSON.stringify([{ t: 2, json: "{ruim" }, { t: 1, json: JSON.stringify(base({ config: { ...CONFIG_DO_APP, accountBalance: 77 } })) }]),
    }, (mem) => {
      assert.equal(S.getData().config.accountBalance, 77);
      assert.equal(mem.get(S.DEFEITO), "{quebrado");
      assert.equal(S.leitura.defeito, true);
    })],
    ["transação sem descrição e lista faltando não derrubam os dados", () => comMemoria({
      "financas:v1": JSON.stringify({ version: 1, txs: [{ id: "a", date: "2026-11-01", amount: -5, category: "var_bar" }], father: null, config: { accountBalance: 5 } }),
    }, () => { assert.equal(S.getData().txs.length, 1); assert.deepEqual(S.getData().father, []); assert.equal(S.leitura.defeito, false); })],
    ["outra aba gravou: esta relê antes de gravar por cima", () => comMemoria({}, (mem) => {
      S.setData(base());
      mem.set("financas:v1", JSON.stringify(base({ config: { ...CONFIG_DO_APP, accountBalance: 123 } })));
      S.recarregar("financas:v1");
      assert.equal(S.getData().config.accountBalance, 123);
      assert.ok(/addEventListener\("storage"/.test(ler("lib/store.ts")));
    })],
    ["número com ponto decimal não vira milhar", () => {
      assert.deepEqual(["12.5", "12,5", "1.234", "1.234,56", "1234.56", "R$ 1.500", "0.125", "1,234.56", "101.5", "1.234.567"].map(F.lerNumero), [12.5, 12.5, 1234, 1234.56, 1234.56, 1500, 0.125, 1234.56, 101.5, 1234567]);
      assert.ok(Number.isNaN(F.lerNumero("")));
      for (const f of fs.readdirSync("components")) assert.ok(!/replace\(\/\\\.\/g, ""\)\.replace\(","/.test(ler(`components/${f}`)), `${f} usa o leitor único`);
    }],
    ["duas compras iguais no mesmo dia entram as duas, e reimportar não repete", () => {
      const x = [compra("CAFE", -5), compra("CAFE", -5), compra("OUTRO", -7)];
      const um = importParsed(base(), x, null, "2026-11-10").data;
      assert.equal(um.txs.length, 3);
      assert.equal(importParsed(um, x, null, "2026-11-10").data.txs.length, 3);
      const f1 = importInvoice(base(), x).data;
      assert.equal(f1.txs.length, 3);
      assert.equal(importInvoice(f1, x).imported, 0);
    }],
    ["compra dividida não volta ao reimportar", () => {
      const x = [compra("MERCADO", -30), compra("MERCADO", -30)];
      let d = importParsed(base(), x, null, "2026-11-10").data;
      d = splitTx(d, d.txs[0].id, [{ amount: -10, category: "var_food" }, { amount: -20, category: "fathers_expense" }]);
      assert.equal(importParsed(d, x, null, "2026-11-10").data.txs.length, 3);
    }],
    ["lançamento manual igual ao do extrato vira o do extrato, sem sumir", () => {
      const d = addManual(base(), { date: "2026-11-10", description: "CAFE", amount: -5, category: "var_food" });
      const r = importParsed(d, [compra("CAFE", -5)], null, "2026-11-10").data;
      assert.equal(r.txs.length, 1);
      assert.ok(!r.txs[0].manual);
    }],
    ["a data da compra na fatura não vira parcela", () => {
      const p = parseInvoiceText("Vencimento 10/12/2026\n12/11 LOJA AZUL 50,00\n13/11 LOJA VERDE 2/5 80,00", 2026).purchases;
      assert.deepEqual(p.map((x) => x.installment), [undefined, "2/5"]);
    }],
    ["apagar a entrada de quem pagou reabre a dívida, e corrigir acompanha", () => {
      let d = S.addReceivable(base(), { person: "Ana", description: "a", amount: 30, date: "2026-11-01", saiuDaConta: false });
      d = S.addReceivable(d, { person: "Ana", description: "b", amount: 20, date: "2026-11-02", saiuDaConta: false });
      d = S.payPerson(d, "Ana", { amount: 50, date: "2026-11-05", entrouNaConta: true });
      assert.equal(S.receivablesOpen(d), 0);
      assert.equal(d.txs.length, 1);
      const t = d.txs[0];
      assert.equal(S.receivablesOpen(deleteTx(d, t.id)), 50);
      const e = editManual(d, t.id, { date: t.date, description: t.description, amount: 35, category: "income_debt" });
      assert.equal(S.receivablesOpen(e), 15);
      assert.equal(S.receivablesOpen(deleteTx(e, e.txs[0].id)), 50);
    }],
    ["patrimônio dos meses passados conta cripto e o que te deviam", () => {
      const c = { id: "x", symbol: "BTC", name: "BTC", qty: 1, avgCost: 100, price: 100 };
      const d = base({ txs: [{ id: "v", date: "2026-08-02", description: "X", amount: 0, category: "var_bar" }] as never, cripto: [c] as never, receivables: [{ id: "r", person: "A", description: "", amount: 40, date: "2026-07-01", payments: [] }] as never });
      const h = netWorthHistory(d, 3, new Date("2026-11-20T12:00:00"));
      assert.ok(h.length >= 3, "tem meses passados");
      assert.equal(h[0].value, h[h.length - 1].value);
      assert.equal(h[h.length - 1].value, 140);
    }],
    ["mês andando compara com o anterior até o mesmo dia", () => {
      const tx = (date: string, amount: number) => ({ id: date, date, description: "X", amount, category: "var_bar" }) as never;
      const txs = [tx("2026-10-05", -10), tx("2026-10-25", -90), tx("2026-11-04", -10)];
      assert.deepEqual(categoryTable(txs, "2026-11", new Date("2026-11-10T12:00:00")), [{ key: "var_bar", value: 10, prev: 10 }]);
      assert.equal(categoryTable(txs, "2026-11", new Date("2026-12-10T12:00:00"))[0].prev, 100);
      assert.ok(/variableSpend\(mesAnterior\(/.test(ler("components/Home.tsx")));
      assert.equal(I.mesAnterior(txs, "2026-11", new Date("2026-11-10T12:00:00")).length, 1);
    }],
    ["trocar a categoria para CDB cria a aplicação e desfazer a troca tira", () => {
      const cfg = { ...CONFIG_DO_APP, cdb: { ...CONFIG_DO_APP.cdb, tranches: [{ id: "t0", name: "CDB", date: "2026-10-01", principal: 100, pct: 100 }] } } as never;
      let d = importParsed(base({ config: cfg }), [compra("PIX FULANO", -200)], null, "2026-11-10").data;
      const id = d.txs[0].id;
      d = recategorize(d, id, "savings_cdb", false).data;
      assert.deepEqual(d.config.cdb.tranches!.map((t) => [t.principal, t.txId ?? null]), [[100, null], [200, id]]);
      assert.equal(recategorize(d, id, "savings_invest", false).data.config.cdb.tranches!.length, 2);
      assert.deepEqual(recategorize(d, id, "var_bar", false).data.config.cdb.tranches!.map((t) => t.principal), [100]);
    }],
    ["CDB com mais de 400 dias úteis continua rendendo", () => {
      const itens = (hoje: string) => S.cdbItens(base({ config: { ...CONFIG_DO_APP, cdb: { ...CONFIG_DO_APP.cdb, cdiAnnual: 13.65, cdiDaily: {}, tranches: [{ id: "t", name: "CDB", date: "2024-01-01", principal: 1000, pct: 100 }] } } as never }), new Date(hoje + "T12:00:00"));
      assert.ok(itens("2026-11-20")[0].value > itens("2026-02-20")[0].value + 50);
    }],
    ["segundo treino do dia olha o primeiro, e o dia aparece uma vez só", () => {
      let d = base();
      const t = (kg: number, reps: number) => { d = L.saveWorkout(d, { id: "", date: "2026-11-10", sets: [{ ex: "Supino", kg, reps }] }); };
      t(40, 10); t(50, 10);
      const w = L.fitOf(d).workouts;
      assert.deepEqual([L.recordsOf(d, w[0]), L.recordsOf(d, w[1])], [[], ["Supino"]]);
      assert.equal(L.exerciseHistory(d, "Supino").length, 1);
      assert.equal(L.sessoesDe(d, "Supino").length, 1);
    }],
    ["juntar exercícios leva a marca de esquerdo e direito", () => {
      const d = L.juntarExercicios(L.setUnilateral(base(), "Rosca uni", true), "Rosca uni", "Rosca");
      assert.equal(L.ehUnilateral(d, "Rosca"), true);
    }],
    ["o grupo do exercício não depende de maiúscula nem de acento", () => {
      let d = L.setExGroup(base(), "Zzz exótico", "Costas");
      assert.equal(L.grupoDe(d, "ZZZ Exotico"), "Costas");
      d = L.setExGroup(d, "zzz exotico", "Peito");
      assert.equal(L.grupoDe(d, "Zzz exótico"), "Peito");
    }],
    ["treino editado pergunta antes de fechar e o lado direito digitado não some", () => {
      const tr = ler("components/Treino.tsx");
      assert.ok(tr.includes("estado !== inicial && !window.confirm"));
      assert.ok(tr.includes("|| b.sets.some((s) => !!s.repsD)"));
    }],
    ["modo fantasia não busca o CDI e as listas saem em ordem de data", () => {
      assert.ok(/if \(fantasiaOn\(\)\) return/.test(ler("lib/cdi.ts")));
      const { corridasOf } = require("../lib/corrida") as typeof import("../lib/corrida");
      S.setFantasia(true);
      const d = S.getData();
      S.setFantasia(false);
      for (const xs of [d.fit!.corridas!, d.fit!.corda!.log, corridasOf({ fit: { corridas: [{ date: "2026-02-01" }, { date: "2026-01-01" }] } } as never)])
        assert.deepEqual(xs.map((x) => x.date), xs.map((x) => x.date).sort());
    }],
    ["o botão + lança treino, corrida, corda e peso", () => {
      const v = ler("components/Voz.tsx"), tr = ler("components/Treino.tsx");
      assert.ok(v.includes("<LancarTreino") && v.includes('t: "Treino"') && v.includes('t: "Dinheiro"'));
      for (const x of ["<TreinoSheet", "<CorridaForm", "<AnotarCorda", "<PesoSheet"]) assert.ok(tr.slice(tr.indexOf("function LancarTreino"), tr.indexOf("function TreinoSheet")).includes(x), x);
    }],
    ["lançar gasto, parcela, voz e crédito do pai têm Desfazer", () => {
      for (const f of ["NewTx", "Pai", "Voz"]) assert.ok(!/[^a-zA-Z]update\(/.test(ler(`components/${f}.tsx`)), f);
    }],
    ["quem só tem treino também vê o botão +", () => {
      const p = ler("app/page.tsx");
      assert.ok(p.includes("const empty = !temDados(d)") && p.includes('!(empty && tab === "home") && <AcoesFab'));
    }],
    ["rodapé das janelas vai até a borda e a legenda da meta não cai no eixo", () => {
      for (const f of fs.readdirSync("components")) assert.ok(!ler(`components/${f}`).includes("sticky bottom-0 bg-bg"), f);
      assert.ok(/\.rodape \{[^}]*bottom: calc\(-1 \* var\(--pe\)\)/.test(ler("app/globals.css")));
      assert.ok(ler("components/charts.tsx").includes('"insideBottomLeft" : "insideTopLeft"'));
    }],
    ["texto do tema claro tem contraste de 4,5 para 1", () => {
      const css = ler("app/globals.css"), raiz = css.slice(css.indexOf(":root {"), css.indexOf("}", css.indexOf(":root {")));
      const cor = (n: string) => new RegExp(`--${n}: (#[0-9a-f]{6})`).exec(raiz)![1];
      const lum = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
      for (const t of ["ink", "ink2", "ink3", "ok", "alert", "link"]) for (const f of ["card", ...(t.startsWith("ink") ? ["bg", "fill"] : [])]) {
        const [a, b] = [lum(cor(t)), lum(cor(f))].sort((x, y) => y - x);
        assert.ok((a + 0.05) / (b + 0.05) >= 4.5, `${t} sobre ${f}: ${((a + 0.05) / (b + 0.05)).toFixed(2)}`);
      }
    }],
    ["eixo dos gráficos tem números redondos e a rosca soma 100", () => {
      assert.deepEqual(F.escala(71.3, 78.9).ticks, [70, 72, 74, 76, 78, 80]);
      assert.deepEqual(F.escala(0, 9700).ticks, [0, 2500, 5000, 7500, 10000]);
      assert.deepEqual(F.escala(5, 5).ticks.length >= 2, true);
      assert.deepEqual(F.porcentos([1, 1, 1]), [34, 33, 33]);
      assert.deepEqual(F.porcentos([0, 0]), [0, 0]);
    }],
    ["a seta dos menus não é apagada pela regra dos campos", () => {
      const css = ler("app/globals.css");
      assert.ok(css.indexOf("select { -webkit-appearance") > css.indexOf("  background: var(--fill);\n  color: var(--ink);".replace(/\n/g, css.includes("\r\n") ? "\r\n" : "\n")));
    }],
    ["a faixa do modo fantasia não cobre os títulos", () => {
      for (const f of ["Treino", "Metas", "Investimentos"]) assert.ok(/sticky top-0[^\n]*--faixa/.test(ler(`components/${f}.tsx`)), f);
    }],
    ["nome de loja com de, da e do fica em minúscula", () => assert.equal(prettyName("PADARIA DO ZE DA SILVA"), "Padaria do Ze da Silva")],
  ];
  const falhas = casos.flatMap(([nome, fn]) => { try { fn(); return []; } catch (e) { return [`${nome}: ${(e as Error).message.split("\n").slice(0, 12).join(" ")}`]; } });
  assert.deepEqual(falhas, [], "\n" + falhas.join("\n"));
}
console.log("curadoria completa ok");
