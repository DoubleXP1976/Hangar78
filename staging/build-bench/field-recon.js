"use strict";
const FieldRecon = (() => {
  const tags = [
    ["content","Video of the Week"],
    ["markets","Japan vs. United States"],
    ["bench","Benchmark channels"]
  ];
  let seq=0;
  const leaders=new Map();
  window.addEventListener("h78-session-ended",()=>leaders.clear());
  const isVideo=id=>typeof id==="string"&&/^[-_A-Za-z0-9]{11}$/.test(id);
  const award='<svg viewBox="0 0 40 40" fill="none" aria-hidden="true"><path d="M11 7h18v9c0 7-4 12-9 12s-9-5-9-12V7Zm0 3H5v4a7 7 0 0 0 7 7m17-11h6v4a7 7 0 0 1-7 7M20 28v6m-7 2h14M18 14h4m-2-2v4" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  async function featured(start,end,epoch,channel){
    const key=[epoch,channel,start,end].join("|");
    if(!leaders.has(key)){
      if(leaders.size>=8)leaders.delete(leaders.keys().next().value);
      const pending=(async()=>{
        const params=H78Coverage.selectorRequest(start,end);params.sort="-estimatedMinutesWatched";
        const result=rowsToObjects(await queryAnalytics(params));
        requireSession(epoch,channel);
        const rows=result.filter(r=>isVideo(r.video)&&Number.isFinite(r.estimatedMinutesWatched))
          .sort((a,b)=>b.estimatedMinutesWatched-a.estimatedMinutesWatched||((b.views??0)-(a.views??0)));
        const titles=await getVideoDurations(rows.slice(0,5).map(r=>r.video)).catch(()=>({}));
        requireSession(epoch,channel);
        return {rows,titles};
      })().catch(e=>{if(leaders.get(key)===pending)leaders.delete(key);throw e;});
      leaders.set(key,pending);
    }
    return leaders.get(key);
  }
  function featureCard(out,kind,top,meta){
    const card=add(out,"article");card.className="recon-feature";
    const thumb=add(card,"a");thumb.className="recon-cover";
    thumb.href="https://www.youtube.com/watch?v="+top.video;thumb.target="_blank";thumb.rel="noopener noreferrer";
    thumb.setAttribute("aria-label","Open "+(meta?.title||"featured video")+" on YouTube");
    const img=add(thumb,"img");img.loading="lazy";img.decoding="async";img.alt="";
    img.src="https://i.ytimg.com/vi/"+top.video+"/hqdefault.jpg";img.onerror=()=>img.remove();
    const body=add(card,"div");const label=add(body,"div");label.className="recon-award";label.innerHTML=award;
    add(label,"span",kind+" · TOP WATCH TIME");add(body,"h4",meta?.title||"Featured video");
    add(body,"p",fmt(top.estimatedMinutesWatched/60,2)+" watch hours · "+fmt(top.views,0)+" views");
  }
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
    const gate=++seq,epoch=state.sessionEpoch,connected=state.channelInfo?.id,weekly=view==="weekly";
    const active=()=>gate===seq&&epoch===state.sessionEpoch&&connected===state.channelInfo?.id&&out.isConnected;
    out.replaceChildren();
    const featureName=weekly?"Video of the Week":"Video of the Day";
    add(out,"h3",kind==="content"?featureName:tags.find(x=>x[0]===kind)?.[1]||"Field Recon");
    if(!connected){
      add(out,"p","Connect your read-only YouTube account to pull these reports. The live channel values aren’t simulated here.");
      return;
    }
    const s=report&&Briefing.summarize(report,weekly);
    if(kind!=="bench"&&!s?.end){add(out,"p","Wait for a completed reporting date before running this report.");return;}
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
        const start=weekly?H78G05.shift(s.end,-6):s.end;
        add(out,"p",(weekly?start+" to "+s.end+" · 7 calendar days ending on the latest reporting date":s.end+" · latest complete reporting day")+" (Pacific). Ranked by watch time, not a live rolling 24-hour feed.");
        const {rows,titles}=await featured(start,s.end,epoch,connected);
        if(!active())return;
        const top=rows[0];
        if(!top||top.estimatedMinutesWatched<=0){add(out,"p","No measured video-level watch time in this window. The weekly winner does not substitute for the daily winner.");return;}
        featureCard(out,weekly?"WEEKLY BUILD TROPHY":"DAILY BUILD TROPHY",top,titles[top.video]);
        const weakness=add(out,"p","Checking the winner’s recent retention for a concrete weakness…");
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
              weakness.textContent="28-day retention check: the watch ratio fell from "+fmt(a.audienceWatchRatio*100,0)+"% to "+fmt(b.audienceWatchRatio*100,0)+"% between 5% and 20% elapsed"+t+". Review that stretch for a setup or transition to tighten. This is where the drop occurred, not proof of its cause.";
            }else weakness.textContent="No clear early drop in the 28-day retention sample. Check the full curve before changing the intro. The watch-time rank alone doesn’t diagnose packaging.";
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
        const owner=state.channelInfo;
        const layout=add(out,"div");layout.className="bench-peer-layout";
        const baselineCard=add(layout,"article");baselineCard.className="bench-owner-card";
        const art=add(baselineCard,"div");art.className="bench-owner-art";art.setAttribute("aria-hidden","true");
        const fallback=add(art,"span","H78");fallback.className="bench-owner-fallback";
        const profile=add(baselineCard,"div");profile.className="bench-owner-profile";
        const text=add(profile,"div");text.className="bench-owner-identity";
        add(text,"p","HANGAR 78 / YOUR BASELINE").className="bench-kicker";
        add(text,"h3",owner?.title||"Your channel");
        const ownMetrics=add(baselineCard,"div");ownMetrics.className="bench-owner-metrics";
        const setMetric=(k,value)=>{
          const block=add(ownMetrics,"div");add(block,"span",k);add(block,"strong",Number.isFinite(value)?fmt(value,0):"—");
        };
        const paintOwnerMetrics=reader=>{
          ownMetrics.replaceChildren();
          setMetric("Public subscribers",reader?.subscribers??owner?.subscriberCount);
          setMetric("Lifetime public views",owner?.viewCount);
          setMetric("Public videos",owner?.videoCount);
        };
        paintOwnerMetrics(null);
        const image=(parent,raw,cls,before=null)=>{
          const safe=H78G05.safeThumbnail(raw);
          if(!safe)return null;
          const img=document.createElement("img");img.className=cls;img.alt="";img.decoding="async";
          img.addEventListener("error",()=>img.remove(),{once:true});
          parent.insertBefore(img,before);img.src=safe;return img;
        };
        const fallbackDesign=H78G05.channelBrandFallback(connected);
        const showBetter=(parent,raw,cls,before,old)=>{
          const safe=H78G05.safeThumbnail(raw);
          if(!safe||old?.src===safe)return old;
          const fresh=image(parent,safe,cls,before);
          if(fresh&&old){
            fresh.hidden=true;
            fresh.addEventListener("load",()=>{if(active()){parent.querySelectorAll("img."+cls).forEach(img=>{if(img!==fresh)img.remove();});fresh.hidden=false;}},{once:true});
          }
          return fresh;
        };
        const logo=image(profile,owner?.thumbnail||fallbackDesign.avatar,"bench-owner-avatar",text);
        if(logo&&fallbackDesign.avatar&&logo.src!==fallbackDesign.avatar){
          logo.addEventListener("error",()=>{if(active()&&!profile.querySelector(".bench-owner-avatar:not([hidden])"))image(profile,fallbackDesign.avatar,"bench-owner-avatar",text);},{once:true});
        }
        const banner=image(art,fallbackDesign.banner,"bench-owner-banner",fallback);
        const hydrateBranding=async()=>{
          try{
            const r=await request("channels.list",{id:connected,part:"snippet,brandingSettings",fields:"items(id,snippet(thumbnails),brandingSettings(image(bannerExternalUrl)))"});
            if(!active()||r?.items?.length!==1||r.items[0].id!==connected)return;
            const ch=r.items[0];
            showBetter(art,ch.brandingSettings?.image?.bannerExternalUrl,"bench-owner-banner",fallback,banner);
            const thumbnails=ch.snippet?.thumbnails;
            const preferred=["high","medium","default"].map(k=>H78G05.safeThumbnail(thumbnails?.[k]?.url)).find(Boolean);
            if(preferred!==H78G05.safeThumbnail(owner?.thumbnail))showBetter(profile,preferred,"bench-owner-avatar",text,logo);
          }catch{ /* Keep the current avatar/verified public fallback if artwork is unavailable. */ }
        };
        void hydrateBranding();
        const right=add(layout,"div");right.className="bench-peer-right";
        add(right,"h3","Reference channels");
        const reads=[];
        for(const c of sources){
          if(!active())return;
          try{reads.push({c,reader:await HangarBenchmark.read(c.id||c.handle,request,{maxPages:1})});}
          catch{reads.push({c,reader:null});}
        }
        if(!active())return;
        paintOwnerMetrics(reads[0]?.reader);
        const replay=reads[0]?.reader?.rows?.filter(x=>x.kind==="Live replay"&&x.views!=null).sort((a,b)=>a.ageDays-b.ageDays)[0];
        const ownReplay=add(baselineCard,"div");ownReplay.className="bench-owner-replay";
        add(ownReplay,"p","LATEST SAMPLED REPLAY").className="bench-kicker";
        if(replay){
          const link=add(ownReplay,"a",replay.title||"Watch sampled replay");link.href="https://www.youtube.com/watch?v="+encodeURIComponent(replay.id);link.target="_blank";link.rel="noopener noreferrer";
          add(ownReplay,"p",fmt(replay.views,0)+" views · "+fmt(replay.ageDays,1)+" days old");
        }else add(ownReplay,"p","No sampled replay");

        const grid=add(right,"div");grid.className="competitor-leaders-grid";
        for(const {c,reader} of reads.slice(1)){
          const card=add(grid,"article");card.className="competitor-leader";
          add(card,"p","GUNPLA REFERENCE").className="bench-kicker";
          add(card,"h4",reader?.title||c.label);
          add(card,"p",fmt(reader?.subscribers,0)+" subscribers");
          const footage=reader?.rows?.filter(x=>x.kind==="Live replay"&&x.views!=null).sort((a,b)=>a.ageDays-b.ageDays)[0];
          if(footage){const link=add(card,"a",footage.title||"Watch sampled replay");link.href="https://www.youtube.com/watch?v="+encodeURIComponent(footage.id);link.target="_blank";link.rel="noopener noreferrer";add(card,"p",fmt(footage.views,0)+" views · "+fmt(footage.ageDays,1)+" days old");}
          else add(card,"p","No sampled replay");
          if(c.lens)add(card,"p",c.lens).className="bench-coverage";
        }
        add(out,"p","Videos aged 7–27 days at this pull; shown views are lifetime public counts as of this pull, not a reconstructed first-week total. These individual samples are not matched rankings. Last 50 uploads sampled per channel. Competitor private CTR, retention, watch hours and viewer countries aren't available here.");
        const go=add(right,"button","Find channels closer to my size");
        go.type="button";go.className="btn h78-compare-btn";
        const found=add(right,"div");found.setAttribute("role","status");let pairTicket=0;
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
              add(found,"h3","Similar-size channels");
              const baseline=reads[0]?.reader;
              const list=add(found,"ul");list.className="h78-peer-list";const match=add(found,"div");
              for(const p of peers){
                const li=add(list,"li");
                const link=add(li,"a",p.title||p.id);link.href="https://www.youtube.com/channel/"+p.id;link.target="_blank";link.rel="noopener noreferrer";
                add(li,"span"," · "+fmt(p.subscribers,0)+" subscribers · "+(p.country?"Declared country: "+(p.country==="US"?"United States":"Japan"):"Country not declared")+" · "+p.searchLanguages.map(x=>x==="ja"?"Japanese":"English (US)").join(" / ")+" search lead · "+p.matchedVideos+" matching "+(p.matchedVideos===1?"video":"videos")+" ");
                const choose=add(li,"button","Compare");choose.type="button";choose.className="h78-compare-btn";
                choose.onclick=async()=>{
                  const ticket=++pairTicket;choose.disabled=true;match.textContent="Loading public videos for "+(p.title||p.id)+"…";
                  try{
                    const reading=await HangarBenchmark.read(p.id,request,{maxPages:1});
                    if(!active()||ticket!==pairTicket)return;
                    HangarCompareView.render(match,baseline,reading,{title:(baseline?.title||"Your channel")+" vs. "+(reading.title||p.title||p.id)});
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
    if(benchOnly)add(p,"p","FILE 06-B / GUNPLA PEER SCAN").className="bench-kicker";
    add(p,"h2",benchOnly?"Leaders & similar-size creators":"Field Recon");
    add(p,"p",benchOnly?"Compare your public metrics with curated niche references, or discover similar-size channels.":"Featured content and viewer markets.");
    for(const [kind,label] of (tags.filter(x=>benchOnly?x[0]==="bench":x[0]!=="bench"))){
      const b=add(p,"button",kind==="content"&&view==="daily"?"Video of the Day":label);b.type="button";b.className="btn";b.addEventListener("click",()=>openSection(kind,p));
    }
    const out=add(p,"div");out.className="recon-result";out.setAttribute("aria-live","polite");
    if(!benchOnly&&state.channelInfo)openSection("content",p);
  }
  return {mount,marketResult};
})();
