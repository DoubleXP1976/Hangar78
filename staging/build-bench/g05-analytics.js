"use strict";
// G05-03 pure analytics contract; no network or persistent writes.
function createH78G05(){
  const TYPES=["LIVE_STREAM","SHORTS","VIDEO_ON_DEMAND","STORY","UNSPECIFIED"];
  const finite=v=>typeof v==="number"&&Number.isFinite(v);
  const val=v=>finite(v)?v:null;
  const type=v=>TYPES.includes(v)?v:"UNSPECIFIED";
  const dateOK=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;
  const shift=(s,n)=>{if(!dateOK(s))throw Error("Invalid date");const d=new Date(s+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
  const pacificToday=(now=new Date())=>{const p=new Intl.DateTimeFormat("en-US",{timeZone:"America/Los_Angeles",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);const g=k=>p.find(x=>x.type===k).value;return g("year")+"-"+g("month")+"-"+g("day")};
  const period=(n,now)=>{const end=shift(pacificToday(now),-1);return{start:shift(end,1-n),end}};
  const validRange=(r,now)=>!!r&&dateOK(r.start)&&dateOK(r.end)&&r.start<=r.end&&r.end<pacificToday(now);
  const channelOK=id=>typeof id==="string"&&/^UC[A-Za-z0-9_-]{22}$/.test(id);
  const key=(base,id)=>{if(!channelOK(id))throw Error("Channel identity unavailable");return base+":"+id};
  const escapeHTML=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const thresholds=[{id:"expanded",subscribers:500,publicWatchHours:3000,shortsViews:3000000,publicUploads90d:3},{id:"ads",subscribers:1000,publicWatchHours:4000,shortsViews:10000000,publicUploads90d:null}];
  function classifyRows(rows){
    if(!Array.isArray(rows))throw Error("Invalid content report");
    const result={};
    for(const r of rows){
      const k=type(r.creatorContentType);
      if(!result[k])result[k]={views:0,engagedViews:0,estimatedMinutesWatched:0,subscribersGained:0,subscribersLost:0,likes:0};
      for(const m of Object.keys(result[k])){const v=val(r[m]);result[k][m]=v===null||result[k][m]===null?null:result[k][m]+v}
    }
    return result;
  }
  function displayContent(row){return row?{views:val(row.views),watchTimeHours:finite(row.estimatedMinutesWatched)?row.estimatedMinutesWatched/60:null,subscribers:val(row.subscribersGained),engagementRate:null}:null}
  function trailing(series){
    if(!Array.isArray(series)||!series.length)return null;
    const dates=series.filter(p=>p&&dateOK(p.date)&&finite(p.value)).sort((a,b)=>a.date.localeCompare(b.date));
    if(!dates.length||new Set(dates.map(p=>p.date)).size!==dates.length)return null;
    const asOf=dates[dates.length-1].date,cutoff=shift(asOf,-364),rows=dates.filter(p=>p.date>=cutoff);
    return{total:rows.reduce((sum,p)=>sum+p.value,0),asOf,from:rows[0].date,days:rows.length};
  }
  function freshness(points,requestedEnd,now=new Date()){
    const dates=(points||[]).filter(p=>p&&finite(p.value)).map(p=>p.date).filter(dateOK).sort();
    const observedThrough=dates.length?dates[dates.length-1]:null;
    const lagDays=observedThrough?Math.round((Date.parse(pacificToday(now))-Date.parse(observedThrough))/86400000):null;
    return{requestedEnd,observedThrough,lagDays,status:lagDays===null?"unknown":lagDays<0||observedThrough>requestedEnd?"invalid":lagDays>3?"stale":"recent",coverage:"observed daily rows; missing days are not asserted to be zero"};
  }
  const plain=v=>!!v&&typeof v==="object"&&!Array.isArray(v);
  const numberOK=(v,neg=false)=>v==null||(finite(v)&&(neg||v>=0)&&Math.abs(v)<=Number.MAX_SAFE_INTEGER);
  const textOK=(v,n=500)=>typeof v==="string"&&v.length<=n;
  const metricsOK=(o,keys,neg=[])=>plain(o)&&keys.every(k=>numberOK(o[k],neg.includes(k)));
  const rangeOK=(d,r)=>dateOK(d)&&d>=r.start&&d<=r.end;
  const pointsOK=(p,r)=>Array.isArray(p)&&p.length<=30000&&p.every(q=>plain(q)&&rangeOK(q.date,r)&&numberOK(q.value))&&new Set(p.map(q=>q.date)).size===p.length;
  const typeKeys=["views","engagedViews","estimatedMinutesWatched","subscribersGained","subscribersLost","likes"];
  const displayKeys=["views","watchTimeHours","subscribers","engagementRate"];
  const totalKeys=["views","engagedViews","watchTimeHours","avgViewDurationSec","subscribersGained","subscribersLost","subscribers","likes","engagementRate","totalSubscribers","ctr","thumbnailImpressions","stayedToWatchPct","newViewers","returningViewers"];
  const statusOK=v=>["ok","failed","unavailable"].includes(v);
  const safeThumbnail=v=>typeof v==="string"&&/^https:\/\/(?:(?:[a-z0-9-]+\.)*(?:ytimg\.com|googleusercontent\.com)|yt3\.ggpht\.com)\/[^\s"'<>\\]*$/i.test(v)?v:"";
  // Initial artwork observed on the public @Hangar_78 page, not a substitute for another account.
  // Prefer the connected channel response; expire this public fallback after 30 days.
  const channelBrandFallback=(id,now=Date.now())=>id==="UCMieQ485bLSd37PmVWtBHcA"&&now<Date.parse("2027-01-13T20:06:00Z")?{
    avatar:"https://yt3.googleusercontent.com/wlvyrWnPjm01ATF065BaECfzYLAZ68Rwwlk58i5m3Ppy2fau-8HpFTw6XN30zc8JTwo8GPTRNAk=s900-c-k-c0x00ffffff-no-rj",
    banner:"https://yt3.googleusercontent.com/ZG7QLErzlrXKbIms4WANtrODQs4qzYnBt9yEMGGENEaOHrqDvDzS0_JlzmJN0Jd4YqjV6a-zYg=w1060-fcrop64=1,00005a57ffffa5a8-k-c0xffffffff-no-nd-rj"
  }:{};
  const comparable=(a,b)=>!!a?.range&&!!b?.range&&validRange(a.range)&&validRange(b.range)&&a.range.end<b.range.start&&(Date.parse(a.range.end)-Date.parse(a.range.start))===(Date.parse(b.range.end)-Date.parse(b.range.start))&&a.freshness?.observedThrough===a.range.end&&b.freshness?.observedThrough===b.range.end;
  function validPlans(p){return plain(p)&&Object.keys(p).length<=400&&Object.keys(p).every(k=>/^\d{4}-Q[1-4]$/.test(k)&&Array.isArray(p[k]?.targets)&&p[k].targets.length===3&&p[k].targets.every(t=>plain(t)&&finite(t.subs)&&finite(t.hours)&&t.subs>=0&&t.hours>=0&&t.subs<=Number.MAX_SAFE_INTEGER&&t.hours<=Number.MAX_SAFE_INTEGER))}
  function validPull(p,id){
    if(!channelOK(id)||!plain(p)||p.channelId!==id||!textOK(p.id,100)||!/^pull_\d+_[A-Za-z0-9-]+$/.test(p.id)||!textOK(p.label,300)||!textOK(p.savedAt,40)||!Number.isFinite(Date.parse(p.savedAt))||!validRange(p.range)||!metricsOK(p.totals,totalKeys,["subscribers"]))return false;
    if(!Array.isArray(p.videos)||p.videos.length>25||!p.videos.every(v=>plain(v)&&textOK(v.id,11)&&/^[A-Za-z0-9_-]{11}$/.test(v.id)&&textOK(v.title)&&TYPES.includes(v.contentType)&&v.isLive===(v.contentType==="LIVE_STREAM")&&metricsOK(v,["views","engagedViews","watchTime","likes","subs","ctr","thumb"])))return false;
    if(new Set(p.videos.map(v=>v.id+"|"+v.contentType)).size!==p.videos.length)return false;
    if(!plain(p.dailySeries)||!pointsOK(p.dailySeries.points,p.range)||!pointsOK(p.watchTimeDailySeries,p.range))return false;
    if(!plain(p.quality)||!["traffic","geography","contentTypes","topVideos"].every(k=>statusOK(p.quality[k])))return false;
    if(!plain(p.freshness)||p.freshness.requestedEnd!==p.range.end||!(p.freshness.observedThrough===null||rangeOK(p.freshness.observedThrough,p.range))||!["recent","stale","unknown","invalid"].includes(p.freshness.status))return false;
    if(p.freshness.observedThrough!==freshness(p.dailySeries.points,p.range.end).observedThrough)return false;
    if(!(p.trafficSources===null||Array.isArray(p.trafficSources)&&p.trafficSources.length<=300&&p.trafficSources.every(x=>plain(x)&&textOK(x.name,200)&&metricsOK(x,["views","watchTimeHours"])&&finite(x.pctViews)&&x.pctViews>=0&&x.pctViews<=100)))return false;
    if(!(p.geography===null||Array.isArray(p.geography)&&p.geography.length<=50&&p.geography.every(x=>plain(x)&&textOK(x.code,2)&&/^[A-Z]{2}$/.test(x.code)&&textOK(x.name,200)&&textOK(x.flag,20)&&finite(x.lat)&&Math.abs(x.lat)<=90&&finite(x.lon)&&Math.abs(x.lon)<=180&&metricsOK(x,["views","watchTimeHours"])&&finite(x.pctViews)&&x.pctViews>=0&&x.pctViews<=100)))return false;
    if(!(p.contentTypes===null||plain(p.contentTypes)&&Object.keys(p.contentTypes).every(k=>TYPES.includes(k)&&metricsOK(p.contentTypes[k],typeKeys))))return false;
    return ["liveTotals","shortTotals","uploadTotals","otherTotals"].every(k=>p[k]==null||metricsOK(p[k],displayKeys));
  }
  function postKey(p){return JSON.stringify([p.date,p.kind,p.name]);}
  function validPosts(rows){
    if(!Array.isArray(rows)||rows.length>4000)return false;
    const today=pacificToday();
    return rows.every(p=>plain(p)&&dateOK(p.date)&&p.date<=today&&textOK(p.name,160)&&p.name.trim()===p.name&&p.name.length>0&&
      ["Text","Image","Poll","Quiz","Video","Other"].includes(p.kind)&&
      [p.impressions,p.reactions,p.votes].every(v=>v===null||(Number.isSafeInteger(v)&&v>=0))&&
      (p.kind==="Poll"||p.votes===null))&&new Set(rows.map(postKey)).size===rows.length;
  }
  function validReach(rows){
    if(!Array.isArray(rows)||rows.length>10000)return false;
    const today=pacificToday();
    return rows.every(r=>plain(r)&&dateOK(r.date)&&r.date<today&&/^[A-Za-z0-9_-]{11}$/.test(r.video)&&typeof r.video==="string"&&Number.isSafeInteger(r.impressions)&&r.impressions>=0&&(r.pct===null||finite(r.pct)&&r.pct>=0&&r.pct<=100))&&new Set(rows.map(r=>r.date+r.video)).size===rows.length;
  }
  function validBackup(b,id){
    return channelOK(id)&&plain(b)&&(b.reach===undefined||validReach(b.reach))&&(b.posts===undefined||validPosts(b.posts))&&(b.earn===undefined||(Array.isArray(b.earn)&&b.earn.length<=4000&&new Set(b.earn.map(e=>e?.date)).size===b.earn.length&&b.earn.every(e=>plain(e)&&dateOK(e.date)&&e.date<=pacificToday()&&[e.hours,e.shorts,e.subs].every(n=>finite(n)&&numberOK(n))&&Number.isSafeInteger(e.shorts)&&Number.isSafeInteger(e.subs))))&&b.schemaVersion==="1.0.0"&&b.channelId===id&&Array.isArray(b.pulls)&&b.pulls.length<=1000&&b.pulls.every(p=>validPull(p,id))&&new Set(b.pulls.map(p=>p.id)).size===b.pulls.length&&(b.lifetime===null||validPull(b.lifetime,id))&&(b.recent28===null||validPull(b.recent28,id))&&validPlans(b.quarterPlans);
  }
  function sanitizePull(p,id,now=new Date()){
    if(!validPull(p,id))throw Error("Invalid analytics snapshot");
    const pick=(o,keys)=>Object.fromEntries(keys.map(k=>[k,o[k]??null]));
    const result={id:p.id,channelId:id,label:p.label,savedAt:p.savedAt,range:pick(p.range,["start","end"]),totals:pick(p.totals,totalKeys),videos:p.videos.map(v=>pick(v,["id","title","contentType","isLive","views","engagedViews","watchTime","likes","subs","ctr","thumb"])),dailySeries:{metricName:"views",points:p.dailySeries.points.map(q=>pick(q,["date","value"]))},watchTimeDailySeries:p.watchTimeDailySeries.map(q=>pick(q,["date","value"])),trafficSources:p.trafficSources?.map(x=>pick(x,["name","views","watchTimeHours","pctViews"]))??null,geography:p.geography?.map(x=>({...pick(x,["code","name","flag","lat","lon","views","watchTimeHours","pctViews"]),unknown:x.unknown===true}))??null,contentTypes:p.contentTypes===null?null:Object.fromEntries(Object.entries(p.contentTypes).map(([k,v])=>[k,pick(v,typeKeys)])),freshness:freshness(p.dailySeries.points,p.range.end,now),quality:{traffic:p.quality.traffic,geography:p.quality.geography,contentTypes:p.quality.contentTypes,topVideos:p.quality.topVideos,topVideoLimit:25,geographyLimit:50,contentTypeCoverage:p.range.start<"2019-01-01"?"partial-before-2019":"reported-rows-only",subscriberSource:p.quality.subscriberSource==="owner-override"?"owner-override":"YouTube Data API (may be rounded)",eligibility:"not retrieved"}};
    for(const k of ["liveTotals","shortTotals","uploadTotals","otherTotals"])result[k]=p[k]==null?null:pick(p[k],displayKeys);
    result.rangeLabel=p.range.start+" → "+p.range.end;result.daysCovered=result.dailySeries.points.length;
    return result;
  }
  function sanitizeBackup(b,id,now=new Date()){
    if(!validBackup(b,id))throw Error("Invalid, legacy, or different-channel backup. No records changed.");
    return {reach:(b.reach||[]).map(({video,date,impressions,pct})=>({video,date,impressions,pct})),posts:(b.posts||[]).map(({date,kind,name,impressions,reactions,votes})=>({date,kind,name,impressions,reactions,votes})),earn:(b.earn||[]).map(({date,hours,shorts,subs})=>({date,hours,shorts,subs})),pulls:b.pulls.map(p=>sanitizePull(p,id,now)).sort((a,b)=>a.savedAt.localeCompare(b.savedAt)),lifetime:b.lifetime===null?null:sanitizePull(b.lifetime,id,now),recent28:b.recent28===null?null:sanitizePull(b.recent28,id,now),quarterPlans:Object.fromEntries(Object.entries(b.quarterPlans).map(([k,p])=>[k,{targets:p.targets.map(t=>({subs:t.subs,hours:t.hours}))}]))};
  }
  function backup(state,now=new Date()){
    const channelId=state.channelInfo?.id;
    const b={schemaVersion:"1.0.0",version:"G.05-build-bench.1",reach:state.reach,posts:state.posts,earn:state.earn,channelId,exportedAt:now.toISOString(),source:"YouTube Analytics API and YouTube Data API",reportingTimezone:"America/Los_Angeles",pulls:state.pulls,lifetime:state.lifetime,recent28:state.recent28,quarterPlans:state.quarterPlans,monetization:{source:"YouTube Studio Earn (not retrieved)",eligiblePublicWatchHours:null,qualifyingShortsViews:null,qualifyingPublicUploads90d:null,thresholds},limitations:["Top videos are a ranked sample, not channel totals.","General analytics watch time is not eligible watch time.","No automatic transmission or cloud synchronization."]};
    if(!validBackup(b,channelId))throw Error("Invalid or unbound analytics; refresh before exporting");
    return {...b,...sanitizeBackup(b,channelId,now)};
  }
  return{postKey,validPosts,type,shift,pacificToday,period,validRange,channelOK,key,escapeHTML,thresholds,classifyRows,displayContent,trailing,freshness,validPull,validBackup,validPlans,sanitizePull,sanitizeBackup,safeThumbnail,channelBrandFallback,comparable,backup};
}
const H78G05 = createH78G05();
if (typeof module !== "undefined" && module.exports) module.exports = H78G05;
