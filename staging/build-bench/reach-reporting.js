"use strict";
const H78ReachReporting=(()=>{
  const base="https://youtubereporting.googleapis.com";
  const type="channel_reach_basic_a1";
  const day=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
  class Failure extends Error{constructor(kind,status){super(kind);this.kind=kind;this.status=status;}}
  const integral=s=>/^\d+$/.test(s)&&Number.isSafeInteger(Number(s));
  function downloadUrl(raw){
    let u;try{u=new URL(raw);}catch{throw new Failure("unexpected-download");}
    if(u.origin!==base||u.username||u.password||u.hash||!u.pathname.startsWith("/v1/media/"))throw new Failure("unexpected-download");
    if(!u.searchParams.has("alt"))u.searchParams.set("alt","media");
    return u;
  }
  function columns(line){
    // Google Reach's five consumed fields are IDs, dates and numbers (no free text).
    return line.split(",").map(v=>v.trim().replace(/^"([^"]*)"$/,"$1"));
  }
  function parseCSV(csv,channel,expectedDate){
    if(typeof csv!=="string"||csv.length>2e6)throw new Failure("invalid-report");
    const lines=csv.replace(/^\uFEFF/,"").trim().split(/\r?\n/), h=columns(lines.shift());
    const indexes=["date","channel_id","video_id","video_thumbnail_impressions","video_thumbnail_impressions_ctr"].map(k=>h.indexOf(k));
    if(indexes.some(i=>i<0)||new Set(h).size!==h.length)throw new Failure("invalid-report");
    const out=[], keys=new Set();
    for(const line of lines.filter(Boolean)){
      const parts=columns(line);
      if(parts.length!==h.length)throw new Failure("invalid-report");
      let [date,id,video,n,rate]=indexes.map(i=>parts[i]);
      date=date.replace(/^(\d{4})(\d{2})(\d{2})$/,"$1-$2-$3");
      if(id!==channel)throw new Failure("channel-mismatch");
      if(!video)continue; // unattributed/deleted video ID, not a per-video row
      if(!day(date)||date!==expectedDate||!/^[-\w]{11}$/.test(video)||!integral(n)||keys.has(video))throw new Failure("invalid-report");
      if(rate!==""&&(!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(rate)||Number(rate)>1))throw new Failure("unexpected-ctr-unit");
      keys.add(video);
      out.push({date,video,impressions:Number(n),pct:rate===""?null:Number(rate)*100});
    }
    return out;
  }
  function pacificDate(timestamp){
    const t=new Date(timestamp);
    if(!Number.isFinite(t.valueOf()))return null;
    return new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Los_Angeles",year:"numeric",month:"2-digit",day:"2-digit"}).format(t);
  }
  async function load({token,channel,dates,fetcher=fetch,active=()=>true}){
    if(!token||!/^UC[-\w]{22}$/.test(channel)||!dates.length||dates.length>60||dates.some(d=>!day(d)))throw new Failure("invalid-request");
    function check(){if(!active())throw new Failure("session-changed");}
    async function get(url,mode="json"){
      check();
      let res;
      try{res=await fetcher(url,{method:"GET",credentials:"omit",headers:{Authorization:"Bearer "+token},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(9000)});}catch{throw new Failure("network");}
      check();
      if(!res.ok)throw new Failure("http",res.status);
      const value=await res[mode]();
      check();return value;
    }
    async function pages(path,params,field,limit){
      let page, rows=[];
      for(let i=0;i<limit;i++){
        const url=new URL(path,base);
        for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
        if(page)url.searchParams.set("pageToken",page);
        const result=await get(url);
        if(result?.[field]!==undefined&&!Array.isArray(result[field]))throw new Failure("invalid-response");
        rows.push(...(result?.[field]||[]));page=result?.nextPageToken;
        if(!page)return {rows,truncated:false};
      }
      return {rows,truncated:true};
    }
    const jobs=await pages("/v1/jobs",{pageSize:"50"},"jobs",4);
    const eligible=jobs.rows.filter(j=>j?.reportTypeId===type&&typeof j.id==="string"&&/^[-\w]{1,128}$/.test(j.id));
    if(!eligible.length)return {status:jobs.truncated?"limited":"no-job",rows:[],requestedDays:dates.length,reportedDays:0,issues:[]};
    const targets=new Set(dates);
    const skew=new Date(Date.parse([...targets].sort()[0])-864e5).toISOString();
    const listed=await pages("/v1/jobs/"+encodeURIComponent(eligible[0].id)+"/reports",{pageSize:"100",startTimeAtOrAfter:skew},"reports",4);
    const files=new Map();
    for(const report of listed.rows){
      const date=pacificDate(report?.startTime);
      if(!targets.has(date)||!report.downloadUrl)continue;
      const prior=files.get(date);
      if(!prior||Date.parse(report.createTime)>Date.parse(prior.createTime))files.set(date,report);
    }
    if(!files.size)return {status:listed.truncated?"limited":"no-reports",rows:[],requestedDays:targets.size,reportedDays:0,issues:[]};
    const queue=[...files], rows=[], issues=[];let reportedDays=0;
    async function worker(){
      while(queue.length){
        const [date, item]=queue.shift();
        try{
          const parsed=parseCSV(await get(downloadUrl(item.downloadUrl),"text"),channel,date);
          ++reportedDays;rows.push(...parsed);
        }catch(e){
          if(e?.kind==="session-changed"||e?.status===401||e?.kind==="channel-mismatch")throw e;
          issues.push(e?.kind||"unavailable");
        }
      }
    }
    await Promise.all(Array.from({length:Math.min(queue.length,3)},worker));
    check();
    return {status:reportedDays===targets.size?"complete":"partial",rows,requestedDays:targets.size,reportedDays,issues};
  }
  function chartRows(rows){
    const byBin=new Map;
    for(const r of rows){
      const x=r.elapsedVideoTimeRatio,y=r.audienceWatchRatio;
      if(typeof x!=="number"||!Number.isFinite(x)||x<0||x>1||typeof y!=="number"||!Number.isFinite(y)||y<0)continue;
      const key=Math.round(x*10000);
      if(!byBin.has(key))byBin.set(key,{x,y,key});
    }
    return [...byBin.values()].sort((a,b)=>a.x-b.x);
  }
  function pairedPoint(a,b){
    const early=a.filter(p=>p.x>=.05&&p.x<=.15).sort((x,y)=>Math.abs(x.x-.10)-Math.abs(y.x-.10)||x.x-y.x);
    const point=early.find(p=>b.some(q=>q.key===p.key))||early[0];
    if(!point)return null;
    return {x:point.x,now:point.y,prior:b.find(q=>q.key===point.key)?.y};
  }
  return {load,parseCSV,downloadUrl,chartRows,pairedPoint,Failure};
})();
if(typeof module!=="undefined")module.exports=H78ReachReporting;
