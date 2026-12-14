"use strict";
const H78Trend = (() => {
  const H=typeof module==="undefined"?H78G05:require("./g05-analytics.js");
  const metrics=Object.freeze({views:["Views","views"],watchTimeHours:["Watch time","hours"],netSubscribers:["Net subscribers","net subscribers"]});
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const metricValue=(d,k)=>k==="netSubscribers"?(Number.isFinite(d?.subscribersGained)&&Number.isFinite(d?.subscribersLost)?d.subscribersGained-d.subscribersLost:null):Number.isFinite(d?.[k])&&d[k]>=0?d[k]:null;
  function data(report,end,weekly,key) {
    if(!own(metrics,key)||!H.validRange({start:end,end}))return [];
    const byDay=new Map(report.days.filter(x=>x.date<report.today).map(d=>[d.date,d]));
    const n=weekly?28:14;
    return Array.from({length:n},(_,i)=>{
      const date=H.shift(end,i-(n-1));
      const reference=weekly?[H.shift(date,-28)]:Array.from({length:4},(_,j)=>H.shift(date,-7*(j+1)));
      const matches=reference.map(d=>metricValue(byDay.get(d),key)).filter(Number.isFinite);
      return {date,now:metricValue(byDay.get(date),key),prior:matches.length?matches.reduce((a,b)=>a+b,0)/matches.length:null,reference,matches:matches.length};
    });
  }
  function niceStep(max) {
    const x=max/3 || 1, magnitude=10**Math.floor(Math.log10(x));
    return ([1,2,2.5,5,10].find(v=>v*magnitude>=x)||10)*magnitude;
  }
  function runs(rows,key,coord) {
    const out=[]; let run=[];
    rows.forEach((p,i)=>{
      if(Number.isFinite(p[key])) run.push(coord(i,p[key]));
      else if(run.length){out.push(run);run=[];}
    });
    if(run.length)out.push(run);
    return out;
  }
  const fmt=n=>new Intl.NumberFormat("en-US",{maximumFractionDigits:2}).format(n);
  const short=n=>new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:1}).format(n);
  const md=d=>d.slice(5);
  function render(report,end,weekly,key) {
    const points=data(report,end,weekly,key);
    const [label,unit]=metrics[key]||metrics.views;
    if(!points.length)return "";
    const priorLabel=weekly?"Previous 28 days":"Prior matching weekdays";
    const nowLabel=weekly?"Current 28-day window":"Latest 14 dates";
    const nowCount=points.filter(p=>p.now!==null).length, priorCount=points.filter(p=>p.prior!==null).length;
    const nums=points.flatMap(p=>[p.now,p.prior]).filter(Number.isFinite);
    const max=Math.max(0,...nums), min=Math.min(0,...nums);
    const step=niceStep(max-min), low=Math.floor(min/step)*step, high=Math.max(step,Math.ceil(max/step)*step), tickCount=Math.round((high-low)/step)+1;
    const width=660,left=75,right=642,top=15,bottom=217,height=266;
    const x=i=>left+i*(right-left)/(points.length-1);
    const y=v=>bottom-(v-low)*(bottom-top)/(high-low);
    const pos=(i,v)=>[+x(i).toFixed(2),+y(v).toFixed(2)];
    const lines=(k)=>runs(points,k,pos).map(r=>r.length===1?`<circle class="plot-${k}" cx="${r[0][0]}" cy="${r[0][1]}" r="3.8"/>`:`<polyline class="plot-${k}" points="${r.map(p=>p.join(",")).join(" ")}"/>`).join("");
    const ticks=Array.from({length:tickCount},(_,i)=>{const v=low+i*step;return `<line x1="${left}" x2="${right}" y1="${y(v)}" y2="${y(v)}"/><text x="${left-10}" y="${y(v)+6}" text-anchor="end">${short(v)}</text>`;}).join("");
    const labels=[0,Math.floor((points.length-1)/2),points.length-1].map((i,j)=>`<text x="${x(i)}" y="247" text-anchor="${["start","middle","end"][j]}">${md(points[i].date)}</text>`).join("");
    const chart=nowCount||priorCount?`<svg class="bench-plot" viewBox="0 0 ${width} ${height}" role="img" aria-label="${label} by reporting date, ${nowLabel} versus ${priorLabel}. Numeric values are below."><g class="plot-axis">${ticks}${labels}</g>${lines("prior")}${lines("now")}</svg>`:`<p class="bench-no-data" role="status">No reported ${label.toLowerCase()} values for these periods. Missing values aren’t counted as zero.</p>`;
    const rows=points.map(p=>`<tr><th scope="row">${p.date}</th><td>${p.now===null?"—":fmt(p.now)}</td><td>${p.prior===null?"—":fmt(p.prior)}</td><td>${weekly?p.reference[0]:p.matches+" / 4 reported"}</td></tr>`).join("");
    return `<div class="bench-legend"><span class="bench-key is-now">${nowLabel}</span><span class="bench-key is-prior">${priorLabel}</span></div>${chart}
      <figcaption><span>${label} (${unit}) · Pacific reporting dates · ${points[0].date} to ${end}.</span> <span>${weekly?"Prior window aligned by day position (28 days earlier).":"Prior line averages up to four reported dates on each matching weekday."}</span></figcaption>
      <p class="bench-coverage">Coverage: ${nowCount}/${points.length} current dates · ${priorCount}/${points.length} comparison points. Gaps mean not reported.</p>
      <details class="bench-table"><summary>Read chart values</summary><div class="bench-table-wrap"><table><thead><tr><th scope="col">Date</th><th scope="col">Current<br>(${unit})</th><th scope="col">Prior<br>(${unit})</th><th scope="col">${weekly?"Prior date":"Prior sample"}</th></tr></thead><tbody>${rows}</tbody></table></div></details>`;
  }
  return {metrics,data,niceStep,runs,render};
})();
if(typeof module!=="undefined")module.exports=H78Trend;
