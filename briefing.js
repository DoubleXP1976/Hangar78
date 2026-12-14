"use strict";
const Briefing = (() => {
  const H = typeof module === "undefined" ? H78G05 : require("./g05-analytics.js");
  const formats = {LIVE_STREAM:"Live", SHORTS:"Shorts", VIDEO_ON_DEMAND:"Uploads", STORY:"Stories", UNSPECIFIED:"Unspecified"};
  function fixture() {
    const days = [], rows = [];
    for (let i=0; i<60; i++) {
      const date=H.shift("2026-10-13",i);
      let views=0, minutes=0, engagedViews=0, subscribersGained=0, subscribersLost=0;
      for (const [j,k] of Object.keys(formats).slice(0,3).entries()) {
        const v=28+j*31+(i%7)*5+Math.floor(i/7)*(j===1?6:-1);
        const engaged=v-9, gained=j===1?Math.floor(i/14)+1:1, lost=1;
        const watched=j===1?engaged*(0.6-i/300):v*(j===2?6:4);
        rows.push({day:date,creatorContentType:k,views:v,engagedViews:engaged,estimatedMinutesWatched:watched,subscribersGained:gained,subscribersLost:lost});
        engagedViews+=engaged; subscribersGained+=gained; subscribersLost+=lost;
        views+=v; minutes+=rows.at(-1).estimatedMinutesWatched;
      }
      days.push({date,views,avgDuration:minutes*60/engagedViews,avgPercent:42+i/30,watchTimeHours:minutes/60,engagedViews,subscribersGained,subscribersLost});
    }
    return {days,rows,today:"2026-12-14"};
  }
  function summarize({days,rows,today}, weekly) {
    const observed=new Map(days.filter(d=>d.date<today && Number.isFinite(d.views)).map(d=>[d.date,d]));
    const end=[...observed.keys()].sort().at(-1);
    if (!end) return null;
    const dates=(n,offset,step=1)=>Array.from({length:n},(_,i)=>H.shift(end,-offset-i*step));
    const current=weekly?dates(28,0):[end];
    const previous=weekly?dates(28,28):dates(4,7,7).filter(d=>observed.has(d));
    function group(keys,divisor) {
      if (!keys.length || keys.some(k=>!observed.has(k))) return null;
      const views=keys.reduce((s,k)=>s+observed.get(k).views,0)/divisor;
      const selected=rows?.filter(r=>keys.includes(r.day));
      const totals=H.classifyRows(selected||[]);
      const fields=["views","estimatedMinutesWatched","engagedViews","subscribersGained","subscribersLost"];
      const channel={},matches={};
      for(const metric of fields){
        const values=keys.map(day=>{
          const d=observed.get(day);
          return metric==="estimatedMinutesWatched" ? (Number.isFinite(d.watchTimeHours)?d.watchTimeHours*60:null) : d[metric];
        });
        channel[metric]=values.every(Number.isFinite)?values.reduce((a,b)=>a+b,0)/divisor:null;
        matches[metric]=channel[metric]!==null && keys.every((day,i)=>{
          const part=selected?.filter(r=>r.day===day);
          return part?.length && part.every(r=>Number.isFinite(r[metric])) &&
            Math.abs(part.reduce((sum,r)=>sum+r[metric],0)-values[i])<0.00001;
        });
      }
      for(const [kind,f] of Object.entries(totals)){
        const complete=keys.every(day=>selected.some(r=>r.day===day&&H.type(r.creatorContentType)===kind));
        for(const k of Object.keys(f)) f[k]=complete && Number.isFinite(f[k])?f[k]/divisor:null;
      }
      const mean=k=>keys.every(d=>Number.isFinite(observed.get(d)[k]))?keys.reduce((n,d)=>n+observed.get(d)[k],0)/keys.length:null;
      return {avgDuration:mean("avgDuration"),avgPercent:mean("avgPercent"),views,totals,reconciled:matches.views,channel,matches};
    }
    return {end,current,previous,baselineHours:previous.map(d=>observed.get(d)?.watchTimeHours),now:group(current,1),prior:group(previous,weekly?1:previous.length)};
  }
  return {formats,fixture,summarize};
})();
if(typeof module!=="undefined") module.exports=Briefing;
