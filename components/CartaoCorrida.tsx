"use client";

import { useEffect, useState } from "react";
import { shareFile } from "@/lib/backup";
import { desenharCartao } from "@/lib/cartao";
import { planoDe } from "@/lib/corrida";
import type { Percurso } from "@/lib/percursos";
import { useData } from "@/lib/store";
import type { Corrida } from "@/lib/types";
import { Button, toast } from "./ui";

/** O cartão da corrida já pronto como imagem, com o botão de compartilhar. */
export default function CartaoCorrida({ c, percurso }: { c: Corrida; percurso?: Percurso }) {
  const d = useData();
  const satelite = !planoDe(d).semSatelite;
  const [foto, setFoto] = useState<{ url: string; arquivo: File } | null>(null);
  const [erro, setErro] = useState(false);
  const chave = JSON.stringify([c, percurso?.id, satelite]);
  useEffect(() => {
    let vale = true, url = "";
    setFoto(null); setErro(false);
    desenharCartao(c, percurso, satelite)
      .then((cv) => new Promise<Blob>((ok, nao) => cv.toBlob((b) => (b ? ok(b) : nao(new Error("sem imagem"))), "image/png")))
      .then((blob) => {
        if (!vale) return;
        url = URL.createObjectURL(blob);
        // o arquivo fica pronto antes do toque: o iPhone só abre o compartilhar direto no toque
        setFoto({ url, arquivo: new File([blob], `corrida-${c.date}.png`, { type: "image/png" }) });
      })
      .catch(() => { if (vale) setErro(true); });
    return () => { vale = false; if (url) URL.revokeObjectURL(url); };
  }, [chave]); // eslint-disable-line react-hooks/exhaustive-deps
  if (erro) return <p className="text-[13px] text-ink3 mb-3">Não consegui montar a imagem desta corrida. Os números seguem abaixo.</p>;
  return (
    <div className="mb-3">
      {foto
        ? <img src={foto.url} alt="Cartão da corrida com o trajeto, o tempo e o ritmo de cada km" className="w-full rounded-2xl border border-line" />
        : <div className="w-full rounded-2xl bg-fill grid place-items-center text-ink3 text-[14px]" style={{ aspectRatio: "1080 / 1350" }} role="status">Montando o cartão…</div>}
      <Button tone="primary" className="w-full mt-2" disabled={!foto} onClick={async () => { if (foto && !(await shareFile(foto.arquivo))) toast("Imagem não compartilhada"); }}>Compartilhar ou salvar imagem</Button>
    </div>
  );
}

/** Desenho pequeno do trajeto para a lista de corridas. */
export function MiniRota({ percurso }: { percurso?: Percurso }) {
  if (!percurso) return <span className="w-14 h-14 shrink-0 rounded-xl bg-fill grid place-items-center text-[11px] text-ink3">sem mapa</span>;
  const lat = percurso.pts.map((p) => p[0]), lon = percurso.pts.map((p) => p[1]);
  const n = Math.max(...lat), o = Math.min(...lon);
  const alt = n - Math.min(...lat), larg = (Math.max(...lon) - o) * 0.962;
  const k = 40 / Math.max(alt, larg, 1e-6);
  const pts = percurso.pts.map(([a, b]) => `${(4 + (40 - larg * k) / 2 + (b - o) * 0.962 * k).toFixed(1)},${(4 + (40 - alt * k) / 2 + (n - a) * k).toFixed(1)}`).join(" ");
  return (
    <span className="w-14 h-14 shrink-0 rounded-xl bg-fill grid place-items-center" aria-hidden>
      <svg viewBox="0 0 48 48" width="52" height="52"><polyline points={pts} fill="none" stroke="var(--s1)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" /></svg>
    </span>
  );
}
