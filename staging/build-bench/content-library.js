"use strict";
const ContentLibrary=(()=>{
  let activeRequest=0;
  const h=H78G05.escapeHTML,postIds=/^[-_A-Za-z0-9]{11}$/;
  const fmt=n=>Number.isFinite(n)?n.toLocaleString("en-US",{maximumFractionDigits:1}):"—";
  async function render(){
    const panel=document.getElementById("contentLibrary");
    if(!panel)return;
    const request=++activeRequest,epoch=state.sessionEpoch,id=state.channelInfo?.id;
    const live=()=>view==="posts"&&request===activeRequest&&sessionActive(epoch,id);
    const title='<p class="bench-kicker">H78 / CONTENT INVENTORY</p><h1>My Content</h1>';
    if(!id){panel.innerHTML=title+'<p>Connect Hangar 78 to see your uploaded videos, Shorts and streams. No IDs or CSVs needed.</p>';return;}
    const playlist=state.channelInfo.uploadsPlaylistId;
    if(!playlist){panel.innerHTML=title+'<p>YouTube did not return an uploads playlist for this channel.</p>';return;}
    panel.innerHTML=title+'<p role="status">Loading your recent content…</p>';
    try{
      const end=Briefing.summarize(report||Briefing.fixture(),false)?.end;
      const realEnd=report&&end;
      const [latest,analytics]=await Promise.all([
        apiCallWithRetry(()=>gapi.client.youtube.playlistItems.list({part:"contentDetails,snippet",playlistId:playlist,maxResults:50})),
        realEnd?Promise.allSettled(["video","video,creatorContentType"].map(dimensions=>queryAnalytics({
          startDate:H78G05.shift(realEnd,-27),endDate:realEnd,dimensions,
          metrics:"views,estimatedMinutesWatched",sort:"-views",maxResults:200
        }).then(rowsToObjects))):Promise.resolve([])
      ]);
      if(!live())return;
      const totals=new Map();
      if(analytics[0]?.status==="fulfilled")for(const r of analytics[0].value)if(postIds.test(r.video||""))totals.set(r.video,r);
      const format=new Map();
      const names={VIDEO_ON_DEMAND:"Upload",SHORTS:"Short",LIVE_STREAM:"Live / replay"};
      if(analytics[1]?.status==="fulfilled")for(const r of analytics[1].value){
        if(!postIds.test(r.video||"")||!Number.isFinite(r.views)||r.views<=0||!names[r.creatorContentType])continue;
        if(!format.has(r.video))format.set(r.video,new Set());
        format.get(r.video).add(names[r.creatorContentType]);
      }
      const unique=new Set();
      const items=(latest.result?.items||[]).flatMap(item=>{
        const key=item.contentDetails?.videoId,label=item.snippet?.title;
        if(!postIds.test(key||"")||!label||/^(private|deleted) video$/i.test(label.trim())||unique.has(key))return [];
        unique.add(key);
        const data=totals.get(key);
        const date=(item.contentDetails?.videoPublishedAt||"").slice(0,10);
        const views=data?.views,mins=data?.estimatedMinutesWatched;
        return [{key,label,date,views,hours:Number.isFinite(mins)?mins/60:null,format:format.has(key)?[...format.get(key)].join(" + "):"Format not reported"}];
      });
      panel.innerHTML=title;
      const p=document.createElement("p");p.textContent=items.length+" recent items from your YouTube uploads playlist"+(realEnd?". Analytics through "+realEnd+".":"; performance reports are not ready.")+" An unreported value is not zero.";panel.append(p);
      if(!items.length){panel.insertAdjacentHTML("beforeend","<p>No recent published items were returned.</p>");return;}
      if(analytics.some(a=>a.status==="rejected"))panel.insertAdjacentHTML("beforeend","<p>A content report was unavailable. Missing metrics and format labels stay blank.</p>");
      const list=document.createElement("div"); list.className="inventory-grid"; panel.append(list);
      for(const x of items){
        const card=document.createElement("article");
        card.innerHTML='<p class="bench-kicker">'+h(x.format)+'</p><h2><a href="https://www.youtube.com/watch?v='+x.key+'" target="_blank" rel="noopener noreferrer">'+h(x.label)+'</a></h2><p>'+h(x.date||"Publication date unavailable")+'</p><dl><div><dt>28-day views</dt><dd>'+fmt(x.views)+'</dd></div><div><dt>28-day watch hours</dt><dd>'+fmt(x.hours)+'</dd></div></dl>';
        const btn=document.createElement("button");btn.textContent="Check retention";
        btn.onclick=()=>{
          if(!live()||!report)return;
          changeView("weekly");channelVideoChoices.set(x.key,x.label);selectKpiVideo(x.key);
          el("kpiTools")?.scrollIntoView({block:"start"});
        };
        card.append(btn);list.append(card);
      }
    }catch{
      if(!live())return;
      panel.innerHTML=title+'<p role="status">Your recent videos could not be loaded. Reconnect if your Google session expired.</p><button id="contentRetry" type="button">Retry</button>';
      document.getElementById("contentRetry").onclick=render;
    }
  }
  return {render};
})();
