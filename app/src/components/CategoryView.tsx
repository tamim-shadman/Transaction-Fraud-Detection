import { Link, useSearchParams } from "react-router-dom";
import { useAnalysis } from "../context/AppContext";
import { fmtInt, fmtPct } from "../lib/format";
import { downloadCsv } from "../lib/csv";

function name(key: string) {
  return key
    .replace("_pos", " in store")
    .replace("_net", " online")
    .replaceAll("_", " ");
}
export function CategoryView() {
  const [params, set] = useSearchParams();
  const { money } = useAnalysis();
  const field = params.get("mix") === "usd" ? "fraud_usd" : "n_fraud";
  const sorted = [...money].sort((a, b) => b[field] - a[field]);
  const selected =
    sorted.find((r) => r.category === params.get("category")) ?? sorted[0];
  const others = sorted.filter((r) => r !== selected);
  const pair = [
    selected,
    others.find((r) => r.category === params.get("peer")) ?? others[0],
  ];
  const total = sorted.reduce((sum, r) => sum + r[field], 0);
  const back = new URLSearchParams(params);
  back.delete("category");
  back.delete("peer");
  function update(a: string, b: string, metric = params.get("mix")) {
    const next = new URLSearchParams(back);
    next.set("category", a);
    next.set("peer", b);
    next.set("mix", metric || "events");
    set(next, { replace: true });
  }
  return (
    <div className="category-view">
      <Link to={"/?" + back}>← Fraud overview</Link>
      <div className="dashboard-title">
        <h1>Category comparison</h1>
        <button onClick={() => downloadCsv("comparison", pair)}>
          Export pair
        </button>
      </div>
      <div className="board-grid">
        <section className="board">
          <div className="board-head">
            <h2>Share of fraud</h2>
            <label className="interval">
              <select
                aria-label="Rank by"
                value={field}
                onChange={(e) =>
                  update(
                    pair[0].category,
                    pair[1].category,
                    e.target.value === "fraud_usd" ? "usd" : "events",
                  )
                }
              >
                <option value="n_fraud">Events</option>
                <option value="fraud_usd">Dollars</option>
              </select>
            </label>
          </div>
          {sorted.map((r) => (
            <button
              className="rank-row"
              key={r.category}
              aria-pressed={pair.includes(r)}
              onClick={() =>
                update(r.category, pair[r === pair[1] ? 0 : 1].category)
              }
            >
              {name(r.category)}
              <progress max={total} value={r[field]} />
              <b>{fmtPct(r[field] / total, 2)}</b>
            </button>
          ))}
        </section>
        <div>
          {pair.map((r, i) => (
            <section className="board pair-card" key={r.category}>
              <label className="interval">
                <select
                  aria-label={i ? "Compare with" : "Selected category"}
                  value={r.category}
                  onChange={(e) =>
                    i
                      ? update(selected.category, e.target.value)
                      : update(e.target.value, pair[1].category)
                  }
                >
                  {sorted.map((x) => (
                    <option
                      key={x.category}
                      disabled={x === pair[1 - i]}
                      value={x.category}
                    >
                      {name(x.category)}
                    </option>
                  ))}
                </select>
              </label>
              <strong>${fmtInt(r.fraud_usd)}</strong>
              <p>
                {fmtInt(r.n_fraud)} events · $
                {(r.fraud_usd / r.n_fraud).toFixed(2)} per event
              </p>
              <Link
                to={"/merchants?category=" + encodeURIComponent(r.category)}
              >
                Review merchants ↗
              </Link>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
