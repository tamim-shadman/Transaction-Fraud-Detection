import { Link, useSearchParams } from "react-router-dom";
import { ArrowUpRight, Download, Radar, CalendarRange, Layers3 } from "lucide-react";
import { useAnalysis } from "../context/AppContext";
import { fmtInt, fmtPct } from "../lib/format";
import { downloadCsv } from "../lib/csv";
import { relativeRisk } from "../components/RiskMap";
import type { Row } from "../types";

const modes = [
  { id: "pulse", label: "Weekly signals", icon: Radar },
  { id: "periods", label: "Compare periods", icon: CalendarRange },
  { id: "budget", label: "Review planner", icon: Layers3 },
];

function summarize(rows: Row[]) {
  const events = rows.reduce((acc, r) => acc + r.sum, 0);
  const volume = rows.reduce((acc, r) => acc + r.size, 0);
  return { events, volume, rate: volume ? events / volume : 0 };
}

function useControls() {
  const [params, setParams] = useSearchParams();
  function set(values: Record<string, string | number>) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(values)) next.set(key, String(value));
    setParams(next, { replace: true });
  }
  function number(key: string, fallback: number, min: number, max: number) {
    const raw = params.get(key);
    const n = Number(raw);
    return raw && Number.isInteger(n) && n >= min && n <= max ? n : fallback;
  }
  return { params, set, number };
}

function Export({ rows, name }: { rows: Row[]; name: string }) {
  return <button className="btn" disabled={!rows.length} onClick={() => downloadCsv(name, rows)}>
    <Download size={15}/>Export CSV</button>;
}

function Pulse({ weeks }: { weeks: Row[] }) {
  const { params, set, number } = useControls();
  const window = number("baseline", 8, 4, 16);
  const threshold = number("lift", 150, 100, 300);
  const rows = weeks.map((w, i) => {
    const prior = summarize(weeks.slice(Math.max(0, i - window), i));
    const ratio = i >= window && prior.rate ? (w.sum / w.size) / prior.rate : null;
    return { week: w.ts, events: w.sum, transactions: w.size, rate: w.sum / w.size,
      priorWeeks: window, baseline: i >= window ? prior.rate : null, ratio,
      flagged: ratio !== null && ratio >= threshold / 100 };
  });
  const alerts = rows.filter(r => r.flagged).sort((a,b) => b.ratio! - a.ratio!);
  const selected = rows.find(r => r.week === params.get("at")) ?? alerts[0] ?? rows[rows.length-1];
  const max = Math.max(...rows.map(r => r.rate));
  return <>
    <div className="desk-tools">
      <label>Prior weeks<input type="range" min="4" max="16" value={window} onChange={e=>set({baseline:e.target.value})}/><output>{window}</output></label>
      <label>Alert at<input type="range" min="100" max="300" step="5" value={threshold} onChange={e=>set({lift:e.target.value})}/><output>{(threshold/100).toFixed(2)}×</output></label>
      <Export rows={alerts} name="weekly-alerts"/>
    </div>
    <section className="signal-panel">
      <div className="desk-top"><h2>Fraud rate by week</h2><strong>{alerts.length} alerts</strong></div>
      <p>Select a week to inspect it. Amber marks rates at or above the selected multiple of the preceding weighted rate.</p>
      <div className="heat-grid">{rows.map(r=>
        <button key={r.week} className={r.flagged ? "hot" : ""} aria-pressed={selected.week === r.week}
          title={r.week+" · "+fmtPct(r.rate,3)} aria-label={r.week+" "+fmtPct(r.rate,3)+(r.flagged?" alert":"")}
          style={{backgroundColor:"color-mix(in srgb, var(--tone) "+(15+85*r.rate/max)+"%, var(--surface-2))"}}
          onClick={()=>set({at:r.week})}>{r.flagged ? "•" : ""}</button>)}</div>
      <div className="desk-top"><small>{rows[0].week}</small><small>Week ending · chronological</small><small>{rows.at(-1)?.week}</small></div>
      <div className="desk-values" aria-live="polite">
        <div>Week ending<b>{selected.week}</b></div><div>Observed rate<b>{fmtPct(selected.rate,3)}</b></div>
        <div>Prior rate<b>{fmtPct(selected.baseline,3)}</b></div><div>Multiple<b>{selected.ratio ? selected.ratio.toFixed(2)+"×" : "—"}</b></div>
      </div>
      <div className="desk-top"><span>{fmtInt(selected.events)} events in {fmtInt(selected.transactions)} transactions</span>
        <Link to={"/?week="+selected.week}>Open in overview <ArrowUpRight size={15}/></Link></div>
    </section>
    <section className="signal-panel"><h2>Largest increases</h2>
      {!alerts.length && <p>No alerts. Lower the threshold to include smaller increases.</p>}
      {alerts.map(r=><button className="signal-row" key={r.week} onClick={()=>set({at:r.week})} aria-pressed={selected.week===r.week}>
        <b>{r.week}</b><progress max={alerts[0].ratio!} value={r.ratio!}/><span>{fmtPct(r.rate,3)}</span><strong>{r.ratio!.toFixed(2)}×</strong></button>)}
    </section>
  </>;
}

function Periods({ weeks }: { weeks: Row[] }) {
  const { set, number } = useControls();
  const length = number("length", 13, 1, Math.floor(weeks.length/2));
  const last = weeks.length-length;
  const a = number("a",last-length,0,last);
  const b = number("b",last,0,last);
  const groups = [a,b].map(i => {
    const part = weeks.slice(i,i+length);
    return { firstWeek: part[0].ts, lastWeek: part.at(-1)!.ts, ...summarize(part) };
  });
  const diff = (groups[1].rate-groups[0].rate)*100;
  return <>
    <div className="desk-tools">
      <label>Weeks per period<input type="range" min="1" max={Math.floor(weeks.length/2)} value={length} onChange={e=>set({length:e.target.value})}/><output>{length}</output></label>
      <button className="btn" onClick={()=>set({a:b,b:a})}>Swap periods</button>
      <Export rows={groups} name="period-comparison"/>
    </div>
    <div className="period-grid">{groups.map((group,i)=>
      <section key={i} className="signal-panel">
        <label>Period {i?"B":"A"} · first week ending
          <select value={i?b:a} onChange={e=>set({[i?"b":"a"]:e.target.value})}>
            {weeks.slice(0,last+1).map((w,j)=><option key={w.ts} value={j}>{w.ts}</option>)}
          </select>
        </label>
        <p>Through {group.lastWeek}</p>
        <h2>{fmtPct(group.rate,3)}</h2>
        <progress max={Math.max(...groups.map(g=>g.rate)) || 1} value={group.rate}/>
        <p>{fmtInt(group.events)} events · {fmtInt(group.volume)} transactions</p>
      </section>)}</div>
    <div className="signal-panel" aria-live="polite"><h2>{diff>0?"+":""}{diff.toFixed(3)} percentage points</h2>
      <p>Change from A to B, weighted by transaction count. {Math.abs(a-b)<length && "These periods overlap."}</p>
      <Link to={"/signals?at="+groups[1].lastWeek}>Inspect the final week of B <ArrowUpRight size={16}/></Link>
    </div>
  </>;
}

const strategies = {
  events: { label: "Fraud events", score: (r: Row) => r.k },
  relative: { label: "Relative risk", score: relativeRisk },
  adjusted: { label: "Adjusted rate", score: (r: Row) => r.eb_rate }
};

function Budget() {
  const {merchants_eb: merchants} = useAnalysis();
  const { params, set, number } = useControls();
  const capacity = number("limit",25,1,merchants.length);
  const target = number("goal",50,1,100);
  const strategy = params.get("strategy");
  const key = strategy==="relative" || strategy==="adjusted" ? strategy : "events";
  const total = merchants.reduce((s,r)=>s+r.k,0);
  const alternatives = Object.entries(strategies).map(([id,{label,score}])=>{
    const ranked = [...merchants].sort((a,b)=>score(b)-score(a) || a.merchant.localeCompare(b.merchant));
    let sum=0;
    const cumulative = ranked.map(r=>sum+=r.k);
    return { id, label, queue:ranked.slice(0,capacity), covered:cumulative[capacity-1],
      needed: cumulative.findIndex(n=>100*n>=target*total)+1 };
  });
  const active = alternatives.find(x=>x.id===key)!;
  const groups = new Map<string,number>();
  for(const r of active.queue) groups.set(r.category,(groups.get(r.category)??0)+r.k);
  const queue = active.queue.map((r,i)=>({rank:i+1,merchant:r.merchant_clean,category:r.category,events:r.k,volume:r.n,relativeRisk:relativeRisk(r)}));
  return <>
    <div className="desk-tools">
      <label>Review slots<input type="range" min="1" max={merchants.length} value={capacity} onChange={e=>set({limit:e.target.value})}/><output>{capacity}</output></label>
      <label>Coverage goal<input type="range" min="1" max="100" value={target} onChange={e=>set({goal:e.target.value})}/><output>{target}%</output></label>
      <Export rows={queue} name={"review-"+key}/>
    </div>
    <section className="signal-panel"><h2>Compare ranking strategies</h2>
      <p>One slot per merchant and category pair. Select a strategy to see its share of the {fmtInt(total)} historical events. This is a retrospective simulation.</p>
      {alternatives.map(x=><button className="signal-row" key={x.id} aria-pressed={key===x.id} onClick={()=>set({strategy:x.id})}>
        <b>{x.label}</b><progress max={total} value={x.covered}/><span>{fmtInt(x.covered)} events</span><strong>{fmtPct(x.covered/total,1)}</strong></button>)}
      <div className="desk-top"><span>{active.label} needs <b>{active.needed} slots</b> to reach {target}%.</span>
        <button className="btn" onClick={()=>set({limit:active.needed})}>Use minimum slots</button></div>
    </section>
    <div className="period-grid">
      <section className="signal-panel"><h2>Event mix</h2><p>Contribution to the selected queue</p>
        {[...groups].sort((a,b)=>b[1]-a[1]).map(([category,count])=>
          <Link className="mix-link" key={category} to={"/merchants?category="+category}>
            <span>{category.replaceAll("_"," ")}</span><progress value={count} max={active.covered||1}/>{fmtPct(count/(active.covered||1),1)}</Link>)}
      </section>
      <section className="signal-panel"><h2>Review queue</h2><p>First {Math.min(queue.length,10)} of {capacity} · export for all rows</p>
        {queue.slice(0,10).map(r=><Link key={r.rank} className="mix-link" to={"/merchants?"+new URLSearchParams({q:r.merchant,category:r.category})}>
          <span>{r.rank}. {r.merchant}</span><ArrowUpRight size={15}/></Link>)}
      </section>
    </div>
  </>;
}

export default function Signals() {
  const {params,set} = useControls();
  const weeks = useAnalysis().weekly.slice(1,-1);
  const mode = modes.find(m=>m.id===params.get("mode")) ?? modes[0];
  return <div className="signal-desk">
    <div className="dashboard-title"><h1>Signal desk</h1><Link to="/">Back to overview</Link></div>
    <div className="desk-tabs">{modes.map(({id,label,icon:Icon})=>
      <button key={id} aria-pressed={mode.id===id} onClick={()=>set({mode:id})}><Icon size={17}/>{label}</button>)}</div>
    {mode.id==="budget" ? <Budget/> : <>
      {mode.id==="periods" ? <Periods weeks={weeks}/> : <Pulse weeks={weeks}/>}
      <p>Only the {weeks.length} complete weeks are included. The two partial boundary weeks are excluded. A dash indicates insufficient history.</p>
    </>}
  </div>;
}
