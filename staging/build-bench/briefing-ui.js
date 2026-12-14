"use strict";
const el=id=>document.getElementById(id);
let report=Briefing.fixture(), view="daily", loadError="", formatError="", trendMetric="views";
let rolling=null,rollingKey="",revenueBaseline=null,revenueKey="";
function changeView(next){
  if(view!==next){curveRead=null;++curveGeneration;}
  view=next;
  el("mainContainer").dataset.mangaPage=next;
  document.querySelectorAll("#briefNav button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.view===view)));
  const toolsView=view==="details"||view==="competitor";
  el("briefPanel").hidden=toolsView||view==="posts";
  el("posts").hidden=view!=="posts";
  el("details").hidden=!toolsView;
  el("details").dataset.station=view;
  el("detailsTitle").textContent=view==="competitor"?"Competitors":"Stats";
  el("detailHint").textContent=view==="competitor"?"Connect first to look up public channels by handle.":"Connect your channel to compare recent periods, traffic sources, and videos.";
  el("earn").hidden=view!=="earn";
  drawBrief();
  if(view==="competitor")FieldRecon.mount(el("statsCompetitor"),true);
}
function drawBrief(){
  const panel=el("briefPanel"), weekly=view==="weekly";
  const number=v=>Number.isFinite(v)?v.toLocaleString("en-US",{maximumFractionDigits:1}):"—";
  el("source").textContent=state.isSignedIn?"Connected · YouTube Analytics":"Synthetic demo · not channel data";
  if(view==="posts"){ContentLibrary.render();return;}
  if(view==="earn"){
    panel.innerHTML='<header class="runner-hero"><div><p class="bench-kicker">HANGAR 78 · BUILD BENCH / 04</p><h1>Growth &amp; Earn</h1></div><img src="strike-freedom-header.webp?r=9" alt="" width="275" height="90"></header>';
    el("earnForm").hidden=!state.channelInfo;
    el("earnHistory").textContent=(state.earn||[]).map(e=>e.date+" · "+number(e.hours)+" qualified hours · "+number(e.shorts)+" qualified Shorts views · "+number(e.subs)+" subscribers").reverse().join("\n")||"No Studio Earn entries recorded.";
    H78Earn.render({mount:el("earnBench"),state,report,rolling,revenueBaseline,allowDerived:DERIVED_METRICS_APPROVED});void loadEarnRolling();void loadEarnViews();return;
  }
  if(view==="details"){void H78Stats.mount(el("statsComparePanel"));return;}
  if(view==="competitor")return;
  const s=report && Briefing.summarize(report,weekly);
  const toolsOpen=el("kpiTools")?.open;
  panel.innerHTML='<header class="runner-hero"><div><p class="bench-kicker">HANGAR 78 · BUILD BENCH / '+(weekly?"02":"01")+'</p><h1>'+(weekly?"Weekly Debrief":"Daily Pulse")+'</h1></div><img src="strike-freedom-header.webp?r=9" alt="" width="275" height="90"></header>';
  if(loadError||!s){
    panel.insertAdjacentHTML("beforeend","<p role='status'>"+(loadError|| (report?"No completed reporting day returned.":"Loading recent reports…"))+"</p>");
    if(state.channelInfo && (loadError||report))panel.insertAdjacentHTML("beforeend","<button onclick='loadBrief()'>Retry reports</button>");
    return;
  }
  const {now,current,previous}=s;
  const range=a=>a.length ? a.at(-1)+(a.length>1?" – "+a[0]:""):"unavailable";
  const lag=Math.round((Date.parse(report.today)-Date.parse(s.end))/86400000);
  const evidence=weekly?"Previous 28 days · "+range(previous):previous.length+" prior matching weekdays · "+range(previous);
  const priorKind=weekly?"28-day matched window":"Matching weekdays";
  const totals=now?.channel||{}, net=Number.isFinite(totals.subscribersGained)&&Number.isFinite(totals.subscribersLost)?totals.subscribersGained-totals.subscribersLost:null;
  const summary=[["Views",totals.views],["Watch hours",Number.isFinite(totals.estimatedMinutesWatched)?totals.estimatedMinutesWatched/60:null],["Net subscribers",net]];
  const spread=document.createElement("div");spread.className="manga-opening-spread";panel.append(spread);
  spread.insertAdjacentHTML("beforeend",'<div class="run-strip">'+summary.map(([k,v],i)=>'<section><span class="ink-beat" aria-hidden="true">0'+(i+1)+'</span><span>'+k+'</span><strong>'+number(v)+'</strong></section>').join('')+'</div>');

  spread.insertAdjacentHTML("beforeend",`<section class="bench-chart" aria-labelledby="trendTitle"><header class="bench-chart-header"><div><p class="bench-kicker">04 / PERFORMANCE CUT</p><h2 id="trendTitle">Performance trend</h2></div><div class="bench-metrics" role="group" aria-label="Chart metric"><button type="button" data-trend-metric="views" aria-pressed="true" onclick="chooseTrendMetric('views')">Views</button><button type="button" data-trend-metric="watchTimeHours" aria-pressed="false" onclick="chooseTrendMetric('watchTimeHours')">Watch time</button><button type="button" data-trend-metric="netSubscribers" aria-pressed="false" onclick="chooseTrendMetric('netSubscribers')">Net subs</button></div></header><div class="bench-freshness"><span>Reported through <strong>${s.end}</strong> · Pacific time</span><span>${lag} day${lag===1?"":"s"} behind check</span><span>${priorKind}</span></div><figure id="benchTrendFigure"></figure></section>`);
  drawTrend(s.end,weekly);
  panel.insertAdjacentHTML("beforeend",`<p class="bench-score-window">${weekly?range(current):"Latest observed complete calendar day"} · Scorecard compared with ${evidence}</p>`);
  panel.insertAdjacentHTML("beforeend",briefEvidence(s,weekly,state.pulls,state.channelInfo?.id));
  if(toolsOpen&&el("kpiTools"))el("kpiTools").open=true;
  if(curveRead)renderCurve(curveRead);
  let cards="",missingFormat=false;
  const formatWindow=weekly?"weekly":"daily";
  for(const [key,label] of Object.entries(Briefing.formats)){
    const exact=report.formatPeriods?.[formatWindow]?.[key];
    const f=now?.totals[key];
    const use=(metric)=>f?.[metric]??exact?.[metric]??null;
    const usedPeriod=exact&&["views",key==="SHORTS"?"engagedViews":"estimatedMinutesWatched"].some(m=>f?.[m]==null&&exact[m]!=null);
    const proof=report.formatSources?.[formatWindow]?.[key];
    const older=!weekly&&use("views")==null?report.formatPeriods?.weekly?.[key]?.views:null;
    if(!f && !["SHORTS","LIVE_STREAM","VIDEO_ON_DEMAND"].includes(key))continue;
    if(["SHORTS","LIVE_STREAM","VIDEO_ON_DEMAND"].includes(key)&&(use("views")==null||use(key==="SHORTS"?"engagedViews":"estimatedMinutesWatched")==null))missingFormat=true;
    const minutes=use("estimatedMinutesWatched");
    const metric=key==="SHORTS"?number(use("engagedViews"))+" engaged views":number(minutes==null?null:minutes/60)+" watch hours";
    cards+=`<section><h3>${label}</h3><b>${use("views")==null?(report.formatsPending?"Checking…":"Not reported"):number(use("views"))+" views"}</b><p>${metric}</p>${usedPeriod?"<small>"+(proof?"YouTube playback report / period totals":"YouTube period total")+"</small>":Number.isFinite(older)?"<small>Separate 28-day report: "+number(older)+" views</small>":""}</section>`;
  }
  panel.insertAdjacentHTML("beforeend",`<div class="formats">${cards}</div><small>${report.formatsPending?"Checking format reports…":formatError|| (now?.reconciled?"Reported format views match channel views.":"Daily format coverage is incomplete; exact-period totals are shown where returned.")} Live includes replay where reported together.</small>`);
  const signals=report.formatSignals?.[formatWindow];
  if(missingFormat&&signals&&(signals.live||signals.feed)){
    const items=[];
    if(signals.live){const r=signals.live;items.push("<li><strong>While streams were live:</strong> "+number(r.views)+" views · "+number(Number.isFinite(r.estimatedMinutesWatched)?r.estimatedMinutesWatched/60:null)+" watch hours (no replays).</li>");}
    if(signals.feed){const r=signals.feed;items.push("<li><strong>Shorts feed:</strong> "+number(r.views)+" views · "+number(r.engagedViews)+" engaged views (feed only).</li>");}
    panel.insertAdjacentHTML("beforeend","<section class='bench-chart format-signals'><h3>What YouTube could verify for these dates</h3><ul>"+items.join("")+"</ul><small>These are narrower reports, not full totals for a content format.</small></section>");
  }
  if((formatError||missingFormat)&&!report.formatsPending&&state.isSignedIn)panel.insertAdjacentHTML("beforeend","<button onclick='loadBrief()'>Retry format reports</button>");
  const diagnostics=report.rows?.formatDiagnostics;
  if(diagnostics||report.formatChecks){
    const d=document.createElement("details");const t=document.createElement("summary");
    t.textContent="Format report coverage";d.append(t);
    const line=document.createElement("p");
    const coverage=now?.knownShare;
    line.textContent=(Number.isFinite(coverage)?"Classified share of reconciled views: "+number(100*coverage)+"%. ":"The report could not verify the classified share of channel views. ")+(diagnostics?(diagnostics.headerPresent?"Format column returned. ":"Format column missing. ")+diagnostics.typeShapes.missing+" missing and "+diagnostics.typeShapes.unrecognized+" unrecognized row labels. "+(diagnostics.ambiguous?diagnostics.ambiguous+" ambiguous date/format pairs omitted. ":""):"")+"Unknown views are not assigned to a format.";
    for(const check of report.formatChecks||[]){const row=document.createElement("p");row.textContent=check;d.append(row);}
    d.append(line);panel.append(d);
  }
  FieldRecon.mount(panel);
}
function drawTrend(end,weekly){
  const fig=el("benchTrendFigure");
  if(!fig||!report)return;
  fig.innerHTML=H78Trend.render(report,end,weekly,trendMetric);
  document.querySelectorAll("[data-trend-metric]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.trendMetric===trendMetric)));
}
function chooseTrendMetric(key){
  if(!Object.hasOwn(H78Trend.metrics,key)||!report)return;
  const weekly=view==="weekly",s=Briefing.summarize(report,weekly);
  if(!s)return;
  trendMetric=key;drawTrend(s.end,weekly);
}
let briefRequest=0;
async function loadBrief(){
  const request=++briefRequest,epoch=state.sessionEpoch,id=state.channelInfo.id;
  curveRead=null;++curveGeneration;report=null;loadError="";formatError="";drawBrief();
  const end=H78G05.period(1).end,start=H78G05.shift(end,-65);
  try{
    const days=await fetchDailySeries(start,end);
    if(!sessionActive(epoch,id)||request!==briefRequest)return;
    report={days,rows:null,today:H78G05.pacificToday(),formatsPending:true};drawBrief();
    void loadKpiChannelVideos(null,true);
    void checkExistingReach(null,true);
    let rows=null; const formatChecks=[];
    const active=()=>sessionActive(epoch,id)&&request===briefRequest;
    try{
      rows=await fetchContentTypes(start,end,true);
      if(!active())return;
      formatChecks.push("Daily split "+start+" to "+end+": "+(rows?.length?rows.length+" dated rows":"No rows returned"));
    }catch(err){if(!active())return;formatChecks.push("Daily split "+start+" to "+end+": "+H78Coverage.formatIssue(err));}
    if(!active())return;
    report={days,rows,today:H78G05.pacificToday(),formatsPending:true};
    drawBrief();
    const snapshot=report,formatPeriods={},formatSources={},formatSignals={},jobs=[],types=["LIVE_STREAM","SHORTS","VIDEO_ON_DEMAND"];
    for(const [kind,weekly] of [["daily",false],["weekly",true]]){
      const s=Briefing.summarize(snapshot,weekly);if(!s)continue;
      const metrics={views:types,engagedViews:["SHORTS"],estimatedMinutesWatched:["LIVE_STREAM","VIDEO_ON_DEMAND"]};
      const needed=Object.entries(metrics).filter(([metric,formats])=>formats.some(k=>!Number.isFinite(s.now?.totals[k]?.[metric])));
      if(!needed.length)continue;
      jobs.push((async()=>{
        const lo=s.current.at(-1), hi=s.end;
        const readings={};formatPeriods[kind]=readings;
        const merge=(values,only=null)=>{
          for(const [key,source] of Object.entries(values)){
            const dest=readings[key]??=(Object.create(null));
            for(const [metric,value] of Object.entries(source))if((!only||metric===only)&&Number.isFinite(value))dest[metric]=value;
          }
        };
        const get=async(params,label,only=null)=>{
          if(!active())return;
          try{
            const rep=await queryAnalytics(params);
            if(!active())return;
            const parsed=H78Coverage.formatPeriod(rep);
            formatChecks.push(label+": "+H78Coverage.formatReportStatus(rep,parsed));
            merge(parsed,only);
          }catch(err){if(active())formatChecks.push(label+": "+H78Coverage.formatIssue(err));}
        };
        const window=(weekly?"28-day":"Latest day")+" ("+lo+" to "+hi+")";
        await get(H78Coverage.formatRequest(lo,hi,false),window+" format totals");
        const needs=(metric,formats)=>formats.some(k=>!Number.isFinite(s.now?.totals[k]?.[metric])&&!Number.isFinite(readings[k]?.[metric]));
        if(needed.some(([metric,formats])=>needs(metric,formats))&&active()){
          try{
            const rep=await queryAnalytics(H78Coverage.formatPlaybackRequest(lo,hi));
            if(!active())return;
            const parsed=H78Coverage.formatPlayback(rep,s.now?.channel);
            const sources=formatSources[kind]={};
            for(const [key,source] of Object.entries(parsed)){
              for(const [metric,value] of Object.entries(source)){
                if(!Number.isFinite(readings[key]?.[metric])&&!Number.isFinite(s.now?.totals[key]?.[metric])){
                  (readings[key]??={})[metric]=value;sources[key]=true;
                }
              }
            }
            formatChecks.push(window+" playback breakdown: "+(Object.keys(sources).length?"Matched channel totals; recovered missing metrics":"No complete breakdown matched channel totals"));
          }catch(err){if(active())formatChecks.push(window+" playback breakdown: "+H78Coverage.formatIssue(err));}
        }
        for(const [metric,formats] of needed){
          if(needs(metric,formats)){
            await get(H78Coverage.formatProbeRequest(lo,hi,metric),window+" "+({views:"views",engagedViews:"engaged views",estimatedMinutesWatched:"watch time"}[metric]),metric);
          }
        }
        if(!active()||!needed.some(([metric,formats])=>needs(metric,formats)))return;
        const exact={startDate:lo,endDate:hi};
        const checks=[];
        if(needs("views",["LIVE_STREAM"])||needs("estimatedMinutesWatched",["LIVE_STREAM"]))checks.push(["live","liveOrOnDemand","LIVE","views,estimatedMinutesWatched"]);
        if(needs("views",["SHORTS"])||needs("engagedViews",["SHORTS"]))checks.push(["feed","insightPlaybackLocationType","SHORTS_FEED","views,engagedViews"]);
        const signal=formatSignals[kind]={};
        await Promise.all(checks.map(async ([key,dimensions,code,metrics])=>{
          try{
            const r=await queryAnalytics({...exact,dimensions,metrics});
            if(!active())return;
            signal[key]=H78Coverage.modeSignals(r,dimensions,code);
          }catch(err){if(active())formatChecks.push(window+" "+(key==="live"?"live playback":"Shorts feed")+": "+H78Coverage.formatIssue(err));}
        }));
      })());
    }
    await Promise.all(jobs);
    if(!active())return;
    report={...snapshot,formatPeriods,formatSources,formatSignals,formatChecks,formatsPending:false};
  }catch{if(!sessionActive(epoch,id)||request!==briefRequest)return;loadError="Recent reports unavailable or timed out.";}
  drawBrief();
}
async function loadEarnRolling(){
  const epoch=state.sessionEpoch,id=state.channelInfo?.id,asOf=report&&Briefing.summarize(report,false)?.end;
  if(!id||!asOf||!sessionActive(epoch,id))return;
  const key=epoch+"|"+id+"|"+asOf;
  if(rollingKey===key)return;
  rollingKey=key;
  const startDate=H78G05.shift(asOf,-364);
  try{
    const rows=rowsToObjects(await queryAnalytics({startDate,endDate:asOf,metrics:"estimatedMinutesWatched"}));
    if(!sessionActive(epoch,id)||rollingKey!==key||rows.length!==1||!Number.isFinite(rows[0].estimatedMinutesWatched))return;
    rolling={total:rows[0].estimatedMinutesWatched/60,asOf};
    if(view==="earn")H78Earn.render({mount:el("earnBench"),state,report,rolling,revenueBaseline,allowDerived:DERIVED_METRICS_APPROVED});
  }catch{}
}
async function loadEarnViews(){
  const epoch=state.sessionEpoch,id=state.channelInfo?.id,observedEnd=report&&Briefing.summarize(report,false)?.end;
  if(!id||!observedEnd||!sessionActive(epoch,id))return;
  const key=epoch+"|"+id+"|"+observedEnd;
  if(revenueKey===key)return;
  revenueKey=key;
  let end=observedEnd,start=H78G05.shift(end,-29);
  const active=()=>sessionActive(epoch,id)&&revenueKey===key;
  const paint=next=>{
    if(!active())return;
    revenueBaseline=next;
    if(view==="earn"){
      const mount=el("earnBench");
      if(typeof H78Earn.updateRevenueBaseline==="function")H78Earn.updateRevenueBaseline({mount,state,revenueBaseline});
      else H78Earn.render({mount,state,report,rolling,revenueBaseline,allowDerived:DERIVED_METRICS_APPROVED});
    }
  };
  paint({start,end,status:"loading"});
  try{
    const yesterday=H78G05.period(1).end;
    const probeStart=H78G05.shift(yesterday,-13);
    const probe=await queryAnalytics({startDate:probeStart,endDate:yesterday,dimensions:"day",sort:"day",metrics:"views,engagedViews"}).catch(()=>null);
    if(!active())return;
    const latest=rowsToObjects(probe).filter(r=>typeof r.day==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(r.day)&&r.day>=probeStart&&r.day<=yesterday&&Number.isFinite(r.views)&&r.views>=0).map(r=>r.day).sort().at(-1);
    if(latest){end=latest;start=H78G05.shift(end,-29);}
    const rows=rowsToObjects(await queryAnalytics({startDate:start,endDate:end,metrics:"views,engagedViews"}));
    const r=rows.length===1?rows[0]:{};
    const views=Number.isFinite(r.views)&&r.views>=0?r.views:null;
    const engagedViews=Number.isFinite(r.engagedViews)&&r.engagedViews>=0?r.engagedViews:null;
    paint({start,end,views,engagedViews,status:views!==null||engagedViews!==null?"reported":"unavailable"});
  }catch{paint({start,end,status:"unavailable"});}
}
function resetBrief(){
  clearKpis();H78Stats.reset();rolling=null;rollingKey="";revenueBaseline=null;revenueKey="";el("fieldReconCompetitor")?.remove();
  window.dispatchEvent(new Event("h78-session-ended"));
  ++briefRequest;report=Briefing.fixture();loadError="";formatError="";state.earn=[];state.posts=[];resetPostForm();
  el("earnForm").reset();el("earnHistory").textContent="";el("channelNameLabel").textContent="HANGAR 78";el("logoContainer").textContent="78";el("pullCount").textContent="Channel briefing";changeView("daily");
}
el("earnForm").onsubmit=e=>{
  e.preventDefault();
  if(!state.channelInfo)return;
  const form=e.target, date=form.elements.date.value;
  const row={date,...Object.fromEntries(["hours","shorts","subs"].map(k=>[k,form.elements[k].valueAsNumber]))};
  const earn=[...(state.earn||[]).filter(r=>r.date!==date),row].sort((a,b)=>a.date.localeCompare(b.date));
  try{saveBundle({...state,earn});state.earn=earn;drawBrief();}catch{el("earnHistory").textContent="Entry could not be saved. Check the date and values.";}
};
changeView("daily");

async function openEvidence(button){
  const panel=el("drillResult"),selected=report,selectedView=view,epoch=state.sessionEpoch;
  const active=()=>button.isConnected&&panel.isConnected&&selected===report&&selectedView===view&&epoch===state.sessionEpoch;
  button.disabled=true;panel.textContent="Comparing matching dates…";
  try{
    const drill=await import("./drilldown.mjs?r=9");
    if(!active())return;
    await drill.show(panel,Briefing.summarize(selected,view==="weekly"),active);
  }catch{if(active())panel.textContent="Details unavailable. Retry the comparison.";}
  finally{if(active())button.disabled=false;}
}
