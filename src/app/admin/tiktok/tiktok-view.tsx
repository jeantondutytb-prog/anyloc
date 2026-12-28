"use client";

import { useState } from "react";
import { dayAt, daysAt, int, pct } from "@/lib/admin/format";
import { OPENS_ON } from "@/lib/admin/parts";
import type { PeriodKey } from "@/lib/admin/periods";
import { HIT, type ShownVideo, type TikTok } from "@/lib/admin/tiktok";
import { Chart } from "../chart";
import { Periods } from "../periods";
import { appear, card, Failure, Figure, list, Pending, PendingFigures, PendingLine, pair, Row, Section, Title, Top } from "../ui";
import { usePart } from "../use-part";

const SHOWN = 8;
const day = (iso: string) => dayAt(Date.parse(iso) / 1000, 0);
const postedOn = (v: ShownVideo) => dayAt(v.postedAt - 43_200, 0);
const videos = (n: number) => `${int(n)} ${n > 1 ? "vidéos" : "vidéo"}`;

export function TikTokView() {
  const [period, setPeriod] = useState<PeriodKey>(OPENS_ON.tiktok);
  const { data, error, loading, reload } = usePart<TikTok>("tiktok", period);

  return (
    <>
      <Top
        title={
          <>
            <Title>TikTok</Title>
            {!data && !error && <PendingLine />}
            {data?.lastDay && <Summary data={data} />}
          </>
        }
      >
        <Periods value={period} onChange={setPeriod} onReload={reload} loading={loading} />
      </Top>

      {error && <Failure what="Vues TikTok" why={error} />}
      {!data && !error && <PendingFigures />}
      {!data && !error && <Pending height={400} />}
      {data && !data.lastDay && <p className={`mt-3 p-4 text-[15px] md:p-6 ${card}`}>Aucun relevé reçu pour l&apos;instant. Les vues arrivent dès que le relevé tourne sur ton Mac.</p>}
      {data?.lastDay && (
        <div key={period} className={appear}>
          <Figures data={data} />
          {data.videos.length > 0 && data.line.length > 1 && (
            <section className={`mt-3 p-4 ${card}`}>
              <h2 className="text-[16px] font-semibold">Vues par jour de publication</h2>
              <p className="text-[13px] text-[#6f5a64]">Chaque vidéo compte le jour où elle a été postée</p>
              <Chart values={data.line} slots={data.line.length} ticks={4} kind="bars" name="Vues" label={(i) => dayAt(data.start, i)} tick={(i) => dayAt(data.start, i)} format={int} />
            </section>
          )}
          <div className={pair}>
            <Accounts data={data} />
            {data.videos.length > 0 && <Videos data={data} />}
          </div>
        </div>
      )}
    </>
  );
}

function Summary({ data }: { data: TikTok }) {
  const best = data.videos[0];
  const share = data.views > 0 ? best.views / data.views : 0;
  return (
    <p className={`${appear} mt-2.5 max-w-2xl px-1 text-[15px] leading-relaxed text-[#503d46] md:px-0`}>
      {best ? (
        <>
          {videos(data.videos.length)} postées, <strong className="font-semibold tabular-nums text-[#23151c]">{int(data.views)} vues</strong>.
          {data.videos.length > 1 && share >= 0.3 && ` Une seule, de ${best.account}, en fait ${pct(share)}.`}
        </>
      ) : (
        "Aucune vidéo postée sur la période."
      )}
    </p>
  );
}

function Figures({ data }: { data: TikTok }) {
  return (
    <div className={`mt-3 grid grid-cols-2 overflow-hidden md:grid-cols-4 ${card}`}>
      <Figure
        label="Vues gagnées"
        value={data.gained == null ? "–" : int(data.gained)}
        note={data.gained == null ? "Pas de relevé sur la période" : data.estimated ? (data.line.length > 1 ? `Toutes vidéos, estimées ${daysAt(data.start, data.estimated)}` : "Estimation, pas de relevé ce jour-là") : data.gainedSince ? `Depuis le ${day(data.gainedSince)}, toutes vidéos` : "Toutes vidéos, même anciennes"}
      />
      <Figure label="Vues des nouvelles vidéos" value={int(data.views)} note="Postées sur la période" />
      <Figure label="Vidéos postées" value={int(data.videos.length)} />
      <Figure label="Vidéo typique" value={int(data.median)} note="Une sur deux fait plus" />
    </div>
  );
}

function Accounts({ data }: { data: TikTok }) {
  return (
    <Section title="Par compte">
      <div className={list}>
        {data.accounts.map((a) => (
          <Row
            key={a.account}
            label={a.account}
            sub={
              <>
                {a.posted ? `${videos(a.posted)}, typique ${int(a.median)} vues` : "Rien posté"}
                {a.day !== data.lastDay && <span className="text-[#b3382c]">, relevé du {day(a.day)}</span>}
              </>
            }
            value={int(a.views)}
            side="vues"
          />
        ))}
        {data.missing.map((a) => (
          <Row key={a} label={a} sub={<span className="text-[#b3382c]">Jamais relevé</span>} value="–" />
        ))}
      </div>
    </Section>
  );
}

function Videos({ data }: { data: TikTok }) {
  const [account, setAccount] = useState("");
  const [open, setOpen] = useState(false);
  const mine = data.videos.filter((v) => !account || v.account === account);
  return (
    <section className={`mt-3 px-4 pb-1 pt-4 ${card}`}>
      <div className="mb-1 flex items-center justify-between gap-3">
        <h2 className="text-[16px] font-semibold">Par vidéo</h2>
        <select
          aria-label="Compte"
          value={account}
          onChange={(e) => {
            setAccount(e.target.value);
            setOpen(false);
          }}
          className="h-10 min-w-0 rounded-xl border border-[#e8cfd9] bg-white px-2 text-[16px] text-[#23151c] md:text-[14px]"
        >
          <option value="">Tous les comptes</option>
          {data.accounts.filter((a) => a.posted > 0).map((a) => (
            <option key={a.account} value={a.account}>
              {a.account}
            </option>
          ))}
        </select>
      </div>
      <div className={list}>
        {(open ? mine : mine.slice(0, SHOWN)).map((v) => (
          <a key={v.id} href={`https://www.tiktok.com/@${v.account}/video/${v.id}`} target="_blank" rel="noreferrer" className="block hover:text-[#b3245b]">
            <Row
              label={v.caption || "Vidéo sans texte"}
              sub={`${v.account}, ${postedOn(v)}, ${int(v.likes)} ${v.likes > 1 ? "likes" : "like"}`}
              value={int(v.views)}
              side={v.times != null && v.times >= HIT ? <span className="font-medium text-[#1c7350]">{int(v.times)} fois la normale</span> : "vues"}
            />
          </a>
        ))}
        {mine.length > SHOWN && (
          <button type="button" onClick={() => setOpen(!open)} className="h-12 w-full text-left text-[15px] font-medium text-[#b3245b]">
            {open ? "Réduire" : `Tout voir (${mine.length})`}
          </button>
        )}
      </div>
    </section>
  );
}
