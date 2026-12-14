"use strict";
const H78Stats=(()=>{
  const n=Number.isFinite;
  const num=v=>n(v)?v.toLocaleString("en-US",{maximumFractionDigits:1}):"Not reported";
  const windows=new Set([7,28,90]);
  let selection=28, seq=0,cache=new Map(), rendered="";
  const add=(p,t,txt,cl)=>{const e=document.createElement(t);e.textContent=txt||"";if(cl)e.className=cl;p.append(e);return e;};
  const specs=[
    ["Views","views"],["Watch hours","watchTimeHours"],
    ["Avg. view duration","avgViewDurationSec"],["Subscribers gained","subscribersGained"],
    ["Subscribers lost","subscribersLost"],["Likes","likes"]
  ];
  function span(end,length){
    if(!windows.has(length))throw Error("Unsupported period");
    return {current:{start:H78G05.shift(end,1-length),end},prior:{start:H78G05.shift(end,1-2*length),end:H78G05.shift(end,-length)}};
  }
  function findings(a,b){
    if(!a||!b)return [{heading:"Both periods are needed for a diagnosis",signal:"A channel report is unavailable.",next:"Retry the comparison before judging what changed."}];
    const paired=k=>n(a[k])&&n(b[k]);
    const report=(heading,k,label,next)=>paired(k)?{heading,signal:num(b[k])+" → "+num(a[k])+" "+label+" (prior → current).",next}:null;
    const [views,hours,duration]=["views","watchTimeHours","avgViewDurationSec"].map(k=>paired(k)?Math.sign(a[k]-b[k]):null);
    const audience=report("Reach · "+(views===1?"views rose":views===-1?"views fell":"views held"),"views","views",
      views===-1?"Use the traffic comparison to see which source fell. Test one change to the topic or packaging, then compare an equal window.":"Find the traffic source and video with the clearest gain before repeating the topic.");
    const depth=report("Viewing depth · "+(hours===1?"watch time rose":hours===-1?"watch time fell":"watch time held"),"watchTimeHours","watch hours",
      views===1&&hours===-1?"More plays yielded less viewing time. Compare the format mix and retention on similar videos before revising the hook."
        :hours===-1?"Compare average view duration and the mix of Shorts, uploads and live. A change in mix can move the channel average.":"Check which video earned the most time watched before picking a follow-up.");
    if(depth&&duration!==null)depth.signal+=" Average view duration: "+num(b.avgViewDurationSec)+" → "+num(a.avgViewDurationSec)+" sec.";
    const growth=paired("subscribersGained")||paired("subscribersLost")?{
      heading:"Subscriber movement",
      signal:(paired("subscribersGained")?"Gained: "+num(b.subscribersGained)+" → "+num(a.subscribersGained)+". ":"")+(paired("subscribersLost")?"Lost: "+num(b.subscribersLost)+" → "+num(a.subscribersLost)+".":""),
      next:"Compare both counts after your next upload cycle. The totals do not say why people subscribed or left."
    }:null;
    return [audience,depth,growth,report("Engagement · likes","likes","likes","Read alongside view counts and content mix. A total alone doesn't show whether viewers became more likely to like.")].filter(Boolean);
  }
  function table(p,cols,data){
    const wrap=add(p,"div","","stats-table");const t=add(wrap,"table");
    const h=add(add(t,"thead"),"tr");cols.forEach(c=>add(h,"th",c).scope="col");
    const b=add(t,"tbody");data.forEach(row=>{
      const tr=add(b,"tr");row.forEach((cell,i)=>{
        const td=add(tr,i===0?"th":"td");if(i===0)td.scope="row";
        if(typeof cell==="function")cell(td);else td.textContent=cell;
      });
    });
  }
  const labelDuration=v=>n(v)?num(v)+" sec":"Not reported";
  function pairBars(p,label,x,y,format=num){
    const row=add(p,"div","","stat-compare");add(row,"h3",label);
    const max=Math.max(1,n(x)?x:0,n(y)?y:0);
    [[x,"Current"],[y,"Prior"]].forEach(([v,period])=>{
      const line=add(row,"div","","stat-line");add(line,"span",period);add(line,"strong",format(v));
      if(n(v)&&v>=0){const m=add(line,"meter");m.min=0;m.max=max;m.value=v;m.setAttribute("aria-label",label+" "+period);}
    });
  }
  function render(container,data){
    container.replaceChildren();
    const spread=add(container,"div","","manga-stats-spread");
    const read=add(spread,"section","","stats-read");
    add(read,"p","CHANNEL READOUT","bench-kicker");add(read,"h2","What changed and what to try");
    const readings=findings(data.a,data.b);
    const summary=add(read,"div","","stats-readout-grid");
    for(const finding of readings){
      const card=add(summary,"article");add(card,"h3",finding.heading);add(card,"p",finding.signal);
      const action=add(card,"p");add(action,"b","Next check: ");action.append(document.createTextNode(finding.next));
    }
    if(!readings.length)add(read,"p","YouTube did not report comparable channel totals for these dates.");
    const rail=add(spread,"section","","manga-stats-rail");
    add(rail,"h2","Metric panels");
    const windows=add(rail,"p",data.periods.current.start+" to "+data.periods.current.end+" versus "+data.periods.prior.start+" to "+data.periods.prior.end+" · Pacific reporting dates","stats-dates");
    windows.setAttribute("role","note");
    const grid=add(rail,"div","","stats-grid");
    for(const [label,k] of specs)pairBars(grid,label,data.a?.[k],data.b?.[k],k==="avgViewDurationSec"?labelDuration:num);
    const traffic=add(container,"section","","manga-stats-story");
    add(traffic,"h2","Traffic sources · by reported watch time");
    const latest=(data.trafficA||[]).filter(r=>n(r.watchTimeHours)).slice().sort((a,b)=>b.watchTimeHours-a.watchTimeHours).slice(0,5);
    const prior=new Map((data.trafficB||[]).map(r=>[r.name,r]));
    if(latest.length){
      const trafficGrid=add(traffic,"div","","stats-grid");
      for(const r of latest)pairBars(trafficGrid,r.name,r.watchTimeHours,prior.get(r.name)?.watchTimeHours,v=>n(v)?num(v)+" h":"Not reported");
      const changes=latest.filter(r=>n(prior.get(r.name)?.watchTimeHours)).sort((a,b)=>Math.abs(b.watchTimeHours-prior.get(b.name).watchTimeHours)-Math.abs(a.watchTimeHours-prior.get(a.name).watchTimeHours));
      const moved=changes.find(r=>r.watchTimeHours!==prior.get(r.name).watchTimeHours);
      if(moved)add(traffic,"p",moved.name+" moved most among the displayed sources with two readings: "+num(prior.get(moved.name).watchTimeHours)+" → "+num(moved.watchTimeHours)+" watch hours. Review a comparable upload before changing its packaging.");
    }
    else add(traffic,"p","YouTube did not provide a current traffic breakdown for this window.");
    add(traffic,"p","Absent traffic sources are not zero. This ranks reported rows; it doesn’t attribute the entire channel’s change.","stats-dates");
    const videos=add(container,"section","","manga-stats-story");
    add(videos,"h2","Videos to look at next");
    if(data.videos?.length)table(videos,["Video","Watch hours","Views"],data.videos.map(r=>[
      td=>{if(!/^[-_A-Za-z0-9]{11}$/.test(r.video)){td.textContent=r.title||"Title unavailable";return;}const a=add(td,"a",r.title||"Open video");a.href="https://www.youtube.com/watch?v="+r.video;a.target="_blank";a.rel="noopener noreferrer";},
      num(n(r.estimatedMinutesWatched)?r.estimatedMinutesWatched/60:null),num(r.views)
    ]));
    else add(videos,"p","No ranked video rows returned for this window.");
    add(videos,"p","These are reported video results for the selected dates, not lifetime view counts or a performance grade.","stats-dates");
  }
  async function mount(panel,retry=false){
    if(!panel)return;
    const epoch=state.sessionEpoch,id=state.channelInfo?.id;
    const end=id&&report&&Briefing.summarize(report,false)?.end;
    if(!end){
      panel.textContent=id?"Waiting for the latest completed YouTube reporting day…":"Connect your channel to see matched-period Stats and the next action supported by your numbers.";
      rendered="";return;
    }
    const key=[epoch,id,end,selection].join("|");
    if(!retry&&rendered===key)return;
    rendered=key;const token=++seq,active=()=>token===seq&&view==="details"&&sessionActive(epoch,id)&&panel.isConnected;
    panel.replaceChildren();
    const chooser=add(panel,"div","","stats-toggle");chooser.setAttribute("role","group");chooser.setAttribute("aria-label","Compare period");
    for(const d of windows){
      const b=add(chooser,"button",d+" days");b.type="button";b.setAttribute("aria-pressed",String(d===selection));b.onclick=()=>{selection=d;mount(panel);panel.querySelector('button[aria-pressed="true"]')?.focus();};
    }
    const result=add(panel,"div","","stats-diagnostic-result");result.setAttribute("aria-live","polite");
    const periods=span(end,selection);
    if(cache.has(key)&&!retry){render(result,cache.get(key));return;}
    add(result,"p","Loading current and prior reports from YouTube…");
    const optional=fn=>Promise.resolve().then(fn).catch(()=>null);
    const {current,prior}=periods;
    const [a,b,trafficA,trafficB,videos]=await Promise.all([
      optional(()=>fetchPeriodTotals(current.start,current.end)),optional(()=>fetchPeriodTotals(prior.start,prior.end)),
      optional(()=>fetchTrafficSources(current.start,current.end)),optional(()=>fetchTrafficSources(prior.start,prior.end)),
      optional(async()=>{
        const res=await queryAnalytics({startDate:current.start,endDate:current.end,dimensions:"video",metrics:"views,estimatedMinutesWatched",sort:"-estimatedMinutesWatched",maxResults:5});
        const rows=rowsToObjects(res).filter(r=>/^[-_A-Za-z0-9]{11}$/.test(r.video||"")&&n(r.estimatedMinutesWatched));
        const meta=await optional(()=>getVideoDurations(rows.map(r=>r.video)));
        return rows.map(r=>({...r,title:meta?.[r.video]?.title}));
      })
    ]);
    if(!active()){if(token===seq)rendered="";return;}
    const data={a,b,trafficA,trafficB,videos,periods};
    if(a&&b)cache.set(key,data);
    render(result,data);
    const refresh=add(result,"button","Refresh comparison");refresh.type="button";refresh.onclick=()=>mount(panel,true);
  }
  function reset(){seq++;cache.clear();rendered="";selection=28;}
  return {mount,findings,span,reset};
})();
if(typeof module!=="undefined")module.exports=H78Stats;
