import { useSearchParams } from "react-router-dom";
import { useAnalysis } from "../context/AppContext";
import { downloadCsv } from "../lib/csv";
import { fmtInt } from "../lib/format";
import "./weekly.css";

type Week = { ts: string; size: number; sum: number };
const measures = { rate: "Fraud rate", sum: "Events", size: "Transactions" };
type Measure = keyof typeof measures;
function value(row: Week, measure: Measure) {
  return measure === "rate" ? row.sum / row.size : row[measure];
}
function format(n: number, measure: Measure) {
  return measure === "rate" ? (n * 100).toFixed(3) + "%" : fmtInt(n);
}

export function WeeklyLens() {
  const weeks: Week[] = useAnalysis().weekly.map(({ ts, size, sum }) => ({
    ts,
    size,
    sum,
  }));
  const [params, setParams] = useSearchParams();
  if (!weeks.length) return null;
  const requested = params.get("signal");
  const measure: Measure =
    requested === "sum" || requested === "size" ? requested : "rate";
  const series = weeks.map((row) => value(row, measure));
  const peak = series.indexOf(Math.max(...series));
  const index = weeks.findIndex((w) => w.ts === params.get("week"));
  const i = index < 0 ? peak : index;
  const row = weeks[i];
  function select(i: number, m = measure) {
    const next = new URLSearchParams(params);
    next.set("week", weeks[i].ts);
    next.set("signal", m);
    setParams(next, { replace: true });
  }
  const delta = series[i] - series[i - 1];
  const change =
    i === 0
      ? "No prior week"
      : (delta > 0 ? "+" : "") +
        (measure === "rate"
          ? (delta * 100).toFixed(3) + " pp"
          : fmtInt(delta)) +
        " vs prior week";
  return (
    <section className="lens" aria-label="Weekly explorer">
      <div className="lens-info">
        <div className="lens-eyebrow">Week ending · {row.ts}</div>
        <strong>{format(series[i], measure)}</strong>
        <div className="lens-change">{change}</div>
        <small>
          {fmtInt(row.sum)} events / {fmtInt(row.size)} transactions
          {(i === 0 || i === weeks.length - 1) && " · Partial week"}
        </small>
      </div>
      <div className="lens-chart">
        <div className="lens-actions">
          {(Object.keys(measures) as Measure[]).map((k) => (
            <button
              key={k}
              aria-pressed={measure === k}
              onClick={() => select(i, k)}
            >
              {measures[k]}
            </button>
          ))}
          <button className="lens-peak" onClick={() => select(peak)}>
            Peak ↗
          </button>
          <button
            className="lens-csv"
            onClick={() =>
              downloadCsv(
                "weekly-activity",
                weeks.map((w) => ({ ...w, rate: value(w, "rate") })),
              )
            }
          >
            Weekly CSV ↓
          </button>
        </div>
        <div className="lens-bars">
          {series.map((v, j) => (
            <i
              key={weeks[j].ts}
              className={i === j ? "chosen" : ""}
              style={{ height: (100 * v) / (series[peak] || 1) + "%" }}
            />
          ))}
          <input
            type="range"
            min="0"
            max={weeks.length - 1}
            value={i}
            aria-label="Week ending"
            aria-valuetext={row.ts + " · " + format(series[i], measure)}
            onChange={(e) => select(+e.target.value)}
          />
        </div>
        <div className="lens-axis">
          <span>Jan 2019</span>
          <span>Jul</span>
          <span>Jan 2020</span>
          <span>Jul</span>
          <span>Dec 2020</span>
        </div>
      </div>
    </section>
  );
}
