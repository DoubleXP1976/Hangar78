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
    let entries; // Use the same video-only report in both windows; older snapshots can split each video across formats.
    if(!entries){
      const response=await queryAnalytics({startDate:start,endDate:end,dimensions:"video",metrics:"views,estimatedMinutesWatched,subscribersGained",sort:"-views",maxResults:25});
      if(!active())throw Error("View changed");
      const titles=new Map(snaps.flatMap(p=>p.videos.map(v=>[v.id,v.title])));
      const result=rowsToObjects(response).filter(r=>/^[-_A-Za-z0-9]{11}$/.test(r.video||""));
      const ids=[...new Set(result.map(r=>r.video))].filter(v=>!titles.has(v));
      if(ids.length){
        try{const metadata=await getVideoDurations(ids);for(const [id,m] of Object.entries(metadata))titles.set(id,m.title);}catch{/* IDs still identify matched videos. */}
      }
      entries=result.map(r=>({id:r.video,title:titles.get(r.video)||r.video,views:r.views,watchTime:Number.isFinite(r.estimatedMinutesWatched)?r.estimatedMinutesWatched/60:null,subs:r.subscribersGained}));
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
    const prior=new Map(b.map(r=>[r.key,r]));
    const matched=a.filter(cur=>prior.has(cur.key)).map(cur=>({cur,prev:prior.get(cur.key)}));
    paragraph(parent,type==="Traffic"?"Channel traffic sources reported in both windows. Unmatched rows aren't treated as zero.":"Videos reported in both windows. Each video query samples up to 25 videos ranked by views; not a complete inventory.");
    if(!matched.length){paragraph(parent,"No shared rows. Omitted rows have unknown counts.");return;}
    const diff=(p,k)=>Number.isFinite(p.cur[k])&&Number.isFinite(p.prev[k])?p.cur[k]-p.prev[k]:null;
    const barTools=document.createElement("div");barTools.className="h78-chart-toggles";barTools.setAttribute("role","group");barTools.setAttribute("aria-label",type+" chart metric");parent.append(barTools);
    const chart=document.createElement("div");chart.className="h78-report-chart";parent.append(chart);
    const controls=[];
    function draw(k){
      controls.forEach(([btn,key])=>btn.setAttribute("aria-pressed",String(k===key)));
      chart.replaceChildren();
      const sorted=matched.filter(p=>diff(p,k)!==null).sort((x,y)=>Math.abs(diff(y,k))-Math.abs(diff(x,k)));
      const shown=sorted.slice(0,8), peak=Math.max(1,...shown.flatMap(p=>[p.cur[k],p.prev[k]]));
      paragraph(chart,shown.length+" of "+matched.length+" matched · "+(k==="hours"?"watch hours":"views")+" · biggest changes first");
      if(!shown.length)paragraph(chart,"No measured values for both windows.");
      for(const {cur,prev} of shown){
        const card=document.createElement("article");chart.append(card);
        const title=document.createElement("h4");title.textContent=cur.name;card.append(title);
        for(const [label,num] of [["Prior",prev[k]],["Current",cur[k]]]){
          const line=document.createElement("div");line.className="h78-report-line";line.dataset.current=String(label==="Current");card.append(line);
          const name=document.createElement("span");name.textContent=label;line.append(name);
          const track=document.createElement("span");track.className="h78-report-track";track.setAttribute("aria-hidden","true");line.append(track);
          const fill=document.createElement("i");fill.style.width=(100*num/peak)+"%";track.append(fill);
          const count=document.createElement("strong");count.textContent=value(num);line.append(count);
        }
      }
      const lead=sorted.find(p=>diff(p,k)!==0);
      if(!lead){paragraph(chart,"No measured change to act on in these matched rows.");return;}
      const unit=k==="hours"?" watch hours":" views", name=lead.cur.name;
      paragraph(chart,"Biggest move: "+name+" went from "+value(lead.prev[k])+" to "+value(lead.cur[k])+unit+".");
      if(type==="Videos"){
        paragraph(chart,diff(lead,k)>0?"Try next: make one follow-up to “"+name+".” Compare "+(k==="hours"?"watch time":"views")+" at the same age with a similar upload."
          :"Try next: check the early retention of “"+name+"” against a similar video before changing its opening or packaging.");
      }else {
        const source=name.toLowerCase();
        const tip=source.includes("search")?"Try one searchable kit name and a clear build outcome in the next comparable upload’s title."
          :source.includes("short")?"Test one Short that shows the finished build first and compare its results with a similar Short."
          :source.includes("external")?"Check which share or embed brought viewers before repeating that promotion."
          :source.includes("browse")||source.includes("suggest")?"Test one clearer thumbnail promise on your next comparable upload."
          :"Check which videos changed in the chart below, then repeat or revise one comparable upload.";
        paragraph(chart,"Try next: "+tip+" Recheck this source over the next equal window. The chart shows where activity changed, not what caused it.");
      }
    }
    for(const [label,key] of [["Watch hours","hours"],["Views","views"]]){
      const btn=document.createElement("button");btn.type="button";btn.textContent=label;btn.onclick=()=>draw(key);barTools.append(btn);controls.push([btn,key]);
    }
    draw("hours");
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
