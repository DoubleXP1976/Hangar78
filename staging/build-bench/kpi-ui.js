"use strict";
const sampleVideo="demoUpload1";
let chosenVideo="",curveRead=null,curveGeneration=0,channelVideoChoices=new Map(),apiReachRows=[],reachGeneration=0,reachState="",reachKey="",catalogKey="";
function clearKpis(){state.reach=[];apiReachRows=[];reachState="";reachKey="";catalogKey="";++reachGeneration;chosenVideo="";curveRead=null;channelVideoChoices.clear();++curveGeneration;}
function kpiData(s,weekly){
  const demo=!state.channelInfo;
  const rows=demo?report.days.map((d,i)=>({date:d.date,video:sampleVideo,impressions:600,pct:i>=53?4:9})):(state.reach||[]);
  const names=new Map();
  if(demo)names.set(sampleVideo,"Weathering guide");
  else for(const snap of [...(state.pulls||[]),state.recent28,state.lifetime])if(snap?.channelId===state.channelInfo.id)for(const v of snap.videos||[])names.set(v.id,v.title);
  if(!demo)for(const [id,title] of channelVideoChoices)if(!names.has(id))names.set(id,title);
  for(const r of [...rows,...apiReachRows])if(!names.has(r.video))names.set(r.video,r.video);
  if(chosenVideo&&!names.has(chosenVideo))names.set(chosenVideo,chosenVideo);
  const video=chosenVideo||names.keys().next().value||"";
  const api=apiReachRows.filter(r=>r.video===video);
  const fallback=rows.filter(r=>r.video===video);
  const apiComplete=ReachKpi.period(api,s.current,weekly)&&ReachKpi.period(api,s.previous,weekly);
  const csvComplete=ReachKpi.period(fallback,s.current,weekly)&&ReachKpi.period(fallback,s.previous,weekly);
  const useAPI=api.length&&(apiComplete||!csvComplete);
  const subset=useAPI?api:fallback;
  return {names,video,source:demo?"sample Reach":useAPI?"YouTube Reporting API · existing job":fallback.length?"local Reach CSV":"Reach not yet available",title:names.get(video)||"Selected video",a:ReachKpi.period(subset,s.current,weekly),b:ReachKpi.period(subset,s.previous,weekly),currentRows:subset.filter(r=>s.current.includes(r.date)),windowDays:s.current.length};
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
function reachVideoSummary(k){
  if(!k.currentRows.length)return "No Reach rows for this video in this window.";
  const n=k.currentRows.length,dates=k.currentRows.map(r=>r.date).sort();
  const observed=ReachKpi.period(k.currentRows,dates,true);
  return n+" of "+k.windowDays+" current days have rows · "+display(observed.impressions)+" impressions across returned days · "+(measured(observed.pct)?display(observed.pct)+"% CTR":"CTR unavailable")+(n<k.windowDays?" · Partial, not used for comparisons.":"");
}
function kpiTools(k){
  const esc=H78G05.escapeHTML;
  const connected=!!state.channelInfo, canLoad=connected&&!!state.channelInfo.uploadsPlaylistId;
  return `<details id="kpiTools"><summary>Video tools · choose video, retention &amp; Reach</summary><p>Choose a video from saved snapshots, uploaded Reach data or your connected channel’s latest uploads and stream replays.</p>
  ${canLoad?'<button type="button" onclick="loadKpiChannelVideos(this)">Refresh recent videos</button>':''}
  <label>Video <select id="kVideo" onchange="selectKpiVideo(this.value)" ${k.names.size?"":"disabled"}>${k.names.size?[...k.names].map(([v,t])=>`<option value="${esc(v)}" ${k.video===v?"selected":""}>${esc(t)}</option>`).join(""):"<option>No videos loaded</option>"}</select></label>

  <p id="reachVideoRead">${esc(reachVideoSummary(k))}</p><button onclick="fetchCurve(this)">Load retention curve</button><div id="curveOutput" role="status"></div>
  ${state.channelInfo?`<button type="button" onclick="checkExistingReach(this)">Retry YouTube Reach</button><details><summary>Optional CSV fallback</summary><p>Optional fallback: import a local normalized Reach CSV for this channel. From your own verified report, supply the displayed CTR as an explicit percentage (4.2%). Convert raw units only if verified. Blank CTR stays missing. The import replaces this channel’s local Reach rows and is included in its backup. No report job is created.</p><a href="reach-template.csv" download>Download normalized CSV template</a><p>Example rate: 4.2%. Use one row per date and video. Imports never combine different videos.</p><label>Reach CSV <input type="file" accept=".csv" onchange="importReach(this)"></label></details>`:"<p>Demo Reach and retention readings are synthetic.</p>"}<p id="kpiStatus" role="status"></p><a href="https://developers.google.com/youtube/reporting/v1/reports/channel_reports">Reach report schema</a> · <a href="https://developers.google.com/youtube/reporting/v1/reports/metrics#video_thumbnail_impressions_ctr">CTR definition</a> · <a href="https://developers.google.com/youtube/analytics/channel_reports#audience-retention-reports">Audience retention report</a></details>`;
}
function reopenKpi(){drawBrief();if(el("kpiTools"))el("kpiTools").open=true;}
function repaintVideoKpis(){
  const weekly=view==="weekly",s=report&&Briefing.summarize(report,weekly);
  if(!s||!["daily","weekly"].includes(view))return;
  const k=kpiData(s,weekly), body=document.querySelector("#briefPanel .evidence tbody");
  if(body)body.innerHTML=readingRows(k,s,weekly);
  const select=el("kVideo"), esc=H78G05.escapeHTML;
  if(select){
    select.disabled=!k.names.size;
    select.innerHTML=k.names.size?[...k.names].map(([v,t])=>`<option value="${esc(v)}" ${k.video===v?"selected":""}>${esc(t)}</option>`).join(""):"<option>No videos loaded</option>";
  }
  const source=el("reachSource");
  if(source)source.textContent=k.source;
  const videoRead=el("reachVideoRead");if(videoRead)videoRead.textContent=reachVideoSummary(k);
  const status=el("reachReadStatus");
  if(status)status.textContent=reachState;
}
async function loadKpiChannelVideos(button,auto=false){
  const epoch=state.sessionEpoch,id=state.channelInfo?.id,playlistId=state.channelInfo?.uploadsPlaylistId;
  if(!playlistId||!sessionActive(epoch,id)||auto&&catalogKey===epoch+"|"+id)return;
  catalogKey=epoch+"|"+id;
  const active=()=>sessionActive(epoch,id);
  if(button)button.disabled=true;
  if(button&&el("kpiStatus"))el("kpiStatus").textContent="Finding the channel’s latest uploads and stream replays…";
  try{
    const response=await apiCallWithRetry(()=>gapi.client.youtube.playlistItems.list({part:"snippet,contentDetails",playlistId,maxResults:50}),1,epoch);
    if(!active())return;
    const entries=(response.result?.items||[]).flatMap(row=>{
      const key=row.contentDetails?.videoId,title=row.snippet?.title;
      return typeof key==="string"&&/^[-_A-Za-z0-9]{11}$/.test(key)&&typeof title==="string"&&title.trim()&&!/^(deleted|private) video$/i.test(title.trim())?[[key,title.trim().slice(0,300)]]:[];
    });
    channelVideoChoices=new Map([...channelVideoChoices,...entries]);
    repaintVideoKpis();
    if(button&&el("kpiStatus"))el("kpiStatus").textContent=entries.length?entries.length+" recent items available to choose.":"YouTube returned no recent items with titles.";
  }catch{if(active()&&button&&el("kpiStatus"))el("kpiStatus").textContent="Recent videos unavailable. Use My Content or retry.";}
  finally{if(button)button.disabled=false;}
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
  const weekly=view==="weekly",s=report&&Briefing.summarize(report,weekly);
  if(!s?.current?.length){if(el("kpiStatus"))el("kpiStatus").textContent="No completed reporting window is available.";return;}
  const k=kpiData(s,weekly),token=++curveGeneration,epoch=state.sessionEpoch;
  if(!k.video){el("kpiStatus").textContent="Choose a video from YouTube first.";return;}
  const chosenView=view;
  const active=()=>view===chosenView&&token===curveGeneration&&epoch===state.sessionEpoch;
  btn.disabled=true;el("curveOutput").textContent="Loading segment readings…";
  async function get(dates,prior){
    if(!state.channelInfo)return Array.from({length:100},(_,i)=>({x:(i+1)/100,key:(i+1)*100,y:Math.max(.1,(prior ? .98 : .94)-Math.log1p(i/10)*.23)}));
    const res=await queryAnalytics({startDate:dates.at(-1),endDate:dates[0],dimensions:"elapsedVideoTimeRatio",metrics:"audienceWatchRatio",filters:"video=="+k.video});
    return H78ReachReporting.chartRows(rowsToObjects(res));
  }
  try{
    // A daily retention curve uses the last reported matching weekday, never an unweighted combination of ratios.
    const priorDates=weekly?s.previous:s.previous.slice(0,1);
    const results=await Promise.allSettled([get(s.current,false),priorDates.length?get(priorDates,true):[]]);
    const [now,prior]=results.map(r=>r.status==="fulfilled"?r.value:[]);
    let fallback=[], fallbackStart=null, failure=null;
    const errorMessage=e=>{
      const code=e?.status||e?.result?.error?.code;
      if(code===400)return "YouTube declined the retention query for this video or period.";
      if(code===403||code===404)return "YouTube does not grant this connection access to retention for this video.";
      if(code===401||/session expired/i.test(e?.message||""))return "Your Google session expired. Sign in again.";
      return "The retention request could not be completed. Try again.";
    };
    if(results[0].status==="rejected")failure=errorMessage(results[0].reason);
    if(!now.length&&!failure&&state.channelInfo&&active()){
      // A longer-window curve helps when one daily/weekly window has no samples.
      fallbackStart=H78G05.shift(s.end,weekly?-89:-27);
      try{fallback=await get([s.end,fallbackStart],false);}catch(e){failure=errorMessage(e);}
    }
    if(!active())return;
    curveRead={video:k.video,weekly,end:s.end,now,prior,priorDates,fallback,fallbackStart,failure,priorFailed:results[1].status==="rejected",comparable:!!s.now&&!!s.prior&&(weekly||s.previous.length===1),pair:H78ReachReporting.pairedPoint(now,prior)};
    reopenKpi();
    renderCurve(curveRead);
  }catch{if(active())el("curveOutput").textContent="Retention unavailable or suppressed. Retry when data is available.";}
  finally{if(active())btn.disabled=false;}
}
function renderCurve(c){
  const out=el("curveOutput");if(!out)return;
  const shown=c.now.length?c.now:(c.fallback||[]);
  const peak=Math.max(1,...shown.concat(c.prior).map(p=>p.y));
  function line(rows,color){return '<polyline fill="none" stroke="'+color+'" stroke-width="2" points="'+rows.map(p=>(p.x*280)+','+(76-p.y*72/peak)).join(" ")+'"/>';}
  out.innerHTML=(shown.length?`<svg viewBox="0 0 282 80" width="282" role="img" aria-label="Audience watch ratio by elapsed video fraction">${line(c.now.length?c.prior:[],"#d8a478")}${line(shown,"#8bd7dd")}</svg>`:"");
  const status=document.createElement("p");
  status.textContent=c.failure||(c.now.length
    ?`Elapsed video 0–100% · scale 0–${display(peak*100)}% · Current ${c.now.length} segments. ${c.priorFailed?"Prior query failed.":c.prior.length?"Comparison "+c.prior.length+" segments.":"No prior segments."} ${c.pair?`At ${display(c.pair.x*100)}% elapsed: ${display(c.pair.now*100)}% current${measured(c.pair.prior)?" vs "+display(c.pair.prior*100)+"% prior":""}.`:"No early comparable segment."} Replays can lift the ratio above 100%.`
    :c.fallback?.length?`Broader view only: ${c.fallbackStart} to ${c.end} · ${c.fallback.length} segments. The current window has no curve; this broader period does not enter the scorecard.`:"YouTube returned no segment rows for the current or broader period. It may need more data. Try an older, viewed video.");
  out.append(status);
}
async function checkExistingReach(button,auto=false){
  const epoch=state.sessionEpoch,uid=state.channelInfo?.id;
  if(!uid||!state.accessToken||!report)return;
  const s=Briefing.summarize(report,true);
  if(!s?.current.length)return;
  const key=epoch+"|"+uid+"|"+s.end;
  if(auto&&reachKey===key)return;
  reachKey=key;
  const request=++reachGeneration;
  const active=()=>request===reachGeneration&&sessionActive(epoch,uid);
  function status(value){reachState=value;repaintVideoKpis();}
  status("Checking existing YouTube Reach reports…");
  if(button)button.disabled=true;
  try{
    const result=await H78ReachReporting.load({channel:uid,token:state.accessToken,dates:[...new Set([...s.current,...s.previous])],active});
    if(!active())return;
    if(result.rows.length){
      apiReachRows=result.rows;
      status(result.reportedDays+" of "+result.requestedDays+" report days read from YouTube; individual video days may be missing.");
    }else status(result.status==="no-job"?"No Reach job is available to this account/app. No job was created.":result.status==="limited"?"No matching report in the pages checked.":result.issues.includes("unexpected-ctr-unit")?"The CTR unit was not recognized. No CTR was imported.":"Reach job found, but no usable video rows were returned for this period.");
  }catch(e){if(active())status(e.status===401?"Google session expired. Reconnect.":e.status===403?"The Google app or account lacks Reporting API access.":e.kind==="channel-mismatch"?"The report belongs to a different channel. No data was imported.":"Existing Reach reports could not be read. Try again.");}
  finally{if(button)button.disabled=false;}
}
