"use strict";
const sampleVideo="demoUpload1";
let chosenVideo="",curveRead=null,curveGeneration=0,channelVideoChoices=new Map();
function clearKpis(){state.reach=[];chosenVideo="";curveRead=null;channelVideoChoices.clear();++curveGeneration;}
function kpiData(s,weekly){
  const demo=!state.channelInfo;
  const rows=demo?report.days.map((d,i)=>({date:d.date,video:sampleVideo,impressions:600,pct:i>=53?4:9})):(state.reach||[]);
  const names=new Map();
  if(demo)names.set(sampleVideo,"Weathering guide");
  else for(const snap of [...state.pulls,state.recent28,state.lifetime])if(snap?.channelId===state.channelInfo.id)for(const v of snap.videos)names.set(v.id,v.title);
  if(!demo)for(const [id,title] of channelVideoChoices)if(!names.has(id))names.set(id,title);
  for(const r of rows)if(!names.has(r.video))names.set(r.video,r.video);
  if(chosenVideo&&!names.has(chosenVideo))names.set(chosenVideo,chosenVideo);
  const video=chosenVideo||names.keys().next().value||"";
  const subset=rows.filter(r=>r.video===video);
  return {names,video,title:names.get(video)||"Selected video",a:ReachKpi.period(subset,s.current,weekly),b:ReachKpi.period(subset,s.previous,weekly)};
}
function kpiDecision(k,s,weekly,fallback){
  const {a,b}=k;
  const future=weekly?"the next complete 28 days":"the next matching weekday";
  if(a&&b&&s.previous.length>1&&a.impressions===b.impressions&&a.impressions>0&&measured(a.pct)&&measured(b.pct)&&a.pct<b.pct&&a.impressions*(b.pct-a.pct)/100>2*Math.sqrt(a.impressions*(a.pct+b.pct)/100)){
    return {heading:"Test the packaging",why:H78G05.escapeHTML(k.title)+" recorded "+display(a.pct)+"% thumbnail CTR versus "+display(b.pct)+"% at "+display(a.impressions)+" impressions in each comparison. Fewer registered impressions became views; the cause is unconfirmed.",action:"Test one alternate thumbnail on this video while holding the title steady.",judge:"Compare this video’s thumbnail CTR on "+future+" with "+display(a.pct)+"% current and "+display(b.pct)+"% prior. Check whether impressions and traffic mix stayed comparable."};
  }
  const c=curveRead;
  if(a&&b&&measured(a.pct)&&a.pct===b.pct&&c?.video===k.video&&c.weekly===weekly&&c.end===s.end&&c.pair&&c.pair.now<c.pair.prior&&c.comparable){
    return {heading:"Test a clearer opener",why:"At "+display(c.pair.x*100)+"% of "+H78G05.escapeHTML(k.title)+", audience watch ratio was "+display(c.pair.now*100)+"% versus "+display(c.pair.prior*100)+"%. Thumbnail CTR held at "+display(a.pct)+"%. A lower early reading makes the opener worth testing; it does not identify a cause.",action:"Introduce the promised result earlier in a comparable cut.",judge:"Compare audience watch ratio at the same elapsed fraction over "+future+". Keep the audience and video length comparable. Segment sample size is unavailable."};
  }
  if(fallback.heading.startsWith("Hold")){
    const metric=g=>measured(g?.channel.estimatedMinutesWatched)?display(g.channel.estimatedMinutesWatched/60)+" h":"unavailable";
    return {...fallback,judge:"Reassess channel watch hours on "+future+" against "+metric(s.now)+" current and "+metric(s.prior)+" baseline."};
  }
  return fallback;
}
function readingRows(k,s,weekly){
  const a=s.now?.channel||{},b=s.prior?.channel||{};
  function net(o){return measured(o.subscribersGained)&&measured(o.subscribersLost)?o.subscribersGained-o.subscribersLost:null;}
  const rows=[
    ["Views",a.views,b.views],["Engaged views",a.engagedViews,b.engagedViews],
    ["Watch hours",s.now?.views!=null&&measured(a.estimatedMinutesWatched)?a.estimatedMinutesWatched/60:null,measured(b.estimatedMinutesWatched)?b.estimatedMinutesWatched/60:null],
    ["Subscribers + / − / net",[a.subscribersGained,a.subscribersLost,net(a)],[b.subscribersGained,b.subscribersLost,net(b)]],
    ["Avg. view duration¹",s.now?.avgDuration,s.prior?.avgDuration,"s"],["Avg. percentage viewed¹",s.now?.avgPercent,s.prior?.avgPercent,"%"],
    ["Thumbnail impressions²",k.a?.impressions,k.b?.impressions],["Thumbnail CTR²",k.a?.pct,k.b?.pct,"%"]
  ];
  const c=curveRead,valid=c&&c.video===k.video&&c.end===s.end&&c.weekly===weekly;
  rows.push(["Retention² · early segment",valid?c.pair?.now*100:null,valid?c.pair?.prior*100:null,"%"]);
  function cell(n,u){if(Array.isArray(n))return n.map(v=>cell(v)).join(" / ");return measured(n)?display(n)+(u||""):"—";}
  return rows.map(([label,x,y,u])=>`<tr><th>${label}</th><td>${cell(x,u)}</td><td>${cell(y,u)}</td><td>${Array.isArray(x)?cell(net(a)!=null&&net(b)!=null?net(a)-net(b):null):measured(x)&&measured(y)?signedValue(x-y)+(u==="%"?" pp":u||""):"—"}</td></tr>`).join("");
}
function kpiTools(k){
  const esc=H78G05.escapeHTML;
  const connected=!!state.channelInfo, canLoad=connected&&!!state.channelInfo.uploadsPlaylistId;
  return `<details id="kpiTools"><summary>Video tools · choose video, retention &amp; Reach</summary><p>Choose a video from saved snapshots, uploaded Reach data or your connected channel’s latest uploads and stream replays.</p>
  ${canLoad?'<button type="button" onclick="loadKpiChannelVideos(this)">Load recent channel videos</button>':''}
  <label>Video <select id="kVideo" onchange="selectKpiVideo(this.value)" ${k.names.size?"":"disabled"}>${k.names.size?[...k.names].map(([v,t])=>`<option value="${esc(v)}" ${k.video===v?"selected":""}>${esc(t)}</option>`).join(""):"<option>No videos loaded</option>"}</select></label>
  ${connected?'<details><summary>Advanced · use a specific owned video ID</summary><label>Owned video ID <input id="kVideoId" maxlength="11"></label><button onclick="selectKpiVideo(el(\'kVideoId\').value)">Use video ID</button></details>':''}

  <button onclick="fetchCurve(this)">Load retention curve</button><div id="curveOutput" role="status"></div>
  ${state.channelInfo?`<button type="button" onclick="checkExistingReach(this)">Check existing YouTube Reach reports</button><p>Optional fallback: import a local normalized Reach CSV for this channel. From your own verified report, supply the displayed CTR as an explicit percentage (4.2%). Convert raw units only if verified. Blank CTR stays missing. The import replaces this channel’s local Reach rows and is included in its backup. No report job is created.</p><a href="reach-template.csv" download>Download normalized CSV template</a><p>Example rate: 4.2%. Use one row per date and video. Imports never combine different videos.</p><label>Reach CSV <input type="file" accept=".csv" onchange="importReach(this)"></label>`:"<p>Demo Reach and retention readings are synthetic.</p>"}<p id="kpiStatus" role="status"></p><a href="https://developers.google.com/youtube/reporting/v1/reports/channel_reports">Reach report schema</a> · <a href="https://developers.google.com/youtube/reporting/v1/reports/metrics#video_thumbnail_impressions_ctr">CTR definition</a> · <a href="https://developers.google.com/youtube/analytics/channel_reports#audience-retention-reports">Audience retention report</a></details>`;
}
function reopenKpi(){drawBrief();el("kpiTools").open=true;}
async function loadKpiChannelVideos(button){
  const epoch=state.sessionEpoch,id=state.channelInfo?.id,playlistId=state.channelInfo?.uploadsPlaylistId;
  if(!playlistId||!sessionActive(epoch,id))return;
  const active=()=>button.isConnected&&sessionActive(epoch,id);
  button.disabled=true;el("kpiStatus").textContent="Finding the channel’s latest uploads and stream replays…";
  try{
    // YouTube Data API source; do not call on page load or carry data across channels.
    const response=await apiCallWithRetry(()=>gapi.client.youtube.playlistItems.list({part:"snippet,contentDetails",playlistId,maxResults:50}),1,epoch);
    if(!active())return;
    const entries=(response.result?.items||[]).flatMap(row=>{
      const key=row.contentDetails?.videoId,title=row.snippet?.title;
      return typeof key==="string"&&/^[\w-]{11}$/.test(key)&&typeof title==="string"&&title.trim()&&!/^(deleted|private) video$/i.test(title.trim())?[[key,title.trim().slice(0,300)]]:[];
    });
    channelVideoChoices=new Map(entries);
    if(curveRead){curveRead=null;++curveGeneration;}
    reopenKpi();
    el("kpiStatus").textContent=channelVideoChoices.size?channelVideoChoices.size+" recent items available to choose.":"YouTube returned no recent items with titles. Try a saved snapshot or a specific owned video ID.";
    const next=el("kVideo");if(!next.disabled)next.focus();
  }catch{if(active())el("kpiStatus").textContent="Recent videos unavailable. Try again, a saved snapshot, or a specific owned video ID.";}
  finally{if(active())button.disabled=false;}
}
function selectKpiVideo(id){
  if(!/^[\w-]{11}$/.test(id)){el("kpiStatus").textContent="Enter an 11-character video ID.";return;}
  chosenVideo=id;curveRead=null;++curveGeneration;reopenKpi();
  const button=el("kpiTools")?.querySelector('button[onclick^="fetchCurve("]');
  if(button&&state.channelInfo)fetchCurve(button);
}
async function importReach(input){
  const f=input.files[0],epoch=state.sessionEpoch,id=state.channelInfo?.id;
  if(!f||!id)return;
  try{
    if(f.size>2e6)throw Error("CSV exceeds 2 MB.");
    const parsed=ReachKpi.parse(await f.text(),id);
    if(!input.isConnected||!sessionActive(epoch,id))return;
    saveBundle({...state,reach:parsed});state.reach=parsed;chosenVideo=parsed[0].video;curveRead=null;++curveGeneration;reopenKpi();
    el("kpiStatus").textContent=parsed.length+" verified-format rows loaded locally.";
  }catch(e){if(input.isConnected)el("kpiStatus").textContent=e.message;}
}
async function fetchCurve(btn){
  const weekly=view==="weekly",s=Briefing.summarize(report,weekly),k=kpiData(s,weekly),token=++curveGeneration,epoch=state.sessionEpoch;
  if(!k.video){el("kpiStatus").textContent="Choose a video from YouTube first.";return;}
  const active=()=>btn.isConnected&&token===curveGeneration&&epoch===state.sessionEpoch;
  btn.disabled=true;el("curveOutput").textContent="Loading segment readings…";
  async function get(dates,prior){
    if(!state.channelInfo)return Array.from({length:100},(_,i)=>({x:(i+1)/100,y:Math.max(.1,(prior ? .98 : .94)-Math.log1p(i/10)*.23)}));
    const res=await queryAnalytics({startDate:dates.at(-1),endDate:dates[0],dimensions:"elapsedVideoTimeRatio",metrics:"audienceWatchRatio",filters:"video=="+k.video});
    return rowsToObjects(res).map(r=>({x:r.elapsedVideoTimeRatio,y:r.audienceWatchRatio})).filter(p=>measured(p.x)&&measured(p.y)&&p.x>=0&&p.x<=1&&p.y>=0).sort((a,b)=>a.x-b.x);
  }
  try{
    // A daily retention curve uses the last reported matching weekday, never an unweighted combination of ratios.
    const priorDates=weekly?s.previous:s.previous.slice(0,1);
    const results=await Promise.allSettled([get(s.current,false),priorDates.length?get(priorDates,true):[]]);
    if(results.every(r=>r.status==="rejected"))throw Error("Unavailable");
    const [now,prior]=results.map(r=>r.status==="fulfilled"?r.value:[]);
    if(!active())return;
    const point=now.find(p=>Math.abs(p.x-.1)<1e-8),old=prior.find(p=>Math.abs(p.x-.1)<1e-8);
    curveRead={video:k.video,weekly,end:s.end,now,prior,priorDates,comparable:!!s.now&&!!s.prior&&(weekly||s.previous.length===1),pair:point?{x:point.x,now:point.y,prior:old?.y}:null};
    reopenKpi();
    renderCurve(curveRead);
  }catch{if(active())el("curveOutput").textContent="Retention unavailable or suppressed. Retry when data is available.";}
  finally{if(active())btn.disabled=false;}
}
function renderCurve(c){
  const out=el("curveOutput");if(!out)return;
  const peak=Math.max(1,...c.now.concat(c.prior).map(p=>p.y));
  function line(rows,color){return '<polyline fill="none" stroke="'+color+'" stroke-width="2" points="'+rows.map(p=>(p.x*280)+','+(76-p.y*72/peak)).join(" ")+'"/>';}
  out.innerHTML=(c.now.length?`<svg viewBox="0 0 282 80" width="282" role="img" aria-label="Audience watch ratio by elapsed video fraction">${line(c.prior,"#d8a478")}${line(c.now,"#8bd7dd")}</svg>`:"No current curve returned.")+`<p>Elapsed video 0–100% · scale 0–${display(peak*100)}%. Cyan current (${c.now.length} segments), orange prior (${c.prior.length} segments; ${c.priorDates.at(-1)||"—"} to ${c.priorDates[0]||"—"}). At 10% elapsed: ${measured(c.pair?.now)?display(c.pair.now*100)+"%":"—"} versus ${measured(c.pair?.prior)?display(c.pair.prior*100)+"%":"—"}. Replays can lift the ratio above 100%. Segment viewer counts are unavailable. A missing curve may reflect insufficient data or an unavailable report.</p>`;
}
async function checkExistingReach(button){
  const epoch=state.sessionEpoch, uid=state.channelInfo?.id;
  const active=()=>button.isConnected&&sessionActive(epoch,uid);
  if(!uid||!state.accessToken)return;
  const status=el("kpiStatus");
  status.textContent="Checking for a pre-existing Reach reporting job…";button.disabled=true;
  try{
    let token=null, job=null, limit=3;
    do{
      const u=new URL("https://youtubereporting.googleapis.com/v1/jobs");u.searchParams.set("pageSize","50");
      if(token)u.searchParams.set("pageToken",token);
      const ans=await fetch(u,{headers:{Authorization:"Bearer "+state.accessToken},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)});
      if(!active())return;
      if(!ans.ok){
        status.textContent=ans.status===403?"Reach is not enabled or available to this read-only connection. No report job was created.":"Reach check failed (HTTP "+ans.status+"). No report job was created.";
        return;
      }
      const result=await ans.json(); if(!active())return;
      job=(result.jobs||[]).find(x=>x.reportTypeId==="channel_reach_basic_a1");
      token=result.nextPageToken;
    }while(!job&&token&&--limit>0);
    status.textContent=job?"An existing Reach job was found. Automatic CTR readback and report units still need live verification; no job was changed.":token?"No Reach job found in the pages checked. No job was created.":"No existing Reach job was returned. No report job was created.";
  }catch{if(active())status.textContent="Could not reach the Reporting API from this browser. No report job was created.";}
  finally{if(active())button.disabled=false;}
}
