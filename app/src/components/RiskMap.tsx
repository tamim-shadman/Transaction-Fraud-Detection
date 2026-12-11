import { useSearchParams } from "react-router-dom";
import type { Row } from "../types";
import { fmtInt, fmtPct } from "../lib/format";
import "./risk-map.css";

export const relativeRisk = (row: Row) =>
  row.cat_eb > 0 ? row.eb_rate / row.cat_eb : 0;
const bands = [
  ["", "All levels"],
  ["1", "≥ 1×"],
  ["1.5", "≥ 1.5×"],
  ["2", "≥ 2×"],
];
const floors = [
  ["", "Any events"],
  ["5", "5+ events"],
  ["15", "15+ events"],
  ["30", "30+ events"],
];
const volumes = [
  ["", "Any volume"],
  ["2000", "2k+ transactions"],
  ["3000", "3k+ transactions"],
];
const controls = [
  { key: "lift", label: "Relative risk", options: bands },
  { key: "events", label: "Minimum fraud events", options: floors },
  { key: "volume", label: "Minimum transactions", options: volumes },
];
function valid(params: URLSearchParams, control: (typeof controls)[number]) {
  return (
    control.options.find(([v]) => v === params.get(control.key))?.[0] ?? ""
  );
}
export function riskFilter(params: URLSearchParams) {
  const [risk, events, volume] = controls.map((c) => Number(valid(params, c)));
  return (r: Row) => relativeRisk(r) >= risk && r.k >= events && r.n >= volume;
}

type Props = { rows: Row[]; inspect: (row: Row) => void };
const keyOf = (r: Row) => r.category + ":" + r.merchant;
const title = (r: Row) => r.merchant.replace(/^fraud_/, "");
export function RiskMap({ rows, inspect }: Props) {
  const [params, set] = useSearchParams();
  const ranked = [...rows].sort(
    (a, b) =>
      relativeRisk(b) - relativeRisk(a) || keyOf(a).localeCompare(keyOf(b)),
  );
  const active = Math.max(
    0,
    ranked.findIndex((r) => keyOf(r) === params.get("point")),
  );
  const selected = ranked[active];
  const events = params.get("axis") === "events";
  const collapsed = params.get("map") === "off";
  const count = rows.reduce((s, r) => s + r.k, 0),
    volume = rows.reduce((s, r) => s + r.n, 0);
  function change(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (controls.some((c) => c.key === key)) next.delete("page");
    set(next, { replace: key === "point" });
  }
  const jump = (i: number) => change("point", keyOf(ranked[i]));
  return (
    <div className="risk">
      <div className="risk-tools">
        <h2>Risk map</h2>
        {controls.map((control) => (
          <select
            key={control.key}
            aria-label={control.label}
            value={valid(params, control)}
            onChange={(e) => change(control.key, e.target.value)}
          >
            {control.options.map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        ))}
        <button
          className="risk-toggle"
          aria-expanded={!collapsed}
          onClick={() => change("map", collapsed ? "" : "off")}
        >
          {collapsed ? "Show map +" : "Hide map −"}
        </button>
      </div>
      {!collapsed &&
        (selected ? (
          <div className="risk-body">
            <div className="risk-plane">
              <div className="risk-head">
                <b>Risk vs category</b>
                <div>
                  <button
                    aria-pressed={!events}
                    onClick={() => change("axis", "")}
                  >
                    Transactions
                  </button>
                  <button
                    aria-pressed={events}
                    onClick={() => change("axis", "events")}
                  >
                    Events
                  </button>
                </div>
              </div>
              <div className="risk-grid">
                {[4, 3, 2, 1, 0].map((i) => (
                  <span key={i} style={{ bottom: i * 25 + "%" }}>
                    {i}×
                  </span>
                ))}
                {ranked.map((r, i) => {
                  const ratio = relativeRisk(r);
                  const label = title(r) + " · " + ratio.toFixed(2) + "×";
                  return (
                    <button
                      tabIndex={-1}
                      aria-label={label}
                      title={label}
                      key={keyOf(r)}
                      className="risk-dot"
                      data-hot={ratio >= 1.5}
                      aria-pressed={i === active}
                      onClick={() => jump(i)}
                      style={{
                        left:
                          100 * (events ? r.k / 60 : (r.n - 1000) / 3000) + "%",
                        bottom: 25 * ratio + "%",
                      }}
                    />
                  );
                })}
              </div>
              <div className="risk-axis">
                {(events
                  ? ["0", "20", "40", "60"]
                  : ["1k", "2k", "3k", "4k"]
                ).map((x) => (
                  <span key={x}>{x}</span>
                ))}
              </div>
              <div className="risk-key">
                <span>Below 1.5×</span>
                <span>1.5× and above</span>
                <small>1× = category rate</small>
              </div>
            </div>
            <div className="risk-detail">
              <div className="risk-head">
                <b>
                  Rank {active + 1} of {ranked.length}
                </b>
                <div>
                  <button
                    aria-label="Previous risk rank"
                    disabled={active === 0}
                    onClick={() => jump(active - 1)}
                  >
                    ←
                  </button>
                  <button
                    aria-label="Next risk rank"
                    disabled={active === ranked.length - 1}
                    onClick={() => jump(active + 1)}
                  >
                    →
                  </button>
                </div>
              </div>
              <select
                aria-label="Inspect merchant"
                value={keyOf(selected)}
                onChange={(e) => change("point", e.target.value)}
              >
                {ranked.map((r, i) => (
                  <option key={keyOf(r)} value={keyOf(r)}>
                    {i + 1}. {title(r)} · {r.category}
                  </option>
                ))}
              </select>
              <strong>{relativeRisk(selected).toFixed(2)}×</strong>
              <p>
                {fmtPct(selected.eb_rate, 2)} adjusted ·{" "}
                {fmtPct(selected.cat_eb, 2)} category
              </p>
              <p>
                {selected.k} events / {fmtInt(selected.n)} transactions
              </p>
              <button className="risk-review" onClick={() => inspect(selected)}>
                Review merchant ↗
              </button>
            </div>
          </div>
        ) : (
          <p className="risk-empty">
            No merchants match. Lower the thresholds or reset filters.
          </p>
        ))}
      <div className="risk-summary">
        <span>
          <b>{rows.length}</b> records
        </span>
        <span>
          <b>{fmtInt(volume)}</b> transactions
        </span>
        <span>
          <b>{fmtInt(count)}</b> events
        </span>
        <span>
          <b>{volume ? fmtPct(count / volume, 3) : "—"}</b> observed rate
        </span>
      </div>
    </div>
  );
}
