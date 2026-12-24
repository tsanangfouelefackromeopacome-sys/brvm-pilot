import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ReactNode } from "react";
import { ImageResponse } from "next/og";
import {
  REPORT_IMAGE_HEIGHT,
  REPORT_IMAGE_WIDTH,
  capitalize,
  fmtAmountShort,
  fmtNum,
  fmtPct,
  longDate,
  monthLabel,
  shortName,
  type DailyReportData,
  type MonthlyReportData,
  type ReportData,
  type ReportIndex,
  type ReportMove,
} from "@/lib/market/reports";

/**
 * Image d'un bilan du marché (séance ou mois), format portrait 1080 × 1350 :
 * lisible sur téléphone, adapté aux statuts WhatsApp, Facebook et Instagram.
 * Thème sombre de la marque, police IBM Plex Sans (licence OFL), uniquement les chiffres enregistrés.
 */
const ASSETS = join(process.cwd(), "src/assets/citation");

type Font = { name: string; data: Buffer; weight: 400 | 500 | 600; style: "normal" | "italic" };
let fontsPromise: Promise<Font[]> | null = null;

function loadFonts(): Promise<Font[]> {
  fontsPromise ??= Promise.all([
    readFile(join(ASSETS, "ibm-plex-sans-latin-400-normal.woff")),
    readFile(join(ASSETS, "ibm-plex-sans-latin-600-normal.woff")),
  ])
    .then(([regular, semibold]): Font[] => [
      { name: "Plex", data: regular, weight: 400, style: "normal" },
      { name: "Plex", data: semibold, weight: 600, style: "normal" },
    ])
    .catch((error: unknown) => {
      fontsPromise = null;
      throw error;
    });
  return fontsPromise;
}

const C = {
  bg: "#101114",
  card: "#191b20",
  line: "#2a2c33",
  text: "#f4f1ea",
  muted: "#9a9ca5",
  faint: "#6d7079",
  gold: "#d4af65",
  goldLight: "#F0D79B",
  up: "#22c584",
  down: "#ef8080",
  flat: "#8b8f98",
};
const PAD = 56;

const tone = (v: number | null) => (v === null || v === 0 ? "flat" : v > 0 ? "up" : "down");
const toneColor = (v: number | null) => C[tone(v)];

function Logo({ size = 46 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F0D79B" />
          <stop offset="55%" stopColor="#D4AF65" />
          <stop offset="100%" stopColor="#A8843F" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="30" height="30" rx="9" fill="#101114" stroke="url(#g)" strokeWidth="1.5" />
      <path d="M9 21.5 14 16l3.2 3.2L23.5 11" fill="none" stroke="url(#g)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M19 10.5h4.8v4.8" fill="none" stroke="url(#g)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Petit triangle de tendance (hausse, baisse) ou tiret (stable) */
function Trend({ value, size = 14 }: { value: number | null; size?: number }) {
  const t = tone(value);
  if (t === "flat") return <div style={{ display: "flex", width: size, height: 3, borderRadius: 2, background: C.flat }} />;
  return (
    <svg width={size} height={size} viewBox="0 0 10 10">
      <path d={t === "up" ? "M5 1.5 9 8.5H1z" : "M5 8.5 1 1.5h8z"} fill={C[t]} />
    </svg>
  );
}

function SectionTitle({ children, color = C.muted }: { children: ReactNode; color?: string }) {
  return <div style={{ display: "flex", fontSize: 19, fontWeight: 600, letterSpacing: 2.4, textTransform: "uppercase", color }}>{children}</div>;
}

function Header({ eyebrow, title, subtitle, badge, compact = false }: { eyebrow: string; title: string; subtitle: string; badge: string; compact?: boolean }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: compact ? 20 : 26 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <Logo />
          <div style={{ display: "flex", fontSize: 25, fontWeight: 600, letterSpacing: 4.5, color: C.text }}>
            BRVM&nbsp;<span style={{ color: C.gold }}>PILOT</span>
          </div>
        </div>
        <div style={{ display: "flex", padding: "8px 18px", borderRadius: 999, border: `1.5px solid ${C.gold}`, color: C.goldLight, fontSize: 18, fontWeight: 600, letterSpacing: 2 }}>{badge}</div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <div style={{ display: "flex", fontSize: 19, fontWeight: 600, letterSpacing: 3, color: C.gold, textTransform: "uppercase" }}>{eyebrow}</div>
        <div style={{ display: "flex", fontSize: compact ? 50 : 58, fontWeight: 600, letterSpacing: -1, color: C.text, lineHeight: 1.05 }}>{title}</div>
        <div style={{ display: "flex", fontSize: compact ? 24 : 27, color: C.muted }}>{subtitle}</div>
      </div>
    </div>
  );
}

function IndexCards({ indices, period }: { indices: ReportIndex[]; period: string }) {
  if (!indices.length) return null;
  return (
    <div style={{ display: "flex", gap: 14 }}>
      {indices.slice(0, 4).map((i) => (
        <div key={i.code} style={{ display: "flex", flex: 1, flexDirection: "column", gap: 8, padding: "18px 18px 16px", borderRadius: 20, background: C.card, border: `1px solid ${C.line}` }}>
          <div style={{ display: "flex", fontSize: 18, color: C.muted, fontWeight: 600 }}>{i.name.replace(/^BRVM\s+/i, "BRVM ")}</div>
          <div style={{ display: "flex", fontSize: 34, fontWeight: 600, color: C.text, letterSpacing: -0.5 }}>{fmtNum(i.value, 2)}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 21, fontWeight: 600, color: toneColor(i.changePct) }}>
            <Trend value={i.changePct} size={13} />
            {fmtPct(i.changePct)}
            <span style={{ color: C.faint, fontWeight: 400, fontSize: 16 }}>&nbsp;{period}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Répartition hausses / stables / baisses : barre segmentée avec séparations */
function Breadth({ up, flat, down, label }: { up: number; flat: number; down: number; label: string }) {
  const total = Math.max(1, up + flat + down);
  const parts = [
    { n: up, color: C.up, text: up > 1 ? "hausses" : "hausse" },
    { n: flat, color: C.flat, text: flat > 1 ? "stables" : "stable" },
    { n: down, color: C.down, text: down > 1 ? "baisses" : "baisse" },
  ];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
        <SectionTitle>{label}</SectionTitle>
        <div style={{ display: "flex", gap: 26, fontSize: 22 }}>
          {parts.map((p) => (
            <div key={p.text} style={{ display: "flex", alignItems: "center", gap: 8, color: C.muted }}>
              <div style={{ display: "flex", width: 12, height: 12, borderRadius: 6, background: p.color }} />
              <span style={{ color: C.text, fontWeight: 600, fontSize: 26 }}>{p.n}</span>
              {p.text}
            </div>
          ))}
        </div>
      </div>
      <div style={{ display: "flex", gap: 4, height: 14 }}>
        {parts
          .filter((p) => p.n > 0)
          .map((p) => (
            <div key={p.text} style={{ display: "flex", flexGrow: p.n / total, flexBasis: 0, minWidth: 10, height: 14, borderRadius: 7, background: p.color }} />
          ))}
      </div>
    </div>
  );
}

function MoveRow({ m, rank, bar, max }: { m: ReportMove; rank: number; bar?: boolean; max: number }) {
  const width = Math.max(6, Math.round((Math.abs(m.changePct) / Math.max(max, 0.01)) * 100));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 5, padding: bar ? "8px 0" : "11px 0", borderTop: rank === 1 ? "none" : `1px solid ${C.line}` }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{ display: "flex", width: 24, fontSize: 18, color: C.faint, fontWeight: 600 }}>{rank}</div>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", fontSize: 24, fontWeight: 600, color: C.text }}>{m.symbol}</div>
          <div style={{ display: "flex", fontSize: 16, color: C.muted }}>{shortName(m.name, 24)}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
          <div style={{ display: "flex", fontSize: 24, fontWeight: 600, color: toneColor(m.changePct) }}>{fmtPct(m.changePct)}</div>
          <div style={{ display: "flex", fontSize: 16, color: C.muted }}>{m.close !== null ? `${fmtNum(m.close)} FCFA` : "—"}</div>
        </div>
      </div>
      {bar && (
        <div style={{ display: "flex", marginLeft: 36, height: 6, borderRadius: 3, background: C.line }}>
          <div style={{ display: "flex", width: `${width}%`, height: 6, borderRadius: 3, background: toneColor(m.changePct) }} />
        </div>
      )}
    </div>
  );
}

function MoveColumn({ title, moves, positive, bar = false, empty }: { title: string; moves: ReportMove[]; positive: boolean; bar?: boolean; empty: string }) {
  const max = Math.max(...moves.map((m) => Math.abs(m.changePct)), 0);
  return (
    <div style={{ display: "flex", flex: 1, flexDirection: "column", padding: "20px 22px 10px", borderRadius: 22, background: C.card, border: `1px solid ${C.line}` }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
        <Trend value={positive ? 1 : -1} size={16} />
        <SectionTitle color={positive ? C.up : C.down}>{title}</SectionTitle>
      </div>
      {moves.length ? (
        moves.map((m, k) => <MoveRow key={m.symbol} m={m} rank={k + 1} bar={bar} max={max} />)
      ) : (
        <div style={{ display: "flex", padding: "18px 0", fontSize: 20, color: C.muted }}>{empty}</div>
      )}
    </div>
  );
}

function Figure({ label, value, sub, subValue }: { label: string; value: string; sub?: string; subValue?: number | null }) {
  return (
    <div style={{ display: "flex", flex: 1, flexDirection: "column", gap: 6, padding: "16px 20px", borderRadius: 20, background: C.card, border: `1px solid ${C.line}` }}>
      <div style={{ display: "flex", fontSize: 17, color: C.muted, fontWeight: 600 }}>{label}</div>
      <div style={{ display: "flex", fontSize: 29, fontWeight: 600, color: C.text, letterSpacing: -0.3 }}>{value}</div>
      {sub !== undefined && <div style={{ display: "flex", fontSize: 17, color: subValue === undefined ? C.muted : toneColor(subValue ?? null) }}>{sub}</div>}
    </div>
  );
}

function Footer({ source, host }: { source: string; host: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, paddingTop: 18, borderTop: `1px solid ${C.line}` }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", fontSize: 18, color: C.muted }}>{source}</div>
        <div style={{ display: "flex", fontSize: 21, fontWeight: 600, color: C.gold, letterSpacing: 0.5 }}>{host}</div>
      </div>
      <div style={{ display: "flex", fontSize: 15, color: C.faint }}>Information à caractère éducatif, sans conseil en investissement. Données BRVM.</div>
    </div>
  );
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        width: "100%",
        height: "100%",
        padding: `${PAD - 8}px ${PAD}px ${PAD - 16}px`,
        background: C.bg,
        backgroundImage: "radial-gradient(circle at 92% 0%, rgba(212,175,101,0.20) 0%, rgba(16,17,20,0) 42%), radial-gradient(circle at 0% 100%, rgba(212,175,101,0.08) 0%, rgba(16,17,20,0) 40%)",
        color: C.text,
        fontFamily: "Plex",
      }}
    >
      {children}
    </div>
  );
}

function DailyCard({ d, host }: { d: DailyReportData; host: string }) {
  const best = d.sectors[0];
  const worst = d.sectors.length > 1 ? d.sectors[d.sectors.length - 1] : undefined;
  const worstLabel = worst?.changePct != null && worst.changePct < 0 ? "En retrait :" : "Le moins dynamique :";
  const top = d.mostTraded[0];
  return (
    <Frame>
      <Header eyebrow="Bilan de la séance" title="La BRVM aujourd'hui" subtitle={capitalize(longDate(d.date))} badge={d.provisional ? "CLÔTURE" : `BOC N° ${d.bocNumber ?? ""}`.trim()} />
      <IndexCards indices={d.indices} period="" />
      <Breadth up={d.up} flat={d.flat} down={d.down} label="Répartition des titres" />
      <div style={{ display: "flex", gap: 16 }}>
        <MoveColumn title="Plus fortes hausses" moves={d.gainers} positive empty="Aucune hausse à cette séance" />
        <MoveColumn title="Plus fortes baisses" moves={d.losers} positive={false} empty="Aucune baisse à cette séance" />
      </div>
      <div style={{ display: "flex", gap: 14 }}>
        <Figure label="Valeur échangée" value={fmtAmountShort(d.tradedValue)} sub={top ? `En tête : ${top.symbol} (${fmtAmountShort(top.tradedValue ?? null)})` : undefined} />
        <Figure label="Titres échangés" value={d.volume !== null ? fmtNum(d.volume) : "—"} sub={d.traded !== null ? `${d.traded} valeurs traitées` : undefined} />
        <Figure
          label="Capitalisation actions"
          value={fmtAmountShort(d.capitalisation)}
          sub={d.capitalisationChangePct !== null ? `${fmtPct(d.capitalisationChangePct)} sur la séance` : undefined}
          subValue={d.capitalisationChangePct}
        />
      </div>
      {best && worst && best.changePct !== null && worst.changePct !== null ? (
        <div style={{ display: "flex", gap: 14, fontSize: 20, color: C.muted }}>
          <div style={{ display: "flex", flex: 1, alignItems: "center", gap: 10, padding: "12px 18px", borderRadius: 16, background: C.card }}>
            Secteur en tête :<span style={{ color: C.text, fontWeight: 600 }}>{shortName(best.name, 24)}</span>
            <span style={{ color: toneColor(best.changePct), fontWeight: 600 }}>{fmtPct(best.changePct)}</span>
          </div>
          <div style={{ display: "flex", flex: 1, alignItems: "center", gap: 10, padding: "12px 18px", borderRadius: 16, background: C.card }}>
            {worstLabel}<span style={{ color: C.text, fontWeight: 600 }}>{shortName(worst.name, 24)}</span>
            <span style={{ color: toneColor(worst.changePct), fontWeight: 600 }}>{fmtPct(worst.changePct)}</span>
          </div>
        </div>
      ) : null}
      <Footer source={d.provisional ? "Chiffres de clôture publiés par la BRVM (provisoires)" : `Source : Bulletin Officiel de la Cote n° ${d.bocNumber} · BRVM`} host={host} />
    </Frame>
  );
}

function shortDay(iso: string) {
  const months = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
  const d = new Date(`${iso}T12:00:00Z`);
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]}`;
}

function MonthlyCard({ d, host }: { d: MonthlyReportData; host: string }) {
  const news = d.news.slice(0, 3);
  const missing = d.missingSessions ? (d.missingDates.length === d.missingSessions ? `Hors séance du ${d.missingDates.map(shortDay).join(", ")}` : `Hors ${d.missingSessions} séance(s) non publiée(s)`) : null;
  return (
    <Frame>
      <Header
        compact
        eyebrow="Bilan du mois"
        title={`Top et flop de ${monthLabel(d.month).split(" ")[0]}`}
        subtitle={`${capitalize(monthLabel(d.month))} · ${d.sessions} séances de cotation`}
        badge={`${monthLabel(d.month).toUpperCase()}`}
      />
      <IndexCards indices={d.indices} period="/ mois" />
      <div style={{ display: "flex", gap: 16 }}>
        <MoveColumn title="Top 5 du mois" moves={d.gainers} positive bar empty="Aucune hausse sur le mois" />
        <MoveColumn title="Flop 5 du mois" moves={d.losers} positive={false} bar empty="Aucune baisse sur le mois" />
      </div>
      <div style={{ display: "flex", gap: 14 }}>
        <Figure label="Valeur échangée du mois" value={fmtAmountShort(d.tradedValue)} sub={missing ?? (d.mostTraded[0] ? `En tête : ${d.mostTraded[0].symbol}` : undefined)} />
        <Figure label="Titres en hausse / en baisse" value={`${d.up} / ${d.down}`} sub={`${d.flat} stable${d.flat > 1 ? "s" : ""}`} />
        <Figure
          label="Capitalisation fin de mois"
          value={fmtAmountShort(d.capitalisation)}
          sub={d.capitalisationChangePct !== null ? `${fmtPct(d.capitalisationChangePct)} sur le mois` : undefined}
          subValue={d.capitalisationChangePct}
        />
      </div>
      {news.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 9, padding: "16px 22px", borderRadius: 22, background: C.card, border: `1px solid ${C.line}` }}>
          <SectionTitle color={C.gold}>Faits marquants du mois</SectionTitle>
          {news.map((n) => (
            <div key={n.id} style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
              <div style={{ display: "flex", flexShrink: 0, width: 92, fontSize: 18, fontWeight: 600, color: C.gold, paddingTop: 2 }}>{shortDay(n.date)}</div>
              <div style={{ display: "flex", flex: 1, fontSize: 20, lineHeight: 1.3, color: C.text }}>{n.label.length > 80 ? `${n.label.slice(0, 79).trimEnd()}…` : n.label}</div>
            </div>
          ))}
        </div>
      )}
      <Footer
        source={missing ? "Source : Bulletins Officiels de la Cote publiés par la BRVM" : d.provisional ? "Bulletins Officiels de la Cote · dernière séance provisoire" : "Source : Bulletins Officiels de la Cote · BRVM"}
        host={host}
      />
    </Frame>
  );
}

export async function renderReportCard(data: ReportData, options: { host: string; headers?: Record<string, string> }) {
  const fonts = await loadFonts();
  return new ImageResponse(data.kind === "seance" ? <DailyCard d={data} host={options.host} /> : <MonthlyCard d={data} host={options.host} />, {
    width: REPORT_IMAGE_WIDTH,
    height: REPORT_IMAGE_HEIGHT,
    fonts,
    headers: options.headers,
  });
}
