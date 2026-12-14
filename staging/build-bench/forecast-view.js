"use strict";
const HangarGoalsView=(()=>{
  const labels={subscribers:"Subscribers",qualifiedWatchHours:"Qualified public watch hours",qualifiedShortsViews:"Qualified Shorts views"};
  const reasons={missing:"No qualified reading entered",stale:"Latest reading is stale",insufficient_same_policy_snapshots:"More dated checks are needed",insufficient_spread:"More dated checks are needed",inconsistent_sampling:"Reading dates are too far apart",nonpositive_base_or_latest_pace:"Latest progress is not increasing",unstable_nonpositive_interval:"Recent progress is inconsistent",policy_cutover:"Estimate crosses a change in YouTube’s requirements",beyond_short_horizon:"Beyond the supported forecast window"};
  const qty=x=>Number.isFinite(x)?x.toLocaleString("en-US",{maximumFractionDigits:1}):"Unknown";
  const key=()=>state.channelInfo?H78G05.key("hangar78-fieldgoals-v1",state.channelInfo.id):null;
  function add(t,tag,s){const e=document.createElement(tag);e.textContent=s||"";t.append(e);return e;}
  function load(){
    try{
      const k=key(), val=k&&JSON.parse(localStorage.getItem(k));
      if(val&&typeof val==="object"&&!Array.isArray(val))return val;
    }catch{}
    return {subscribers:1000,qualifiedWatchHours:4000};
  }
  function mount(panel){
    const host=add(panel,"section");host.className="card";
    add(host,"h2","My targets vs. YouTube Earn");
    add(host,"p","Your targets are separate from monetization. Forecasts need dated eligible counts from Studio Earn, not total Analytics watch time. Targets stay in this browser, separately from snapshot backups.");
    const form=add(host,"form"), goals=load();
    for(const [field,label] of Object.entries({...labels,targetDate:"Personal goal date"})){
      const l=add(form,"label",label+" ");
      const input=add(l,"input");input.name=field;
      input.type=field==="targetDate"?"date":"number"; if(field!=="targetDate")input.min="1";
      if(goals[field]!=null)input.value=goals[field];
    }
    const button=add(form,"button",key()?"Save my goals":"Try sample goals"); button.className="btn primary";
    const out=add(host,"div");out.setAttribute("role","status");
    async function render(next) {
      const owner=state.channelInfo?.id,epoch=state.sessionEpoch;
      try{
        const f=await import("./goals-forecast.mjs");
        if(!out.isConnected||state.sessionEpoch!==epoch||state.channelInfo?.id!==owner)return;
        const {targetDate,...goals}=next;
        const samples=(state.earn||[]).map(e=>({date:e.date,source:"studio-earn",subscribers:e.subs,qualifiedWatchHours:e.hours,qualifiedShortsViews:e.shorts}));
        const data=f.forecastGoals({asOf:H78G05.pacificToday(),targetDate:targetDate||null,snapshots:samples,goals});
        out.replaceChildren();
        if(!samples.length)add(out,"p","No Studio Earn history entered. No forecast yet.");
        if(Number.isFinite(state.channelInfo?.subscriberCount))add(out,"p","Current YouTube channel count: "+qty(state.channelInfo.subscriberCount)+" subscribers (API may round this).");
        function section(title,readings){
          add(out,"h3",title);
          for(const [m,k] of Object.entries(readings||{})){
            if(!k||k.target==null)continue;
            const date=k.dates?.base;
            const detail=date?" · Base pace "+date+(k.dates.high&&k.dates.low?" (range "+k.dates.high+" to "+k.dates.low+")":""):k.reason?" · Forecast: "+(reasons[k.reason]||"Not enough comparable progress"):"";
            add(out,"p",labels[m]+": "+qty(k.latest)+" / "+qty(k.target)+detail);
          }
        }
        section("Personal goal",data.personalMetrics);
        section("YouTube ads and Premium entry today",data.activeMetrics);
        if(data.targetDate&&data.activePolicy?.id!==data.targetDatePolicy?.id)section("YouTube entry at your target date",data.targetDateMetrics);
        add(out,"p","YouTube requires the subscribers plus one eligible viewing path, not both. Any dates are conditional progress estimates, not approval dates.");
      }catch{if(out.isConnected)out.textContent="Couldn’t calculate this goal. Check the dates and positive goal amounts.";}
    }
    form.onsubmit=e=>{
      e.preventDefault();
      const next=Object.fromEntries([...new FormData(form)].filter(([,v])=>v!=="").map(([n,v])=>[n,n==="targetDate"?v:Number(v)]));
      if(Object.entries(next).some(([n,v])=>n!=="targetDate"&&(!Number.isSafeInteger(v)||v<1))){out.textContent="Enter positive whole-number goals.";return;}
      try{if(key())localStorage.setItem(key(),JSON.stringify(next));}
      catch{out.textContent="This browser couldn’t save your goals.";return;}
      render(next);
    };
    render(goals);
  }
  return {mount};
})();
