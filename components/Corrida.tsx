"use client";

import { useEffect, useRef, useState } from "react";
import { aiConfig, lerStrava, saveAiConfig } from "@/lib/ai";
import {
  ateOnde, avisosCorrida, comprimento, conferirStrava, corridasOf, corridaValida, deleteCorrida, deletePercurso, destinosOf, fmtKm, fmtPace, fmtTempo,
  gerarPlano, juntaTempo, kmDaSessao, MEIA_KM, metaDoDia, ritmosPara, type Ritmos, type Sessao, pace, parciais, percursosOf, previsao, separaTempo, planoDe, pontoNoKm, proximaSessao, provaPadrao, resumoCorridas, saveCorrida, savePercurso, setPlano, trecho,
  type LatLon, type LeituraStrava, larguraBarra } from "@/lib/corrida";
import { localDay } from "@/lib/format";
import { WEEKDAYS } from "@/lib/life";
import type { Percurso } from "@/lib/percursos";
import { update, useData } from "@/lib/store";
import type { Corrida } from "@/lib/types";
import CartaoCorrida, { MiniRota } from "./CartaoCorrida";
import { BarsChart, TrendChart } from "./charts";
import MapaSat, { type Marco } from "./MapaSat";
import { act, Button, Card, Expandir, FilePick, Progress, Section, Sheet, toast } from "./ui";

const dataBR = (iso: string) => iso.split("-").reverse().join("/");
const diaCurto = (iso: string) => `${WEEKDAYS[new Date(iso + "T12:00:00").getDay()].slice(0, 3)} ${dataBR(iso).slice(0, 5)}`;
const num = (v: number, max = 1) => v.toLocaleString("pt-BR", { maximumFractionDigits: max });
const parseNum = (v: string) => parseFloat(v.replace(",", "."));
const COR_RAPIDO = "#0f9d74", COR_MEDIO = "#5b6cff", COR_LENTO = "#e8590c";

export default function CorridaAba() {
  const d = useData();
  const hoje = localDay();
  const p = planoDe(d);
  const corridas = corridasOf(d);
  const r = resumoCorridas(d);
  const [form, setForm] = useState<{ c?: Corrida; leitura?: LeituraStrava } | null>(null);
  const [ver, setVer] = useState<string | null>(null);
  const [strava, setStrava] = useState(false);
  const [editando, setEditando] = useState(false);
  const vista = corridas.find((c) => c.id === ver);
  const plano = p.inicio && p.prova ? gerarPlano(p.inicio, p.prova, p.dias ?? [0, 3]) : null;
  const prox = plano ? proximaSessao(plano.semanas) : null;
  const feita = !!prox && corridas.some((c) => c.date === prox.date);
  const sessao = feita ? proximaSessao(plano!.semanas, nextDay(prox!.date)) : prox;
  const avisos = avisosCorrida(d);

  return (
    <>
      {!plano || editando ? <ComecarPlano onPronto={() => setEditando(false)} /> : (
        <Card className="mt-3">
          {sessao ? (
            <>
              <div className="text-[13px] text-ink3">{sessao.date === hoje ? "Hoje" : "Próxima"} · {diaCurto(sessao.date)} · semana {sessao.semana} de {plano.semanas.length}</div>
              <div className="text-[22px] font-bold">{sessao.titulo}</div>
              <div className="text-[13px] text-ink2">{sessao.detalhe}</div>
              <div className="text-[12px] text-ink3 mt-1">{sessao.fase}</div>
              <Expandir key={sessao.date} aberto className="mt-2" titulo={<span className="text-[14px] font-semibold">Ritmo ideal de cada km</span>}>
                <TabelaRitmos sessao={sessao} ritmos={ritmosPara(d, sessao.date)} />
              </Expandir>
            </>
          ) : <div className="font-semibold">Plano concluído.</div>}
          {p.prova && p.prova >= hoje && <div className="text-[13px] text-ink2 mt-2">Meia maratona em {dataBR(p.prova)}: faltam {Math.round((Date.parse(p.prova) - Date.parse(hoje)) / 864e5)} dias.</div>}
        </Card>
      )}

      <div className="grid grid-cols-2 gap-2 mt-3 text-[14px] [&>button]:!px-2">
        <Button tone="primary" onClick={() => setStrava(true)}>Print do Strava</Button>
        <Button onClick={() => setForm({})}>Anotar na mão</Button>
      </div>

      {plano && <MeusRitmos />}

      {avisos.length > 0 && (
        <Card className="mt-3">
          <div className="font-semibold mb-1">Corrida + academia</div>
          {avisos.map((a) => <p key={a} className="text-[13px] text-ink2 py-1">{a}</p>)}
        </Card>
      )}

      {corridas.length > 0 && (
        <>
          <Section>Seus números</Section>
          <Card>
            <div className="grid grid-cols-3 gap-x-2 gap-y-3 text-center">
              {[[`${num(r.semana, 2)} km`, "nesta semana"], [`${num(r.mes, 2)} km`, "neste mês"], [`${num(r.total, 2)} km`, `no total, em ${r.n} corrida${r.n === 1 ? "" : "s"}`], [fmtTempo(r.tempo), "tempo correndo"],
                [r.paceGeral ? fmtTempo(r.paceGeral) : "–", "ritmo médio geral /km"], [r.melhorPace ? fmtTempo(r.melhorPace) : "–", "melhor corrida /km"], [r.melhorKm ? fmtTempo(r.melhorKm) : "–", "km mais rápido"],
                ...(r.subida ? [[`${num(r.subida, 0)} m`, "de subida"]] : []), ...(r.kcal ? [[num(r.kcal, 0), "calorias"]] : [])].map(([v, l]) => (
                <div key={l}><div className="num text-[17px] font-bold">{v}</div><div className="text-[11px] text-ink3 leading-tight">{l}</div></div>
              ))}
            </div>
            <div className="mt-4">
              <div className="flex justify-between text-[13px] mb-1"><span className="text-ink2">Maior corrida rumo à meia</span><span className="font-semibold">{num(r.maior, 2)} de {num(MEIA_KM)} km</span></div>
              <Progress value={r.maior} max={MEIA_KM} color="var(--s1)" />
            </div>
          </Card>
          {corridas.length > 1 && (
            <Card className="mt-2">
              <div className="text-[13px] text-ink2">Distância por corrida (km)</div>
              <BarsChart name="km" data={corridas.slice(-10).map((c) => ({ label: dataBR(c.date).slice(0, 5), value: c.km }))} />
              <div className="text-[13px] text-ink2 mt-3">Ritmo médio por corrida (quanto mais baixo, mais rápido)</div>
              <TrendChart name="Ritmo /km" fmt={fmtTempo} eixo={fmtTempo} data={corridas.slice(-10).map((c) => ({ label: dataBR(c.date).slice(0, 5), value: Math.round(pace(c)) }))} />
            </Card>
          )}
          <div className="mt-2"><AteOnde titulo="Tudo que você já correu" km={r.total} /></div>
          <Destinos />

          <Section>Corridas</Section>
          <div className="card px-4">
            {[...corridas].reverse().map((c, i) => {
              const perc = percursosOf(d).find((x) => x.id === c.percursoId);
              return (
                <button key={c.id} onClick={() => setVer(c.id)} className={`w-full flex items-center gap-3 py-3 text-left ${i ? "border-t border-line" : ""}`}>
                  <MiniRota percurso={perc} />
                  <span className="flex-1 min-w-0">
                    <span className="block">{diaCurto(c.date)} · <b>{fmtKm(c.km)}</b></span>
                    <span className="block text-[12px] text-ink2">{fmtTempo(c.seg)} · {fmtPace(pace(c))}{c.fc ? ` · ${c.fc} bpm` : ""}{c.kcal ? ` · ${c.kcal} kcal` : ""}</span>
                    {perc && <span className="block text-[12px] text-ink3 line-clamp-2 leading-snug break-words">{perc.nome}</span>}
                  </span>
                  <span className="text-ink3 text-xl" aria-hidden>›</span>
                </button>
              );
            })}
          </div>
        </>
      )}

      <Percursos />
      {plano && <PlanoCompleto semanas={plano.semanas} aviso={plano.aviso} onMudar={() => { setEditando(true); window.scrollTo({ top: 0, behavior: "smooth" }); }} />}

      {strava && <StravaSheet onClose={() => setStrava(false)} onLido={(leitura) => { setStrava(false); setForm({ leitura }); }} />}
      {form && <CorridaForm c={form.c} leitura={form.leitura} onClose={() => setForm(null)} />}
      {vista && !form && <DetalheSheet c={vista} onClose={() => setVer(null)} onEditar={() => setForm({ c: vista })} />}
    </>
  );
}

const nextDay = (iso: string) => localDay(new Date(Date.parse(`${iso}T12:00:00`) + 864e5));

// ---------- plano ----------

function ComecarPlano({ onPronto }: { onPronto: () => void }) {
  const d = useData();
  const p = planoDe(d);
  const [prova, setProva] = useState(p.prova ?? provaPadrao());
  const [dias, setDias] = useState<number[]>(p.dias ?? [0, 3]);
  const inicio = p.inicio ?? localDay();
  const teste = gerarPlano(inicio, prova, dias);
  return (
    <Card className="mt-3">
      <div className="text-[18px] font-bold">Do zero à meia maratona</div>
      <p className="text-[13px] text-ink2 mt-1 mb-3">Começa alternando correr e andar. Confira o dia da prova e os dias em que vai correr.</p>
      <label className="block mb-3"><span className="block text-[13px] text-ink3 px-1 mb-1">Dia da meia maratona</span>
        <input type="date" value={prova} min={localDay()} onChange={(e) => setProva(e.target.value)} /></label>
      <div className="flex gap-1 mb-3" role="group" aria-label="Dias de corrida">
        {[1, 2, 3, 4, 5, 6, 0].map((w) => (
          <button key={w} aria-pressed={dias.includes(w)} onClick={() => setDias(dias.includes(w) ? dias.filter((x) => x !== w) : [...dias, w])}
            className={`flex-1 h-10 rounded-xl text-[13px] font-semibold ${dias.includes(w) ? "bg-ok text-[#031a14]" : "bg-fill text-ink3"}`}>{WEEKDAYS[w].slice(0, 3)}</button>
        ))}
      </div>
      {teste.aviso && <p className="text-[13px] text-alert mb-2">{teste.aviso}</p>}
      <Button tone="primary" className="w-full" disabled={!teste.semanas.length}
        onClick={() => { act("Plano salvo", (dd) => setPlano(dd, { inicio, prova, dias })); onPronto(); }}>Montar meu plano ({teste.semanas.length} semanas)</Button>
    </Card>
  );
}

function PlanoCompleto({ semanas, aviso, onMudar }: { semanas: ReturnType<typeof gerarPlano>["semanas"]; aviso: string | null; onMudar: () => void }) {
  const d = useData();
  const hoje = localDay();
  const corridas = corridasOf(d);
  const [tudo, setTudo] = useState(false);
  const atualN = (semanas.find((s) => s.sessoes.some((x) => x.date >= hoje)) ?? semanas[semanas.length - 1])?.n ?? 1;
  const mostradas = tudo ? semanas : semanas.filter((s) => s.n >= atualN && s.n < atualN + 3);
  return (
    <>
      <Section>Plano até a prova</Section>
      <Card>
        {aviso && <p className="text-[13px] text-alert mb-2">{aviso}</p>}
        <p className="text-[13px] text-ink2 mb-2">Dor que muda o jeito de pisar: pare. Antes de começar, vale um check-up, principalmente se você tem histórico de pressão, coração ou joelho.</p>
        {mostradas.map((s) => {
          return (
            <Expandir key={s.n} aberto={s.n === atualN} className="border-t border-line py-2" titulo={<span className="text-[14px]">Semana {s.n} · {dataBR(s.sessoes[0]?.date ?? hoje).slice(0, 5)} <span className="text-ink3">· {s.fase}</span></span>}>
              {s.sessoes.map((x) => (
                <div key={x.date} className="py-1.5 text-[14px]">
                  <div>{corridas.some((c) => c.date === x.date) ? <b className="text-ok">✓ </b> : null}{diaCurto(x.date)}: <b>{x.titulo}</b></div>
                  <div className="text-[12px] text-ink3">{x.detalhe}</div>
                  <Expandir titulo={<span className="text-[13px] text-link font-semibold">Ritmo de cada km</span>}>
                    <TabelaRitmos sessao={x} ritmos={ritmosPara(d, x.date)} />
                  </Expandir>
                </div>
              ))}
            </Expandir>
          );
        })}
        <div className="flex flex-wrap justify-between gap-x-3 mt-3">
          <button className="text-link text-[14px] font-semibold" onClick={() => setTudo(!tudo)}>{tudo ? "Mostrar menos" : `Ver as ${semanas.length} semanas`}</button>
          <button className="text-link text-[14px] font-semibold" onClick={onMudar}>Mudar prova ou dias</button>
        </div>
      </Card>
    </>
  );
}

// ---------- ritmo ideal ----------

function TabelaRitmos({ sessao, ritmos }: { sessao: Sessao; ritmos: Ritmos }) {
  const kms = kmDaSessao(sessao.trechos, ritmos);
  const anda = sessao.trechos.some((t) => t.r === "andar");
  const tiros = sessao.trechos.some((t) => t.r === "forte");
  return (
    <div className="mt-1">
      {anda && <p className="text-[12px] text-ink2 mb-1">Correndo a {fmtPace(ritmos.leve)} e andando a {fmtPace(ritmos.andar)}. Cada km dá a média abaixo.</p>}
      {tiros && <p className="text-[12px] text-ink2 mb-1">Nos trechos fortes, {fmtPace(ritmos.forte)}; nos leves, {fmtPace(ritmos.leve)}.</p>}
      <div className="grid grid-cols-3 text-[11px] text-ink3 border-b border-line pb-1"><span>Km</span><span className="text-center">Ritmo ideal</span><span className="text-right">Relógio</span></div>
      {kms.map((x) => (
        <div key={x.n} className="grid grid-cols-3 text-[13px] py-1 border-b border-line last:border-b-0">
          <span>{x.km < 0.995 ? `+${num(x.km, 2)}` : x.n}</span>
          <span className="num text-center font-semibold">{fmtTempo(x.pace)}</span>
          <span className="num text-right text-ink2">{fmtTempo(x.acum)}</span>
        </div>
      ))}
    </div>
  );
}

function MeusRitmos() {
  const d = useData();
  const r = ritmosPara(d, "9999-12-31"); // os que valem daqui para a frente
  const p = planoDe(d);
  const [aberto, setAberto] = useState(false);
  const [leve, setLeve] = useState<Tempo>({ h: "", m: "", s: "" });
  const [meta, setMeta] = useState<Tempo>({ h: "", m: "", s: "" });
  const vLeve = juntaTempo("", leve.m, leve.s), vMeta = juntaTempo(meta.h, meta.m, meta.s);
  const temLeve = !!(leve.m || leve.s), temMeta = !!(meta.h || meta.m || meta.s);
  const ok = (!temLeve || (vLeve >= 180 && vLeve <= 900)) && (!temMeta || (vMeta >= 3600 && vMeta <= 18000));
  const abrir = () => { const a = separaTempo(p.ritmoLeve), b = separaTempo(p.metaMeia); setLeve(a); setMeta(b); setAberto(true); };
  return (
    <Card className="mt-3">
      <div className="flex justify-between items-center"><span className="font-semibold">Seus ritmos por km</span><button className="text-link text-[14px] font-semibold" onClick={abrir}>Ajustar</button></div>
      <div className="grid grid-cols-4 text-center mt-2">
        {([["Leve", r.leve], ["Longão", r.longo], ["Forte", r.forte], ["Prova", r.prova]] as const).map(([n, v]) => (
          <div key={n}><div className="num font-bold">{fmtTempo(v)}</div><div className="text-[11px] text-ink3">{n}</div></div>
        ))}
      </div>
      <p className="text-[12px] text-ink3 mt-2">
        {r.origem === "meu" ? "Calculados do ritmo leve que você escolheu." : r.origem === "corridas" ? "Calculados das suas corridas dos últimos 60 dias." : "Estimativa inicial. Ajustam sozinhos quando você registrar corridas."} O que manda é conseguir conversar no ritmo leve.
      </p>
      {aberto && (
        <Sheet open onClose={() => setAberto(false)} title="Seus ritmos">
          <fieldset className="mb-3">
            <legend className="text-[13px] text-ink3 px-1 mb-1">Ritmo leve por km (em branco = automático)</legend>
            <div className="grid grid-cols-2 gap-2">
              <label><input inputMode="numeric" className="num text-center" value={leve.m} onChange={(e) => setLeve({ ...leve, m: soDigitos(e.target.value) })} aria-label="Ritmo leve: minutos" /><span className="block text-[11px] text-ink3 text-center">min</span></label>
              <label><input inputMode="numeric" className="num text-center" value={leve.s} onChange={(e) => setLeve({ ...leve, s: soDigitos(e.target.value) })} aria-label="Ritmo leve: segundos" /><span className="block text-[11px] text-ink3 text-center">seg</span></label>
            </div>
          </fieldset>
          <CamposTempo rotulo="Tempo que quer fazer na meia (em branco = automático)" valor={meta} onChange={setMeta} />
          {!ok && <p className="text-[12px] text-alert mb-2">O ritmo vai de 3:00 a 15:00 por km e a meia de 1 a 5 horas.</p>}
          <Button tone="primary" className="w-full" disabled={!ok} onClick={() => {
            act("Ritmos salvos", (dd) => setPlano(dd, { ritmoLeve: temLeve ? vLeve : undefined, metaMeia: temMeta ? vMeta : undefined }));
            setAberto(false);
          }}>Salvar</Button>
        </Sheet>
      )}
    </Card>
  );
}

// ---------- equivalência de distância ----------

function AteOnde({ titulo, km }: { titulo: string; km: number }) {
  const d = useData();
  const e = ateOnde(destinosOf(d), km);
  return (
    <Card>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] text-ink2">{titulo}</span>
        <span className="num text-[24px] font-bold">{fmtKm(km)}</span>
      </div>
      <svg viewBox="0 0 240 40" className="w-full max-w-[260px] mx-auto my-2" aria-hidden>
        <circle cx="14" cy="20" r="7" fill="var(--ok)" />
        <path d="M28 20 C 70 -2, 110 42, 150 20 S 195 8, 212 20" fill="none" stroke="var(--s1)" strokeWidth="3" strokeDasharray="6 6" strokeLinecap="round" />
        <circle cx="226" cy="20" r="9" fill="none" stroke="var(--s1)" strokeWidth="3" />
        <circle cx="226" cy="20" r="3" fill="var(--s1)" />
      </svg>
      <div className="text-center text-[15px]">
        {e.chegou ? <>É como ir da Rodoviária do Plano até <b>{e.chegou.nome}</b>.</> : "Ainda não chega no primeiro destino."}
      </div>
      {e.prox && (
        <div className="mt-3">
          <Progress value={km} max={e.prox.km} color="var(--s1)" />
          <div className="text-[12px] text-ink3 mt-1">Próximo destino: {e.prox.nome} ({fmtKm(e.prox.km)} em linha reta). Faltam {fmtKm(e.falta)}.</div>
        </div>
      )}
    </Card>
  );
}

function Destinos() {
  const d = useData();
  const meus = planoDe(d).destinos ?? [];
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState("");
  const [km, setKm] = useState("");
  const v = parseNum(km);
  return (
    <>
      <button onClick={() => setAberto(true)} className="text-link text-[14px] font-semibold px-1 mt-2">Meus destinos ›</button>
      {aberto && (
        <Sheet open onClose={() => setAberto(false)} title="Meus destinos">
          {meus.map((x) => (
            <div key={x.nome} className="flex items-center gap-3 py-2 border-b border-line">
              <span className="flex-1 min-w-0 line-clamp-2 leading-snug break-words">{x.nome}</span><span className="text-ink3 text-[13px]">{fmtKm(x.km)}</span>
              <button className="toque text-ink3 px-1" aria-label={`Apagar ${x.nome}`} onClick={() => act("Apagado", (dd) => setPlano(dd, { destinos: meus.filter((y) => y.nome !== x.nome) }))}>×</button>
            </div>
          ))}
          <label className="block my-2"><span className="block text-[13px] text-ink3 px-1 mb-1">Lugar (com o artigo)</span>
            <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: a casa da minha avó" /></label>
          <label className="block mb-3"><span className="block text-[13px] text-ink3 px-1 mb-1">Distância (km)</span>
            <input inputMode="decimal" value={km} onChange={(e) => setKm(e.target.value)} /></label>
          <Button tone="primary" className="w-full" disabled={!nome.trim() || !(v > 0)} onClick={() => {
            act("Destino salvo", (dd) => setPlano(dd, { destinos: [...meus.filter((y) => y.nome !== nome.trim()), { nome: nome.trim(), km: v }] }));
            setNome(""); setKm("");
          }}>Adicionar</Button>
        </Sheet>
      )}
    </>
  );
}

// ---------- Strava ----------

/** Diminui a imagem antes de enviar (print de iPhone é grande à toa). */
async function reduzir(f: File): Promise<{ mime: string; base64: string }> {
  const url = URL.createObjectURL(f);
  try {
    const img = new Image();
    await new Promise<void>((ok, erro) => { img.onload = () => ok(); img.onerror = () => erro(new Error("Não consegui abrir a imagem.")); img.src = url; });
    const k = Math.min(1, 2000 / Math.max(img.width, img.height));
    const cv = document.createElement("canvas");
    cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
    cv.getContext("2d")!.drawImage(img, 0, 0, cv.width, cv.height);
    return { mime: "image/jpeg", base64: cv.toDataURL("image/jpeg", 0.9).split(",")[1] };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function StravaSheet({ onClose, onLido }: { onClose: () => void; onLido: (l: LeituraStrava) => void }) {
  const [chave, setChave] = useState("");
  const [temChave, setTemChave] = useState(() => !!aiConfig().key);
  const [lendo, setLendo] = useState(false);
  const [erro, setErro] = useState("");
  const aberta = useRef(true);
  useEffect(() => { aberta.current = true; return () => { aberta.current = false; }; }, []);
  async function ler(files: File[]) {
    setErro(""); setLendo(true);
    try {
      const imgs = await Promise.all(files.slice(0, 5).map(reduzir));
      const lido = conferirStrava(await lerStrava(imgs, localDay()));
      if (aberta.current) onLido(lido);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não deu para ler.");
      setLendo(false);
    }
  }
  return (
    <Sheet open onClose={onClose} title="Print do Strava">
      <p className="text-[14px] text-ink2 mb-3">Escolha o print do resumo e, se tiver, o das parciais por km (até 5 imagens). Você confere tudo antes de salvar.</p>
      <p className="text-[13px] text-ink3 mb-3">As imagens saem do aparelho e vão para o Google (Gemini), com a sua chave.</p>
      {!temChave ? (
        <>
          <label className="block mb-2"><span className="block text-[13px] text-ink3 px-1 mb-1">Chave grátis do Gemini (aistudio.google.com/apikey)</span>
            <input type="password" autoComplete="off" value={chave} onChange={(e) => setChave(e.target.value)} /></label>
          <Button tone="primary" className="w-full" disabled={!chave.trim()} onClick={() => { saveAiConfig({ key: chave }); setTemChave(true); }}>Salvar a chave neste aparelho</Button>
        </>
      ) : lendo ? <div className="text-center py-4" role="status">Lendo as imagens…</div>
        : <FilePick accept="image/*" label="Escolher imagens" tone="primary" className="w-full" onFiles={ler} />}
      {erro && <p className="text-[13px] text-alert mt-3" role="alert">{erro}</p>}
      {erro && temChave && <button className="text-link text-[14px] font-semibold mt-2" onClick={() => { setTemChave(false); setErro(""); }}>Trocar a chave</button>}
    </Sheet>
  );
}

// ---------- anotar / conferir ----------

type Tempo = { h: string; m: string; s: string };
const soDigitos = (v: string) => v.replace(/\D/g, "").slice(0, 3);

/** Tempo em campos separados: o teclado de números do iPhone não tem “:”. */
function CamposTempo({ rotulo, valor, onChange }: { rotulo: string; valor: Tempo; onChange: (t: Tempo) => void }) {
  return (
    <fieldset className="mb-3">
      <legend className="text-[13px] text-ink3 px-1 mb-1">{rotulo}</legend>
      <div className="grid grid-cols-3 gap-2">
        {([["h", "horas"], ["m", "min"], ["s", "seg"]] as const).map(([k, nome]) => (
          <label key={k} className="block min-w-0">
            <input inputMode="numeric" className="num text-center !px-1" placeholder="0" value={valor[k]} onChange={(e) => onChange({ ...valor, [k]: soDigitos(e.target.value) })} aria-label={`${rotulo}: ${nome}`} />
            <span className="block text-[11px] text-ink3 text-center mt-0.5">{nome}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Numero({ rotulo, valor, onChange }: { rotulo: string; valor: string; onChange: (v: string) => void }) {
  return (
    <label className="block min-w-0"><span className="block text-[13px] text-ink3 px-1 mb-1">{rotulo}</span>
      <input inputMode="numeric" className="num" value={valor} onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 5))} /></label>
  );
}

export function CorridaForm({ c, leitura, onClose }: { c?: Corrida; leitura?: LeituraStrava; onClose: () => void }) {
  const d = useData();
  const ini = c ?? leitura;
  const texto = (v?: number) => (v === undefined ? "" : String(v));
  const [date, setDate] = useState(ini?.date ?? localDay());
  const [hora, setHora] = useState(ini?.hora ?? "");
  const [km, setKm] = useState(ini?.km ? String(ini.km).replace(".", ",") : "");
  const [tempo, setTempo] = useState<Tempo>(() => separaTempo(ini?.seg));
  const [total, setTotal] = useState<Tempo>(() => separaTempo(ini?.segTotal));
  const [kms, setKms] = useState(() => Array.from({ length: ini?.parciais?.length ?? 0 }, (_, i) => {
    const t = separaTempo(ini!.parciais![i]);
    return { m: t.m, s: t.s, e: texto(ini!.elevKm?.[i]) };
  }));
  const [perc, setPerc] = useState(c?.percursoId ?? "");
  const [elev, setElev] = useState(texto(ini?.elev));
  const [kcal, setKcal] = useState(texto(ini?.kcal));
  const [fc, setFc] = useState(texto(ini?.fc));
  const [fcMax, setFcMax] = useState(texto(ini?.fcMax));
  const [cad, setCad] = useState(texto(ini?.cad));
  const [esforco, setEsforco] = useState(texto(c?.esforco));
  const [nota, setNota] = useState(c?.nota ?? "");

  const v = { km: parseNum(km), seg: juntaTempo(tempo.h, tempo.m, tempo.s) };
  const ok = corridaValida(v);
  const segTotal = juntaTempo(total.h, total.m, total.s);
  const temTotal = !!(total.h || total.m || total.s);
  const totalOk = !temTotal || (ok && segTotal >= v.seg);
  const n = v.km > 0 && v.km <= 100 ? Math.ceil(v.km - 0.005) : 0;
  const linhas = Array.from({ length: n }, (_, i) => kms[i] ?? { m: "", s: "", e: "" });
  const ritmos = linhas.map((l) => (l.m || l.s ? juntaTempo("", l.m, l.s) : 0));
  const ritmosOk = ritmos.every((x) => x === 0 || (x >= 120 && x <= 1800));
  const soma = ok && ritmos.length && ritmos.every((x) => x > 0) ? ritmos.reduce((a, p, i) => a + p * (i < n - 1 ? 1 : v.km - (n - 1)), 0) : null;
  const setKmLinha = (i: number, p: Partial<(typeof linhas)[number]>) => setKms(linhas.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const opc = (x: string) => (x.trim() && Number(x) > 0 ? Number(x) : undefined);

  return (
    <Sheet open onClose={onClose} title={c ? "Editar corrida" : leitura ? "Confira a leitura" : "Nova corrida"}>
      {leitura && leitura.alertas.length > 0 && <div className="card p-3 mb-3">{leitura.alertas.map((a) => <p key={a} className="text-[13px] text-alert">{a}</p>)}</div>}
      <div className="grid grid-cols-2 gap-2 mb-3">
        <label className="block min-w-0"><span className="block text-[13px] text-ink3 px-1 mb-1">Dia</span>
          <input type="date" value={date} max={localDay()} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="block min-w-0"><span className="block text-[13px] text-ink3 px-1 mb-1">Começou às</span>
          <input type="time" value={hora} onChange={(e) => setHora(e.target.value)} /></label>
      </div>
      <label className="block mb-3"><span className="block text-[13px] text-ink3 px-1 mb-1">Distância (km)</span>
        <input inputMode="decimal" className="num text-[22px]" value={km} onChange={(e) => setKm(e.target.value)} placeholder="3,42" /></label>
      <CamposTempo rotulo="Tempo em movimento" valor={tempo} onChange={setTempo} />
      <div className="card p-3 mb-3 text-center" aria-live="polite">
        {ok ? (
          <>
            <div className="num text-[26px] font-bold">{fmtPace(pace(v))}</div>
            <div className="text-[13px] text-ink2">ritmo médio · {num((v.km / v.seg) * 3600, 2)} km/h</div>
          </>
        ) : <div className="text-[13px] text-ink3">Preencha a distância e o tempo (os segundos vão de 0 a 59) para ver o ritmo.</div>}
      </div>
      <CamposTempo rotulo="Tempo total, com as paradas (opcional)" valor={total} onChange={setTotal} />
      {!totalOk && <p className="text-[12px] text-alert px-1 -mt-2 mb-3">O tempo total não pode ser menor que o tempo em movimento.</p>}

      <label className="block mb-3"><span className="block text-[13px] text-ink3 px-1 mb-1">Onde</span>
        <select value={perc} onChange={(e) => setPerc(e.target.value)}>
          <option value="">Sem mapa</option>
          {percursosOf(d).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
        </select>
        <span className="block text-[12px] text-ink3 px-1 mt-1">Correu em outro lugar? Desenhe em Percursos, “Personalizado”.</span></label>

      {n > 0 && (
        <div className="card p-3 mb-3">
          <div className="font-semibold">Ritmo de cada km</div>
          <div className="text-[12px] text-ink3 mb-2">Como aparece nas parciais do Strava. O que ficar em branco é estimado.</div>
          <div className="grid grid-cols-[64px_1fr_1fr_1fr] gap-2 items-center">
            <span /><span className="text-[11px] text-ink3 text-center">min</span><span className="text-[11px] text-ink3 text-center">seg</span><span className="text-[11px] text-ink3 text-center">subida (m)</span>
            {linhas.map((l, i) => {
              const nome = i === n - 1 && v.km < n - 0.005 ? `+${num(v.km - (n - 1), 2)} km` : `Km ${i + 1}`;
              return (
                <div key={i} className="contents">
                  <span className="text-[13px] font-semibold">{nome}</span>
                  <input inputMode="numeric" className="num text-center !px-1" value={l.m} onChange={(e) => setKmLinha(i, { m: soDigitos(e.target.value) })} aria-label={`${nome}: minutos`} />
                  <input inputMode="numeric" className="num text-center !px-1" value={l.s} onChange={(e) => setKmLinha(i, { s: soDigitos(e.target.value) })} aria-label={`${nome}: segundos`} />
                  <input inputMode="text" className="num text-center !px-1" value={l.e} onChange={(e) => setKmLinha(i, { e: e.target.value.replace(/[^\d-]/g, "").slice(0, 4) })} aria-label={`${nome}: subida em metros`} />
                </div>
              );
            })}
          </div>
          {!ritmosOk && <p className="text-[12px] text-alert mt-2">Confira: cada km vai de 2:00 a 30:00, com segundos de 0 a 59.</p>}
          {soma !== null && Math.abs(soma - v.seg) > v.seg * 0.03 && <p className="text-[12px] text-alert mt-2">A soma dos km dá {fmtTempo(soma)} e o tempo informado é {fmtTempo(v.seg)}. Confira.</p>}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 mb-3">
        <Numero rotulo="Subida total (m)" valor={elev} onChange={setElev} />
        <Numero rotulo="Calorias" valor={kcal} onChange={setKcal} />
        <Numero rotulo="Batimento médio" valor={fc} onChange={setFc} />
        <Numero rotulo="Batimento máximo" valor={fcMax} onChange={setFcMax} />
        <Numero rotulo="Passos por minuto" valor={cad} onChange={setCad} />
        <label className="block min-w-0"><span className="block text-[13px] text-ink3 px-1 mb-1">Esforço (1 a 10)</span>
          <select value={esforco} onChange={(e) => setEsforco(e.target.value)}>
            <option value="">Não marcar</option>
            {Array.from({ length: 10 }, (_, i) => <option key={i} value={i + 1}>{i + 1}{i === 0 ? " · muito leve" : i === 4 ? " · moderado" : i === 9 ? " · no limite" : ""}</option>)}
          </select></label>
      </div>
      <label className="block mb-4"><span className="block text-[13px] text-ink3 px-1 mb-1">Como foi (dor, calor, parou onde…)</span>
        <textarea rows={3} value={nota} onChange={(e) => setNota(e.target.value)} /></label>
      <Button tone="primary" className="w-full" disabled={!ok || !ritmosOk || !totalOk || !date} onClick={() => {
        act("Corrida salva", (dd) => saveCorrida(dd, {
          id: c?.id ?? "", date, ...v, hora: hora || undefined, segTotal: temTotal ? segTotal : undefined, percursoId: perc || undefined,
          parciais: ritmos, elevKm: linhas.map((l) => parseInt(l.e, 10) || 0),
          elev: opc(elev), kcal: opc(kcal), fc: opc(fc), fcMax: opc(fcMax), cad: opc(cad), esforco: opc(esforco), nota: nota.trim() || undefined,
        }));
        onClose();
      }}>Salvar</Button>
    </Sheet>
  );
}

// ---------- detalhe por km ----------

function DetalheSheet({ c, onClose, onEditar }: { c: Corrida; onClose: () => void; onEditar: () => void }) {
  const d = useData();
  const perc = percursosOf(d).find((x) => x.id === c.percursoId);
  const ps = parciais(c);
  const [sel, setSel] = useState<number | null>(null);
  const media = pace(c);
  const meta = metaDoDia(d, c.date);
  const inteiros = ps.filter((x) => x.km >= 0.5);
  const rapido = inteiros.reduce((a, x) => (x.pace < a.pace ? x : a), ps[0]);
  const lento = inteiros.reduce((a, x) => (x.pace > a.pace ? x : a), ps[0]);
  const cor = (p: number) => (p < media * 0.98 ? COR_RAPIDO : p > media * 1.02 ? COR_LENTO : COR_MEDIO);
  const fimDe = (n: number) => ps.slice(0, n).reduce((a, x) => a + x.km, 0);
  const marcos: Marco[] = perc ? ps.map((x) => ({ p: pontoNoKm(perc, fimDe(x.n)), rotulo: num(fimDe(x.n)), cor: cor(x.pace), forte: sel === x.n })) : [];
  // o selecionado por último, para ficar por cima quando as voltas se sobrepõem
  marcos.sort((a, b) => Number(a.forte) - Number(b.forte));
  const destaque = perc && sel ? trecho(perc, fimDe(sel - 1), fimDe(sel)) : undefined;
  return (
    <Sheet open onClose={onClose} title={`${diaCurto(c.date)} · ${fmtKm(c.km)}`}>
      <CartaoCorrida c={c} percurso={perc} />
      {c.hora && <p className="text-[13px] text-ink3 mb-2">Começou às {c.hora}.</p>}
      <div className="grid grid-cols-3 gap-2 text-center mb-3">
        {[[fmtTempo(c.seg), "em movimento"], [fmtTempo(media), "ritmo /km"], [`${num((c.km / c.seg) * 3600, 2)} km/h`, "velocidade"],
          ...(c.segTotal ? [[fmtTempo(c.segTotal), "tempo total"], [fmtTempo(c.segTotal - c.seg), "parado"]] : []),
          ...(c.elev !== undefined ? [[`${num(c.elev, 0)} m`, "subida"]] : []), ...(c.kcal ? [[num(c.kcal, 0), "calorias"]] : []),
          ...(c.fc ? [[`${c.fc}`, "bpm médio"]] : []), ...(c.fcMax ? [[`${c.fcMax}`, "bpm máximo"]] : []),
          ...(c.cad ? [[`${c.cad}`, "passos/min"], [num(c.cad * (c.seg / 60), 0), "passos (aprox.)"]] : []),
          ...(c.esforco ? [[`${c.esforco}/10`, "esforço"]] : []),
          ...(perc ? [[num(c.km / comprimento(perc.pts), 1), perc.volta ? "voltas" : "vezes o trecho"]] : [])].map(([v, l]) => (
          <div key={l} className="card p-2"><div className="num font-bold">{v}</div><div className="text-[11px] text-ink3">{l}</div></div>
        ))}
      </div>
      {perc ? (
        <>
          <MapaSat key={perc.id} pts={perc.pts} destaque={destaque} marcos={marcos} satelite={!planoDe(d).semSatelite} />
          <p className="text-[12px] text-ink3 mb-3">{perc.nome}. Cada bolinha é onde terminou um km, contando do ponto verde pelo traçado (estimativa, o app não usa o seu GPS). Verde foi mais rápido que a média, laranja mais lento.</p>
        </>
      ) : <p className="text-[13px] text-ink3 mb-3">Edite e escolha o lugar para ver os km no mapa.</p>}
      {meta && <p className="text-[13px] text-ink2 mb-2">A meta é o ritmo que o plano pedia para este dia.</p>}
      <div className="card px-3 mb-3">
        {ps.map((x) => (
          <button key={x.n} onClick={() => setSel(sel === x.n ? null : x.n)} aria-pressed={sel === x.n}
            className={`w-full grid grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-2 py-2 border-t border-line first:border-t-0 text-left ${sel === x.n ? "bg-fill rounded-lg" : ""}`}>
            <span className="text-[14px] font-semibold">{x.km < 1 ? `+${num(x.km, 2)}` : `Km ${x.n}`}</span>
            <span>
              <span className="block h-2 rounded-full" style={{ width: `${larguraBarra(rapido.pace, x.pace)}%`, background: cor(x.pace) }} />
              <span className="block text-[11px] text-ink3">{fmtTempo(x.seg)} no trecho · {fmtTempo(x.acum)} acumulado{c.elevKm?.[x.n - 1] ? ` · ${c.elevKm[x.n - 1] > 0 ? "+" : ""}${c.elevKm[x.n - 1]} m` : ""}</span>
            </span>
            <span className="text-right">
              <span className="block num text-[14px] font-semibold">{x.estimado ? "≈ " : ""}{fmtTempo(x.pace)}</span>
              <span className="block text-[11px] text-ink3">{Math.abs(x.pace - media) < 1 ? "na média" : `${x.pace < media ? "−" : "+"}${Math.round(Math.abs(x.pace - media))} s`}</span>
            </span>
            {meta?.[x.n - 1] && !x.estimado && (() => {
              const dif = Math.round(x.pace - meta[x.n - 1].pace);
              return <span className={`col-start-2 col-span-2 -mt-1 text-[11px] font-semibold ${Math.abs(dif) <= 15 ? "text-ok" : "text-alert"}`}>meta {fmtTempo(meta[x.n - 1].pace)}{Math.abs(dif) <= 15 ? " · dentro" : dif < 0 ? " · rápido demais" : " · mais lento"}</span>;
            })()}
          </button>
        ))}
      </div>
      {ps.every((x) => x.estimado)
        ? <p className="text-[13px] text-ink3 mb-3">Sem as parciais, cada km está com o ritmo médio. Mande o print das parciais ou edite para ver o real.</p>
        : inteiros.length > 1 && <p className="text-[13px] text-ink2 mb-3">Km mais rápido: {rapido.n} ({fmtTempo(rapido.pace)}). Mais lento: {lento.n} ({fmtTempo(lento.pace)}). Diferença de {Math.round(lento.pace - rapido.pace)} s.</p>}
      {c.nota && <p className="text-[13px] text-ink3 mb-3">“{c.nota}”</p>}
      <div className="card p-3 mb-3">
        <div className="text-[13px] text-ink2 mb-1">No ritmo desta corrida, uma prova daria cerca de</div>
        <div className="grid grid-cols-3 text-center">
          {[5, 10, MEIA_KM].map((k) => (
            <div key={k}><div className="num font-bold">{fmtTempo(previsao(c, k))}</div><div className="text-[11px] text-ink3">{num(k)} km</div></div>
          ))}
        </div>
        <div className="text-[11px] text-ink3 mt-1">Estimativa pela fórmula de Riegel. Melhora com mais treino e não vale como meta.</div>
      </div>
      <AteOnde titulo="Nesta corrida" km={c.km} />
      <div className="flex gap-2 mt-3">
        <Button tone="danger" className="flex-1" onClick={() => { act("Corrida apagada", (dd) => deleteCorrida(dd, c.id)); onClose(); }}>Apagar</Button>
        <Button tone="primary" className="flex-[2]" onClick={onEditar}>Editar</Button>
      </div>
    </Sheet>
  );
}

// ---------- percursos ----------

function Percursos() {
  const d = useData();
  const todos = percursosOf(d);
  const [ver, setVer] = useState<string | null>(null);
  const [novo, setNovo] = useState(false);
  const [tudo, setTudo] = useState(false);
  const p = todos.find((x) => x.id === ver);
  // sem abrir tudo: os cinco principais e os que você desenhou
  const lista = tudo ? todos : todos.filter((x, i) => i < 5 || x.id.startsWith("meu-"));
  return (
    <>
      <Section>Percursos em Brasília</Section>
      <div className="card px-4">
        {lista.map((x, i) => (
          <button key={x.id} onClick={() => setVer(x.id)} className={`w-full flex items-center gap-3 py-3 text-left ${i ? "border-t border-line" : ""}`}>
            <span className="flex-1 min-w-0"><span className="line-clamp-2 leading-snug break-words">{x.nome}</span><span className="block text-[12px] text-ink3">{x.regiao} · {num(comprimento(x.pts))} km{x.volta ? " a volta" : " só a ida"}</span></span>
            <span className="text-ink3 text-xl" aria-hidden>›</span>
          </button>
        ))}
        <button onClick={() => setTudo(!tudo)} className="w-full py-3 text-left border-t border-line text-link font-semibold">{tudo ? "Mostrar menos" : `Ver todos os ${todos.length} lugares`}</button>
        <button onClick={() => setNovo(true)} className="w-full py-3 text-left border-t border-line text-link font-semibold">+ Personalizado (desenhar no mapa)</button>
      </div>
      {p && <PercursoSheet p={p} onClose={() => setVer(null)} />}
      {novo && <DesenharSheet onClose={() => setNovo(false)} />}
    </>
  );
}

function PercursoSheet({ p, onClose }: { p: Percurso; onClose: () => void }) {
  const d = useData();
  const total = comprimento(p.pts);
  const satelite = !planoDe(d).semSatelite;
  const marcos: Marco[] = Array.from({ length: Math.floor(total) }, (_, i) => ({ p: pontoNoKm(p, i + 1), rotulo: String(i + 1), cor: COR_MEDIO }));
  const meu = !!d.fit?.percursos?.some((x) => x.id === p.id);
  return (
    <Sheet open onClose={onClose} title={p.nome}>
      <MapaSat key={p.id} pts={p.pts} marcos={marcos} satelite={satelite} altura={360} />
      <p className="text-[14px] mt-2"><b>{num(total, 2)} km</b> {p.volta ? "cada volta" : `na ida, ${num(total * 2, 2)} km ida e volta`}. {p.dica}</p>
      {p.volta && <p className="text-[13px] text-ink2 mt-1">Para fazer 5 km: {num(5 / total, 1)} voltas. Para 21,1 km: {num(MEIA_KM / total, 1)} voltas.</p>}
      <p className="text-[12px] text-ink3 mt-1">Distância medida no traçado do mapa. Pode variar um pouco do seu relógio ou do Strava.</p>
      <label className="flex items-center gap-3 py-3"><input type="checkbox" className="!w-5 !h-5 accent-[var(--meu)]" checked={satelite} onChange={(e) => update((dd) => setPlano(dd, { semSatelite: !e.target.checked }))} />
        <span className="text-[14px]">Imagem de satélite (baixa da internet)</span></label>
      <a className="block text-center rounded-xl bg-fill py-3 font-semibold text-link" target="_blank" rel="noopener noreferrer"
        href={`https://www.google.com/maps/@?api=1&map_action=map&basemap=satellite&zoom=15&center=${p.pts[0][0]},${p.pts[0][1]}`}>Abrir no Google Maps</a>
      {meu && <Button tone="danger" className="w-full mt-2" onClick={() => { act("Percurso apagado", (dd) => deletePercurso(dd, p.id)); onClose(); }}>Apagar percurso</Button>}
    </Sheet>
  );
}

function DesenharSheet({ onClose }: { onClose: () => void }) {
  const d = useData();
  const [nome, setNome] = useState("");
  const [pts, setPts] = useState<LatLon[]>([]);
  const [volta, setVolta] = useState(false);
  const [inicio, setInicio] = useState<{ p: LatLon; n: number }>({ p: [-15.7939, -47.8828], n: 0 });
  const desenho = volta && pts.length > 2 ? [...pts, pts[0]] : pts;
  const total = comprimento(desenho);
  const marcos: Marco[] = Array.from({ length: Math.floor(total) }, (_, i) => ({ p: pontoNoKm({ pts: desenho, volta }, i + 1), rotulo: String(i + 1), cor: COR_MEDIO }));
  return (
    <Sheet open onClose={() => { if (!pts.length || window.confirm("Fechar sem salvar o desenho?")) onClose(); }} title="Percurso personalizado">
      <p className="text-[13px] text-ink2 mb-2">Toque no mapa seguindo o caminho, curva a curva. Arraste para andar pelo mapa.</p>
      <div className="flex gap-2 mb-2">
        <select aria-label="Ir para um lugar conhecido" value="" onChange={(e) => { const p = percursosOf(d).find((x) => x.id === e.target.value); if (p) setInicio({ p: p.pts[0], n: inicio.n + 1 }); }}>
          <option value="">Ir para…</option>
          {percursosOf(d).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
        </select>
        <Button className="shrink-0 whitespace-nowrap !text-[14px]" onClick={() => navigator.geolocation?.getCurrentPosition(
          (g) => setInicio({ p: [g.coords.latitude, g.coords.longitude], n: inicio.n + 1 }),
          () => toast("Não consegui sua localização"))}>Onde estou</Button>
      </div>
      <MapaSat key={inicio.n} centro={inicio.p} pts={desenho} marcos={marcos} satelite={!planoDe(d).semSatelite} altura={360} onTocar={(p) => setPts((x) => [...x, p])} />
      <div className="flex items-center justify-between my-2">
        <b className="num">{num(total, 2)} km</b>
        <button className="text-link text-[14px] font-semibold" disabled={!pts.length} onClick={() => setPts(pts.slice(0, -1))}>Desfazer ponto</button>
      </div>
      <label className="flex items-center gap-3 pb-3"><input type="checkbox" className="!w-5 !h-5 accent-[var(--meu)]" checked={volta} onChange={(e) => setVolta(e.target.checked)} /><span className="text-[14px]">É uma volta (termina onde começa)</span></label>
      <label className="block mb-3"><span className="block text-[13px] text-ink3 px-1 mb-1">Nome</span><input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: volta perto de casa" /></label>
      <Button tone="primary" className="w-full" disabled={!nome.trim() || pts.length < 2} onClick={() => {
        act("Percurso salvo", (dd) => savePercurso(dd, { id: `meu-${Date.now().toString(36)}`, nome: nome.trim(), regiao: "Seu", volta, dica: "", pts: desenho }));
        onClose();
      }}>Salvar percurso</Button>
    </Sheet>
  );
}
