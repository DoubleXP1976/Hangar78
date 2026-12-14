// Loaded only when the reader requests a comparison. Keep successful rows in this channel session.
const cache=new Map();
let cacheEpoch=-1;
window.addEventListener("h78-session-ended",()=>{cache.clear();cacheEpoch=-1;});
const value=n=>Number.isFinite(n)?display(n):"—";
function fixtureRows(type,start,end){
  const days=report.rows.filter(r=>r.day>=start&&r.day<=end), rows=new Map();
  function add(name,format,v,h,subs){
    const key=format+"|"+name;
    const row=rows.get(key)||{key,name,format,views:0,hours:0,subs:0};
    row.views+=v;row.hours+=h;row.subs+=subs;rows.set(key,row);
  }
  for(const r of days){
    const v=r.views,h=r.estimatedMinutesWatched/60,f=Briefing.formats[r.creatorContentType];
    if(type==="Traffic"){
      const search=Math.floor(v*(f==="Shorts"?0.1:0.6));
      add("YouTube search","",search,h*search/v,0);
      add(f==="Shorts"?"Shorts feed":"Browse features","",v-search,h*(1-search/v),0);
    }else if(f==="Uploads"){
      add("Panel lining guide",f,15,1.5,0);
      add("Weathering guide",f,v-15,h-1.5,r.subscribersGained);
    }else add(f==="Live"?"Workbench stream":"Paint comparison",f,v,h,r.subscribersGained);
  }
  return [...rows.values()];
}
function ranges(dates){
  return dates.every((d,i)=>i===0||d===H78G05.shift(dates[i-1],-1))?[[dates.at(-1),dates[0]]]:dates.map(d=>[d,d]);
}
async function loadRange(type,start,end,active){
  if(!active())throw Error("View changed");
  const id=state.channelInfo?.id;
  if(!id)return fixtureRows(type,start,end);
  const key=[id,type,start,end].join("|");
  if(cache.has(key))return cache.get(key);
  const snaps=[...state.pulls,state.recent28,state.lifetime].filter(p=>p?.channelId===id);
  const field=type==="Traffic"?"traffic":"topVideos";
  const snap=snaps.filter(p=>p.range.start===start&&p.range.end===end&&p.quality[field]==="ok"&&p.freshness.observedThrough===end&&p.dailySeries.points.length===(Date.parse(end)-Date.parse(start))/86400000+1&&p.dailySeries.points.every(q=>Number.isFinite(q.value)&&report.days.some(d=>d.date===q.date&&d.views===q.value))).sort((a,b)=>b.savedAt.localeCompare(a.savedAt))[0];
  let rows;
  if(type==="Traffic"){
    const entries=snap?.trafficSources??await fetchTrafficSources(start,end);
    rows=entries.map(r=>({key:r.name,name:r.name,views:r.views,hours:r.watchTimeHours}));
  }else{
    let entries=snap?.videos;
    if(!entries){
      const response=await queryAnalytics({startDate:start,endDate:end,dimensions:"video,creatorContentType",metrics:"views,estimatedMinutesWatched,subscribersGained",sort:"-views",maxResults:25});
      if(!active())throw Error("View changed");
      const titles=new Map(snaps.flatMap(p=>p.videos.map(v=>[v.id,v.title])));
      const result=rowsToObjects(response);
      const ids=[...new Set(result.map(r=>r.video))].filter(v=>!titles.has(v));
      if(ids.length){
        try{const metadata=await getVideoDurations(ids);for(const [id,m] of Object.entries(metadata))titles.set(id,m.title);}catch{/* IDs still identify matched videos. */}
      }
      entries=result.map(r=>({id:r.video,title:titles.get(r.video)||r.video,contentType:H78G05.type(r.creatorContentType),views:r.views,watchTime:Number.isFinite(r.estimatedMinutesWatched)?r.estimatedMinutesWatched/60:null,subs:r.subscribersGained}));
    }
    rows=entries.map(v=>({key:v.id+"|"+v.contentType,name:v.title,format:Briefing.formats[v.contentType],views:v.views,hours:v.watchTime,subs:v.subs}));
  }
  if(!active())throw Error("View changed");
  if(new Set(rows.map(r=>r.key)).size!==rows.length)throw Error("Ambiguous rows");
  if(cache.size>=32)cache.delete(cache.keys().next().value);
  cache.set(key,rows);return rows;
}
async function period(type,dates,active){
  const groups=[];
  for(const [start,end] of ranges(dates))groups.push(await loadRange(type,start,end,active));
  const joined=[];
  for(const first of groups[0]){
    const all=groups.map(group=>group.find(r=>r.key===first.key));
    if(all.some(r=>!r))continue;
    const row={...first};
    for(const metric of ["views","hours","subs"])row[metric]=all.every(r=>Number.isFinite(r[metric]))?all.reduce((n,r)=>n+r[metric],0)/all.length:null;
    joined.push(row);
  }
  return joined;
}
function paragraph(parent,text){const p=document.createElement("p");p.textContent=text;parent.append(p);}
async function section(parent,type,s,active){
  const heading=document.createElement("h3");heading.textContent=type;parent.append(heading);
  try{
    const a=await period(type,s.current,active),b=await period(type,s.previous,active);
    if(!active())return;
    const matched=a.map(cur=>({cur,prev:b.find(r=>r.key===cur.key)})).filter(p=>p.prev);
    paragraph(parent,type==="Traffic"?"Channel traffic sources. Suppressed or unmatched rows are excluded.":"Up to 25 video/format rows ranked by views per queried window. Only rows present in every comparison window qualify. Gained subscribers here are video-attributed.");
    const diff=p=>Number.isFinite(p.cur.hours)&&Number.isFinite(p.prev.hours)?p.cur.hours-p.prev.hours:null;
    matched.sort((x,y)=>Math.abs(diff(y)??0)-Math.abs(diff(x)??0));
    paragraph(parent,matched.length+" matched · showing "+Math.min(8,matched.length)+". Prior → current.");
    for(const {cur,prev} of matched.slice(0,8)){
      paragraph(parent,(cur.format?cur.format+" · ":"")+cur.name+" · "+value(prev.views)+" → "+value(cur.views)+" views · "+value(prev.hours)+" → "+value(cur.hours)+" hours"+(type==="Videos"?" · "+value(prev.subs)+" → "+value(cur.subs)+" gained subscribers":""));
    }
    if(!matched.length)paragraph(parent,"No shared rows. Omitted rows have unknown counts.");
    if(type==="Videos"){
      const weekly=s.current.length===28;
      const decision=kpiDecision(kpiData(s,weekly),s,weekly,channelDecision(s,weekly));
      const target=decision.heading.split(" · ")[1];
      const candidate=matched.filter(p=>p.cur.format===target&&Number.isFinite(diff(p))&&diff(p)>=0&&p.cur.hours>0&&p.prev.hours>0).sort((x,y)=>y.cur.hours-x.cur.hours)[0];
      if(candidate)paragraph(parent,"Candidate for the proposed follow-up: "+candidate.cur.name+". It held "+value(candidate.prev.hours)+" → "+value(candidate.cur.hours)+" watch hours across the matched windows. Treat the topic as a test.");
      else if(target)paragraph(parent,"The matched sample has no "+target+" candidate with positive watch hours that held steady or rose in both periods. A specific follow-up topic is undetermined.");
    }
    if(type==="Traffic"&&matched.length){
      const lead=matched.find(p=>Number.isFinite(diff(p))&&Math.abs(diff(p))>1e-8);
      if(lead)paragraph(parent,"Among matched sources, "+lead.cur.name+" had the largest absolute watch-time change ("+signedValue(diff(lead))+" hours). This identifies where viewing changed; the reason remains open.");
    }
  }catch{if(active())paragraph(parent,type+" report unavailable for at least one period. Retry the comparison; the channel brief is still available.");}
}
export async function show(panel,s,active){
  if(cacheEpoch!==state.sessionEpoch){cache.clear();cacheEpoch=state.sessionEpoch;}
  panel.replaceChildren();
  if(!s?.now||!s.prior){paragraph(panel,"Both comparison periods need complete channel rows before details can be matched.");return;}
  const dates=a=>a.length>5?a.at(-1)+" – "+a[0]:a.join(", ");
  paragraph(panel,"Current "+dates(s.current)+" · Prior "+dates(s.previous)+(s.current.length===1?" (weekday average).":"."));
  const sections=["Traffic","Videos"].map(type=>{
    const node=document.createElement("section");panel.append(node);return section(node,type,s,active);
  });
  await Promise.all(sections);
}
