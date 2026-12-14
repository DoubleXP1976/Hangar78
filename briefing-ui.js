"use strict";
const el=id=>document.getElementById(id);
let report=Briefing.fixture(), view="daily", loadError="", formatError="";
function changeView(next){
  view=next;
  document.querySelectorAll("#briefNav button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.view===view)));
  el("briefPanel").hidden=view==="details"||view==="posts";
  el("posts").hidden=view!=="posts";
  el("details").hidden=view!=="details";
  el("earn").hidden=view!=="earn";
  drawBrief();
}
function drawBrief(){
  const panel=el("briefPanel"), weekly=view==="weekly";
  const number=v=>Number.isFinite(v)?v.toLocaleString("en-US",{maximumFractionDigits:1}):"—";
  const signed=v=>(v>0?"+":"")+number(v);
  el("source").textContent=state.isSignedIn?"Connected channel":"Synthetic demo";
  if(view==="posts"){drawPosts();return;}
  if(view==="earn"){
    panel.innerHTML="<h1>Studio Earn</h1><p>Ads-tier entry requires 1,000 subscribers plus either qualified public watch hours (365 days) or qualified Shorts views (90 days).</p><p>Through Jan 31, 2027 · 4,000 hours or 10M views<br>From Feb 1, 2027 · 8,000 hours or 20M views for new applicants.</p><p><a href='https://support.google.com/youtube/answer/12843009'>YouTube Partner Program changes</a></p>";
    el("earnForm").hidden=!state.channelInfo;
    el("earnHistory").textContent=(state.earn||[]).map(e=>e.date+" · "+number(e.hours)+" qualified hours · "+number(e.shorts)+" qualified Shorts views · "+number(e.subs)+" subscribers").reverse().join("\n")||"No Studio Earn entries recorded.";
    return;
  }
  if(view==="details")return;
  const s=report && Briefing.summarize(report,weekly);
  panel.innerHTML="<h1>"+(weekly?"Weekly Debrief":"Daily Pulse")+"</h1>";
  if(loadError||!s){
    panel.insertAdjacentHTML("beforeend","<p role='status'>"+(loadError|| (report?"No completed reporting day returned.":"Loading recent reports…"))+"</p>");
    if(state.channelInfo && (loadError||report))panel.insertAdjacentHTML("beforeend","<button onclick='loadBrief()'>Retry reports</button>");
    return;
  }
  const {now,prior,current,previous}=s;
  const range=a=>a.length ? a.at(-1)+(a.length>1?" – "+a[0]:""):"unavailable";
  const lag=Math.round((Date.parse(report.today)-Date.parse(s.end))/86400000);
  const change=now&&prior?now.views-prior.views:null;
  const evidence=weekly?"Previous 28 days · "+range(previous):previous.length+" prior matching weekdays · "+range(previous);
  panel.insertAdjacentHTML("beforeend",`<p class="asof">Reported through ${s.end} · Pacific reporting dates · ${lag} day${lag===1?"":"s"} behind report check</p><p>${weekly?range(current):"Latest observed complete calendar day"} · Compared with ${evidence}</p><div class="reading"><strong>${number(now?.views)}</strong> views</div><p>${change===null?"Insufficient daily coverage for comparison.":signed(change)+" views versus "+number(prior.views)+(weekly?" in the prior period.":" on the average matching weekday.")}</p>`);
  const recent=Array.from({length:14},(_,i)=>H78G05.shift(s.end,i-13));
  const values=recent.map(date=>report.days.find(d=>d.date===date)?.views);
  const peak=Math.max(1,...values.filter(Number.isFinite));
  const bars=values.map((v,i)=>Number.isFinite(v)?`<rect x="${i*16}" y="${38-36*v/peak}" width="10" height="${Math.max(1,36*v/peak)}"><title>${recent[i]} · ${number(v)} views</title></rect>`:"").join("");
  panel.insertAdjacentHTML("beforeend",`<figure><svg width="224" height="40" viewBox="0 0 224 40" role="img" aria-label="Daily views over the last fourteen reporting dates">${bars}</svg><figcaption>Daily views · ${recent[0]} – ${s.end}</figcaption></figure>`);
  const aligned=now?.reconciled && prior?.reconciled;
  const changes=[];
  let cards="";
  for(const [key,label] of Object.entries(Briefing.formats)){
    const f=now?.totals[key], old=prior?.totals[key];
    if(!f && !["SHORTS","LIVE_STREAM","VIDEO_ON_DEMAND"].includes(key))continue;
    if(aligned && f && old)changes.push({label,delta:f.views-old.views});
    const metric=key==="SHORTS"?number(f?.engagedViews)+" engaged views":number(f?.estimatedMinutesWatched==null?null:f.estimatedMinutesWatched/60)+" watch hours";
    cards+=`<section><h3>${label}</h3><b>${number(f?.views)}</b> views<p>${metric}</p></section>`;
  }
  const driver=changes.sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta))[0];
  panel.insertAdjacentHTML("beforeend",`<div class="formats">${cards}</div><h2>Briefing note</h2><p>${driver?driver.label+" had the largest measured format change ("+signed(driver.delta)+" views). Inspect its traffic sources for the same dates before changing your release schedule.":"Format attribution unavailable. Check the daily and format totals in Studio for these dates."}</p><small>${formatError|| (now?.reconciled?"Reported format views match channel views.":"Format coverage is incomplete or unavailable.")} Live includes replay where reported together.</small>`);
  if(formatError)panel.insertAdjacentHTML("beforeend","<button onclick='loadBrief()'>Retry formats</button>");
}
let briefRequest=0;
async function loadBrief(){
  const request=++briefRequest,epoch=state.sessionEpoch,id=state.channelInfo.id;
  report=null;loadError="";formatError="";drawBrief();
  const end=H78G05.period(1).end,start=H78G05.shift(end,-65);
  try{
    const days=await fetchDailySeries(start,end);
    let rows=null;
    try{rows=await fetchContentTypes(start,end,true);}catch{if(!sessionActive(epoch,id)||request!==briefRequest)return;formatError="Format report unavailable. ";}
    if(!sessionActive(epoch,id)||request!==briefRequest)return;
    report={days,rows,today:H78G05.pacificToday()};
  }catch{if(!sessionActive(epoch,id)||request!==briefRequest)return;loadError="Recent reports unavailable or timed out.";}
  drawBrief();
}
function resetBrief(){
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
