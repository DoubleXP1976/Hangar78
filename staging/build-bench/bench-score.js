"use strict";
const BenchScore=(()=>{
  const spec=[["Views",25],["Watch hours",40],["Net subscribers",35]];
  function rate(current,prior){
    if(!Number.isFinite(current)||!Number.isFinite(prior))return null;
    if(prior>0&&current>=0)return Math.max(0,Math.min(100,70+100*(current-prior)/Math.max(5,prior)));
    if(prior===current)return 70;
    return Math.max(0,Math.min(100,70+100*(current-prior)/Math.max(5,Math.abs(prior))));
  }
  function score(now,prior,comparable=true){
    const net=r=>Number.isFinite(r?.subscribersGained)&&Number.isFinite(r?.subscribersLost)?r.subscribersGained-r.subscribersLost:null;
    const get=x=>[x?.views,Number.isFinite(x?.channel?.estimatedMinutesWatched)?x.channel.estimatedMinutesWatched/60:null,net(x?.channel)];
    const a=get(now),b=get(prior);
    const items=spec.map(([name,weight],i)=>({name,weight,current:a[i],prior:b[i],score:comparable?rate(a[i],b[i]):null}));
    const points=items.every(r=>r.score!==null)?Math.round(items.reduce((sum,r)=>sum+r.score*r.weight/100,0)):null;
    return {items,points,grade:points===null?null:points>=90?"A":points>=80?"B":points>=70?"C":points>=60?"D":"F"};
  }
  return {score,rate};
})();
if(typeof module!=="undefined")module.exports=BenchScore;
