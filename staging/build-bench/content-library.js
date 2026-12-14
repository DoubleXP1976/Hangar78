"use strict";
const ContentLibrary=(()=>{
  let activeRequest=0, selected="all", sort="recent";
  window.addEventListener("h78-session-ended",()=>{selected="all";sort="recent";});
  const head='<header class="runner-hero"><div><p class="bench-kicker">HANGAR 78 · BUILD BENCH / 03</p><h1>My Content</h1></div><img src="strike-freedom-header.webp?r=9" alt="" width="275" height="90"></header>';
  function thumbnail(item,id){
    const preset=item?.snippet?.thumbnails;
    for(const option of ["maxres","standard","high","medium","default"]){
      try{
        const u=new URL(preset?.[option]?.url||"");
        if(u.protocol==="https:"&&u.hostname==="i.ytimg.com"&&!u.port&&!u.username&&!u.password&&u.pathname.startsWith("/vi/"+id+"/"))return u.href;
      }catch{}
    }
    return "https://i.ytimg.com/vi/"+id+"/hqdefault.jpg";
  }
  function create(tag,cl,txt){const el=document.createElement(tag);if(cl)el.className=cl;if(txt!=null)el.textContent=txt;return el;}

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
    const title=head;
    if(!id){panel.innerHTML=title+'<p>Connect Hangar 78 to see your uploaded videos, Shorts and streams. No IDs or CSVs needed.</p>';return;}
    const playlist=state.channelInfo.uploadsPlaylistId;
    if(!playlist){panel.innerHTML=title+'<p>YouTube did not return an uploads playlist for this channel.</p>';return;}
    panel.innerHTML=title+'<p role="status">Loading your recent content…</p>';
    try{
      const end=report&&Briefing.summarize(report,false)?.end;
      const realEnd=report&&end;
      const latest=await apiCallWithRetry(()=>gapi.client.youtube.playlistItems.list({part:"contentDetails,snippet",playlistId:playlist,maxResults:50}));
      if(!live())return;
      const returned=[...new Set((latest.result?.items||[]).map(item=>item.contentDetails?.videoId).filter(id=>postIds.test(id||"")))];
      const dateRange=realEnd?{startDate:H78G05.shift(realEnd,-27),endDate:realEnd}:null;
      const analytics=dateRange&&returned.length?await Promise.allSettled([
        queryAnalytics({...dateRange,dimensions:"video",metrics:"views,estimatedMinutesWatched",sort:"-views",maxResults:200}).then(rowsToObjects),
        queryAnalytics({...dateRange,dimensions:"video,creatorContentType",filters:"video=="+returned.join(","),metrics:"views",sort:"-views",maxResults:200}).then(rowsToObjects),
        apiCallWithRetry(()=>gapi.client.youtube.videos.list({part:"liveStreamingDetails",id:returned.join(",")})).then(v=>v.result?.items||[])
      ]):[];
      if(!live())return;
      const totals=new Map();
      if(analytics[0]?.status==="fulfilled")for(const r of analytics[0].value)if(postIds.test(r.video||""))totals.set(r.video,r);
      const format=new Map();
      const names={VIDEO_ON_DEMAND:"Upload",SHORTS:"Short",LIVE_STREAM:"Live / replay"};
      if(analytics[1]?.status==="fulfilled")for(const r of analytics[1].value){
        const kind=names[H78Coverage.token(r.creatorContentType).type];
        if(!postIds.test(r.video||"")||!kind||!Number.isFinite(r.views)||r.views<=0)continue;
        if(!format.has(r.video))format.set(r.video,new Set());
        format.get(r.video).add(kind);
      }
      if(analytics[2]?.status==="fulfilled")for(const item of analytics[2].value){
        if(postIds.test(item.id||"")&&item.liveStreamingDetails?.actualStartTime&&!format.has(item.id))format.set(item.id,new Set(["Live / replay"]));
      }
      const unique=new Set();
      const items=(latest.result?.items||[]).flatMap(item=>{
        const key=item.contentDetails?.videoId,label=item.snippet?.title;
        if(!postIds.test(key||"")||!label||/^(private|deleted) video$/i.test(label.trim())||unique.has(key))return [];
        unique.add(key);
        const data=totals.get(key);
        const date=(item.contentDetails?.videoPublishedAt||"").slice(0,10);
        const views=data?.views,mins=data?.estimatedMinutesWatched;
        return [{key,label,date,views,thumb:thumbnail(item,key),hours:Number.isFinite(mins)?mins/60:null,formats:[...(format.get(key)||[])]}];
      });
      panel.innerHTML=title;
      const info=create("div","inventory-controls bench-chart");
      const heading=create("div","inventory-control-copy");
      heading.append(create("p","bench-kicker","FILE 03-A / UPLOADS PLAYLIST"),create("h2",null,"Content hangar"));
      heading.append(create("p","bench-coverage",realEnd?"Performance through "+realEnd+" · latest 28 reporting days. A dash means YouTube didn’t return a value.":"Performance reports aren’t ready yet."));
      info.append(heading);panel.append(info);
      if(!items.length){panel.append(create("p",null,"No recent published items were returned."));return;}
      if(analytics.some(a=>a.status==="rejected"))info.append(create("p","bench-coverage","A YouTube report was unavailable. Your videos still appear; missing analytics are not filled in."));
      const filters=create("div","inventory-filters");filters.setAttribute("role","group");filters.setAttribute("aria-label","Content format");info.append(filters);
      const picker=create("select","inventory-sort");picker.setAttribute("aria-label","Order content");
      for(const [key,caption] of [["recent","Newest first"],["views","Most views"],["hours","Most watch time"]]){
        const option=create("option",null,caption);option.value=key;picker.append(option);
      }
      picker.value=sort;const order=create("label","inventory-order","Sort by");order.append(picker);info.append(order);
      const count=create("p","inventory-count bench-coverage");count.setAttribute("aria-live","polite");info.append(count);
      const list=create("div","inventory-grid");panel.append(list);
      const buttons=[];
      for(const [key,caption] of [["all","All"],["Upload","Uploads"],["Short","Shorts"],["Live / replay","Live / replays"],["unknown","Unreported"]]){
        const button=create("button","inventory-filter",caption);button.type="button";filters.append(button);buttons.push([key,button]);
        button.onclick=()=>{selected=key;draw();};
      }
      picker.onchange=()=>{sort=picker.value;draw();};
      function draw(){
        list.replaceChildren();
        buttons.forEach(([key,btn])=>btn.setAttribute("aria-pressed",String(key===selected)));
        const visible=items.filter(item=>selected==="all"||(selected==="unknown"?!item.formats.length:item.formats.includes(selected)));
        if(sort!=="recent")visible.sort((a,b)=>(Number.isFinite(b[sort])?b[sort]:-1)-(Number.isFinite(a[sort])?a[sort]:-1));
        count.textContent="Showing "+visible.length+" of "+items.length+" recent items";
        if(!visible.length){list.append(create("p",null,"No items match this reported format. Check All or Unreported."));return;}
        for(const x of visible){
          const card=create("article","inventory-card");
          const cover=create("a","inventory-cover");cover.href="https://www.youtube.com/watch?v="+x.key;cover.target="_blank";cover.rel="noopener noreferrer";cover.setAttribute("aria-label","Watch "+x.label+" on YouTube");
          const img=create("img");img.src=x.thumb;img.alt="";img.loading="lazy";img.decoding="async";img.width=320;img.height=180;img.onerror=()=>{img.remove();cover.classList.add("inventory-cover-missing");};
          cover.append(img);
          const badge=create("span","inventory-format",x.formats.join(" + ")||"Format unreported");cover.append(badge);card.append(cover);
          const body=create("div","inventory-card-body"),title=create("h3"),link=create("a",null,x.label);
          link.href=cover.href;link.target="_blank";link.rel="noopener noreferrer";title.append(link);body.append(title,create("p","inventory-date",x.date||"Publication date unavailable"));
          const dl=create("dl");
          for(const [label,value] of [["28-day views",x.views],["28-day watch hours",x.hours]]){
            const group=create("div");group.append(create("dt",null,label),create("dd",null,fmt(value)));dl.append(group);
          }
          body.append(dl);
          const btn=create("button","inventory-action","Check retention");
          attachRetention(body,btn,x,realEnd,live);
          card.append(body);list.append(card);
        }
      }
      draw();
    }catch{
      if(!live())return;
      panel.innerHTML=title+'<p role="status">Your recent videos could not be loaded. Reconnect if your Google session expired.</p><button id="contentRetry" type="button">Retry</button>';
      document.getElementById("contentRetry").onclick=render;
    }
  }
  return {render};
})();
