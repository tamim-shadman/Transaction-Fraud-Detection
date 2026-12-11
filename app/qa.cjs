// Run after npm run build. Requires Playwright and Chromium (or CHROME_PATH).
const {chromium} = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const data = require("./public/data/analysis.json");
const {preview} = require("vite");
const output = process.env.QA_DIR || "dist/qa";
const failures = [];
let checks = 0;
fs.mkdirSync(output,{recursive:true});

async function matrix(browser,base,paths,width,theme) {
  const p = await browser.newPage({viewport:{width,height:880},reducedMotion:"reduce"});
  p.setDefaultTimeout(7000);
  await p.addInitScript(t=>localStorage.setItem("fraud-console.theme",t),theme);
  let current;
  const issue = msg => failures.push([width,theme,current,msg]);
  p.on("pageerror",e=>issue(e.message));
  p.on("console",msg=>{if(msg.type()==="error")issue(msg.text().slice(0,150))});
  p.on("response",r=>{if(r.status()>=400)issue(r.status()+" "+r.url())});
  for(const path of paths){
    current=path;
    try {
      await p.goto(base+path);
      await p.waitForFunction(()=>document.body.innerText.length>100 && !document.querySelector(".splash,.skeleton-page") &&
        (document.querySelector(".content")?.innerText.length>70 || location.pathname==="/presentation"));
      await p.waitForTimeout(160);
      const errors = await p.evaluate(()=>{
        const issues=[];
        if(document.querySelector(".error-screen")) issues.push("Error screen");
        if(document.documentElement.scrollWidth>innerWidth+1) issues.push("Overflow "+document.documentElement.scrollWidth);
        if([...document.querySelectorAll(".chart")].some(e=>e.clientWidth && !e.querySelector("canvas")?.width)) issues.push("Empty chart");
        if([...document.images].some(e=>e.complete && !e.naturalWidth)) issues.push("Broken image");
        const unlabeled=[...document.querySelectorAll("button,a[href]")].filter(el=>el.offsetWidth && !el.textContent.trim() && !el.title && !el.ariaLabel && !el.querySelector("img[alt]"));
        if(unlabeled.length) issues.push("Unlabeled "+unlabeled[0].outerHTML.slice(0,110));
        return issues;
      });
      errors.forEach(issue);
      if(["/","/signals","/merchants","/model"].includes(path) && [390,1440].includes(width))
        await p.screenshot({path:output+"/"+(path.slice(1)||"home")+width+theme+".png"});
      checks++;
    } catch(e){issue(e.message.slice(0,120))}
  }
  await p.close();
}

async function workflows(browser,base) {
  const p=await browser.newPage({reducedMotion:"reduce"});
  p.setDefaultTimeout(4000);
  p.on("pageerror",e=>failures.push(["flow",e.message]));
  const el=s=>p.locator(s).first();
  const click=s=>el(s).click();
  const csv=async s=>{
    const download=p.waitForEvent("download");
    await click(s);
    return fs.readFileSync(await (await download).path(),"utf8").split("\r\n");
  };
  const test=async(name,fn)=>{
    try{await fn();console.log("PASS",name)}
    catch(e){failures.push([name,e.message.slice(0,220)])}
  };
  await test("weighted alerts and week drilldown",async()=>{
    await p.goto(base+"/signals?baseline=6&lift=175");
    const weeks=data.weekly.slice(1,-1);
    const flags=weeks.filter((w,i)=>{
      const prev=weeks.slice(i-6,i);
      return i>=6 && w.sum/w.size >= 1.75*prev.reduce((s,r)=>s+r.sum,0)/prev.reduce((s,r)=>s+r.size,0);
    });
    await el(".heat-grid button").waitFor();
    assert.equal(await p.locator(".heat-grid button").count(),103);
    assert.equal(await p.locator(".heat-grid .hot").count(),flags.length);
    assert.equal((await csv(".desk-tools button")).length,flags.length+1);
    await click(".heat-grid button");
    await p.reload();
    assert.match(await el(".desk-values").innerText(),/2019-01-13/);
    await click(".signal-panel a");
    assert.match(await el(".lens-info").innerText(),/2019-01-13/);
  });
  await test("period weights, swap and invalid controls",async()=>{
    await p.goto(base+"/signals?mode=periods&length=4&a=0&b=1");
    const rates=data.weekly.slice(1,5);
    const rate=rates.reduce((s,r)=>s+r.sum,0)/rates.reduce((s,r)=>s+r.size,0);
    assert.equal(await el(".period-grid h2").innerText(),(100*rate).toFixed(3)+"%");
    await click(".desk-tools button");
    assert.equal(await el(".period-grid select").inputValue(),"1");
    await p.goto(base+"/signals?mode=periods&length=-4&a=9999&b=no");
    assert.equal(await el(".desk-tools input").inputValue(),"13");
  });
  await test("budget goal, strategy, mix, queue CSV",async()=>{
    await p.goto(base+"/signals?mode=budget&limit=15&goal=60");
    const sorted=data.merchants_eb.map(r=>r.k).sort((a,b)=>b-a);
    let k=0;
    const n=sorted.findIndex(v=>(k+=v)>=9651*.6)+1;
    assert.equal((await csv(".desk-tools button")).length,16);
    await click(".signal-panel .desk-top button");
    assert.equal(await el(".desk-tools input").inputValue(),String(n));
    await click(".signal-row:nth-of-type(2)");
    await p.reload();
    assert.match(p.url(),/strategy=relative/);
    assert.equal((await csv(".desk-tools button")).length,n+1);
    await click(".mix-link");
    await el(".review-name").waitFor();
  });
  await test("city atlas map, comparison, CSV, empty filters and recovery",async()=>{
    const downloadCities=async()=>(await csv(".at-export")).join("\n");
    await p.goto(base+"/atlas");
    await p.waitForSelector(".at-dot");
    assert.equal(await p.locator(".at-dot").count(),836);
    assert.deepEqual(await p.locator(".at-stats b").allInnerTexts(),["836","1,851,685","8,942","0.48%"]);
    await p.selectOption('[aria-label="Region"]',"hi");
    assert.equal(await p.locator(".at-dot").count(),2);
    await p.selectOption('[aria-label="Selected city"]',"Paauilo");
    await p.locator(".at-near").nth(1).click();
    const peer=await p.inputValue('[aria-label="Compare city"]');
    await p.reload();
    assert.equal(await p.inputValue('[aria-label="Selected city"]'),"Paauilo");
    assert.equal(await p.inputValue('[aria-label="Compare city"]'),peer);
    await p.selectOption('[aria-label="Rank cities by"]',"n");
    const cityCsv=await downloadCities();
    assert.equal(cityCsv.trim().split(/\r?\n/).length,3);
    assert.match(cityCsv,/1,n,Paauilo/);
    await p.selectOption('[aria-label="City volume"]',"5000");
    await p.waitForSelector(".at-empty");
    assert.ok(await p.isDisabled(".at-export"));
    await p.locator(".at-empty a").click();
    await p.fill('[aria-label="Find city"]',"clearwater");
    await p.waitForFunction(()=>document.querySelectorAll(".at-dot").length===1);
    assert.equal(await p.inputValue('[aria-label="Selected city"]'),"Clearwater");
    await p.goto(base+"/atlas?region=bad&floor=bad&measure=bad&city=missing");
    await p.waitForSelector(".at-dot");
    assert.equal(await p.locator(".at-dot").count(),836);
    // Reconcile all 64 combinations independently of the page renderer.
    const sourceCities=require("./public/data/analysis.json").cities;
    for(const region of ["","main","ak","hi"]){
      await p.selectOption('[aria-label="Region"]',region);
      for(const floor of ["","1000","2500","5000"]){
        await p.selectOption('[aria-label="City volume"]',floor);
        const matches=sourceCities.filter(c=>c.n>=Number(floor)&&(!region||region===(c.lat>55?"ak":c.lat<23?"hi":"main")));
        const sum=k=>matches.reduce((a,c)=>a+c[k],0);
        for(const metric of ["eb_rate","raw","k","n"]){
          await p.selectOption('[aria-label="Rank cities by"]',metric);
          assert.equal(await p.locator(".at-dot").count(),matches.length);
          if(!matches.length)continue;
          const score=c=>metric==="raw"?c.k/c.n:c[metric];
          const city=await p.inputValue('[aria-label="Selected city"]');
          assert.equal(score(matches.find(r=>r.city===city)),Math.max(...matches.map(score)));
          const stats=await p.locator(".at-stats b").allInnerTexts();
          assert.equal(Number(stats[1].replaceAll(",","")),sum("n"));
          assert.equal(Number(stats[2].replaceAll(",","")),sum("k"));
        }
      }
    }
  });
  await test("source reconciliation",async()=>{
    const unique=new Set(data.merchants_eb.map(r=>r.category+r.merchant));
    assert.equal(unique.size,700);
    for(const [rows,size,count] of [[data.merchants_eb,"n","k"],[data.weekly,"size","sum"],[data.category_table,"n","k"]]){
      assert.equal(rows.reduce((s,r)=>s+r[size],0),1852394);
      assert.equal(rows.reduce((s,r)=>s+r[count],0),9651);
    }
  });
  await test("dashboard link, reload and export",async()=>{
    await p.goto(base);
    await click(".trend-key button");
    await p.selectOption(".trend select","4");
    await p.selectOption(".breakdown select","usd");
    await p.reload();
    assert.equal(await el(".trend select").inputValue(),"4");
    assert.match(await el(".trend-key button").innerText(),/rate/);
    assert.equal(await el(".ring strong").innerText(),"$5.12M");
    assert.match((await csv(".dashboard-title button"))[1],/^1852394,9651,0.00521/);
  });
  await test("weekly explorer and category comparison",async()=>{
    await p.goto(base);
    assert.equal(await el(".lens-info strong").innerText(),"1.464%");
    await el(".lens-bars input").press("End");
    assert.match(await el(".lens-info").innerText(),/Partial week/);
    await click(".lens-actions button:nth-child(2)");
    await click(".lens-peak");
    await p.reload();
    assert.equal(await el(".lens-info strong").innerText(),"175");
    assert.equal((await csv(".lens-csv")).length,106);
    await click(".slice");
    await el(".rank-row").waitFor();
    assert.equal(await p.locator(".rank-row").count(),14);
    await p.selectOption('[aria-label="Compare with"]',"travel");
    assert.match((await csv(".category-view .dashboard-title button"))[2],/travel/);
    await p.locator(".pair-card a").last().click();
    assert.match(await el(".review-bar strong").innerText(),/50 of 700/);
  });
  await test("risk ranking, combined thresholds, inspector, CSV and invalid links",async()=>{
    const exportButton=".dashboard-title button";
    const download=async selector=>(await csv(selector)).join("\n");
    await p.goto(base);
    await p.selectOption('[aria-label="Merchant priority"]',"relative");
    assert.equal(await p.locator(".risk-value").first().innerText(),"3.58×");
    await click(".priority-tools a");
    await p.waitForSelector(".risk-dot");
    assert.equal(await p.locator(".risk-dot").count(),31);
    const dataRows=(await download(exportButton)).trim().split(/\r?\n/);
    assert.equal(dataRows.length,32);
    assert.match(dataRows[0],/relative_risk/);
    await click('[aria-label="Next risk rank"]');
    const chosen=await p.inputValue('[aria-label="Inspect merchant"]');
    await click(".risk-plane .risk-head button:nth-child(2)");
    await p.reload();
    await p.waitForSelector(".risk-dot");
    assert.equal(await p.inputValue('[aria-label="Inspect merchant"]'),chosen);
    assert.match(p.url(),/axis=events/);
    await click(".risk-review");
    assert.ok((await p.locator("dialog[open] h3").first().innerText()).includes(chosen.split(":fraud_")[1]));
    await p.keyboard.press("Escape");
    await click(".risk-toggle");
    await p.waitForSelector(".risk-dot",{state:"detached"});
    await click(".risk-toggle");
    await p.selectOption('[aria-label="Relative risk"]',"2");
    await p.selectOption('[aria-label="Minimum fraud events"]',"30");
    await p.waitForSelector(".risk-empty");
    assert.ok(await p.isDisabled(exportButton));
    await p.goto(base+"/merchants?lift=bad&volume=bad&events=bad");
    await p.waitForSelector(".risk-dot");
    assert.equal(await p.locator(".risk-dot").count(),700);
    assert.match(await p.locator(".risk-summary").innerText(),/1,852,394/);
    assert.match(await p.locator(".risk-summary").innerText(),/0.521%/);
  });
  await test("merchant filters, pagination, sorting and CSV",async()=>{
    await p.goto(base+"/merchants");
    await click('[aria-label="Next page"]');
    await p.selectOption('[aria-label="Minimum observed rate"]',"1");
    await p.selectOption('[aria-label="Category"]',"shopping_net");
    await p.selectOption('[aria-label="Sort descending"]',"Fraud events");
    await p.reload();
    const rows=data.merchants_eb.filter(r=>r.category==="shopping_net" && r.k/r.n>=.01);
    const lines=await csv(".dashboard-title button");
    assert.equal(lines.length,rows.length+1);
    assert.equal(Number(await el("tbody td:nth-child(5)").innerText()),Math.max(...rows.map(r=>r.k)));
    await el("input[type=search]").fill("no-such-merchant");
    assert.ok(await el(".dashboard-title button").isDisabled());
    await click(".clear-filter");
    assert.equal(await el(".review-bar strong").innerText(),"700 of 700 records");
  });
  await test("compare limit and keyboard close",async()=>{
    await p.goto(base+"/merchants");
    for(let i=0;i<3;i++)await p.locator("tbody input").nth(i).check();
    assert.ok(await p.locator("tbody input").nth(3).isDisabled());
    await click(".review-bar .btn-primary");
    await el("dialog[open]").waitFor();
    assert.equal(await p.locator("dialog section").count(),3);
    await p.keyboard.press("Escape");
    await el("dialog").waitFor({state:"detached"});
  });
  await test("watchlist, status, local notes and privacy",async()=>{
    await p.goto(base+"/merchants");
    await click(".star-btn");
    await click(".review-name");
    await p.selectOption("dialog select","Reviewed");
    await p.fill("dialog textarea","private-note-123");
    await click("dialog .btn-primary");
    await p.reload();
    await click(".review-tools button");
    await p.selectOption('[aria-label="Review status filter"]',"Reviewed");
    assert.equal(await el(".review-bar strong").innerText(),"1 of 700 records");
    assert.ok(!p.url().includes("private-note"));
    const lines=await csv(".dashboard-title button");
    assert.equal(lines.length,2);
    assert.ok(!lines.join("").includes("private-note"));
    await click(".review-name");
    assert.equal(await el("dialog textarea").inputValue(),"private-note-123");
    await p.keyboard.press("Escape");
    await click(".star-btn");
    await el(".no-review").waitFor();
  });
  await test("mobile drawer, search shortcut and navigation",async()=>{
    await p.setViewportSize({width:390,height:844});
    await p.goto(base);
    await click(".mobile-menu");
    await click('.nav-item[href="/merchants"]');
    await el(".review-page").waitFor();
    await p.keyboard.press("Control+k");
    await p.getByPlaceholder(/search/i).last().waitFor();
    await p.keyboard.press("Escape");
    await click(".theme-toggle");
    await p.reload();
    await el('html[data-theme=dark]').waitFor();
  });
  await test("slide overflow, invalid URL, notes and Space",async()=>{
    await p.setViewportSize({width:320,height:760});
    await p.goto(base+"/presentation?slide=bad");
    await el(".slide-card").waitFor();
    await p.keyboard.press("n");
    await el(".slide-notes-col").waitFor();
    for(let i=1;i<=10;i++){
      await p.waitForFunction(index=>Number(document.querySelector(".pres-counter b")?.innerText)===index,i);
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
      if(i===8) assert.match(await el(".slide-card").innerText(),/68.70%/);
      if(i<10) await p.keyboard.press("Space");
    }
  });
  await test("report preview, Markdown and JSON",async()=>{
    await p.goto(base+"/reports");
    await el(".report-doc-title").waitFor();
    assert.doesNotMatch(await el(".composer-preview").innerText(),/APPROVED|84.32%|0.9124/);
    const md=await csv('button:has-text("Export .MD")');
    assert.match(md.join(""),/68.70%/);
    assert.doesNotMatch(md.join(""),/0\.9942|\{model\.|84\.32%|0\.9124/);
    const json=JSON.parse((await csv('button:has-text("Export .JSON")')).join(""));
    assert.equal(json.kpis.captureAt1Pct,data.capture.find(r=>r.top_pct===1).usd_share);
    assert.equal(json.kpis.prAuc,data.ablation[0].pr_auc);
  });
  await test("current navigation target and focus",async()=>{
    await p.goto(base);
    await click(".mobile-menu");
    await click('.nav-item[href="/"]');
    await el(".sidebar.open").waitFor({state:"detached"});
    await p.waitForFunction(()=>document.activeElement===document.querySelector(".mobile-menu"));
    assert.ok((await el(".search-trigger").boundingBox()).width>=30);
  });
  await test("invalid query and unavailable storage",async()=>{
    await p.goto(base+"/merchants?page=bad&category=unknown");
    assert.equal(await el(".review-bar strong").innerText(),"700 of 700 records");
    await p.evaluate(()=>localStorage.setItem("fraudlens.reviews.v1","broken"));
    await p.reload();
    await el('[role=alert]').waitFor();
    await click(".review-name");
    await click("dialog .btn-primary");
    await el("dialog [role=alert]").waitFor();
    assert.equal(await p.evaluate(()=>localStorage.getItem("fraudlens.reviews.v1")),"broken");
  });
  await p.close();
}

(async()=>{
 const server=await preview({preview:{host:"127.0.0.1",port:Number(process.env.QA_PORT || 4361),strictPort:true},logLevel:"error"});
 const base="http://127.0.0.1:"+(process.env.QA_PORT || 4361);
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
 try {
   const p=await browser.newPage();
   await p.goto(base);
   await p.waitForSelector(".nav-item");
   const paths=await p.locator(".nav-item").evaluateAll(els=>els.map(el=>el.pathname));
   await p.close();
   assert.ok(paths.includes("/signals") && paths.includes("/atlas"));
   assert.equal(new Set(paths).size,31);
   await workflows(browser,base);
   for(const width of [1440,390,768,320,1024]) {
     await Promise.all(["light","dark"].map(theme=>matrix(browser,base,paths,width,theme)));
     console.log(width,checks,"views checked",failures.length,"issues");
   }
   fs.writeFileSync(output+"/results.json",JSON.stringify({checks,failures},null,2));
   if(failures.length){console.log(failures.slice(0,8));process.exitCode=1}
 } finally {await browser.close();server.httpServer.close()}
})()
