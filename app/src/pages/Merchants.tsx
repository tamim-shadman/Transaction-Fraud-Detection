import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowRight, ChevronLeft, ChevronRight, Download, Search, Star, X } from "lucide-react";
import { useAnalysis } from "../context/AppContext";
import { fmtInt, fmtPct } from "../lib/format";
import { downloadCsv } from "../lib/csv";
import { RiskMap, relativeRisk, riskFilter } from "../components/RiskMap";
import type { Row } from "../types";

const storeKey = "fraudlens.reviews.v1";
const statuses = ["New", "Investigating", "Reviewed"];
const sorts = ["Adjusted risk", "Observed rate", "Fraud events", "Transactions", "Relative risk"];
const keyOf = (r: Row) => r.category + ":" + r.merchant;
const nameOf = (r: Row) => r.merchant.replace(/^fraud_/, "");
const category = (s: string) => s.replace(/_net$/, " online").replace(/_pos$/, " in store").replaceAll("_", " ");
type Review = { watched: boolean; status: string; note: string };
const blank: Review = { watched: false, status: "New", note: "" };
type Book = Record<string, Review>;

function loadBook(): Book | null {
  try {
    const book = JSON.parse(localStorage.getItem(storeKey) ?? "{}");
    if (!book || typeof book !== "object" || Array.isArray(book)) return null;
    return Object.values(book as Book).every(v => v && statuses.includes(v.status) &&
      typeof v.note === "string" && typeof v.watched === "boolean") ? book : null;
  } catch { return null; }
}

function ReviewDialog({ rows, book, update, close }: {
  rows: Row[]; book: Book; update: (key: string, review: Review) => boolean; close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const single = rows.length === 1;
  const id = keyOf(rows[0]);
  const [draft, setDraft] = useState(book[id] ?? blank);
  const [failed, setFailed] = useState(false);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className="review-dialog" aria-labelledby="review-title" onCancel={close}>
    <div className="board-head"><h2 id="review-title">{single ? "Merchant review" : "Compare merchants"}</h2>
      <button aria-label="Close" className="icon-btn" onClick={close}><X/></button>
    </div>
    <div className="compare-grid">{rows.map(row =>
      <section key={keyOf(row)}>
        <h3>{nameOf(row)}</h3><small>{category(row.category)}</small>
        {Object.entries({"Transactions":fmtInt(row.n),"Fraud events":fmtInt(row.k),"Observed rate":fmtPct(row.k/row.n,2),
          "Adjusted risk":fmtPct(row.eb_rate,2),"Category rate":fmtPct(row.cat_eb,2),
          "Relative risk":(row.eb_rate/row.cat_eb).toFixed(2)+"×"}).map(([label,value])=>
          <div className="review-stat" key={label}>{label}<b>{value}</b></div>)}
      </section>)}
    </div>
    <p>Relative risk compares the merchant’s adjusted fraud rate with its category rate.</p>
    {single && <form onSubmit={e=>{e.preventDefault(); if(update(id,draft)) close(); else setFailed(true);}}>
      <label>Review status<select value={draft.status} onChange={e=>setDraft({...draft,status:e.target.value})}>
        {statuses.map(s=><option key={s}>{s}</option>)}</select></label>
      <label>Private review notes<textarea maxLength={2000} rows={4} value={draft.note}
        placeholder="Record evidence or follow-up steps" onChange={e=>setDraft({...draft,note:e.target.value})}/></label>
      <label><input type="checkbox" checked={draft.watched} onChange={e=>setDraft({...draft,watched:e.target.checked})}/> Add to watchlist</label>
      <p>Saved in this browser only. Notes stay out of links and CSV exports.</p>
      {failed && <p role="alert">Unable to save. Check browser storage and retry.</p>}
      <button className="btn btn-primary">Save review</button>
    </form>}
  </dialog>;
}

export default function Merchants() {
  const { merchants_eb: rows } = useAnalysis();
  const [params, setParams] = useSearchParams();
  const [book, setBook] = useState(loadBook);
  const [message, setMessage] = useState("");
  const [selected, setSelected] = useState<Row[]>([]);
  const [opened, setOpened] = useState<Row[]>([]);
  const categories = [...new Set<string>(rows.map(r=>r.category))].sort();
  const pick = (key:string, options:string[]) => options.find(s=>s===params.get(key)) ?? "";
  const query = params.get("q") ?? "";
  const cat = pick("category",categories);
  const status = pick("status",statuses);
  const watch = params.get("watch")==="1";
  const min = pick("min",["0.5","1","1.5","2"]);
  const sort = pick("sort",sorts) || sorts[0];
  const change = (field:string,value:string) => {
    const next = new URLSearchParams(params);
    next.delete("page");
    if(value) next.set(field,value); else next.delete(field);
    setParams(next,{replace:field==="q"});
  };
  const read = (r:Row) => book?.[keyOf(r)] ?? blank;
  const update = (id:string,review:Review) => {
    const current = loadBook();
    if(current) {
      const next = {...current,[id]:review};
      try {
        localStorage.setItem(storeKey,JSON.stringify(next));
        setBook(next);
        setMessage("");
        return true;
      } catch { /* keep unsaved draft open */ }
    }
    setMessage("Review storage unavailable. Check browser settings.");
    return false;
  };
  useEffect(()=>{
    const sync = () => setBook(loadBook());
    window.addEventListener("storage",sync);
    return ()=>window.removeEventListener("storage",sync);
  },[]);
  const score = (r:Row) => [r.eb_rate,r.k/r.n,r.k,r.n,relativeRisk(r)][sorts.indexOf(sort)];
  const filtered = rows.filter(riskFilter(params)).filter(r=>
    nameOf(r).toLowerCase().includes(query.trim().toLowerCase()) &&
    (!cat || r.category===cat) && (!watch || read(r).watched) &&
    (!status || read(r).status===status) && r.k*100/r.n>=Number(min)
  ).sort((a,b)=>score(b)-score(a));
  const pages = Math.max(1, Math.ceil(filtered.length/12));
  const page = Math.min(pages,Math.max(1, Math.floor(Number(params.get("page"))) || 1));
  const exportRows = () => downloadCsv("merchant-review",filtered.map(r=>({
    merchant:nameOf(r),category:r.category,transactions:r.n,fraud_events:r.k,observed_rate:r.k/r.n,
    adjusted_risk:r.eb_rate,category_rate:r.cat_eb,relative_risk:relativeRisk(r),status:read(r).status,watched:read(r).watched
  })));
  return <div className="review-page">
    <div className="dashboard-title"><h1>Merchant review</h1><div>
      <button disabled={!filtered.length} onClick={exportRows}><Download size={16}/>Export CSV</button>
    </div></div>
    <RiskMap rows={filtered} inspect={row=>setOpened([row])}/>
    <section className="board">
      <div className="review-tools">
        <label><Search size={16}/><input type="search" placeholder="Find a merchant" aria-label="Find a merchant" value={query} onChange={e=>change("q",e.target.value)}/></label>
        <select aria-label="Category" value={cat} onChange={e=>change("category",e.target.value)}>
          <option value="">All categories</option>{categories.map(c=><option key={c} value={c}>{category(c)}</option>)}
        </select>
        <select aria-label="Minimum observed rate" value={min} onChange={e=>change("min",e.target.value)}>
          <option value="">Any fraud rate</option>{["0.5","1","1.5","2"].map(s=><option key={s} value={s}>At least {s}%</option>)}
        </select>
        <select aria-label="Review status filter" value={status} onChange={e=>change("status",e.target.value)}>
          <option value="">All statuses</option>{statuses.map(s=><option key={s}>{s}</option>)}
        </select>
        <button className="btn" aria-pressed={watch} onClick={()=>change("watch",watch?"":"1")}><Star size={15}/>Watchlist ({rows.filter(r=>read(r).watched).length})</button>
        <button className="clear-filter" onClick={()=>setParams({})}>Reset filters</button>
      </div>
      <div className="review-bar">
        <strong aria-live="polite">{filtered.length} of {rows.length} records</strong>
        <select aria-label="Sort descending" value={sort} onChange={e=>change("sort",e.target.value)}>
          {sorts.map(s=><option key={s} value={s}>↓ {s}</option>)}
        </select>
        {selected.length>0 && <button className="clear-filter" onClick={()=>setSelected([])}>Clear selection</button>}
        <button className="btn btn-primary" disabled={selected.length<2} onClick={()=>setOpened(selected)}>Compare ({selected.length}/3)</button>
      </div>
      {(!book || message) && <p role="alert">{message || "Cannot load saved reviews in this browser."}</p>}
      <div className="review-scroll"><table><thead><tr>
        <th>Pick</th><th>Merchant</th><th>Category</th><th>Transactions</th><th>Events</th><th>Fraud rate</th><th>Adjusted risk</th><th>Status</th>
      </tr></thead><tbody>{filtered.slice((page-1)*12,page*12).map(r=>{
        const checked = selected.includes(r);
        const review = read(r);
        const title = nameOf(r)+" · "+category(r.category);
        return <tr key={keyOf(r)}>
          <td><input type="checkbox" checked={checked} disabled={!checked && selected.length>=3}
            aria-label={"Compare "+title} onChange={()=>setSelected(checked?selected.filter(x=>x!==r):[...selected,r])}/></td>
          <td><button className="star-btn" aria-label={"Watch "+title} aria-pressed={review.watched}
            onClick={()=>update(keyOf(r),{...review,watched:!review.watched})}><Star size={16}/></button>
            <button className="review-name" onClick={()=>setOpened([r])}>{nameOf(r)} <ArrowRight size={13}/></button></td>
          <td data-label="Category">{category(r.category)}</td><td data-label="Transactions">{fmtInt(r.n)}</td>
          <td data-label="Events">{r.k}</td><td data-label="Fraud rate">{fmtPct(r.k/r.n,2)}</td>
          <td data-label="Adjusted risk">{fmtPct(r.eb_rate,2)}</td><td data-label="Status">{review.status}</td>
        </tr>;
      })}</tbody></table></div>
      {!filtered.length && <p className="no-review">{watch?"Star a merchant to add it to your watchlist. ":"No matching records. "}<button className="clear-filter" onClick={()=>setParams({})}>Show all merchants</button></p>}
      <div className="review-bar"><p>Each record covers one merchant and category. Select a name to review it. Compare two or three records.</p>
        <button className="btn" disabled={page===1} aria-label="Previous page" onClick={()=>change("page",String(page-1))}><ChevronLeft/></button>
        {page} / {pages}
        <button className="btn" disabled={page===pages} aria-label="Next page" onClick={()=>change("page",String(page+1))}><ChevronRight/></button>
      </div>
    </section>
    {opened.length>0 && <ReviewDialog rows={opened} close={()=>setOpened([])} book={book??{}} update={update}/>}
  </div>;
}
