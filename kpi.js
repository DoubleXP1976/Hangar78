"use strict";
const ReachKpi=(()=>{
  function parse(text,channel){
    const lines=text.trim().replace(/^\uFEFF/,"").split(/\r?\n/);
    const headers=lines.shift().split(",").map(s=>s.trim());
    const expected=["date","channel_id","video_id","video_thumbnail_impressions","ctr_percent"];
    if(headers.join()!==expected.join()||!lines.length||lines.length>10000)throw Error("Use the five template columns and 1–10,000 data rows.");
    const keys=new Set();
    return lines.map((line,i)=>{
      const [date,id,video,n,rate,...extra]=line.trim().split(",");
      const fail=()=>{throw Error("Invalid or duplicate row "+(i+2)+". Check the channel, date, video and percent sign.");};
      if(extra.length||id!==channel||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||date>=H78G05.pacificToday()||!(/^[\w-]{11}$/).test(video)||!/^\d+$/.test(n)||!Number.isSafeInteger(Number(n))||rate===undefined||rate!==""&&!/^\d+(?:\.\d+)?%$/.test(rate))fail();
      const pct=rate===""?null:Number(rate.slice(0,-1));
      if(pct>100||keys.has(date+video))fail();
      keys.add(date+video);return {date,video,impressions:Number(n),pct};
    });
  }
  function period(rows,dates,weekly){
    if(!dates.length)return null;
    const selected=rows.filter(r=>dates.includes(r.date));
    if(new Set(selected.map(r=>r.date)).size!==dates.length)return null;
    const impressions=selected.reduce((v,r)=>v+r.impressions,0);
    const pct=impressions&&selected.every(r=>r.impressions===0||r.pct!==null)?selected.reduce((v,r)=>v+r.impressions*(r.pct??0),0)/impressions:null;
    return {impressions:impressions/(weekly?1:dates.length),pct};
  }
  return {parse,period};
})();
if(typeof module!=="undefined")module.exports=ReachKpi;
