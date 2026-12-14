"use strict";
const ContentLibrary=(()=>{
  let activeRequest=0;
  const h=H78G05.escapeHTML,postIds=/^[-_A-Za-z0-9]{11}$/;
  const fmt=n=>Number.isFinite(n)?n.toLocaleString("en-US",{maximumFractionDigits:1}):"—";
  function attachRetention(card,button,item,realEnd,live){
    const output=document.createElement("section");
    output.className="inventory-retention";output.id="retention-"+item.key;
    output.setAttribute("aria-label","Retention for "+item.label);output.hidden=true;
    button.type="button";button.setAttribute("aria-controls",output.id);button.setAttribute("aria-expanded","false");
    const heading=document.createElement("h3");heading.textContent="Retention: "+item.label;
    const controls=document.createElement("div"), dates=document.createElement("p"), status=document.createElement("p");
    status.setAttribute("role","status");
    const plot=document.createElement("div");plot.setAttribute("aria-label","Retention chart");
    const retries=document.createElement("button");retries.type="button";retries.textContent="Retry retention";retries.hidden=true;
    function step(label){const b=document.createElement("button");b.type="button";b.textContent=label;controls.append(b);return b;}
    const older=step("← Earlier 28 days"), newer=step("Later 28 days →");
    output.append(heading,controls,dates,status,plot,retries);
    card.append(button,output);
    let cursor=0,generation=0;
    const last=realEnd||H78G05.period(1).end;
    function errorMessage(error){
      const code=Number(error?.status||error?.result?.error?.code||error?.code);
      if(code===400)return "YouTube declined the retention query for this video or date range.";
      if(code===403||code===404)return "YouTube did not allow retention access for this video on the connected account.";
      if(code===401||/session expired/i.test(error?.message||""))return "Your Google session expired. Reconnect to view retention.";
      return "The retention request could not be completed.";
    }
    async function load(){
      const request=++generation;
      const active=()=>live()&&output.isConnected&&!output.hidden&&request===generation;
      if(!active())return;
      const end=H78G05.shift(last,cursor*-28), start=H78G05.shift(end,-27);
      dates.textContent=start+" to "+end+" (Pacific reporting dates)";
      const previousEnd=H78G05.shift(end,-28);
      older.disabled=!!item.date&&previousEnd<item.date;
      newer.disabled=cursor===0;
      plot.replaceChildren();retries.hidden=true;
      if(item.date&&end<item.date){status.textContent="This video was not published during this period.";return;}
      status.textContent="Loading YouTube audience retention…";
      try{
        const result=await queryAnalytics({startDate:start,endDate:end,dimensions:"elapsedVideoTimeRatio",metrics:"audienceWatchRatio",filters:"video=="+item.key});
        if(!active())return;
        const rows=H78ReachReporting.chartRows(rowsToObjects(result));
        if(!rows.length){
          status.textContent="YouTube returned no retention segments for this period. It may need more data.";
          retries.hidden=false;return;
        }
        const ceiling=Math.max(1,...rows.map(r=>r.y));
        const n="http://www.w3.org/2000/svg";
        const svg=document.createElementNS(n,"svg");
        svg.setAttribute("viewBox","0 0 288 96");svg.setAttribute("width","100%");svg.setAttribute("height","96");
        svg.setAttribute("role","img");svg.setAttribute("aria-label","Audience watch ratio for "+item.label+", "+start+" to "+end);
        const line=document.createElementNS(n,"polyline");
        line.setAttribute("fill","none");line.setAttribute("stroke","#55c4ff");line.setAttribute("stroke-width","2");
        line.setAttribute("points",rows.map(r=>[4+r.x*280,88-r.y*80/ceiling].join(",")).join(" "));
        svg.append(line);
        if(rows.length===1){
          const point=document.createElementNS(n,"circle");
          point.setAttribute("cx",4+rows[0].x*280);point.setAttribute("cy",88-rows[0].y*80/ceiling);
          point.setAttribute("r","3");point.setAttribute("fill","#55c4ff");svg.append(point);
        }
        const note=document.createElement("p");
        const early=H78ReachReporting.pairedPoint(rows,[]);
        note.textContent="Elapsed video: 0–100%. Scale: 0–"+fmt(ceiling*100)+"% watched."
          +(early?" At "+fmt(early.x*100)+"% elapsed, watch ratio was "+fmt(early.now*100)+"%.":"")
          +" Replays can lift the watch ratio above 100%.";
        plot.append(svg,note);status.textContent=rows.length+" reported segments.";
      }catch(e){if(active()){status.textContent=errorMessage(e);retries.hidden=false;}}
    }
    button.onclick=()=>{
      if(!live())return;
      output.hidden=!output.hidden;button.setAttribute("aria-expanded",String(!output.hidden));
      button.textContent=output.hidden?"Check retention":"Hide retention";
      if(output.hidden){++generation;return;}
      load();
    };
    retries.onclick=load;
    older.onclick=()=>{if(!older.disabled){++cursor;load();}};
    newer.onclick=()=>{if(cursor>0){--cursor;load();}};
  }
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
        attachRetention(card,btn,x,realEnd,live);
        list.append(card);
      }
    }catch{
      if(!live())return;
      panel.innerHTML=title+'<p role="status">Your recent videos could not be loaded. Reconnect if your Google session expired.</p><button id="contentRetry" type="button">Retry</button>';
      document.getElementById("contentRetry").onclick=render;
    }
  }
  return {render};
})();
