"use strict";
const measured=Number.isFinite;
const display=v=>v.toLocaleString("en-US",{maximumFractionDigits:2});
const signedValue=v=>(v>0?"+":"")+display(v);
function metricChange(current,prior){
  if(!measured(current)||!measured(prior))return "Incomplete coverage";
  const delta=current-prior;
  const relative=prior>0?signedValue(100*delta/prior)+"%":prior===0?"zero baseline":"negative baseline";
  return signedValue(delta)+" · "+relative+(prior>0&&prior<5?" · small baseline":"");
}
function trafficEvidence(snapshotList,id,summary){
  if(!id)return null;
  function period(dates,group,metric){
    if(!dates.length||!group)return null;
    const contiguous=dates.every((date,i)=>i===0||date===H78G05.shift(dates[i-1],-1));
    const ranges=contiguous?[[dates.at(-1),dates[0]]]:dates.map(d=>[d,d]);
    const result=new Map();
    for(const [start,end] of ranges){
      const snap=snapshotList.slice().reverse().find(p=>p.channelId===id&&p.range.start===start&&p.range.end===end&&p.freshness.observedThrough===end&&p.quality.traffic==="ok"&&p.trafficSources?.length&&p.dailySeries.points.length===(Date.parse(end)-Date.parse(start))/86400000+1&&p.dailySeries.points.every(q=>measured(q.value)));
      if(!snap)return null;
      const entries=snap.trafficSources;
      const expected=snap.totals[metric];
      if(new Set(entries.map(r=>r.name)).size!==entries.length||!measured(expected)||!entries.every(r=>measured(r[metric]))||Math.abs(entries.reduce((n,r)=>n+r[metric],0)-expected)>0.00001)return null;
      for(const row of entries){
        const item=result.get(row.name)||{views:0,count:0};
        item.views+=row[metric]/ranges.length; item.count++;result.set(row.name,item);
      }
    }
    const sum=[...result.values()].reduce((n,r)=>n+r.views,0);
    const channelTotal=metric==="views"?group.views:group.channel.estimatedMinutesWatched;
    if(!measured(channelTotal)||Math.abs(sum-channelTotal/(metric==="views"?1:60))>0.00001)return null;
    return new Map([...result].filter(([,r])=>r.count===ranges.length).map(([k,r])=>[k,r.views]));
  }
  const findings=[];
  for(const [metric,label] of [["views","views"],["watchTimeHours","watch hours"]]){
    const a=period(summary.current,summary.now,metric),b=period(summary.previous,summary.prior,metric);
    if(!a||!b)continue;
    const largest=[...a].filter(([k])=>b.has(k)).map(([name,v])=>({name,delta:v-b.get(name)})).sort((x,y)=>Math.abs(y.delta)-Math.abs(x.delta))[0];
    if(largest)findings.push(H78G05.escapeHTML(largest.name)+" changed by "+signedValue(largest.delta)+" "+label+" in matched channel snapshots.");
  }
  return findings.join(" ")||null;
}
function briefEvidence(s,weekly,pulls,id){
  const a=s.now,b=s.prior;
  const net=x=>measured(x?.subscribersGained)&&measured(x?.subscribersLost)?x.subscribersGained-x.subscribersLost:null;
  const hours=v=>measured(v)?v/60:null;
  const shorts=(g,k)=>g?.matches[k]?g.totals.SHORTS?.[k]:null;
  const metrics=[
    ["Views",a?.views,b?.views],
    ["Watch hours",hours(a?.channel.estimatedMinutesWatched),hours(b?.channel.estimatedMinutesWatched)],
    ["Net subscribers",net(a?.channel),net(b?.channel)],
    ["Shorts engaged views",shorts(a,"engagedViews"),shorts(b,"engagedViews")]
  ];
  const rows=metrics.map(([label,cur,prev])=>`<tr><th scope="row">${label}</th><td>${measured(cur)?display(cur):"—"}</td><td>${measured(prev)?display(prev):"—"}</td><td>${metricChange(cur,prev)}</td></tr>`).join("");
  const lines=[];
  function drivers(key,label,convert=x=>x){
    const netMetric=key==="net";
    const matches=g=>netMetric?g?.matches.subscribersGained&&g?.matches.subscribersLost:g?.matches[key];
    if(!matches(a)||!matches(b))return;
    const deltas=[];
    for(const [kind,name] of Object.entries(Briefing.formats)){
      const cur=a.totals[kind],prev=b.totals[kind];
      if(!cur&&!prev)continue;
      const x=netMetric?net(cur):cur?.[key],y=netMetric?net(prev):prev?.[key];
      if(!measured(x)||!measured(y))return;
      deltas.push({name,delta:convert(x-y)});
    }
    deltas.sort((x,y)=>y.delta-x.delta);
    const movers=deltas.filter(d=>Math.abs(d.delta)>1e-8);
    if(movers.length)lines.push(label+" · "+movers.map(d=>d.name+" "+signedValue(d.delta)).join(", ")+".");
  }
  drivers("views","Views");drivers("estimatedMinutesWatched","Watch hours",hours);drivers("net","Net subscribers");
  const sec=g=>{const m=shorts(g,"estimatedMinutesWatched"),v=shorts(g,"engagedViews");return measured(m)&&v>0?60*m/v:null;};
  const x=sec(a),y=sec(b);
  if(measured(x)&&measured(y))lines.push("Shorts watch time per engaged view averaged "+display(x)+" seconds versus "+display(y)+" previously.");
  const traffic=trafficEvidence(pulls||[],id,s);
  const hoursDown=measured(metrics[1][1])&&measured(metrics[1][2])&&metrics[1][1]<metrics[1][2];
  const next=!a||!b?"Check reporting coverage in Studio and compare again once both periods have daily rows.":hoursDown&&a?.views>b?.views?"Views rose while watch hours fell. In Studio, compare the top watch-time contributors in each period and check which uploads or streams lost hours.":"Open Studio for these dates and compare the biggest format changes against their traffic sources.";
  return `<h2>What changed</h2><table class="evidence"><thead><tr><th>Metric</th><th>Current</th><th>${weekly?"Prior":"Weekday avg."}</th><th>Change</th></tr></thead><tbody>${rows}</tbody></table>${!weekly&&s.previous.length<4?"<p>Partial weekday baseline · "+s.previous.length+" of 4 days reported.</p>":""}<h2>What drove the change</h2><p>${lines.join("<br>")||"Format contributions unavailable or flat. A contribution requires matching daily channel and format totals for that metric."}</p><h2>What to try next</h2><p>${next}</p><small>${traffic||"No comparable traffic-source breakdown for these dates. The source of the change is unverified."}</small>`;
}
if(typeof module!=="undefined")module.exports={metricChange,trafficEvidence};
