"use strict";
const FieldRecon = (() => {
  const tags = [
    ["content","Video of the Week"],
    ["markets","Japan vs. United States"],
    ["bench","Benchmark channels"]
  ];
  let seq=0;
  function add(p,tag,txt) {
    const x=document.createElement(tag);
    if(txt!=null)x.textContent=txt;
    p.append(x);return x;
  }
  function table(panel,head,body) {
    const scroll=add(panel,"div");scroll.style.overflowX="auto";
    const t=add(scroll,"table");
    const hr=add(add(t,"thead"),"tr");
    head.forEach(x=>{add(hr,"th",x).scope="col";});
    const tb=add(t,"tbody");
    body.forEach(rows=>{const tr=add(tb,"tr"); rows.forEach(x=>add(tr,"td",x));});
    return t;
  }
  const fmt=(n,d=1)=>Number.isFinite(n)?n.toLocaleString("en-US",{maximumFractionDigits:d}):"Not available";
  function sum(rs,key){
    if(!rs.length||!rs.every(r=>typeof r[key]==="number"&&Number.isFinite(r[key])))return null;
    return rs.reduce((n,r)=>n+r[key],0);
  }
  function elapsedLabel(seconds){return Number.isFinite(seconds)?fmt(seconds,0)+" sec":"Not available";}
  function marketResult(rows){
    const views=sum(rows,"views"),minutes=sum(rows,"estimatedMinutesWatched");
    return {views, hours:minutes===null?null:minutes/60, engagementTime:minutes!==null&&views>0?minutes*100/views:null, days:rows.length};
  }
  function marketComparison(panel,data){
    table(panel,["Geography","Views","Watch hours","Watch minutes per 100 views","Reporting rows"],data.map(({label,reading:x})=>[label,fmt(x.views,0),fmt(x.hours,2),fmt(x.engagementTime,1),fmt(x.days,0)]));
    add(panel,"p","These are viewer locations reported for your channel, not video language. YouTube may withhold low-volume data. Missing dates or comparison groups are not zeros. Watch minutes per 100 views is a volume-normalized comparison, not a retention curve.");
    for(const [name,metric] of [["Views","views"],["Watch hours","hours"]]){
      const vals=data.map(x=>x.reading[metric]), peak=Math.max(1,...vals.filter(Number.isFinite));
      const fig=add(panel,"figure");fig.className="recon-bars";add(fig,"figcaption",name+" by reported viewer location");
      data.forEach((x,i)=>{
        const row=add(fig,"div");add(row,"span",x.label+" · "+fmt(vals[i],1));
        if(vals[i]!==null){const bar=add(row,"meter");bar.min=0;bar.max=peak;bar.value=vals[i];bar.setAttribute("aria-label",name+" "+x.label);}
      });
    }
    const [jp,us]=data.map(x=>x.reading);
    if(jp.days>=21&&us.days>=21&&jp.views>=30&&us.views>=30&&Number.isFinite(jp.engagementTime)&&Number.isFinite(us.engagementTime)) {
      const n=jp.engagementTime-us.engagementTime;
      if(Math.abs(n)>=10)add(panel,"p","In these reported rows, Japan showed "+fmt(Math.abs(n),1)+(n>0?" more ":" fewer ")+"watch minutes per 100 views than the U.S. The mix of formats may explain part of that gap; test bilingual packaging before making a channel-wide change.");
    } else add(panel,"p","There isn’t enough comparable data here to call one audience stronger.");
  }
  function openSection(kind){
    const p=document.getElementById("fieldRecon"),out=p?.querySelector(".recon-result");if(!out)return;
    const gate=++seq,epoch=state.sessionEpoch,connected=state.channelInfo?.id;
    const active=()=>gate===seq&&epoch===state.sessionEpoch&&connected===state.channelInfo?.id&&out.isConnected;
    out.replaceChildren();add(out,"h3",tags.find(x=>x[0]===kind)?.[1]||"Field Recon");
    if(!connected){
      add(out,"p","Connect your read-only YouTube account to pull these reports. The live channel values aren’t simulated here.");
      return;
    }
    const s=report&&Briefing.summarize(report,true);
    if(!s?.end){add(out,"p","Wait for a completed reporting date before running this report.");return;}
    const read=async()=>{
      if(kind==="markets"){
        const start=H78G05.shift(s.end,-27);
        add(out,"p",start+" to "+s.end+" (YouTube reporting dates)");
        const all=await Promise.allSettled(H78Coverage.countryRequests(start,s.end).map(async x=>({label:x.country==="JP"?"Japan":"United States",reading:marketResult(rowsToObjects(await queryAnalytics(x.params)))})));
        if(!active())return;
        marketComparison(out,all.map((x,i)=>x.status==="fulfilled"?x.value:{label:i===0?"Japan":"United States",reading:marketResult([])}));
      }else if(kind==="content"){
        const start=H78G05.shift(s.end,-6);
        add(out,"p",start+" to "+s.end+" · Ranked by watch time in the returned sample.");
        const params=H78Coverage.selectorRequest(start,s.end); params.sort="-estimatedMinutesWatched";
        const rows=rowsToObjects(await queryAnalytics(params)).filter(r=>/^[\w-]{11}$/.test(r.video||"")&&Number.isFinite(r.estimatedMinutesWatched));
        if(!active())return;
        const top=rows[0];
        if(!top||top.estimatedMinutesWatched<=0){add(out,"p","No measured video-level watch time in the returned rows.");return;}
        const titles=await getVideoDurations(rows.map(x=>x.video));
        if(!active())return;
        add(out,"h4",titles[top.video]?.title||"Highest measured watch time");
        add(out,"p","Strength: generated "+fmt(top.estimatedMinutesWatched/60,2)+" watch hours, the highest in this ranked sample.");
        add(out,"p","What’s not established: a packaging or retention weakness. The watch-time ranking alone doesn’t tell us why viewers clicked or where they left.");
        const get=add(out,"button","Open this video’s retention");get.type="button";
        get.onclick=()=>{
          if(!active())return;
          if(titles[top.video]?.title)channelVideoChoices.set(top.video,titles[top.video].title);
          chosenVideo=top.video;curveRead=null; ++curveGeneration;
          drawBrief();
          const tools=el("kpiTools"); if(!tools)return;
          tools.open=true; const button=tools.querySelector('button[onclick^="fetchCurve("]');
          if(button)fetchCurve(button); tools.scrollIntoView({block:"nearest"});
        };
        table(out,["From this ranked sample","Watch hours","Views"],rows.slice(0,5).map(x=>[titles[x.video]?.title||"Video title unavailable",fmt(x.estimatedMinutesWatched/60,2),fmt(x.views,0)]));
      } else if(kind==="bench"){
        add(out,"p","Editorial references, not a global ranking. Comparison uses public data only, with the same age range and the verified replay category.");
        const sources=[{id:connected,label:"Your channel"},...HangarBenchmark.leaders];
        const request=async(path,params)=>{
          if(!active())throw Error("Report changed");
          const method=path.split(".")[0];
          const r=await apiCallWithRetry(()=>gapi.client.youtube[method].list(params),0,epoch);
          return r.result;
        };
        const reads=[];
        for(const c of sources){
          if(!active())return;
          try{reads.push({c,reader:await HangarBenchmark.read(c.id||c.handle,request,{maxPages:1})});}
          catch{reads.push({c,reader:null});}
        }
        if(!active())return;
        table(out,["Channel","Subscribers","Median public replay views","Replay sample","What to study"],reads.map(({c,reader})=>{
          const g=reader?.groups?.["Live replay"];
          return [reader?.title||c.label,fmt(reader?.subscribers,0),fmt(g?.medianLifetimeViews,0),g?fmt(g.countWithViews,0):"Not available",c.lens||"Your baseline"];
        }));
        add(out,"p","Videos aged 7–27 days at this pull; shown views are lifetime public counts as of this pull, not a reconstructed first-week total. At least 3 public replay counts are needed. Last 50 uploads sampled per channel. Competitor private CTR, retention, watch hours and viewer countries aren't available here.");
        const go=add(out,"button","Find channels closer to my size");
        go.type="button";go.className="btn";
        const found=add(out,"div");found.setAttribute("role","status");
        go.onclick=async()=>{
          if(!active())return;
          go.disabled=true;found.textContent="Searching recent English and Japanese Gunpla uploads…";
          try{
            const current=reads[0]?.reader?.subscribers;
            const peers=await HangarBenchmark.discoverPeers(request,connected,current);
            if(!active())return;
            found.replaceChildren();
            if(!peers.length)add(found,"p","No verified peer passed both the size and recent-topic checks in this search. It isn’t an exhaustive search.");
            else {
              const pair=[];
              for(const p of peers){
                if(!active())return;
                let reading;
                try{reading=await HangarBenchmark.read(p.id,request,{maxPages:1});}catch{}
                pair.push({p,reading});
              }
              if(!active())return;
              const replay=x=>x?.groups?.["Live replay"];
              const baseline=reads[0]?.reader;
              table(found,["Candidate","Public subscribers","Median public replay views","Replay sample"],[
                [baseline?.title||"Your channel",fmt(baseline?.subscribers,0),fmt(replay(baseline)?.medianLifetimeViews,0),fmt(replay(baseline)?.countWithViews,0)],
                ...pair.map(({p,reading})=>[p.title||p.id,fmt(p.subscribers,0),fmt(replay(reading)?.medianLifetimeViews,0),fmt(replay(reading)?.countWithViews,0)])
              ]);
            }
            add(found,"p","Candidates are 0.5–5× your public subscriber count, with at least two distinct matched videos in the bounded 90-day search. Search language is not viewer location. Results are leads, not global ranks.");
          }catch{if(active())found.textContent="Peer discovery is unavailable right now; public watchlist results are not affected.";}
          finally{if(active())go.disabled=false;}
        };
      }
    };
    const status=add(out,"p","Loading from YouTube…");status.setAttribute("role","status");
    read().then(()=>{if(active())status.remove();}).catch(()=>{if(active())status.textContent="That report isn’t available for these dates. Other Analyzer views still work.";});
  }
  function mount(panel){
    if(!panel||panel.hidden||document.getElementById("fieldRecon"))return;
    const p=add(panel,"section");p.id="fieldRecon";p.className="card";
    add(p,"h2","Field Recon");
    add(p,"p","Featured content, viewer markets, and comparable channels.");
    for(const [kind,label] of tags){
      const b=add(p,"button",label);b.type="button";b.className="btn";b.addEventListener("click",()=>openSection(kind));
    }
    const out=add(p,"div");out.className="recon-result";out.setAttribute("aria-live","polite");
  }
  return {mount,marketResult};
})();
