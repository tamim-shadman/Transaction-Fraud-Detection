import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Filter,
  Layers3,
  MoveDown,
  MoveUp,
  Printer,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Target,
  Trash2,
} from "lucide-react";
import { useAnalysis, useManifest } from "../context/AppContext";
import { useAsync } from "../lib/useAsync";
import { loadProjects } from "../lib/data";
import { Callout, EmptyState, PageHeader, Panel, SourceNote, StatusBadge } from "../components/ui";
import { downloadJson, downloadText } from "../lib/csv";
import { fmtInt, fmtMoney, fmtPct } from "../lib/format";
import type { Phase2Project } from "../types";

type ReportTemplate = "executive" | "technical" | "experiments" | "data_quality" | "portfolio";

interface ReportSection {
  id: string;
  title: string;
  category: string;
  included: boolean;
  required?: boolean;
}

const DEFAULT_SECTIONS: ReportSection[] = [
  { id: "cover", title: "Document Title & Scope Metadata", category: "Governance", included: true, required: true },
  { id: "exec_summary", title: "Executive Analytical Summary", category: "Narrative", included: true },
  { id: "kpis", title: "Core Program KPIs & Volume Balances", category: "Metrics", included: true },
  { id: "methodology", title: "Research Methodology & Project Scope", category: "Methodology", included: true },
  { id: "contracts", title: "Data Integrity & Forensic Contract Audit", category: "Data Quality", included: true },
  { id: "models", title: "Model Performance, ROC/PR & Feature Ablation", category: "Machine Learning", included: true },
  { id: "economics", title: "Review Economics & Catch@k Capacity Analysis", category: "Operations", included: true },
  { id: "artifacts", title: "Artifact Lineage & Output Inventory", category: "MLOps", included: false },
  { id: "limitations", title: "Risk Factors, Simulator Caveats & Boundaries", category: "Governance", included: true },
  { id: "signoff", title: "Audit Verification Sign-Off & Provenance", category: "Governance", included: true },
];

export default function ReportComposer() {
  const manifest = useManifest();
  const analysis = useAnalysis();
  const model = analysis.ablation.find(r=>r.model==="FULL (all features)")!;
  const one = analysis.capture.find(r=>r.top_pct===1)!;
  const five = analysis.capture.find(r=>r.top_pct===5)!;
  const result = `The full model reached test PR-AUC ${model.pr_auc.toFixed(4)} and ROC-AUC ${model.roc_auc.toFixed(4)} on the synthetic holdout.`;
  const review = `At 1% capacity, ${fmtInt(one.k)} test reviews cover ${fmtInt(one.fraud_caught)} fraud events and ${fmtPct(one.usd_share,2)} of test fraud dollars (${fmtMoney(one.usd_captured)}).`;
  const projectsData = useAsync(loadProjects, []);

  const [template, setTemplate] = useState<ReportTemplate>("executive");
  const [selectedProjectId, setSelectedProjectId] = useState<string>("all");
  const [reportTitle, setReportTitle] = useState("Fraud Research Program Executive Report");
  const [reportStatus, setReportStatus] = useState<"Draft" | "Finalized">("Finalized");
  const [sections, setSections] = useState<ReportSection[]>(DEFAULT_SECTIONS);
  const [copied, setCopied] = useState(false);

  const projects = projectsData.data?.projects ?? [];
  const selectedProject = useMemo(() => {
    return projects.find((p) => p.id === selectedProjectId) ?? null;
  }, [projects, selectedProjectId]);

  // Apply template defaults
  const handleTemplateChange = (tpl: ReportTemplate) => {
    setTemplate(tpl);
    if (tpl === "executive") {
      setReportTitle("Fraud Research Program Executive Report");
      setSections(DEFAULT_SECTIONS.map((s) => ({
        ...s,
        included: ["cover", "exec_summary", "kpis", "economics", "limitations", "signoff"].includes(s.id),
      })));
    } else if (tpl === "technical") {
      setReportTitle("Technical Deep-Dive & Engineering Dossier");
      setSections(DEFAULT_SECTIONS.map((s) => ({
        ...s,
        included: ["cover", "methodology", "contracts", "models", "artifacts", "limitations", "signoff"].includes(s.id),
      })));
    } else if (tpl === "experiments") {
      setReportTitle("Model Benchmarking & Feature Ablation Report");
      setSections(DEFAULT_SECTIONS.map((s) => ({
        ...s,
        included: ["cover", "methodology", "models", "economics", "limitations"].includes(s.id),
      })));
    } else if (tpl === "data_quality") {
      setReportTitle("Data Quality, Contract Verification & Forensic Audit");
      setSections(DEFAULT_SECTIONS.map((s) => ({
        ...s,
        included: ["cover", "kpis", "contracts", "artifacts", "limitations", "signoff"].includes(s.id),
      })));
    } else if (tpl === "portfolio") {
      setReportTitle("Seven-Project Research Portfolio Synthesis");
      setSections(DEFAULT_SECTIONS.map((s) => ({ ...s, included: true })));
    }
  };

  const toggleSection = (id: string) => {
    setSections((prev) =>
      prev.map((s) => (s.id === id && !s.required ? { ...s, included: !s.included } : s)),
    );
  };

  const moveSection = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= sections.length) return;
    const next = [...sections];
    const temp = next[index];
    next[index] = next[target];
    next[target] = temp;
    setSections(next);
  };

  // Compile Markdown Document
  const generateMarkdown = () => {
    const lines: string[] = [];
    lines.push(`# ${reportTitle}`);
    lines.push(`**Status:** ${reportStatus} | **Generated:** ${new Date().toISOString().split("T")[0]} | **Platform:** Sparkov Evidence Console`);
    lines.push(`**Scope:** ${selectedProject ? `${selectedProject.id} · ${selectedProject.title}` : "Comprehensive Program (7 Projects, 9 Phases)"}`);
    lines.push("");
    lines.push("---");
    lines.push("");

    const activeIds = sections.filter((s) => s.included).map((s) => s.id);

    if (activeIds.includes("exec_summary")) {
      lines.push("## 1. Executive Summary");
      lines.push(result, "", review);
      lines.push("");
    }

    if (activeIds.includes("kpis")) {
      lines.push("## 2. Core Program KPIs");
      lines.push("| Metric Name | Value | Scope / Population | Evidence File |");
      lines.push("|---|---|---|---|");
      lines.push(`| Ingested Transactions | ${fmtInt(manifest.counts.transactions)} | Full Dataset (Train + Test) | phase0_contracts.csv |`);
      lines.push(`| Total Fraud Events | 9,651 (0.521%) | Full Dataset | phase0_missing_summary.csv |`);
      lines.push(`| Full model PR-AUC | ${model.pr_auc.toFixed(4)} | Test split | phase8_ablation_decomposed.csv |`);
      lines.push(`| Dollar capture at 1% | ${fmtPct(one.usd_share,2)} | Test split | phase8_capture_at_k.csv |`);
      lines.push(`| Graded Findings | ${manifest.counts.findings} Findings | Research Program Ledger | phase2_findings.json |`);
      lines.push("");
    }

    if (activeIds.includes("methodology")) {
      lines.push("## 3. Research Methodology & Architecture");
      lines.push("The research program spans 9 consecutive phases (`P0` through `P8`) grouped into 7 strategic project initiatives:");
      projects.forEach((p) => {
        lines.push(`- **${p.id} (${p.shortTitle})**: ${p.purpose} [Cells: ${p.cellRange}, Risk: ${p.riskLevel}]`);
      });
      lines.push("");
    }

    if (activeIds.includes("contracts")) {
      lines.push("## 4. Data Integrity & Forensic Verification");
      lines.push("- **Missingness**: 0 nulls across all 23 columns (100% complete).");
      lines.push("- **Card Velocity**: 97.7% of simulated cards experience at least one fraud event.");
      lines.push("- **Synthetic Jitter**: Merchant GPS coordinates fluctuate per transaction for the same merchant ID.");
      lines.push("- **Speed Violations**: 2.05% of transactions imply physical travel speed exceeding 1,000 km/h.");
      lines.push("");
    }

    if (activeIds.includes("models")) {
      lines.push("## 5. Model Performance & Feature Ablation");
      lines.push("| Configuration | Test PR-AUC | ROC-AUC | Features |","|---|---|---|---|");
      for(const r of analysis.ablation) lines.push(`| ${r.model} | ${r.pr_auc.toFixed(4)} | ${r.roc_auc.toFixed(4)} | ${r.n_features} |`);
      lines.push("");
      lines.push("");
    }

    if (activeIds.includes("economics")) {
      lines.push("## 6. Decision Economics & Operational Sizing");
      lines.push(review, "", `At 5% capacity, ${fmtInt(five.k)} reviews cover ${fmtPct(five.usd_share,2)} of test fraud dollars.`);
      lines.push("");
    }

    if (activeIds.includes("limitations")) {
      lines.push("## 7. Known Limitations & Caveats");
      lines.push("1. **OOD Transfer Loss**: Fold means drop from 0.9510 within training to 0.4726 across the boundary. The final model scores 0.5575.");
      lines.push("2. **Synthetic Data Quirk**: Raw credit card numbers and locations reflect Sparkov simulator artifacts and must not be used as live production priors.");
      lines.push("3. **Single-Seed Runs**: Baseline evaluation numbers reflect single-seed executions; no multi-seed confidence intervals are claimed.");
      lines.push("");
    }

    if (activeIds.includes("signoff")) {
      lines.push("## 8. Audit Verification & Sign-Off");
      lines.push(`Document status — ${reportStatus}. Independent approval is required before distribution.`);
      lines.push("");
    }

    return lines.join("\n");
  };

  const handleExportMarkdown = () => {
    const md = generateMarkdown();
    const filename = `${reportTitle.toLowerCase().replace(/[^a-z0-9]+/g, "_")}.md`;
    downloadText(filename, md);
  };

  const handleExportJson = () => {
    const payload = {
      title: reportTitle,
      status: reportStatus,
      template,
      project: selectedProject ? selectedProject.id : "all",
      generatedAt: new Date().toISOString(),
      sections: sections.filter((s) => s.included),
      kpis: {
        transactions: manifest.counts.transactions,
        frauds: manifest.counts.fraud,
        fraudRate: manifest.counts.fraudRate,
        prAuc: model.pr_auc,
        rocAuc: model.roc_auc,
        captureAt1Pct: one.usd_share,
      },
    };
    const filename = `${reportTitle.toLowerCase().replace(/[^a-z0-9]+/g, "_")}.json`;
    downloadJson(filename, payload);
  };

  const handlePrint = () => {
    window.print();
  };

  const handleCopyMarkdown = () => {
    const md = generateMarkdown();
    navigator.clipboard.writeText(md).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className="report-composer-page">
      {/* Top Header */}
      <PageHeader
        eyebrow={
          <>
            <FileText size={13} /> Executive Report Composer & Publisher
          </>
        }
        title={<>Assemble and export <em>decision-ready analytical reports.</em></>}
        description="Select templates, customize report sections, preview the rendered output, and export to PDF/Print, Markdown, or JSON. Model and review metrics use the test split."
        actions={
          <div className="row wrap" style={{ gap: 8 }}>
            <button type="button" className="btn btn-sm" onClick={handleCopyMarkdown}>
              <Copy size={13} /> {copied ? "Copied Markdown!" : "Copy Markdown"}
            </button>
            <button type="button" className="btn btn-sm" onClick={handleExportMarkdown}>
              <Download size={13} /> Export .MD
            </button>
            <button type="button" className="btn btn-sm" onClick={handleExportJson}>
              <FileSpreadsheet size={13} /> Export .JSON
            </button>
            <button type="button" className="btn btn-sm btn-primary" onClick={handlePrint}>
              <Printer size={13} /> Print / Save PDF
            </button>
          </div>
        }
      />

      {/* Composer Grid: Left Sidebar Controls / Right Live Preview */}
      <div className="composer-grid mt-16">
        {/* LEFT COLUMN: Controls & Section Arrangement */}
        <aside className="composer-sidebar" aria-label="Report Controls">
          {/* 1. Template Selector */}
          <Panel title="1. Choose Template" subtitle="Pre-configured section sets">
            <div className="template-pills-grid">
              {(
                [
                  { id: "executive", label: "Executive Summary", desc: "High-level overview & KPIs" },
                  { id: "technical", label: "Technical Dossier", desc: "Methodology & engineering" },
                  { id: "experiments", label: "Model Benchmark", desc: "Ablation & evaluation" },
                  { id: "data_quality", label: "Data Quality Audit", desc: "Forensics & contracts" },
                  { id: "portfolio", label: "Portfolio Matrix", desc: "All 7 research projects" },
                ] as const
              ).map((tpl) => (
                <button
                  type="button"
                  key={tpl.id}
                  className={`template-pill-btn ${template === tpl.id ? "active" : ""}`}
                  onClick={() => handleTemplateChange(tpl.id)}
                >
                  <b className="text-xs">{tpl.label}</b>
                  <small className="muted">{tpl.desc}</small>
                </button>
              ))}
            </div>
          </Panel>

          {/* 2. Document Attributes */}
          <Panel title="2. Report Attributes" className="mt-16">
            <div className="form-group">
              <label htmlFor="report-title-input" className="text-xs font-semibold muted">Report Title</label>
              <input
                id="report-title-input"
                className="input text-sm mt-4"
                value={reportTitle}
                onChange={(e) => setReportTitle(e.target.value)}
                placeholder="Enter document title..."
              />
            </div>

            <div className="form-group mt-12">
              <label htmlFor="project-scope-select" className="text-xs font-semibold muted">Project Scope</label>
              <select
                id="project-scope-select"
                className="select text-sm mt-4"
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
              >
                <option value="all">Comprehensive (All 7 Projects)</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id} · {p.shortTitle}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group mt-12">
              <label className="text-xs font-semibold muted">Publication Status</label>
              <div className="row wrap mt-4" style={{ gap: 8 }}>
                {(["Finalized", "Draft"] as const).map((st) => (
                  <button
                    type="button"
                    key={st}
                    className={`btn btn-sm ${reportStatus === st ? "btn-primary" : ""}`}
                    onClick={() => setReportStatus(st)}
                  >
                    {st === "Finalized" ? <CheckCircle2 size={12} /> : null} {st}
                  </button>
                ))}
              </div>
            </div>
          </Panel>

          {/* 3. Section Manager (Reorder / Toggle) */}
          <Panel title="3. Report Sections" subtitle="Toggle and reorder contents" className="mt-16">
            <div className="section-builder-list">
              {sections.map((sec, idx) => (
                <div key={sec.id} className={`section-builder-row ${sec.included ? "active" : "disabled"}`}>
                  <label className="section-checkbox-label">
                    <input
                      type="checkbox"
                      checked={sec.included}
                      disabled={sec.required}
                      onChange={() => toggleSection(sec.id)}
                    />
                    <span className="section-title-text">{sec.title}</span>
                  </label>

                  <div className="section-reorder-actions">
                    <button
                      type="button"
                      className="icon-btn tiny"
                      disabled={idx === 0}
                      onClick={() => moveSection(idx, -1)}
                      title="Move Up"
                    >
                      <ArrowUp size={11} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn tiny"
                      disabled={idx === sections.length - 1}
                      onClick={() => moveSection(idx, 1)}
                      title="Move Down"
                    >
                      <ArrowDown size={11} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        </aside>

        {/* RIGHT COLUMN: Live Print-Ready Document Preview */}
        <main className="composer-preview" aria-label="Report Document Preview">
          <div className="report-paper">
            {/* Print Header Branding */}
            <div className="report-print-header">
              <div className="row wrap justify-between items-center">
                <div className="brand-mark-mini">TF / FRAUD RESEARCH CONSOLE</div>
                <div className="text-xs muted">DOCUMENT ID: REP-{new Date().getFullYear()}-042</div>
              </div>
            </div>

            {/* Section: Cover & Metadata */}
            <div className="report-section cover-section">
              <div className="row wrap justify-between items-center">
                <span className={`badge ${reportStatus === "Finalized" ? "badge-success" : "badge-warn"}`}>
                  {reportStatus.toUpperCase()}
                </span>
                <span className="text-xs muted">Verified Research Output</span>
              </div>
              <h1 className="report-doc-title mt-12">{reportTitle}</h1>
              <div className="report-meta-row mt-8">
                <span><b>Program:</b> Sparkov Card Fraud Analytics</span>
                <span><b>Scope:</b> {selectedProject ? `${selectedProject.id} (${selectedProject.title})` : "7 Projects · 9 Phases"}</span>
                <span><b>Date:</b> {new Date().toISOString().split("T")[0]}</span>
              </div>
            </div>

            {/* Section: Executive Summary */}
            {sections.find((s) => s.id === "exec_summary")?.included && (
              <div className="report-section">
                <h2 className="report-section-title">1. Executive Analytical Summary</h2>
                <p className="report-text">
                  This investigation analyzed <strong>1,852,394 card transactions</strong> from the Sparkov fraud simulation research run.
                  {" "}{result}
                </p>
                <p className="report-text mt-8">{review}
                </p>
              </div>
            )}

            {/* Section: Core KPIs */}
            {sections.find((s) => s.id === "kpis")?.included && (
              <div className="report-section">
                <h2 className="report-section-title">2. Core Program KPIs & Balances</h2>
                <div className="report-kpi-grid">
                  <div className="report-kpi-box">
                    <span className="kpi-label">Ingested Volume</span>
                    <b className="kpi-val">{fmtInt(manifest.counts.transactions)}</b>
                    <small>100% contract verified</small>
                  </div>
                  <div className="report-kpi-box">
                    <span className="kpi-label">Fraud Prevalence</span>
                    <b className="kpi-val">0.521%</b>
                    <small>9,651 fraud events</small>
                  </div>
                  <div className="report-kpi-box">
                    <span className="kpi-label">Test PR-AUC</span>
                    <b className="kpi-val">{model.pr_auc.toFixed(4)}</b>
                    <small>Full model</small>
                  </div>
                  <div className="report-kpi-box">
                    <span className="kpi-label">Capture @ 1%</span>
                    <b className="kpi-val">{fmtPct(one.usd_share,2)}</b>
                    <small>Fraud USD intercepted</small>
                  </div>
                </div>
              </div>
            )}

            {/* Section: Research Methodology */}
            {sections.find((s) => s.id === "methodology")?.included && (
              <div className="report-section">
                <h2 className="report-section-title">3. Research Methodology & Architecture</h2>
                <p className="report-text">
                  The research program spans 9 consecutive phases (P0 to P8) structured across 7 strategic project initiatives:
                </p>
                <div className="report-table-wrap mt-8">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th scope="col">ID</th>
                        <th scope="col">Initiative Title</th>
                        <th scope="col">Track</th>
                        <th scope="col">Lead Role</th>
                        <th scope="col">Cell Range</th>
                        <th scope="col">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {projects.map((p) => (
                        <tr key={p.id}>
                          <td><b>{p.id}</b></td>
                          <td>{p.title}</td>
                          <td>{p.track}</td>
                          <td>{p.leadRole}</td>
                          <td>{p.cellRange}</td>
                          <td><StatusBadge status={p.status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Section: Forensic Contracts */}
            {sections.find((s) => s.id === "contracts")?.included && (
              <div className="report-section">
                <h2 className="report-section-title">4. Data Integrity & Forensic Verification</h2>
                <ul className="bullet-list">
                  <li><strong>Zero Missingness:</strong> 0 null values across all 23 columns (100% complete dataset).</li>
                  <li><strong>Card Velocity Concentration:</strong> 97.7% of simulated card accounts experience at least one fraud event.</li>
                  <li><strong>Synthetic Coordinate Jitter:</strong> Forensic GPS analysis confirmed coordinates fluctuate per transaction for the same merchant.</li>
                  <li><strong>Speed Violations:</strong> 2.05% of transactions imply physical travel velocity exceeding 1,000 km/h.</li>
                </ul>
              </div>
            )}

            {/* Section: Model Performance */}
            {sections.find((s) => s.id === "models")?.included && (
              <div className="report-section">
                <h2 className="report-section-title">5. Model Performance & Ablation Benchmarks</h2>
                <p className="report-text">
                  Each row shows test performance after removing the named features. Deltas are relative to the full model.
                </p>
                <div className="report-table-wrap mt-8">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th scope="col">Model Configuration</th>
                        <th scope="col">PR-AUC</th>
                        <th scope="col">ROC-AUC</th>
                        <th scope="col">Features</th>
                        <th scope="col">Ablation Delta</th>
                      </tr>
                    </thead>
                    <tbody>{analysis.ablation.map(r=>
                      <tr key={r.model}><td>{r.model}</td><td>{r.pr_auc.toFixed(4)}</td><td>{r.roc_auc.toFixed(4)}</td>
                        <td>{r.n_features}</td><td>{(r.pr_auc-model.pr_auc).toFixed(4)}</td></tr>
                    )}</tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Section: Review Economics */}
            {sections.find((s) => s.id === "economics")?.included && (
              <div className="report-section">
                <h2 className="report-section-title">6. Review Economics & Operational Capacity</h2>
                <p className="report-text">
                  Operational decision sizing balancing human review costs against prevented fraud losses:
                </p>
                <div className="report-kpi-grid mt-8">
                  <div className="report-kpi-box">
                    <span className="kpi-label">Dollar capture @ 1% Capacity</span>
                    <b className="kpi-val">{fmtPct(one.usd_share,2)}</b>
                    <small>{fmtInt(one.k)} test reviews</small>
                  </div>
                  <div className="report-kpi-box">
                    <span className="kpi-label">Dollar capture @ 5% Capacity</span>
                    <b className="kpi-val">{fmtPct(five.usd_share,2)}</b>
                    <small>{fmtInt(five.k)} test reviews</small>
                  </div>
                  <div className="report-kpi-box">
                    <span className="kpi-label">Event recall at 1%</span>
                    <b className="kpi-val">{fmtPct(one.recall,2)}</b>
                    <small>Test split</small>
                  </div>
                </div>
              </div>
            )}

            {/* Section: Limitations */}
            {sections.find((s) => s.id === "limitations")?.included && (
              <div className="report-section">
                <h2 className="report-section-title">7. Known Limitations & Analytical Boundaries</h2>
                <ul className="bullet-list">
                  <li><strong>Walk-forward transfer gap</strong> Mean PR-AUC drops from 0.9510 within training to 0.4726 on the holdout. The final model scores 0.5575.</li>
                  <li><strong>Simulator Artifacts:</strong> Card frequency and geographic jitter are artifacts of the Sparkov simulator; do not deploy location priors without live validation.</li>
                  <li><strong>Single-Seed Baselines:</strong> Baseline numbers reflect single-seed executions; no multi-seed p-values are claimed.</li>
                </ul>
              </div>
            )}

            {/* Section: Sign-Off */}
            {sections.find((s) => s.id === "signoff")?.included && (
              <div className="report-section signoff-section">
                <h2 className="report-section-title">8. Audit Verification & Sign-Off</h2>
                <div className="report-signoff-box mt-8">
                  <div className="row wrap justify-between">
                    <div>
                      <div>Review the evidence before approving this report.</div>
                    </div>
                    <div className="text-right">
                      <div><b>Document status</b> {reportStatus}</div>
                      <div className="text-xs muted mt-4">Date: {new Date().toISOString().split("T")[0]}</div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Print Footer */}
            <div className="report-print-footer">
              <span>Transaction Fraud Detection Platform · Confidential & Proprietary Research</span>
              <span>Sparkov dataset</span>
            </div>
          </div>
        </main>
      </div>

      <SourceNote className="mt-16">
        Validate the selected sections and historical project descriptions before sharing.
      </SourceNote>
    </div>
  );
}
