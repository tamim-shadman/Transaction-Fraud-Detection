import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import {
  Activity,
  Bell,
  Bookmark,
  Bot, Monitor, Store, MapPinned,
  Boxes,
  ChartNoAxesCombined,
  Check,
  Clock3,
  FileText,
  FlaskConical,
  FolderKanban,
  GitCompareArrows,
  History,
  LayoutDashboard,
  LibraryBig,
  ListChecks,
  Layers3,
  Menu,
  ChevronRight, ChevronDown, Database,
  Moon,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  ScrollText,
  Search,
  Share2,
  ShieldCheck,
  Sigma,
  Sliders,
  Sparkles,
  Sun,
  TableProperties,
  Target,
  Wallet,
  X,
} from "lucide-react";
import { useManifest } from "../context/AppContext";
import { useTheme } from "../context/ThemeContext";
import { SearchModal } from "./SearchModal";
import { SavedViewsModal } from "./SavedViewsModal";
import { ActivityCenterModal } from "./ActivityCenterModal";


interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
  count?: "findings" | "artifacts" | "experiments" | "metrics";
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      { to: "/", label: "Overview", icon: LayoutDashboard, end: true },
      { to: "/signals", label: "Signal desk", icon: Activity },
      { to: "/merchants", label: "Merchant review", icon: Store },
      { to: "/atlas", label: "City atlas", icon: MapPinned },
      { to: "/portfolio", label: "Project portfolio", icon: FolderKanban },
      { to: "/walkthrough", label: "Story walkthrough", icon: Sparkles },
      { to: "/presentation", label: "Presentation", icon: Monitor },
      { to: "/reports", label: "Report composer", icon: FileText },
      { to: "/insights", label: "Insights", icon: Target },
    ],
  },
  {
    label: "Analysis",
    items: [
      { to: "/data-audit", label: "Data audit", icon: ShieldCheck },
      { to: "/distributions", label: "Distributions", icon: ChartNoAxesCombined },
      { to: "/interactions", label: "Interactions", icon: Network },
      { to: "/temporal", label: "Temporal", icon: Clock3 },
      { to: "/advanced", label: "Advanced viz", icon: Boxes },
      { to: "/statistics", label: "Statistics", icon: Sigma },
      { to: "/features", label: "Feature lab", icon: FlaskConical },
    ],
  },
  {
    label: "Modeling",
    items: [
      { to: "/model", label: "Model", icon: Target },
      { to: "/economics", label: "Economics", icon: Wallet },
      { to: "/experiments", label: "Experiments", icon: GitCompareArrows, count: "experiments" },
    ],
  },
  {
    label: "Intelligence",
    items: [
      { to: "/refresh", label: "Data refresh", icon: RefreshCw },
      { to: "/snapshots", label: "Snapshots & diffs", icon: History },
      { to: "/scenarios", label: "What-if lab", icon: Sliders },
      { to: "/copilot", label: "Analytics copilot", icon: Bot },
      { to: "/operations", label: "Operations & health", icon: Activity },
    ],
  },
  {
    label: "Investigate",
    items: [
      { to: "/lineage", label: "Evidence map", icon: Network },
      { to: "/logs", label: "Run logs", icon: ScrollText },
      { to: "/explore", label: "Data explorer", icon: TableProperties },
    ],
  },
  {
    label: "Outputs",
    items: [
      { to: "/findings", label: "Findings ledger", icon: ListChecks, count: "findings" },
      { to: "/artifacts", label: "Artifacts", icon: LibraryBig, count: "artifacts" },
    ],
  },
  {
    label: "Reference",
    items: [
      { to: "/metrics", label: "Metric catalog", icon: Sigma, count: "metrics" },
      { to: "/program", label: "Program profile", icon: Layers3 },
    ],
  },
];

const PAGE_LABELS: Record<string, string> = {
  "/": "Overview",
  "/signals": "Signal desk",
  "/atlas": "City atlas",
  "/merchants": "Merchant review",
  "/portfolio": "Project portfolio",
  "/walkthrough": "Story walkthrough",
  "/presentation": "Presentation mode",
  "/reports": "Report composer",
  "/refresh": "Data refresh center",
  "/snapshots": "Historical snapshots",
  "/scenarios": "What-if scenario lab",
  "/copilot": "Analytics copilot",
  "/insights": "Insights",
  "/program": "Program profile",
  "/operations": "Operations & health",
  "/data-audit": "Data audit",
  "/distributions": "Distributions",
  "/interactions": "Interactions",
  "/temporal": "Temporal structure",
  "/advanced": "Advanced visualisation",
  "/statistics": "Statistical tests",
  "/features": "Feature lab",
  "/model": "Model performance",
  "/economics": "Review economics",
  "/experiments": "Experiment comparison",
  "/lineage": "Evidence map",
  "/logs": "Run logs",
  "/explore": "Data explorer",
  "/metrics": "Metric catalog",
  "/findings": "Findings ledger",
  "/artifacts": "Artifacts & notebook",
};

const GROUP_OF: Record<string, string> = Object.fromEntries(
  NAV_GROUPS.flatMap((group) => group.items.map((item) => [item.to, group.label])),
);

const STORAGE_KEY = "fraud-console.sidebar-collapsed";

export function Layout() {
  const manifest = useManifest();
  const location = useLocation();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [savedViewsOpen, setSavedViewsOpen] = useState(false);
  const [shared, setShared] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const menuRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!mobileOpen) return;
    const menu = menuRef.current;
    document.querySelector<HTMLElement>(".sidebar .brand-link")?.focus();
    return () => menu?.focus({preventScroll:true});
  }, [mobileOpen]);
  const mainRef = useRef<HTMLElement>(null);
  const label = PAGE_LABELS[location.pathname] ?? "Evidence console";
  const group = GROUP_OF[location.pathname] ?? "Console";

  const [folded, setFolded] = useState<Record<string, boolean>>({});
  const copyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
    } catch {
      window.prompt("Copy this view link", window.location.href);
      return;
    }
    setShared(true);
    setTimeout(() => setShared(false), 2000);
  };

  useEffect(() => {
    setMobileOpen(false);
    setFolded(prev => prev[group] ? {...prev, [group]:false} : prev);
  }, [location.pathname, group]);

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(STORAGE_KEY) === "1");
    } catch {
      setCollapsed(false);
    }
  }, []);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
      if (event.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  useEffect(() => {
    document.title = `${label} · Transaction Fraud Detection`;
  }, [label]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [location.pathname]);

  const toggleCollapsed = () => {
    setCollapsed((value) => {
      const next = !value;
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      } catch {
        // storage is optional
      }
      return next;
    });
  };

  const countFor = (kind?: NavItem["count"]) => {
    if (kind === "findings") return manifest.counts.findings;
    if (kind === "artifacts") return manifest.counts.figures + manifest.counts.interactive + manifest.counts.tables;
    if (kind === "experiments") return manifest.experiments.length;
    if (kind === "metrics") return 155;
    return null;
  };

  return (
    <div className={`shell ${collapsed ? "sidebar-collapsed" : ""}`}>
      <a className="skip-link" href="#main-content">Skip to main content</a>
      {mobileOpen ? (
        <button type="button" className="sidebar-scrim" onClick={() => setMobileOpen(false)} aria-label="Close navigation" />
      ) : null}
      <aside className={`sidebar ${mobileOpen ? "open" : ""}`} id="primary-navigation" aria-label="Primary navigation">
        <div className="brand">
          <Link to="/" className="brand-link" onClick={()=>setMobileOpen(false)} aria-label="Transaction Fraud Detection Overview">
            <img src={import.meta.env.BASE_URL + "favicon.svg"} width="33" alt="" />
            <div className="brand-text"><div className="brand-name">FraudLens</div></div>
          </Link>
          <button
            type="button"
            className="icon-btn sidebar-collapse"
            onClick={toggleCollapsed}
            aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
            aria-pressed={collapsed}
          >
            {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
          </button>
        </div>
        <div className="nav-scroll">
          {NAV_GROUPS.map((navGroup) => (
            <div className="nav-group" key={navGroup.label}>
              <button className="nav-label" aria-expanded={!folded[navGroup.label]}
                onClick={() => setFolded(prev => ({ ...prev, [navGroup.label]: !prev[navGroup.label] }))}>
                {navGroup.label}<ChevronDown size={14} />
              </button>
              <div className={folded[navGroup.label] ? "folded" : ""}>
              {navGroup.items.map((item) => {
                const Icon = item.icon;
                const count = countFor(item.count);
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={()=>setMobileOpen(false)}
                    end={item.end}
                    aria-label={item.label} title={collapsed ? item.label : undefined}
                    className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
                  >
                    <Icon />
                    <span className="nav-text">{item.label}</span>
                    {count ? <span className="nav-meta">{count}</span> : null}
                  </NavLink>
                );
              })}
              </div>
            </div>
          ))}
        </div>
        <Link className="dataset-link" onClick={()=>setMobileOpen(false)} to="/program" title="Sparkov dataset">
          <Database size={19}/><span className="nav-text">Sparkov dataset<small>Synthetic data</small></span><ChevronRight className="nav-text" size={15}/>
        </Link>
      </aside>

      <div className="main">
        <header className="topbar">
          <button
            type="button"
            ref={menuRef}
            className="icon-btn mobile-menu"
            onClick={() => setMobileOpen((value) => !value)}
            aria-label="Open navigation"
            aria-expanded={mobileOpen}
            aria-controls="primary-navigation"
          >
            {mobileOpen ? <X /> : <Menu />}
          </button>
          <Link to="/" className="mobile-brand">FraudLens</Link>
          <div className="breadcrumbs">
            <span>{group}</span><ChevronRight size={14} />
            <strong className="crumb-page">{label}</strong>
          </div>
          <div className="topbar-spacer" />
          <button type="button" className="search-trigger" onClick={() => setSearchOpen(true)} aria-label="Search evidence">
            <Search size={16} /><span>Search evidence</span><kbd>Ctrl K</kbd>
          </button>
          {/* Share View Action */}
          <button
            type="button"
            className="icon-btn"
            onClick={copyShareLink}
            aria-label="Copy shareable analytical link"
            title={shared ? "Link copied to clipboard!" : "Copy shareable view link"}
          >
            {shared ? <Check size={14} className="text-success" /> : <Share2 size={14} />}
          </button>

          {/* Activity Center Notifications */}
          <button
            type="button"
            className="icon-btn"
            onClick={() => setActivityOpen(true)}
            aria-label="Activity and change intelligence notifications"
            title="Activity & Notifications"
            style={{ position: "relative" }}
          >
            <Bell size={14} />
            <span
              style={{
                position: "absolute",
                top: 4,
                right: 4,
                width: 6,
                height: 6,
                borderRadius: "50%",
                background: "var(--lime)",
              }}
            />
          </button>

          {/* Saved Workspaces */}
          <button
            type="button"
            className="icon-btn"
            onClick={() => setSavedViewsOpen(true)}
            aria-label="Saved views and workspaces"
            title="Saved views and workspaces"
          >
            <Bookmark size={14} />
          </button>

          <button
            type="button"
            className="icon-btn theme-toggle"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
          >
            {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
          </button>
          <Link to="/copilot" className="assistant-link" aria-label="Analytics copilot"><Sparkles size={16}/><span>Copilot</span></Link>
        </header>
        <main className="content" id="main-content" ref={mainRef} tabIndex={-1}>
          <Outlet />
        </main>
        <footer className="page-foot">
          <span>
            Built from {manifest.counts.figures} figures, {manifest.counts.tables} tables, {manifest.notebook.total_cells} notebook
            cells and a {manifest.counts.findings}-finding ledger.
          </span>
          <span>
            Run {manifest.run.start?.replace("T", " ")} · {manifest.run.platform} · static build · Power BI-style simulation, not a
            native PBIX
          </span>
        </footer>
      </div>

      <SearchModal open={searchOpen} onClose={() => setSearchOpen(false)} manifest={manifest} />
      <SavedViewsModal open={savedViewsOpen} onClose={() => setSavedViewsOpen(false)} />
      <ActivityCenterModal open={activityOpen} onClose={() => setActivityOpen(false)} />
    </div>
  );
}
