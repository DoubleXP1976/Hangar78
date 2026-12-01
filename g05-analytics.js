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
    const dates=(points||[]).map(p=>p.date).filter(dateOK).sort();
    const observedThrough=dates.length?dates[dates.length-1]:null;
    const lagDays=observedThrough?Math.round((Date.parse(pacificToday(now))-Date.parse(observedThrough))/86400000):null;
    return{requestedEnd,observedThrough,lagDays,status:lagDays===null?"unknown":lagDays<0?"invalid":lagDays>3?"stale":"recent",coverage:"observed daily rows; missing days are not asserted to be zero"};
  }
  const plain=v=>!!v&&typeof v==="object"&&!Array.isArray(v);
  function validPull(p,id){
    return plain(p)&&p.channelId===id&&typeof p.id==="string"&&/^pull_\d+_[A-Za-z0-9-]+$/.test(p.id)&&typeof p.label==="string"&&p.label.length<=300&&typeof p.savedAt==="string"&&!isNaN(Date.parse(p.savedAt))&&validRange(p.range)&&plain(p.totals)&&Array.isArray(p.videos)&&p.videos.every(v=>plain(v)&&typeof v.id==="string"&&/^[A-Za-z0-9_-]{11}$/.test(v.id)&&typeof v.title==="string")&&plain(p.dailySeries)&&Array.isArray(p.dailySeries.points)&&p.dailySeries.points.every(q=>plain(q)&&dateOK(q.date)&&(q.value===null||finite(q.value)))&&Array.isArray(p.watchTimeDailySeries)&&p.watchTimeDailySeries.every(q=>plain(q)&&dateOK(q.date)&&(q.value===null||finite(q.value)))&&plain(p.quality)&&plain(p.freshness)&&(p.trafficSources===null||Array.isArray(p.trafficSources))&&(p.geography===null||Array.isArray(p.geography))&&(p.contentTypes===null||plain(p.contentTypes));
  }
  function validBackup(b,id){
    if(!channelOK(id)||!plain(b)||b.schemaVersion!=="1.0.0"||b.channelId!==id||!Array.isArray(b.pulls)||!b.pulls.every(p=>validPull(p,id))||!(b.lifetime===null||validPull(b.lifetime,id))||!(b.recent28===null||validPull(b.recent28,id))||!plain(b.quarterPlans))return false;
    return Object.keys(b.quarterPlans).every(k=>/^\d{4}-Q[1-4]$/.test(k)&&Array.isArray(b.quarterPlans[k]?.targets)&&b.quarterPlans[k].targets.length===3&&b.quarterPlans[k].targets.every(t=>plain(t)&&finite(t.subs)&&finite(t.hours)&&t.subs>=0&&t.hours>=0));
  }
  function backup(state,now=new Date()){
    const channelId=state.channelInfo?.id;
    const b={schemaVersion:"1.0.0",version:"G.05-dev.03",channelId,exportedAt:now.toISOString(),source:"YouTube Analytics API and YouTube Data API",reportingTimezone:"America/Los_Angeles",pulls:state.pulls,lifetime:state.lifetime,recent28:state.recent28,quarterPlans:state.quarterPlans,monetization:{source:"YouTube Studio Earn (not retrieved)",eligiblePublicWatchHours:null,qualifyingShortsViews:null,qualifyingPublicUploads90d:null,thresholds},limitations:["Top videos are a ranked sample, not channel totals.","General analytics watch time is not eligible watch time.","No automatic transmission or cloud synchronization."]};
    if(!validBackup(b,channelId))throw Error("Invalid or unbound analytics; refresh before exporting");
    return b;
  }
  return{type,shift,pacificToday,period,validRange,channelOK,key,escapeHTML,thresholds,classifyRows,displayContent,trailing,freshness,validPull,validBackup,backup};
}
const H78G05 = createH78G05();
if (typeof module !== "undefined" && module.exports) module.exports = H78G05;
