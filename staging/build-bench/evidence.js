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
function channelDecision(s,weekly){
  const a=s.now,b=s.prior;
  const period=weekly?"the next complete 28-day window":"the next reported matching weekday";
  const hold=(why)=>({heading:"Hold the current plan",why,action:"Keep the current mix until another comparable window is available.",judge:"Recheck channel views and watch hours on "+period+"."});
  if(!a||!b||(!weekly&&s.previous.length<2))return hold("Coverage is too thin to distinguish a repeatable change.");
  const current=a.channel.estimatedMinutesWatched,prior=b.channel.estimatedMinutesWatched;
  if(!measured(current)||!measured(prior)||!prior||!b.views)return hold("A missing watch-time measure or zero baseline prevents a meaningful comparison.");
  if(!weekly&&s.baselineHours?.length>1&&s.baselineHours.every(measured)&&current/60>=Math.min(...s.baselineHours)&&current/60<=Math.max(...s.baselineHours))return hold("Watch time is inside the observed range for your matched weekdays ("+display(Math.min(...s.baselineHours))+"–"+display(Math.max(...s.baselineHours))+" hours). One day inside that range gives little basis for a format change.");
  const viewDelta=a.views-b.views, hourDelta=(current-prior)/60;
  const why=viewDelta>0&&hourDelta<0?"More plays delivered fewer total watch hours. The additional viewing volume did not cover the lost viewing time.":viewDelta<0&&hourDelta>0?"Fewer plays delivered more total watch time. Viewing volume alone understates this period’s contribution.":hourDelta>0?"Viewers spent more time with the channel overall.":"Channel watch time "+(hourDelta<0?"fell.":"held steady.");
  const gain=a.channel.subscribersGained, priorGain=b.channel.subscribersGained, lost=a.channel.subscribersLost, priorLost=b.channel.subscribersLost;
  if(weekly&&[gain,priorGain,lost,priorLost].every(measured)&&gain>priorGain&&lost>priorLost&&gain-lost<priorGain-priorLost&&hourDelta>0){
    return {heading:"Improve · net subscribers",why:"Watch hours rose, but net subscribers fell to "+display(gain-lost)+" from "+display(priorGain-priorLost)+". You gained "+display(gain-priorGain)+" more subscribers and lost "+display(lost-priorLost)+" more. The channel report cannot identify which content led people to unsubscribe.",action:"Use Video of the Week to identify a repeatable topic with measured watch time. Test one clear, topic-specific reason to subscribe in the next comparable upload.",judge:"Compare channel subscribers gained and lost over the next complete 28-day window; track upload watch hours so the test does not sacrifice viewing time."};
  }
  if(!a.matches.estimatedMinutesWatched||!b.matches.estimatedMinutesWatched)return {...hold(why+" Format watch time has not reconciled."),action:"Compare matched traffic and video rows below before changing the content mix."};
  const parts=[];
  for(const [kind,name] of Object.entries(Briefing.formats)){
    const x=a.totals[kind],y=b.totals[kind];
    if(!x&&!y)continue;
    if(!measured(x?.estimatedMinutesWatched)||!measured(y?.estimatedMinutesWatched))return hold(why+" Format coverage is partial.");
    parts.push({kind,name,now:x.estimatedMinutesWatched/60,prior:y.estimatedMinutesWatched/60,delta:(x.estimatedMinutesWatched-y.estimatedMinutesWatched)/60});
  }
  parts.sort((x,y)=>hourDelta<0?x.delta-y.delta:y.delta-x.delta);
  const lead=parts[0];
  if(!lead||!hourDelta||!lead.delta)return hold(why);
  const improve=hourDelta<0;
  const experiment={VIDEO_ON_DEMAND:"test a follow-up to an upload that retained watch hours",LIVE_STREAM:"test a return to a stream topic that retained watch hours",SHORTS:"test a second Short on a topic that held engaged viewing time"};
  return {heading:(improve?"Improve":"Sustain")+" · "+lead.name,why:why+" "+lead.name+" contributed "+signedValue(lead.delta)+" watch hours to the channel’s "+signedValue(hourDelta)+"-hour change.",
    action:"For your next "+(lead.kind==="LIVE_STREAM"?"stream":lead.kind==="SHORTS"?"Short":"release")+", "+(experiment[lead.kind]||"revisit a topic with sustained viewing time")+". Use the matched videos below to choose a candidate.",
    judge:"Judge the test on "+period+": compare "+lead.name+" watch hours with "+display(lead.now)+" this period and "+display(lead.prior)+" in the baseline. A single comparison cannot establish the effect of the change."};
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
  const k=kpiData(s,weekly), rows=readingRows(k,s,weekly);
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
  const decision=kpiDecision(k,s,weekly,channelDecision(s,weekly));
  const gradeAllowed=!id||DERIVED_METRICS_APPROVED;
  const score=gradeAllowed?BenchScore.score(a,b,weekly||s.previous.length>=2):null;
  const observed=[
    ["Views",a?.views,b?.views,""],
    ["Watch hours",hours(a?.channel.estimatedMinutesWatched),hours(b?.channel.estimatedMinutesWatched)," h"],
    ["Subscribers gained",a?.channel.subscribersGained,b?.channel.subscribersGained,""],
    ["Subscribers lost",a?.channel.subscribersLost,b?.channel.subscribersLost,"",true]
  ];
  const stateOf=(v,p,reverse)=>!measured(v)||!measured(p)?["Not comparable","unknown"]:
    v===p?["Steady","same"]:v>p?[reverse?"Higher losses":"Up",reverse?"down":"up"]:[reverse?"Lower losses":"Down",reverse?"up":"down"];
  const tiles=observed.map(([label,v,p,unit,reverse])=>{
    const [state,kind]=stateOf(v,p,reverse);
    const value=x=>measured(x)?display(x)+unit:"Not reported";
    return `<article class="kpi-signal"><span>${label}</span><strong>${value(v)}</strong><small>Prior: ${value(p)}</small><b data-signal="${kind}">${state}</b></article>`;
  }).join("");
  const manual='<details class="bench-grade-help"><summary>Optional manual grade and scoring rules</summary><p>To calculate Hangar 78’s own grade, enter matched readings you’ve recorded separately. It’s not a YouTube grade. Views 25%, watch hours 40%, net subscribers 35%; 70 means unchanged. <a href="https://developers.google.com/youtube/terms/derived-metrics-policy">YouTube’s approval rules for automatic grades</a>.</p><form onsubmit="manualBenchScore(event)"><fieldset><legend>Manual score inputs</legend><label>Current views <input name="v1" type="number" min="0" required></label> <label>Prior views <input name="v0" type="number" min="0" required></label><label>Current watch hours <input name="h1" type="number" step="any" min="0" required></label> <label>Prior watch hours <input name="h0" type="number" step="any" min="0" required></label><label>Current net subs <input name="s1" type="number" required></label> <label>Prior net subs <input name="s0" type="number" required></label><button>Calculate</button> <output aria-live="polite"></output></fieldset></form></details>';
  const grade=`<section class="score-board" aria-labelledby="scoreTitle"><p class="bench-kicker">H78 / CHANNEL HEALTH</p><h2 id="scoreTitle">KPI scorecard</h2><div class="kpi-signals">${tiles}</div><small>Current vs. prior: reported YouTube Analytics values. The labels show direction, not an industry grade.</small>${score?.points==null?"":`<p class="bench-sample-grade"><b>${score.grade} · ${score.points}/100</b> · ${id?"Hangar 78 custom grade":"Synthetic demo grade"}</p>`}${id?manual:""}</section>`;
  const action=`<section class="bench-decision"><p class="bench-kicker">H78 / NEXT BUILD STEP</p><h2>${decision.heading}</h2><ol><li><b>What changed</b><p>${decision.why}</p></li><li><b>One test</b><p>${decision.action}</p></li><li><b>Measure</b><p>${decision.judge}</p></li></ol></section>`;
  return `<div class="manga-evidence-spread">${grade}${action}</div><table class="evidence"><thead><tr><th>Metric</th><th>Current</th><th>${weekly?"Prior":"Weekday avg."}</th><th>Change</th></tr></thead><tbody>${rows}</tbody></table><small>Analytics · — unavailable. ¹ Mean of reported daily averages. ² ${H78G05.escapeHTML(k.title)} · <span id="reachSource">${H78G05.escapeHTML(k.source)}</span>.</small><p id="reachReadStatus" role="status">${H78G05.escapeHTML(reachState)}</p>${!weekly&&s.previous.length<4?"<p>Partial weekday baseline · "+s.previous.length+" of 4 days reported.</p>":""}${kpiTools(k)}<details><summary>Observed format contributions</summary><p>${lines.join("<br>")||"Insufficient matched format evidence."}</p><small>${traffic||"Traffic attribution needs matched reports."}</small></details><button type="button" id="drillButton" onclick="openEvidence(this)">Compare traffic and videos</button><div id="drillResult" role="status"></div><details><summary>Sources / How we know</summary><p>The table compares observed channel totals. Format contributions use independent daily reports that sum to those totals. The proposed test is a hypothesis. The daily Analytics rows cannot diagnose thumbnails or individual video segments. Reach and retention require their separate sources. The packaging screen checks for equal impression volume and a decline larger than a rough two-count-error margin; audience mix can still shift. Analytics watch hours measure viewing time; qualified public hours are recorded separately under Earn.</p><p><a href="https://developers.google.com/youtube/analytics/channel_reports">YouTube channel report dimensions and combinations</a> · <a href="https://developers.google.com/youtube/analytics/metrics">Metric definitions and video-attributed subscribers</a> · <a href="https://support.google.com/youtube/answer/7628154">YouTube Help on impressions and CTR</a> · <a href="https://support.google.com/youtube/answer/72851">YouTube Partner Program eligibility</a></p></details>`;
}
if(typeof module!=="undefined")module.exports={metricChange,trafficEvidence,channelDecision};

function manualBenchScore(event){
  event.preventDefault();
  const f=event.target,e=f.elements;
  const values=i=>({views:e["v"+i].valueAsNumber,channel:{estimatedMinutesWatched:e["h"+i].valueAsNumber*60,subscribersGained:e["s"+i].valueAsNumber,subscribersLost:0}});
  const s=BenchScore.score(values(1),values(0),true);
  f.querySelector("output").textContent=s.grade?s.grade+" · "+s.points+"/100 (manual inputs)":"Enter six numbers.";
}
