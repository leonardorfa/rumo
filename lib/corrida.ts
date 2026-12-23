// Corrida: contas de ritmo e parciais, posição de cada km no percurso, equivalências de distância,
// plano de iniciante até a meia maratona e a conferência do que é lido dos prints do Strava.
import { addDaysIso, fitOf, grupoDaRotina, planForDay, WEEKDAYS } from "./life";
import { localDay } from "./format";
import { PERCURSOS, type Percurso } from "./percursos";
import type { Corrida, Data, Fit, PlanoCorrida } from "./types";

export const MEIA_KM = 21.1;
export type LatLon = [number, number];

const setFit = (d: Data, patch: Partial<Fit>): Data => ({ ...d, fit: { ...fitOf(d), ...patch } });
const r2 = (v: number) => Math.round(v * 100) / 100;

// ---------- tempo e ritmo ----------

/** "32:10", "1:02:33" ou "32" (minutos) -> segundos. NaN se não der para entender. */
export function parseTempo(v: string): number {
  const p = v.trim().replace(",", ".").split(":");
  if (!v.trim() || p.length > 3 || p.some((x) => !/^\d+(\.\d+)?$/.test(x))) return NaN;
  const n = p.map(Number);
  if (n.length === 1) return Math.round(n[0] * 60);
  if (n.slice(1).some((x) => x >= 60)) return NaN;
  return Math.round(n.reduce((a, x) => a * 60 + x, 0));
}
/** Campos separados (horas, minutos, segundos) -> segundos. NaN se vazio ou impossível. */
export function juntaTempo(h: string, m: string, s: string): number {
  const v = [h, m, s].map((x) => x.trim());
  if (v.every((x) => !x) || v.some((x) => x && !/^\d+$/.test(x))) return NaN;
  const [hh, mm, ss] = v.map(Number);
  if (ss >= 60 || (v[0] && mm >= 60)) return NaN;
  return hh * 3600 + mm * 60 + ss;
}
export function separaTempo(seg?: number) {
  if (!seg) return { h: "", m: "", s: "" };
  const t = Math.round(seg), h = Math.floor(t / 3600);
  return { h: h ? String(h) : "", m: String(Math.floor((t % 3600) / 60)), s: String(t % 60).padStart(2, "0") };
}
/** Estimativa de tempo em outra distância (fórmula de Riegel). */
export const previsao = (c: { km: number; seg: number }, km: number) => c.seg * (km / c.km) ** 1.06;

export function fmtTempo(seg: number): string {
  const s = Math.round(seg), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}
export const fmtPace = (segPorKm: number) => `${fmtTempo(segPorKm)} /km`;
export const fmtKm = (km: number) => `${km.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} km`;
export const pace = (c: { km: number; seg: number }) => c.seg / c.km;

export interface Parcial { n: number; km: number; pace: number; seg: number; acum: number; estimado: boolean }
/** Quanto foi cada km. O que não foi anotado divide o tempo que sobrou (marcado como estimado). */
export function parciais(c: Corrida): Parcial[] {
  const n = Math.ceil(c.km - 0.005);
  const dadas = c.parciais?.length === n ? c.parciais : [];
  const tam = Array.from({ length: n }, (_, i) => r2(i < n - 1 ? 1 : c.km - (n - 1)));
  const sabido = tam.reduce((a, km, i) => a + (dadas[i] > 0 ? dadas[i] * km : 0), 0);
  const faltaKm = tam.reduce((a, km, i) => a + (dadas[i] > 0 ? 0 : km), 0);
  const resto = faltaKm > 0 && c.seg > sabido ? (c.seg - sabido) / faltaKm : pace(c);
  let acum = 0;
  return tam.map((km, i) => {
    const p = dadas[i] > 0 ? dadas[i] : resto;
    const seg = p * km;
    acum += seg;
    return { n: i + 1, km, pace: p, seg, acum, estimado: !(dadas[i] > 0) };
  });
}

// ---------- registro ----------

const porData = <T extends { date: string }>(xs: T[]) => [...xs].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
export const corridasOf = (d: Data) => porData(fitOf(d).corridas ?? []);
export const corridaValida = (c: { km: number; seg: number }) => c.km >= 0.1 && c.km <= 100 && c.seg >= 30 && c.seg <= 86400;
export function saveCorrida(d: Data, c: Corrida): Data {
  if (!corridaValida(c)) return d;
  const todas = corridasOf(d);
  const id = c.id || `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const novo: Corrida = { ...c, id, km: r2(c.km), seg: Math.round(c.seg) };
  if (!novo.parciais?.some((p) => p > 0)) delete novo.parciais;
  if (!novo.elevKm?.some((e) => e !== 0)) delete novo.elevKm;
  return setFit(d, { corridas: (todas.some((x) => x.id === id) ? todas.map((x) => (x.id === id ? novo : x)) : [...todas, novo]).sort((a, b) => (a.date < b.date ? -1 : 1)) });
}
export const deleteCorrida = (d: Data, id: string): Data => setFit(d, { corridas: corridasOf(d).filter((c) => c.id !== id) });

export function resumoCorridas(d: Data, hoje = localDay()) {
  const cs = corridasOf(d);
  const seg = addDaysIso(hoje, -((new Date(`${hoje}T12:00:00`).getDay() + 6) % 7)), dom = addDaysIso(seg, 6);
  const soma = (xs: Corrida[]) => r2(xs.reduce((a, c) => a + c.km, 0));
  const longas = cs.filter((c) => c.km >= 1);
  return {
    n: cs.length,
    semana: soma(cs.filter((c) => c.date >= seg && c.date <= dom)),
    mes: soma(cs.filter((c) => c.date.slice(0, 7) === hoje.slice(0, 7))),
    total: soma(cs),
    maior: Math.max(0, ...cs.map((c) => c.km)),
    melhorPace: longas.length ? Math.min(...longas.map(pace)) : null,
    tempo: cs.reduce((a, c) => a + c.seg, 0),
    paceGeral: cs.length ? cs.reduce((a, c) => a + c.seg, 0) / cs.reduce((a, c) => a + c.km, 0) : null,
    // o km inteiro mais rápido que você anotou
    melhorKm: cs.flatMap((c) => parciais(c).filter((x) => !x.estimado && x.km >= 1).map((x) => x.pace)).reduce<number | null>((a, p) => (a === null || p < a ? p : a), null),
    subida: Math.round(cs.reduce((a, c) => a + (c.elev ?? 0), 0)),
    kcal: Math.round(cs.reduce((a, c) => a + (c.kcal ?? 0), 0)),
  };
}

// ---------- percursos e posição de cada km ----------

export const percursosOf = (d: Data): Percurso[] => [...PERCURSOS, ...(fitOf(d).percursos ?? [])];
export const savePercurso = (d: Data, p: Percurso): Data =>
  p.pts.length < 2 || !p.nome.trim() ? d : setFit(d, { percursos: [...(fitOf(d).percursos ?? []).filter((x) => x.id !== p.id), p] });
export const deletePercurso = (d: Data, id: string): Data => setFit(d, { percursos: (fitOf(d).percursos ?? []).filter((x) => x.id !== id) });

/** Distância em km entre dois pontos [lat, lon] (haversine). */
export function distKm(a: LatLon, b: LatLon): number {
  const rad = Math.PI / 180;
  const h = Math.sin(((b[0] - a[0]) * rad) / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(((b[1] - a[1]) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
export const comprimento = (pts: LatLon[]) => pts.slice(1).reduce((a, p, i) => a + distKm(pts[i], p), 0);

/** Onde você está depois de `km`: em volta fechada recomeça; em percurso aberto vai e volta. */
export function pontoNoKm(p: { pts: LatLon[]; volta: boolean }, km: number): LatLon {
  const total = comprimento(p.pts);
  if (!total) return p.pts[0];
  let x = p.volta ? km % total : km % (2 * total);
  if (!p.volta && x > total) x = 2 * total - x;
  for (let i = 1; i < p.pts.length; i++) {
    const a = p.pts[i - 1], b = p.pts[i], l = distKm(a, b);
    if (x <= l && l > 0) return [a[0] + ((b[0] - a[0]) * x) / l, a[1] + ((b[1] - a[1]) * x) / l];
    x -= l;
  }
  return p.pts[p.pts.length - 1];
}
/** O desenho do caminho entre o km `de` e o km `ate` (para destacar no mapa). */
export function trecho(p: { pts: LatLon[]; volta: boolean }, de: number, ate: number): LatLon[] {
  const n = Math.max(2, Math.ceil((ate - de) / 0.04) + 1);
  return Array.from({ length: n }, (_, i) => pontoNoKm(p, de + ((ate - de) * i) / (n - 1)));
}

// ---------- "isso é daqui até onde?" ----------

const RODOVIARIA: LatLon = [-15.7934, -47.8823];
const LUGARES: [string, number, number][] = [
  ["a Torre de TV", -15.7906, -47.8926], ["o Congresso Nacional", -15.7997, -47.8641], ["o Memorial JK", -15.7842, -47.9133],
  ["o Parque Olhos d'Água", -15.7439, -47.8847], ["o Palácio da Alvorada", -15.7924, -47.8229], ["a Ponte JK", -15.824, -47.8299],
  ["o Aeroporto", -15.8697, -47.9172], ["o Guará II", -15.835, -47.98], ["Águas Claras", -15.84, -48.027], ["Sobradinho", -15.652, -47.7878],
  ["Taguatinga", -15.8332, -48.0564], ["Ceilândia", -15.8179, -48.1081], ["o Gama", -16.0137, -48.064], ["Brazlândia", -15.6759, -48.2007],
  ["Formosa", -15.5372, -47.3345], ["Pirenópolis", -15.8507, -48.9594], ["Anápolis", -16.3281, -48.953], ["Goiânia", -16.6869, -49.2648],
  ["Alto Paraíso, na Chapada", -14.1305, -47.51], ["Uberlândia", -18.9186, -48.2772], ["Belo Horizonte", -19.9167, -43.9345],
  ["São Paulo", -23.5505, -46.6333], ["o Rio de Janeiro", -22.9068, -43.1729], ["Salvador", -12.9714, -38.5014],
];
export interface Destino { nome: string; km: number; meu?: boolean }
/** Destinos do app (em linha reta, saindo da Rodoviária do Plano Piloto) mais os que você criou. */
export const destinosOf = (d: Data): Destino[] =>
  [...LUGARES.map(([nome, la, lo]) => ({ nome, km: Math.round(distKm(RODOVIARIA, [la, lo]) * 10) / 10 })),
    ...(fitOf(d).corrida?.destinos ?? []).map((x) => ({ ...x, meu: true }))].sort((a, b) => a.km - b.km);
export function ateOnde(destinos: Destino[], km: number) {
  const chegou = [...destinos].reverse().find((x) => x.km <= km) ?? null;
  const prox = destinos.find((x) => x.km > km) ?? null;
  return { chegou, prox, falta: prox ? r2(prox.km - km) : 0 };
}
export const planoDe = (d: Data): PlanoCorrida => fitOf(d).corrida ?? {};
export const setPlano = (d: Data, patch: Partial<PlanoCorrida>): Data => setFit(d, { corrida: { ...planoDe(d), ...patch } });

// ---------- plano de iniciante até a meia maratona ----------

/** Um pedaço da sessão: quantos metros e em que tipo de ritmo (`mais` = segundos a somar por km). */
export interface Trecho { m: number; r: "leve" | "longo" | "forte" | "prova" | "andar"; mais?: number }
export interface Sessao { date: string; titulo: string; detalhe: string; km?: number; trechos: Trecho[] }
export interface Semana { n: number; fase: string; sessoes: Sessao[] }

const segundaDe = (iso: string) => addDaysIso(iso, -((new Date(`${iso}T12:00:00`).getDay() + 6) % 7));
const meio = (v: number) => Math.round(v * 2) / 2;

/** Último domingo de julho que deixa pelo menos 20 semanas de preparo. */
export function provaPadrao(hoje = localDay()): string {
  for (let ano = Number(hoje.slice(0, 4)); ; ano++) {
    const fim = `${ano}-07-31`;
    const dom = addDaysIso(fim, -new Date(`${fim}T12:00:00`).getDay());
    if (dom >= addDaysIso(hoje, 140)) return dom;
  }
}

// tudo por distância (nunca por minuto). Semanas 1 a 8: alternar correr e andar.
// [repetições da corrida curta, repetições da longa, metros correndo, metros andando]
const INICIO: [number, number, number, number][] = [
  [8, 9, 150, 200], [8, 10, 200, 200], [7, 8, 300, 200], [6, 7, 300, 200], [6, 7, 400, 200], [5, 6, 600, 200], [4, 5, 800, 200], [2, 3, 1500, 200],
];
const AQUECE = "500 m andando antes e depois.";
const LEVE = "Ritmo leve: dá para conversar.";
const trechoTxt = (m: number) => (m < 1000 ? `${m} m` : fmtKm(m / 1000));
/** Corrida contínua: o primeiro km mais solto para aquecer, depois o ritmo alvo. */
const estavel = (km: number, r: Trecho["r"]): Trecho[] =>
  [{ m: Math.min(km, 1) * 1000, r, mais: 15 }, { m: Math.min(Math.max(km - 1, 0), 1) * 1000, r, mais: 5 }, { m: Math.max(km - 2, 0) * 1000, r }].filter((t) => t.m > 0);
/** 4 × (500 m forte + 300 m leve) no meio de uma corrida leve. */
const comTiros = (km: number): Trecho[] => {
  const antes = (km - 3.2) / 2;
  return [...estavel(antes, "leve"), ...Array.from({ length: 4 }, (): Trecho[] => [{ m: 500, r: "forte" }, { m: 300, r: "leve" }]).flat(), { m: antes * 1000, r: "leve" }];
};

/**
 * Duas corridas por semana (a do domingo é a longa). Fase 1: correr e andar. Fase 2: o longão cresce
 * devagar, com uma semana mais leve a cada 4. Fase 3: duas semanas de descanso antes da prova.
 */
export function gerarPlano(inicio: string, prova: string, dias: number[] = [0, 3]): { semanas: Semana[]; aviso: string | null } {
  const seg1 = addDaysIso(inicio, (7 - ((new Date(`${inicio}T12:00:00`).getDay() + 6) % 7)) % 7); // primeira segunda
  const n = Math.round((Date.parse(`${segundaDe(prova)}T12:00:00Z`) - Date.parse(`${seg1}T12:00:00Z`)) / (7 * 864e5)) + 1;
  if (!(n >= 18)) return { semanas: [], aviso: `Faltam ${Math.max(0, n || 0)} semanas. Para sair do zero e chegar aos 21 km com segurança, o plano pede pelo menos 18. Escolha uma prova mais para frente.` };
  const ordem = [...new Set(dias)].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  if (!ordem.length) return { semanas: [], aviso: "Escolha os dias de corrida." };
  const longo = ordem.includes(0) ? 0 : ordem[ordem.length - 1];
  const construcao = n - 9 - 2;
  const semanas: Semana[] = Array.from({ length: n }, (_, i) => {
    const seg = addDaysIso(seg1, 7 * i);
    let fase: string;
    let curta: Omit<Sessao, "date">, longa: Omit<Sessao, "date">;
    if (i < 8) {
      const [a, b, c, w] = INICIO[i];
      const txt = (r: number) => {
        const km = r2((r * (c + w)) / 1000);
        const trechos = Array.from({ length: r }, (): Trecho[] => [{ m: c, r: "leve" }, { m: w, r: "andar" }]).flat();
        return { titulo: `${fmtKm(km)} correndo e andando`, km, trechos, detalhe: `${r} × (${trechoTxt(c)} correndo + ${trechoTxt(w)} andando). ${AQUECE} ${LEVE}` };
      };
      fase = "Correr e andar"; curta = txt(a); longa = txt(b);
    } else if (i === 8) {
      fase = "Correr e andar";
      curta = { titulo: "3 km correndo sem parar", km: 3, trechos: estavel(3, "leve"), detalhe: `${AQUECE} ${LEVE}` };
      longa = { titulo: "4 km correndo sem parar", km: 4, trechos: estavel(4, "longo"), detalhe: `${AQUECE} Vá devagar o bastante para não precisar andar.` };
    } else if (i < n - 2) {
      const k = i - 9, leve = k % 4 === 3 && k !== construcao - 1;
      const km = meio((5 + (13 * k) / Math.max(1, construcao - 1)) * (leve ? 0.75 : 1));
      const meioKm = meio(Math.min(8, 4 + k * 0.2) * (leve ? 0.8 : 1));
      fase = leve ? "Base (semana leve)" : "Base";
      const tiros = k >= construcao / 2 && !leve;
      curta = { titulo: `${fmtKm(meioKm)}`, km: meioKm, trechos: tiros ? comTiros(meioKm) : estavel(meioKm, "leve"), detalhe: tiros ? "No meio, 4 × (500 m mais forte + 300 m leve)." : LEVE };
      longa = { titulo: `Longão de ${fmtKm(km)}`, km, trechos: estavel(km, "longo"), detalhe: km >= 10 ? "Ritmo leve. Leve água e teste o que vai comer na prova." : LEVE };
    } else if (i === n - 2) {
      fase = "Descanso antes da prova";
      curta = { titulo: "6 km", km: 6, trechos: estavel(6, "leve"), detalhe: LEVE };
      longa = { titulo: "Longão de 12 km", km: 12, trechos: estavel(12, "longo"), detalhe: LEVE };
    } else {
      fase = "Semana da prova";
      curta = { titulo: "4 km bem leves", km: 4, trechos: estavel(4, "longo"), detalhe: "Só para soltar as pernas." };
      const trechosProva: Trecho[] = [{ m: 3000, r: "prova", mais: 12 }, { m: 13000, r: "prova" }, { m: 5100, r: "prova", mais: -5 }];
      longa = { titulo: "Meia maratona", km: MEIA_KM, trechos: trechosProva, detalhe: "Comece mais devagar do que dá vontade." };
    }
    let sessoes = ordem.map((dow): Sessao => ({ date: addDaysIso(seg, (dow + 6) % 7), ...(dow === longo ? longa : curta) }));
    // dia extra além dos dois: sempre uma corrida curta e leve
    if (i === n - 1) sessoes = [...sessoes.filter((s) => s.date < prova && s.titulo !== longa.titulo), { date: prova, ...longa }];
    return { n: i + 1, fase, sessoes };
  });
  return { semanas, aviso: n < 24 ? "Prazo apertado: se sentir dor ou cansaço que não passa, repita a semana ou adie a prova." : null };
}

// ---------- ritmo ideal de cada km ----------

export interface Ritmos { leve: number; longo: number; forte: number; prova: number; andar: number; origem: "inicial" | "corridas" | "meu" }
export const RITMO_INICIAL = 480; // 8:00 /km, até existir uma corrida sua
const de5 = (v: number) => Math.round(v / 5) * 5;

/**
 * Ritmos alvo (segundos por km). O leve vem do que você escolheu ou do meio das suas corridas dos últimos
 * 60 dias antes de `hoje`, com 10 s de folga (iniciante costuma correr mais forte do que devia).
 * Longão 15 s mais lento, tiros 45 s mais rápidos, prova 20 s mais rápida ou o tempo que você quer fazer.
 */
export function ritmosDe(d: Data, hoje = localDay()): Ritmos {
  const p = planoDe(d);
  const desde = addDaysIso(hoje, -60);
  const recentes = corridasOf(d).filter((c) => c.date >= desde && c.date < hoje && c.km >= 1).map(pace).sort((a, b) => a - b);
  const m = Math.floor(recentes.length / 2);
  const meioPace = recentes.length ? (recentes.length % 2 ? recentes[m] : (recentes[m - 1] + recentes[m]) / 2) : null;
  const leve = de5(p.ritmoLeve ?? (meioPace ? Math.min(720, Math.max(270, meioPace + 10)) : RITMO_INICIAL));
  return {
    leve, longo: leve + 15, forte: leve - 45, prova: p.metaMeia ? Math.round(p.metaMeia / MEIA_KM) : leve - 20,
    andar: Math.min(780, Math.max(600, leve + 150)), origem: p.ritmoLeve ? "meu" : meioPace ? "corridas" : "inicial",
  };
}

/**
 * Ritmos para mostrar numa sessão: a que já passou usa o que se sabia no dia; a que vem usa tudo até hoje
 * (a corrida de hoje já conta para a próxima, e uma data distante não "esquece" as corridas recentes).
 */
export const ritmosPara = (d: Data, dataSessao: string, hoje = localDay()) => ritmosDe(d, dataSessao <= hoje ? dataSessao : addDaysIso(hoje, 1));

export interface KmAlvo { n: number; km: number; pace: number; seg: number; acum: number }
/** O ritmo que cada km da sessão deve ter (média do km quando ele mistura trechos). */
export function kmDaSessao(trechos: Trecho[], r: Ritmos): KmAlvo[] {
  const out: KmAlvo[] = [];
  let m = 0, seg = 0, acum = 0;
  const fecha = () => { acum += seg; out.push({ n: out.length + 1, km: r2(m / 1000), pace: seg / (m / 1000), seg, acum }); m = 0; seg = 0; };
  for (const t of trechos) {
    let falta = t.m;
    while (falta > 0.01) {
      const parte = Math.min(falta, 1000 - m);
      m += parte; seg += (parte / 1000) * (r[t.r] + (t.mais ?? 0)); falta -= parte;
      if (m >= 999.99) fecha();
    }
  }
  if (m > 0.5) fecha();
  return out;
}
/** A meta do dia (para comparar com o que você correu), com os ritmos que valiam naquele dia. */
export function metaDoDia(d: Data, iso: string): KmAlvo[] | null {
  const p = planoDe(d);
  if (!p.inicio || !p.prova) return null;
  const s = gerarPlano(p.inicio, p.prova, p.dias).semanas.flatMap((x) => x.sessoes).find((x) => x.date === iso);
  return s ? kmDaSessao(s.trechos, ritmosDe(d, iso)) : null;
}

// ---------- mapa ----------

/** Projeção Mercator: coordenada -> pixel no zoom `z`. */
export const paraPixel = ([lat, lon]: LatLon, z: number): [number, number] => {
  const m = 256 * 2 ** z, s = Math.sin((lat * Math.PI) / 180);
  return [((lon + 180) / 360) * m, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * m];
};
export const tileSatelite = (z: number, x: number, y: number) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;

/** A sessão de hoje, ou a próxima. */
export const proximaSessao = (semanas: Semana[], hoje = localDay()) =>
  semanas.flatMap((s) => s.sessoes.map((x) => ({ ...x, semana: s.n, fase: s.fase }))).find((x) => x.date >= hoje) ?? null;

/** Choques entre a corrida e a academia: perna na véspera ou no dia, e cardio sobrando no dia de correr. */
export function avisosCorrida(d: Data, dias: number[] = planoDe(d).dias ?? [0, 3]): string[] {
  const out: string[] = [];
  const nome = (w: number) => WEEKDAYS[w].toLowerCase();
  for (const dia of dias) {
    for (const [w, quando] of [[(dia + 6) % 7, "na véspera"], [dia, "no mesmo dia"]] as const) {
      const r = planForDay(d, w)?.routine;
      if (r && grupoDaRotina(d, r) === "Perna") out.push(`Treino de perna (${r.name}) ${quando} da corrida de ${nome(dia)}: troque de dia ou pegue leve.`);
    }
    const c = planForDay(d, dia)?.cardio;
    if (c) out.push(`${WEEKDAYS[dia]} tem ${c.tipo} ${c.min} min no treino: a corrida já é o cardio do dia, pode pular.`);
  }
  return out;
}

// ---------- prints do Strava ----------

export type LeituraStrava = Partial<Omit<Corrida, "id" | "percursoId" | "nota">> & { alertas: string[] };

/** Confere o JSON que a IA tirou das imagens: nada fora do possível entra, e o que não fecha vira aviso. */
export function conferirStrava(bruto: unknown, hoje = localDay()): LeituraStrava {
  const j = (bruto && typeof bruto === "object" ? bruto : {}) as Record<string, unknown>;
  const num = (v: unknown, min: number, max: number) => (typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : undefined);
  const tempo = (v: unknown) => { const s = typeof v === "string" ? parseTempo(v) : NaN; return s >= 30 && s <= 86400 ? s : undefined; };
  const out: LeituraStrava = { alertas: [] };
  const poe = <K extends keyof LeituraStrava>(k: K, v: LeituraStrava[K] | undefined) => { if (v !== undefined) out[k] = v; };
  poe("km", num(j.distanciaKm, 0.1, 100));
  poe("seg", tempo(j.tempo));
  const total = tempo(j.tempoTotal);
  if (total !== undefined && total >= (out.seg ?? 0)) out.segTotal = total;
  if (typeof j.data === "string" && /^\d{4}-\d{2}-\d{2}$/.test(j.data) && j.data <= hoje && !Number.isNaN(Date.parse(j.data))) out.date = j.data;
  if (typeof j.hora === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(j.hora)) out.hora = j.hora;
  poe("elev", num(j.elevacaoM, 0, 5000));
  poe("fc", num(j.fcMedia, 40, 240));
  poe("fcMax", num(j.fcMax, 40, 250));
  poe("kcal", num(j.calorias, 1, 20000));
  poe("cad", num(j.cadencia, 50, 260));
  if (Array.isArray(j.parciais) && j.parciais.length) {
    const ps = j.parciais.map((p) => (typeof p === "string" ? parseTempo(p) : NaN));
    if (ps.every((p) => p >= 150 && p <= 1200) && out.km && ps.length === Math.ceil(out.km - 0.005)) {
      out.parciais = ps;
      const el = j.elevacaoParciais;
      if (Array.isArray(el) && el.length === ps.length && el.every((e) => num(e, -500, 500) !== undefined)) out.elevKm = el as number[];
    } else out.alertas.push("As parciais por km não vieram completas: confira ou deixe em branco.");
  }
  if (!out.km) out.alertas.push("Não achei a distância.");
  if (!out.seg) out.alertas.push("Não achei o tempo.");
  if (!out.date) out.alertas.push("Não achei a data: confira o dia.");
  if (out.km && out.seg) {
    const p = out.seg / out.km;
    if (p < 150 || p > 1200) out.alertas.push(`O ritmo deu ${fmtPace(p)}: confira distância e tempo.`);
    if (out.parciais) {
      const soma = parciais({ id: "", date: hoje, km: out.km, seg: out.seg, parciais: out.parciais }).reduce((a, x) => a + x.seg, 0);
      if (Math.abs(soma - out.seg) > out.seg * 0.08) out.alertas.push("A soma das parciais não bate com o tempo total: confira.");
    }
  }
  return out;
}

/** Largura (%) da barra de um km: o mais rápido enche; um trecho final ainda mais rápido não passa da borda. */
export const larguraBarra = (maisRapido: number, pace: number) => Math.min(100, Math.max(12, (maisRapido / pace) * 100));
