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
    return {views, hours:minutes===null?null:minutes/60, engagementTime:minutes!==null&&views>0?minutes*100/views:null, reported:rows.length===1};
  }
  function marketComparison(panel,data){
    table(panel,["Geography","Views","Watch hours","Watch minutes per 100 views"],data.map(({label,reading:x})=>[label,fmt(x.views,0),fmt(x.hours,2),fmt(x.engagementTime,1)]));
    add(panel,"p","These are viewer locations reported for your channel, not video language. YouTube may withhold low-volume data. Missing comparison groups are not zeros. Watch minutes per 100 views is a volume-normalized comparison, not a retention curve.");
    for(const [name,metric] of [["Views","views"],["Watch hours","hours"]]){
      const vals=data.map(x=>x.reading[metric]), peak=Math.max(1,...vals.filter(Number.isFinite));
      const fig=add(panel,"figure");fig.className="recon-bars";add(fig,"figcaption",name+" by reported viewer location");
      data.forEach((x,i)=>{
        const row=add(fig,"div");add(row,"span",x.label+" · "+fmt(vals[i],1));
        if(vals[i]!==null){const bar=add(row,"meter");bar.min=0;bar.max=peak;bar.value=vals[i];bar.setAttribute("aria-label",name+" "+x.label);}
      });
    }
    const [jp,us]=data.map(x=>x.reading);
    if(jp.reported&&us.reported&&jp.views>=30&&us.views>=30&&Number.isFinite(jp.engagementTime)&&Number.isFinite(us.engagementTime)) {
      const n=jp.engagementTime-us.engagementTime;
      if(Math.abs(n)>=10)add(panel,"p","Across this reporting window, Japan showed "+fmt(Math.abs(n),1)+(n>0?" more ":" fewer ")+"watch minutes per 100 views than the U.S. The mix of formats may explain part of that gap; test bilingual packaging before making a channel-wide change.");
      else add(panel,"p","Watch time per 100 views was similar across these markets. Neither shows a clear advantage on this measure.");
    } else add(panel,"p","There isn’t enough comparable data here to call one audience stronger.");
  }
  function openSection(kind,p){
    const out=p?.querySelector(".recon-result");if(!out)return;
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
        const note=add(out,"p","Loading matched country totals…");
        async function markets(days){
          const startDate=H78G05.shift(s.end,1-days);
          const countries=["JP","US"];
          try{
            const rows=rowsToObjects(await queryAnalytics({startDate,endDate:s.end,dimensions:"country",metrics:"views,estimatedMinutesWatched",sort:"-views",maxResults:200}));
            return {startDate,entries:countries.map((code,i)=>({label:i===0?"Japan":"United States",reading:marketResult(rows.filter(x=>x.country===code))})),available:true};
          }catch{return {startDate,entries:[],available:false};}
        }
        const first=await markets(28);
        if(!active())return;
        note.textContent=first.startDate+" to "+s.end+" · 28-day country totals";
        if(!first.available){add(out,"p","YouTube did not return the country reports. Try again after reconnecting.");return;}
        marketComparison(out,first.entries);
        if(first.entries.some(x=>!x.reading.reported||x.reading.views<30)){
          add(out,"p","Checking a separate 90-day window for more coverage…");
          const longer=await markets(90);
          if(!active())return;
          out.lastChild.remove();
          add(out,"h4","90-day comparison · "+longer.startDate+" to "+s.end);
          if(longer.available)marketComparison(out,longer.entries);
          else add(out,"p","Longer-range country report unavailable.");
        }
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
        const weakness=add(out,"p","Checking viewer retention for a concrete weakness…");
        (async()=>{
          try{
            const began=H78G05.shift(s.end,-27);
            const raw=rowsToObjects(await queryAnalytics({startDate:began,endDate:s.end,dimensions:"elapsedVideoTimeRatio",metrics:"audienceWatchRatio",filters:"video=="+top.video}));
            if(!active())return;
            const valid=raw.filter(x=>Number.isFinite(x.elapsedVideoTimeRatio)&&Number.isFinite(x.audienceWatchRatio));
            const nearest=x=>valid.slice().sort((a,b)=>Math.abs(a.elapsedVideoTimeRatio-x)-Math.abs(b.elapsedVideoTimeRatio-x))[0];
            const a=nearest(.05),b=nearest(.2);
            const good=(r,x)=>r&&Math.abs(r.elapsedVideoTimeRatio-x)<.03;
            if(good(a,.05)&&good(b,.2)&&a.audienceWatchRatio-b.audienceWatchRatio>=.12){
              const dur=titles[top.video]?.seconds,t=Number.isFinite(dur)?' (roughly '+Math.round(dur*.05)+'–'+Math.round(dur*.20)+' sec)':'';
              weakness.textContent="Weak spot: the watch ratio fell from "+fmt(a.audienceWatchRatio*100,0)+"% to "+fmt(b.audienceWatchRatio*100,0)+"% between 5% and 20% elapsed"+t+". Review that stretch for a setup or transition to tighten. This is where the drop occurred, not proof of its cause.";
            }else weakness.textContent="No clear early drop supported by the returned segments. Check the full curve before changing the intro. The watch-time rank alone doesn’t diagnose packaging.";
          }catch{if(active())weakness.textContent="YouTube did not return a retention curve for this check. The watch-time rank alone doesn’t diagnose a weakness.";}
        })();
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
        const found=add(out,"div");found.setAttribute("role","status");let pairTicket=0;
        go.onclick=async()=>{
          if(!active())return;
          go.disabled=true;found.textContent="Searching recent Gunpla uploads in the United States and Japan…";
          try{
            const current=reads[0]?.reader?.subscribers;
            const peers=await HangarBenchmark.discoverPeers(request,connected,current);
            if(!active())return;
            found.replaceChildren();
            if(!peers.length)add(found,"p","No matching channels with a public count under 1,000 were returned. This search isn’t exhaustive.");
            else {
              const baseline=reads[0]?.reader;
              const list=add(found,"ul");const match=add(found,"div");
              for(const p of peers){
                const li=add(list,"li");
                const link=add(li,"a",p.title||p.id);link.href="https://www.youtube.com/channel/"+p.id;link.target="_blank";link.rel="noopener noreferrer";
                add(li,"span"," · "+fmt(p.subscribers,0)+" subscribers · "+(p.country?"Declared country: "+(p.country==="US"?"United States":"Japan"):"Country not declared")+" · "+p.searchLanguages.map(x=>x==="ja"?"Japanese":"English (US)").join(" / ")+" search lead · "+p.matchedVideos+" matching "+(p.matchedVideos===1?"video":"videos")+" ");
                const choose=add(li,"button","Compare");choose.type="button";
                choose.onclick=async()=>{
                  const ticket=++pairTicket;choose.disabled=true;match.textContent="Loading public videos for "+(p.title||p.id)+"…";
                  try{
                    const reading=await HangarBenchmark.read(p.id,request,{maxPages:1});
                    if(!active()||ticket!==pairTicket)return;
                    match.replaceChildren();
                    add(match,"h3",(baseline?.title||"Your channel")+" vs. "+(reading.title||p.title||p.id));
                    const pairs=HangarBenchmark.agePairs(baseline,reading);
                    if(!pairs.length)add(match,"p","No comparable public view pairs returned in this scan. Try the direct channel comparison for raw counts.");
                    else table(match,["Format","Your video","Age (days)","Public views","Their video","Age (days)","Public views"],pairs.map(({a,b})=>[a.kind,a.title||a.id,fmt(a.ageDays,1),fmt(a.views,0),b.title||b.id,fmt(b.ageDays,1),fmt(b.views,0)]));
                    add(match,"p","Pairs are closest observed age within 3 days, each video used once. Videos aged 7–27 completed days; views are lifetime public counts at lookup, not historical first-week figures. Non-replays may mix Shorts and edits.");
                  }catch{if(active()&&ticket===pairTicket)match.textContent="Could not load public comparison for this channel.";}
                  finally{if(active())choose.disabled=false;}
                };
              }
            }
            add(found,"p","Public count under 1,000 and at least one relevant result in the previous 90 days. Search markets help discovery, not proof of creator or viewer location. Country is only shown when declared on the channel; results aren’t exhaustive.");

          }catch{if(active())found.textContent="Peer discovery is unavailable right now; public watchlist results are not affected.";}
          finally{if(active())go.disabled=false;}
        };
      }
    };
    const status=add(out,"p","Loading from YouTube…");status.setAttribute("role","status");
    read().then(()=>{if(active())status.remove();}).catch(()=>{if(active())status.textContent="That report isn’t available for these dates. Other Analyzer views still work.";});
  }
  function mount(panel,benchOnly=false){
    if(!panel||panel.hidden||panel.querySelector(".field-recon"))return;
    const p=add(panel,"section");p.id=benchOnly?"fieldReconCompetitor":"fieldRecon";p.className="card field-recon";
    add(p,"h2",benchOnly?"Leaders & similar-size creators":"Field Recon");
    add(p,"p",benchOnly?"Compare your public metrics with curated niche references, or discover similar-size channels.":"Featured content, viewer markets, and comparable channels.");
    for(const [kind,label] of (benchOnly?tags.filter(x=>x[0]==="bench"):tags)){
      const b=add(p,"button",label);b.type="button";b.className="btn";b.addEventListener("click",()=>openSection(kind,p));
    }
    const out=add(p,"div");out.className="recon-result";out.setAttribute("aria-live","polite");
  }
  return {mount,marketResult};
})();
