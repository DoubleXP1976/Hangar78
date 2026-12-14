"use strict";
const Briefing = (() => {
  const H = typeof module === "undefined" ? H78G05 : require("./g05-analytics.js");
  const formats = {LIVE_STREAM:"Live", SHORTS:"Shorts", VIDEO_ON_DEMAND:"Uploads", STORY:"Stories", UNSPECIFIED:"Unspecified"};
  function fixture() {
    const days = [], rows = [];
    for (let i=0; i<60; i++) {
      const date=H.shift("2026-10-13",i);
      let views=0, minutes=0;
      for (const [j,k] of Object.keys(formats).slice(0,3).entries()) {
        const v=28+j*31+(i%7)*5+Math.floor(i/7)*(j===1?6:-1);
        rows.push({day:date,creatorContentType:k,views:v,engagedViews:v-9,estimatedMinutesWatched:v*(j===1?0.4:4)});
        views+=v; minutes+=rows.at(-1).estimatedMinutesWatched;
      }
      days.push({date,views,watchTimeHours:minutes/60});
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
      const reconciled=!!selected && keys.every(day=>{
        const part=selected.filter(r=>r.day===day);
        return part.length && part.every(r=>Number.isFinite(r.views)) && part.reduce((s,r)=>s+r.views,0)===observed.get(day).views;
      });
      for (const f of Object.values(totals)) for (const k in f) if(f[k]!=null) f[k]/=divisor;
      return {views,totals,reconciled};
    }
    return {end,current,previous,now:group(current,1),prior:group(previous,weekly?1:previous.length)};
  }
  return {formats,fixture,summarize};
})();
if(typeof module!=="undefined") module.exports=Briefing;
