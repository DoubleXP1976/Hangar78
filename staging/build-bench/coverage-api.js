"use strict";
const H78Coverage = (() => {
  const known=["LIVE_STREAM","SHORTS","VIDEO_ON_DEMAND","STORY"];
  const formats=[...known,"UNSPECIFIED"];
  const metrics=["views","engagedViews","estimatedMinutesWatched","subscribersGained","subscribersLost","likes"];
  const valid = n => typeof n==="number" && Number.isFinite(n) && n>=0;
  const date = x => typeof x==="string" && /^\d{4}-\d{2}-\d{2}$/.test(x) && Number.isFinite(Date.parse(x)) && new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x;
  function token(value) {
    if (typeof value!=="string" || !value.trim()) return {type:"UNSPECIFIED",status:"missing"};
    const v=value.trim().toUpperCase();
    if (!formats.includes(v)) return {type:"UNSPECIFIED",status:"unrecognized"};
    return {type:v,status:v===value?"exact":"normalized"};
  }
  function tidy(report) {
    const h=report?.columnHeaders?.map(x=>x?.name)||[];
    if(new Set(h).size!==h.length)throw Error("Duplicate report headers");
    const d=h.indexOf("day"), t=h.indexOf("creatorContentType");
    const shapes={exact:0,normalized:0,missing:0,unrecognized:0};
    const rows=[], knownRows={};
    for(const row of report?.rows||[]){
      const x=token(row[t]); ++shapes[x.status];
      if(!date(row[d])) continue;
      rows.push(Object.fromEntries([["day",row[d]],["creatorContentType",x.type],...metrics.map(m=>[m,valid(row[h.indexOf(m)])?row[h.indexOf(m)]:null])]));
      knownRows[x.type]=(knownRows[x.type]||0)+1;
    }
    return {rows,diagnostics:{hasDay:d>=0,hasFormat:t>=0,rowCount:report?.rows?.length||0,invalidDayCount:(report?.rows?.length||0)-rows.length,typeShapes:shapes,recognizedCounts:knownRows}};
  }
  function coverage(days,channelRows,formatRows,metric="views"){
    if(!metrics.includes(metric)||!days.length||new Set(days).size!==days.length||days.some(d=>!date(d)))throw Error("Invalid coverage arguments");
    const clean = row => token(row.creatorContentType).type;
    const summarize=(rows)=>{
      const values=rows.map(r=>r[metric]);return values.length&&values.every(valid)?values.reduce((a,b)=>a+b,0):null;
    };
    const equal=(a,b)=>Math.abs(a-b)<1e-5;
    const groups=days.map(day=>{
      const source=formatRows.filter(r=>r.day===day);
      const ch=channelRows.filter(r=>(r.day??r.date)===day);
      const channel=ch.length===1&&valid(ch[0][metric])?ch[0][metric]:null;
      const reported=summarize(source);
      const unknownRows=source.filter(r=>clean(r)==="UNSPECIFIED");
      const unknown=unknownRows.length?summarize(unknownRows):(reported===null?null:0);
      const counts=formats.map(f=>source.filter(r=>clean(r)===f).length);
      const reconciled=reported!==null&&channel!==null&&equal(reported,channel);
      const ambiguousDuplicate=counts.some(n=>n>1);
      const canInferZero=reconciled&&unknown===0&&!ambiguousDuplicate;
      return {day,channel,reported,unknown,reconciled,canInferZero,byType:Object.fromEntries(formats.map(f=>{
        const rows=source.filter(r=>clean(r)===f);
        const value=rows.length===1&&valid(rows[0][metric])?rows[0][metric]:null;
        return [f,{value: value??(!rows.length&&canInferZero?0:null),status:value!==null?"observed":!rows.length&&canInferZero?"reconciled-zero":"unavailable"}];
      }))};
    });
    const byType=Object.fromEntries(formats.map(f=>{
      const rows=groups.map(d=>d.byType[f]);
      const present=rows.filter(r=>r.value!==null);
      const subtotal=present.length?present.reduce((a,r)=>a+r.value,0):null;
      return [f,{value:present.length===days.length?subtotal:null,subtotal,observedDays:rows.filter(r=>r.status==="observed").length,inferredZeroDays:rows.filter(r=>r.status==="reconciled-zero").length,availableDays:present.length}];
    }));
    const channel=groups.every(d=>d.channel!==null)?groups.reduce((s,d)=>s+d.channel,0):null;
    const known=groups.every(d=>d.reconciled)&&byType.UNSPECIFIED.value!==null&&channel>0?(channel-byType.UNSPECIFIED.value)/channel:null;
    return {days:groups,byType,channel,knownShare:known,reconciledDays:groups.filter(d=>d.reconciled).length};
  }
  function range(startDate,endDate){
    if(!date(startDate)||!date(endDate)||startDate>endDate)throw Error("Invalid reporting dates");
    return {startDate,endDate};
  }
  const formatRequest=(s,e,daily=true,withSubs=false)=>({
    ...range(s,e),dimensions:daily?"day,creatorContentType":"creatorContentType",
    metrics:"views,engagedViews,estimatedMinutesWatched,likes"+(withSubs?",subscribersGained,subscribersLost":""),
    ...(daily?{sort:"day,creatorContentType",maxResults:200}:{})
  });
  function formatProbeRequest(s,e,metric){
    if(!["views","engagedViews","estimatedMinutesWatched"].includes(metric))throw Error("Invalid format metric");
    return {...range(s,e),dimensions:"creatorContentType",metrics:metric};
  }
  function formatPlaybackRequest(s,e){
    return {...range(s,e),dimensions:"insightPlaybackLocationType,creatorContentType",metrics:"views,engagedViews,estimatedMinutesWatched"};
  }
  function formatPlayback(report,totals){
    const h=report?.columnHeaders?.map(x=>x?.name)||[];
    const type=h.indexOf("creatorContentType"),place=h.indexOf("insightPlaybackLocationType");
    if(type<0||place<0||new Set(h).size!==h.length||!Array.isArray(report?.rows)||!report.rows.length)return {};
    const rows=[],seen=new Set();
    for(const r of report.rows){
      const location=r[place], label=token(r[type]).type;
      if(!known.includes(label)||typeof location!=="string"||!location||seen.has(label+"|"+location))return {};
      seen.add(label+"|"+location);rows.push({label,r});
    }
    const out={};
    for(const metric of ["views","engagedViews","estimatedMinutesWatched"]){
      const column=h.indexOf(metric), expected=totals?.[metric], values=rows.map(({r})=>r[column]);
      if(column<0||!valid(expected)||!values.every(valid))continue;
      if(Math.abs(values.reduce((a,b)=>a+b,0)-expected)>1e-5)continue;
      for(const [i,{label}] of rows.entries()){
        const cell=out[label]??={};
        cell[metric]=(cell[metric]??0)+values[i];
      }
    }
    return out;
  }
  function modeSignals(report,dimension,code){
    const h=report?.columnHeaders?.map(x=>x?.name)||[];
    const ix=h.indexOf(dimension);
    if(ix<0||new Set(h).size!==h.length)return null;
    const hits=(report.rows||[]).filter(r=>r[ix]===code);
    if(hits.length!==1)return null;
    const out=Object.fromEntries(["views","engagedViews","estimatedMinutesWatched"].filter(m=>valid(hits[0][h.indexOf(m)])).map(m=>[m,hits[0][h.indexOf(m)]]));
    return Object.keys(out).length?out:null;
  }
  function formatShape(report){
    const h=report?.columnHeaders?.map(x=>x?.name)||[], ti=h.indexOf("creatorContentType");
    const tally={};
    if(ti>=0)for(const r of report.rows||[]){
      const label=token(r[ti]);const key=label.status==="missing"?"blank format":label.status==="unrecognized"?"unrecognized format":label.type;
      tally[key]=(tally[key]||0)+1;
    }
    return Object.entries(tally).map(([key,n])=>key+" ×"+n).join(", ");
  }
  function formatIssue(err){
    const code=Number(err?.result?.error?.code??err?.status??err?.code);
    if(code===400)return "Unsupported report (400)";
    if(code===401)return "Sign-in expired (401)";
    if(code===403)return "YouTube denied access (403)";
    if(code===429)return "Rate limited (429)";
    if(code>=500&&code<600)return "YouTube temporarily unavailable ("+code+")";
    return "Report request failed or timed out";
  }
  function formatReportStatus(report, readings){
    const h=report?.columnHeaders?.map(x=>x?.name)||[];
    if(!Array.isArray(report?.rows)||!report.rows.length)return "No rows returned";
    if(!h.includes("creatorContentType"))return "Format column not returned";
    const shape=formatShape(report);
    return (Object.keys(readings).length?Object.keys(readings).length+" usable format rows":"No unambiguous format rows")+(shape?" ("+shape+")":"");
  }
  function formatPeriod(report){
    const h=report?.columnHeaders?.map(x=>x?.name)||[], t=h.indexOf("creatorContentType");
    if(t<0||new Set(h).size!==h.length)return {};
    const result={}, duplicates=new Set();
    for(const r of report.rows||[]){
      const f=token(r[t]);
      if(!known.includes(f.type))continue;
      if(Object.hasOwn(result,f.type)){duplicates.add(f.type);continue;}
      result[f.type]=Object.fromEntries(metrics.map(m=>[m,valid(r[h.indexOf(m)])?r[h.indexOf(m)]:null]));
    }
    for(const f of duplicates)delete result[f];
    return result;
  }
  const countryRequests=(s,e)=>["JP","US"].map(country=>({country,params:{...range(s,e),dimensions:"day",metrics:"views,engagedViews,estimatedMinutesWatched,averageViewDuration,averageViewPercentage",filters:"country=="+country,sort:"day",maxResults:200}}));
  const selectorRequest=(s,e)=>({...range(s,e),dimensions:"video",metrics:"views,engagedViews,estimatedMinutesWatched",sort:"-views",maxResults:25});
  function retentionRequest(s,e,video){
    if(typeof video!=="string"||!/^[-_A-Za-z0-9]{11}$/.test(video))throw Error("Invalid video ID");
    return {...range(s,e),dimensions:"elapsedVideoTimeRatio",metrics:"audienceWatchRatio,relativeRetentionPerformance",filters:"video=="+video};
  }
  return {token,tidy,coverage,formatRequest,formatProbeRequest,formatPlaybackRequest,formatPlayback,modeSignals,formatIssue,formatReportStatus,formatPeriod,countryRequests,selectorRequest,retentionRequest};
})();
if(typeof module!=="undefined")module.exports=H78Coverage;
