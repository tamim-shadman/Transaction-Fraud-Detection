import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowLeftRight,
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  CircleDollarSign,
  Download,
  Percent,
  ShieldAlert,
  Store,
  Star,
} from "lucide-react";
import type { EChartsOption } from "echarts";
import { useAnalysis, useManifest } from "../context/AppContext";
import { useTheme } from "../context/ThemeContext";
import { downloadCsv } from "../lib/csv";
import { fmtInt, fmtPct } from "../lib/format";
import { Chart } from "./Chart";

const names: Record<string, string> = {
  grocery_pos: "In-store grocery",
  shopping_net: "Online shopping",
  misc_net: "Other online",
  shopping_pos: "In-store shopping",
  gas_transport: "Gas & transport",
  misc_pos: "Other in-store",
};

import { CategoryView } from "./CategoryView";
import { WeeklyLens } from "./WeeklyLens";

function useOption(key: string) {
  const [params, setParams] = useSearchParams();
  return [
    params.get(key),
    (value: string) => {
      const next = new URLSearchParams(params);
      if (value) next.set(key, value);
      else next.delete(key);
      setParams(next, { replace: true });
    },
  ] as const;
}

function Trend() {
  const { weekly } = useAnalysis();
  const { theme } = useTheme();
  const [interval, setPeriod] = useOption("weeks");
  const period = interval === "4" ? 4 : interval === "2" ? 2 : 1;
  const [metric, setMetric] = useOption("metric");
  const rate = metric === "rate";
  const option = useMemo<EChartsOption>(() => {
    const light = theme === "light";
    const color = light ? "#008b74" : "#51e2bb";
    const rows = weekly
      .filter((_, i) => i % period === 0)
      .map((_, i) => {
        const part = weekly.slice(i * period, (i + 1) * period);
        const n = part.reduce((a, w) => a + w.size, 0);
        const count = part.reduce((a, w) => a + w.sum, 0);
        return {
          date: part[part.length - 1].ts,
          value: rate ? (100 * count) / n : count,
        };
      });
    const average = rows.map((_, i) => {
      const window = rows.slice(Math.max(0, i - 3), i + 1);
      return window.reduce((a, w) => a + w.value, 0) / window.length;
    });
    const axis = { color: light ? "#586074" : "#999da8", fontSize: 11 };
    return {
      grid: { left: 4, right: 16, top: 18, bottom: 4, containLabel: true },
      tooltip: {
        trigger: "axis",
        confine: true,
        axisPointer: {
          label: { formatter: ({ value }) => "Week ending " + value },
        },
        valueFormatter: (v) =>
          rate ? Number(v).toFixed(3) + "%" : String(+Number(v).toFixed(1)),
      },
      xAxis: {
        type: "category",
        boundaryGap: false,
        data: rows.map((r) => r.date),
        axisTick: { show: false },
        axisLine: { show: false },
        axisLabel: {
          ...axis,
          margin: 16,
          interval: "auto",
          hideOverlap: true,
          formatter: (v: string) =>
            new Date(v).toLocaleDateString("en-US", {
              month: "short",
              year: "2-digit",
              timeZone: "UTC",
            }),
        },
      },
      yAxis: {
        type: "value",
        splitNumber: 5,
        axisLabel: {
          ...axis,
          formatter: rate ? "{value}%" : "{value}",
          margin: 12,
        },
        splitLine: {
          lineStyle: { color: light ? "#e7e9ed" : "#303339", type: "dashed" },
        },
      },
      series: [
        {
          name: rate ? "Fraud rate" : "Fraud events",
          type: "line",
          smooth: 0.24,
          showSymbol: false,
          data: rows.map((r) => r.value),
          itemStyle: { color },
          lineStyle: { color, width: 2.3 },
          areaStyle: {
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: "rgba(19,184,146,.47)" },
                { offset: 1, color: "rgba(19,184,146,.01)" },
              ],
            },
          },
        },
        {
          name: "Moving average",
          type: "line",
          smooth: 0.35,
          data: average,
          showSymbol: false,
          itemStyle: { color: "#ef9854" },
          lineStyle: { type: "dashed", color: "#ef9854", width: 2 },
        },
      ],
    };
  }, [weekly, theme, period, rate]);
  return (
    <section className="board trend">
      <div className="board-head">
        <h2>Fraud activity</h2>
        <label className="interval">
          <select
            aria-label="Time interval"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
          >
            <option value={1}>Weekly</option>
            <option value={2}>2 weeks</option>
            <option value={4}>4 weeks</option>
          </select>
          <ChevronDown size={14} />
        </label>
      </div>
      <div className="trend-key">
        <button
          onClick={() => setMetric(rate ? "" : "rate")}
          title="Switch between fraud events and rate"
        >
          <i />
          {rate ? "Fraud rate" : "Fraud events"}
          <ArrowLeftRight size={12} />
        </button>
        <span>
          <i />
          {period * 4}-week average
        </span>
      </div>
      <Chart
        option={option}
        height={242}
        ariaLabel={rate ? "Fraud rate over time" : "Fraud events over time"}
      />
      <small className="trend-note">
        Dates mark week ends. The last week ends Jan 3 and covers December only.
        {period > 1 && " The last point spans one partial week."}
      </small>
    </section>
  );
}

function Categories() {
  const [params, setParams] = useSearchParams();
  const { money } = useAnalysis();
  const { counts } = useManifest();
  const [active, setActive] = useState<number | null>(null);
  const [mode, setMode] = useOption("mix");
  const dollars = mode === "usd";
  const total = dollars
    ? money.reduce((sum, r) => sum + r.fraud_usd, 0)
    : counts.fraud;
  const sorted = money
    .map((r) => ({
      category: r.category,
      label: names[r.category] ?? r.category,
      k: dollars ? r.fraud_usd : r.n_fraud,
    }))
    .sort((a, b) => b.k - a.k);
  const openCategory = (category: string) => {
    const next = new URLSearchParams(params);
    next.set("category", category);
    setParams(next);
    window.scrollTo(0, 0);
  };
  const parts = sorted.slice(0, 4);
  parts.push({
    category: sorted[4].category,
    label: "Other categories",
    k: sorted.slice(4).reduce((a, r) => a + r.k, 0),
  });
  const colors = ["#009b80", "#6f79d9", "#f4a354", "#51bada", "#a8b5ba"];
  const value = active === null ? total : parts[active].k;
  let offset = 0;
  return (
    <section className="board breakdown">
      <div className="board-head">
        <h2>Fraud by category</h2>
        <label className="interval">
          <select
            aria-label="Category measure"
            value={dollars ? "usd" : ""}
            onChange={(e) => setMode(e.target.value)}
          >
            <option value="">Events</option>
            <option value="usd">Dollars</option>
          </select>
          <ChevronDown size={14} />
        </label>
      </div>
      <div className="ring">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          {parts.map(({ k, label }, i) => {
            const pct = (k / total) * 100;
            const start = offset;
            offset += pct;
            return (
              <circle
                key={label}
                cx="60"
                cy="60"
                r="51"
                fill="none"
                stroke={colors[i]}
                strokeWidth={active === i ? 16 : 12}
                pathLength="100"
                strokeDasharray={`${pct - 0.7} ${100 - pct + 0.7}`}
                strokeDashoffset={-start}
                transform="rotate(-90 60 60)"
                onClick={() => openCategory(parts[i].category)}
                style={{ cursor: "pointer" }}
                onMouseEnter={() => setActive(i)}
                onMouseLeave={() => setActive(null)}
              />
            );
          })}
        </svg>
        <strong>
          {dollars ? "$" + (value / 1e6).toFixed(2) + "M" : fmtInt(value)}
        </strong>
        <small>
          {active === null
            ? dollars
              ? "Fraud amount"
              : "Fraud events"
            : parts[active].label}
        </small>
      </div>
      {parts.map((p, i) => (
        <button
          key={p.label}
          className="slice"
          onMouseEnter={() => setActive(i)}
          onMouseLeave={() => setActive(null)}
          onFocus={() => setActive(i)}
          onBlur={() => setActive(null)}
          onClick={() => openCategory(p.category)}
        >
          <i style={{ background: colors[i] }} />
          {p.label}
          <b>{fmtPct(p.k / total, 1)}</b>
        </button>
      ))}
    </section>
  );
}

export function Dashboard() {
  const [params] = useSearchParams();
  const { counts } = useManifest();
  const { money, merchant_top, ablation, capture } = useAnalysis();
  const total = money.reduce((a, r) => a + r.fraud_usd, 0);
  const model = ablation.find((m) => m.model === "FULL (all features)")!;
  const review = capture.find((r) => r.top_pct === 1)!;
  const metrics = [
    {
      title: "Total transactions",
      value: fmtInt(counts.transactions),
      icon: ArrowLeftRight,
      to: "/data-audit",
    },
    {
      title: "Fraud events",
      value: fmtInt(counts.fraud),
      icon: ShieldAlert,
      to: "/temporal",
    },
    {
      title: "Fraud rate",
      value: fmtPct(counts.fraudRate, 3),
      icon: Percent,
      to: "/statistics",
    },
    {
      title: "Fraud amount",
      value: "$" + (total / 1e6).toFixed(2) + "M",
      icon: CircleDollarSign,
      to: "/economics",
    },
  ];
  if (params.has("category")) return <CategoryView />;
  return (
    <>
      <div className="dashboard-title">
        <h1>Fraud overview</h1>
        <div>
          <Link className="btn" to="/merchants?watch=1">
            <Star size={16} />
            Watchlist
          </Link>
          <button
            onClick={() =>
              downloadCsv("fraud-overview", [
                {
                  transactions: counts.transactions,
                  fraud_events: counts.fraud,
                  fraud_rate: counts.fraudRate,
                  fraud_usd: total,
                  pr_auc: model.pr_auc,
                  roc_auc: model.roc_auc,
                },
              ])
            }
          >
            <Download size={16} />
            Export CSV
          </button>
        </div>
      </div>
      <section className="portfolio-band" id="metrics">
        <div className="band-label">
          <span>
            <i />
            Sparkov dataset
          </span>
          <span>
            <CalendarDays size={14} />
            Jan 2019 – Dec 2020
          </span>
        </div>
        <div className="band-values">
          {metrics.map(({ title, value, icon: Icon, to }) => (
            <Link key={title} to={to}>
              <span>
                <Icon size={17} />
                {title}
              </span>
              <strong>{value}</strong>
            </Link>
          ))}
        </div>
      </section>
      <WeeklyLens />
      <div className="board-grid">
        <Trend />
        <Categories />
        <section className="board merchants">
          <div className="board-head">
            <h2>High-risk merchants</h2>
            <Link to="/merchants">
              Review all <ArrowUpRight size={15} />
            </Link>
          </div>
          <div className="merchant-scroll">
            <table>
              <thead>
                <tr>
                  <th>Merchant</th>
                  <th>Transactions</th>
                  <th>Fraud events</th>
                  <th>Fraud rate</th>
                </tr>
              </thead>
              <tbody>
                {merchant_top.slice(0, 5).map((r) => (
                  <tr key={r.merchant + r.category}>
                    <td>
                      <Link
                        to={
                          "/merchants?" +
                          new URLSearchParams({
                            q: r.merchant.replace(/^fraud_/, ""),
                            category: r.category,
                          })
                        }
                      >
                        <Store size={15} />
                        {r.merchant.replace(/^fraud_/, "")}
                      </Link>
                    </td>
                    <td>{fmtInt(r.n)}</td>
                    <td>{r.k}</td>
                    <td>
                      <b>{fmtPct(r.k / r.n, 2)}</b>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className="board performance">
          <div className="board-head">
            <h2>Model performance</h2>
            <Link to="/model" aria-label="Explore model">
              <ArrowUpRight size={18} />
            </Link>
          </div>
          {Object.entries({
            "ROC-AUC": model.roc_auc,
            "PR-AUC": model.pr_auc,
            "Recall at 1% review": review.recall,
            "Dollar capture at 1%": review.usd_share,
          }).map(([label, v]) => (
            <div key={label}>
              {label}
              <b>{v.toFixed(4)}</b>
              <div>
                <i style={{ width: fmtPct(v, 2) }} />
              </div>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
