import { Link, useSearchParams } from "react-router-dom";
import { Download } from "lucide-react";
import { useAnalysis } from "../context/AppContext";
import { fmtInt, fmtPct } from "../lib/format";
import { downloadCsv } from "../lib/csv";
import "./atlas.css";

type City = {
  city: string;
  lat: number;
  lon: number;
  n: number;
  k: number;
  eb_rate: number;
};
const measures = {
  eb_rate: "Adjusted rate",
  raw: "Observed rate",
  k: "Fraud events",
  n: "Transactions",
};
type Metric = keyof typeof measures;
const region = (c: City) => (c.lat > 55 ? "ak" : c.lat < 23 ? "hi" : "main");
const rad = (n: number) => (n * Math.PI) / 180;
function miles(a: City, b: City) {
  const d =
    Math.sin(rad(a.lat - b.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) *
      Math.cos(rad(b.lat)) *
      Math.sin(rad(a.lon - b.lon) / 2) ** 2;
  return 7918 * Math.asin(Math.min(1, Math.sqrt(d)));
}
// Keep the projection and Alaska and Hawaii inset transforms aligned with states.svg.
function project(c: City) {
  if (region(c) === "ak")
    return [40 + (c.lon + 180) * 4, 430 + (72 - c.lat) * 6];
  if (region(c) === "hi")
    return [215 + (c.lon + 161) * 14, 490 + (23 - c.lat) * 14];
  const r = Math.sqrt(1.36 - 1.2 * Math.sin(rad(c.lat))) / 0.6,
    t = rad(c.lon + 96) * 0.6;
  return [518 + 1150 * r * Math.sin(t), 265 + 1150 * (r * Math.cos(t) - 1.303)];
}
const score = (c: City, key: Metric) => (key === "raw" ? c.k / c.n : c[key]);
const format = (c: City, key: Metric) =>
  key === "n" || key === "k" ? fmtInt(c[key]) : fmtPct(score(c, key), 2);
export default function Atlas() {
  const [params, set] = useSearchParams();
  const all: City[] = useAnalysis().cities.map(
    ({ city, lat, lon, n, k, eb_rate }) => ({ city, lat, lon, n, k, eb_rate }),
  );
  const get = (k: string) => params.get(k) ?? "";
  const allowed = (key: string, list: string[]) =>
    list.includes(get(key)) ? get(key) : "";
  const metric = (allowed("measure", Object.keys(measures)) ||
    "eb_rate") as Metric;
  const area = allowed("region", ["main", "ak", "hi"]);
  const min = allowed("floor", ["1000", "2500", "5000"]);
  const rows = all
    .filter(
      (c) =>
        (!area || region(c) === area) &&
        c.n >= Number(min) &&
        c.city.toLowerCase().includes(get("q").trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        score(b, metric) - score(a, metric) || a.city.localeCompare(b.city),
    );
  const selected = rows.find((c) => c.city === get("city")) ?? rows[0];
  const peers = selected
    ? all
        .filter((c) => c !== selected)
        .sort((a, b) => miles(a, selected) - miles(b, selected))
    : [];
  const peer = peers.find((c) => c.city === get("peer")) ?? peers[0];
  const sum = (key: "n" | "k") => rows.reduce((a, c) => a + c[key], 0);
  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key === "city") next.delete("peer");
    set(next, { replace: true });
  };
  const metricKeys = Object.keys(measures) as Metric[];
  const cutoff = Math.ceil(rows.length / 10);
  return (
    <div className="atlas">
      <div className="at-title">
        <div>
          <h1>City atlas</h1>
          <p>United States · Jan 2019 – Dec 2020</p>
        </div>
        <button
          className="at-export"
          disabled={!rows.length}
          onClick={() =>
            downloadCsv(
              "city-atlas",
              rows.map((c, i) => ({
                rank: i + 1,
                ranked_by: metric,
                ...c,
                observed_rate: c.k / c.n,
              })),
            )
          }
        >
          <Download size={16} />
          Export cities
        </button>
      </div>
      <div className="at-controls">
        <input
          type="search"
          aria-label="Find city"
          placeholder="Find a city"
          value={get("q")}
          onChange={(e) => update("q", e.target.value)}
        />
        <select
          aria-label="Region"
          value={area}
          onChange={(e) => update("region", e.target.value)}
        >
          <option value="">All regions</option>
          <option value="main">Contiguous US</option>
          <option value="ak">Alaska</option>
          <option value="hi">Hawaii</option>
        </select>
        <select
          aria-label="City volume"
          value={min}
          onChange={(e) => update("floor", e.target.value)}
        >
          <option value="">Any volume</option>
          {[1000, 2500, 5000].map((n) => (
            <option key={n} value={n}>
              {fmtInt(n)}+ transactions
            </option>
          ))}
        </select>
        <select
          aria-label="Rank cities by"
          value={metric}
          onChange={(e) => update("measure", e.target.value)}
        >
          {metricKeys.map((k) => (
            <option key={k} value={k}>
              {measures[k]}
            </option>
          ))}
        </select>
        <Link to="/atlas">Reset</Link>
      </div>
      {!selected ? (
        <div className="at-empty">
          No matching cities. <Link to="/atlas">Clear filters</Link>
        </div>
      ) : (
        <>
          <div className="at-body">
            <section className="at-map">
              <div className="at-stats">
                {[
                  [rows.length, "Cities"],
                  [sum("n"), "Transactions"],
                  [sum("k"), "Events"],
                ].map(([v, l]) => (
                  <div key={l}>
                    <small>{l}</small>
                    <b>{fmtInt(Number(v))}</b>
                  </div>
                ))}
                <div>
                  <small>Observed</small>
                  <b>{fmtPct(sum("k") / sum("n"), 2)}</b>
                </div>
              </div>
              <div className="at-field">
                <img
                  src={import.meta.env.BASE_URL + "states.svg"}
                  alt="US state outlines with Alaska and Hawaii insets"
                />
                {rows.map((c, i) => {
                  const [x, y] = project(c);
                  const label = c.city + " · " + format(c, metric);
                  return (
                    <button
                      key={c.city}
                      tabIndex={-1}
                      className="at-dot"
                      aria-label={label}
                      title={label}
                      aria-pressed={c === selected}
                      data-top={i < cutoff}
                      style={{ left: x / 9.6 + "%", top: y / 5.7 + "%" }}
                      onClick={() => update("city", c.city)}
                    />
                  );
                })}
                <span>AK</span>
                <span>HI</span>
              </div>
              <div className="at-legend">
                <span>
                  Top {cutoff} by {measures[metric].toLowerCase()}
                </span>
                <span>Other matches</span>
                <span>Selected</span>
              </div>
            </section>
            <section className="at-inspect">
              <h2>Compare cities</h2>
              <label>
                Selected city
                <select
                  aria-label="Selected city"
                  value={selected.city}
                  onChange={(e) => update("city", e.target.value)}
                >
                  {rows.map((c, i) => (
                    <option key={c.city} value={c.city}>
                      {i + 1}. {c.city}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Compare with · all cities
                <select
                  aria-label="Compare city"
                  value={peer.city}
                  onChange={(e) => update("peer", e.target.value)}
                >
                  {peers.map((c) => (
                    <option key={c.city} value={c.city}>
                      {c.city} · {fmtInt(miles(c, selected))} mi
                    </option>
                  ))}
                </select>
              </label>
              <div className="at-line">
                <span>Measure</span>
                <b>{selected.city}</b>
                <b>{peer.city}</b>
              </div>
              {metricKeys.map((k) => (
                <div className="at-line" key={k}>
                  <span>{measures[k]}</span>
                  <b>{format(selected, k)}</b>
                  <b>{format(peer, k)}</b>
                </div>
              ))}
              <h3>Nearest cities</h3>
              {peers.slice(0, 3).map((c) => (
                <button
                  key={c.city}
                  className="at-near"
                  aria-pressed={c === peer}
                  onClick={() => update("peer", c.city)}
                >
                  {c.city}
                  <span>{fmtInt(miles(c, selected))} mi ↗</span>
                </button>
              ))}
            </section>
          </div>
          <section className="at-rank">
            <h2>Top cities · {measures[metric].toLowerCase()}</h2>
            {rows.slice(0, 10).map((c, i) => (
              <button
                key={c.city}
                aria-pressed={selected === c}
                onClick={() => update("city", c.city)}
              >
                <span>{i + 1}</span>
                {c.city}
                <progress
                  value={score(c, metric)}
                  max={score(rows[0], metric) || 1}
                />
                <b>{format(c, metric)}</b>
              </button>
            ))}
          </section>
        </>
      )}
      <p className="at-note">
        Synthetic city sample · 836 cities, 8,942 events out of 9,651 in the
        full dataset. Adjusted rates use empirical Bayes estimates. Distances
        are approximate straight-line miles between recorded coordinates.
        Boundaries from US Atlas, 2017 Census.
      </p>
    </div>
  );
}
