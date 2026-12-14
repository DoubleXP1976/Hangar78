"use strict";
const H78Earn=(()=>{
  const H=typeof module==="undefined"?H78G05:require("./g05-analytics.js");
  const B=typeof module==="undefined"?Briefing:require("./briefing.js");
  const fmt=x=>Number.isFinite(x)?new Intl.NumberFormat("en-US",{maximumFractionDigits:1}).format(x):"—";
  const usd=x=>Number.isFinite(x)?new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(x):"—";
  const statusDay=(d)=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
  const good=x=>Number.isFinite(x)&&x>=0&&x<=Number.MAX_SAFE_INTEGER;
  const dayGap=(a,b)=>(Date.parse(a)-Date.parse(b))/86400000;
  const formats=[
    {id:"uploads",report:"VIDEO_ON_DEMAND",name:"Uploads",unit:"views",metric:"views"},
    {id:"live",report:"LIVE_STREAM",name:"Live / replays",unit:"views",metric:"views"},
    {id:"shorts",report:"SHORTS",name:"Shorts",unit:"engaged views",metric:"engagedViews"}
  ];
  const scenarios=[["low","Low",75],["base","Base",100],["high","High",125]];
  const quickRates=Object.freeze([["Low",0.50],["Middle",1],["High",2]]);
  const demoVolume=10000;
  function quickIllustration(volume){
    if(!Number.isSafeInteger(volume)||volume<0||volume>1e9)return [];
    return quickRates.map(([name,rpm])=>({name,rpm,volume,illustratedUsd:volume/1000*rpm}));
  }
  const criteria=[
    ["subs","Subscribers","subs"],
    ["hours","Qualified public watch hours","hours"],
    ["shorts","Qualified public Shorts views","shorts"]
  ];
  const moneyPage="https://support.google.com/youtube/answer/9314357";
  const currentPage="https://support.google.com/youtube/answer/72851";
  const futurePage="https://support.google.com/youtube/answer/12843009";
  const expandedPage="https://support.google.com/youtube/answer/13429240";
  const quarters=["Jan–Mar","Apr–Jun","Jul–Sep","Oct–Dec"];
  const own=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
  const empty=()=>({quarterTargets:{},multipliers:Object.fromEntries(scenarios.map(([id,,val])=>[id,val])),rpm:{},volume:{}});
  const UI={owner:null,when:null,tier:"ads",quickVolume:demoVolume,quickType:"standard"};
  function node(parent,tag,text="",cls=""){
    const e=document.createElement(tag);
    if(text)e.textContent=text;
    if(cls)e.className=cls;
    parent.append(e);return e;
  }
  function note(parent,x){return node(parent,"p",x,"earn-note");}
  function link(parent,text,href){const a=node(parent,"a",text);a.href=href;return a;}
  function section(parent,eyebrow,name){
    const host=node(parent,"section","","earn-board");
    node(host,"p",eyebrow,"bench-kicker");node(host,"h2",name);
    return host;
  }
  function input(parent,label,name,value,max,step="1"){
    const lab=node(parent,"label",label,"earn-control");
    const field=node(lab,"input");field.name=name;field.type="number";field.step=step;field.min="0";field.max=String(max);
    field.value=good(value)?String(value):"";field.placeholder="Not set";
    return field;
  }
  function fieldValue(field){return field.value===""?null:field.valueAsNumber;}
  function paceText(amount,unit){return amount===null?"Not enough comparable data":(amount>0?"+":"")+fmt(amount)+" "+unit;}
  function latestEarn(entries,today){
    return (Array.isArray(entries)?entries:[]).filter(a=>statusDay(a?.date)&&a.date<=today).sort((a,b)=>a.date.localeCompare(b.date)).at(-1)||null;
  }
  function thresholds(today,tier){
    if(tier==="expanded")return {subs:500,hours:3000,shorts:3000000};
    return today>="2027-02-01"?{subs:1000,hours:8000,shorts:20000000}:{subs:1000,hours:4000,shorts:10000000};
  }
  function weeklyPace(report,weekly){
    if(!weekly||!Array.isArray(report?.days)||!weekly.end)return {hours:null,subs:null,start:null,end:null};
    const dates=Array.from({length:7},(_,i)=>H.shift(weekly.end,i-6));
    const observed=new Map(report.days.filter(r=>r.date<report.today).map(d=>[d.date,d]));
    const hours=dates.map(d=>observed.get(d)?.watchTimeHours);
    const subs=dates.map(d=>{const row=observed.get(d);return good(row?.subscribersGained)&&good(row?.subscribersLost)?row.subscribersGained-row.subscribersLost:null;});
    const sum=v=>v.every(Number.isFinite)?v.reduce((x,y)=>x+y,0):null;
    return {hours:hours.every(good)?sum(hours):null,subs:sum(subs),start:dates[0],end:dates.at(-1)};
  }
  function revenueInputs(summary){
    return formats.map(f=>{
      const group=summary?.now;
      const coverage=group?.formatCoverage?.[f.metric];
      const found=coverage?.byType?.[f.report];
      const value=coverage?.reconciledDays===28&&found?.availableDays===28?found.value:null;
      return {...f,volume:good(value)?value:null};
    });
  }
  function scenarioVolumes(baseRows,manual){
    return baseRows.map(r=>{
      const entered=manual?.[r.id];
      if(good(entered))return {...r,volume:entered,basis:"manual"};
      return {...r,volume:good(r.volume)?r.volume*30/28:null,basis:good(r.volume)?"normalized":"missing"};
    });
  }
  function scenarioResult(baseRows,perFormat,percent){
    if(!good(percent)||percent>500)return {total:null,partial:null,known:0,results:baseRows.map(x=>({...x,value:null}))};
    const results=baseRows.map(x=>{
      const rpm=perFormat?.[x.id];
      // A fully covered zero-volume format contributes exactly zero, even without an RPM.
      const value=x.volume===0?0:good(x.volume)&&good(rpm)&&rpm<=1000?(x.volume*percent/100)*rpm/1000:null;
      return {...x,value};
    });
    const known=results.filter(x=>Number.isFinite(x.value));
    const partial=known.length?known.reduce((a,x)=>a+x.value,0):null;
    return {total:known.length===results.length?partial:null,partial,known:known.length,results};
  }
  function coerce(raw){
    const result=empty(), obj=raw&&typeof raw==="object"?raw:{};
    for(const [k,rows] of Object.entries(obj.quarterTargets||{})){
      if(!/^20\d{2}-Q[1-4]$/.test(k)||!Array.isArray(rows))continue;
      result.quarterTargets[k]=[0,1,2].map(i=>Object.fromEntries(["subs","hours"].map(f=>[f,good(rows[i]?.[f])&&(f!=="subs"||Number.isSafeInteger(rows[i][f]))?rows[i][f]:null])));
    }
    for(const f of formats){
      if(good(obj.rpm?.[f.id])&&obj.rpm[f.id]<=1000)result.rpm[f.id]=obj.rpm[f.id];
      if(Number.isSafeInteger(obj.volume?.[f.id])&&good(obj.volume[f.id])&&obj.volume[f.id]<=1e9)result.volume[f.id]=obj.volume[f.id];
    }
    for(const [k] of scenarios)if(good(obj.multipliers?.[k])&&obj.multipliers[k]<=500)result.multipliers[k]=obj.multipliers[k];
    return result;
  }
  function eligibleBar(parent,name,value,target,cls,description){
    const row=node(parent,"div","","earn-meter-row");
    const head=node(row,"div","","earn-meter-head");
    node(head,"span",name);
    node(head,"strong",fmt(value)+" / "+fmt(target));
    const track=node(row,"div","","earn-meter "+(Number.isFinite(value)&&target>0?"earned-"+cls:"earn-unknown"));
    if(Number.isFinite(value)&&target>0){
      const pct=Math.min(100,100*value/target);
      track.setAttribute("role","progressbar");track.setAttribute("aria-label",name);
      track.setAttribute("aria-valuenow",String(Math.round(pct)));track.setAttribute("aria-valuemin","0");track.setAttribute("aria-valuemax","100");
      track.setAttribute("aria-valuetext",fmt(value)+" of "+fmt(target)+"; "+Math.round(pct)+" percent");
      node(track,"span").style.width=pct+"%";
    }else track.setAttribute("aria-hidden","true");
    if(description)note(row,description);
  }
  function validOwner(state){
    return state?.isSignedIn&&H.channelOK(state.channelInfo?.id)?state.channelInfo.id:null;
  }
  function reportedActivity(baseline,today,owner){
    if(!owner)return {status:"signed-out"};
    if(!baseline||baseline.status==="loading")return {status:"loading"};
    if(baseline.channelId!=null&&baseline.channelId!==owner)return {status:"unavailable"};
    if(baseline.status!=null&&baseline.status!=="reported")return {status:"unavailable"};
    const {start,end}=baseline;
    if(!statusDay(start)||!statusDay(end)||!statusDay(today)||end>=today||dayGap(end,start)!==29)return {status:"unavailable"};
    const views=Number.isSafeInteger(baseline.views)&&good(baseline.views)?baseline.views:null;
    const engagedViews=Number.isSafeInteger(baseline.engagedViews)&&good(baseline.engagedViews)?baseline.engagedViews:null;
    return views===null&&engagedViews===null?{status:"unavailable"}:{status:"reported",start,end,views,engagedViews};
  }
  function updateRevenueBaseline({mount,state,revenueBaseline,asOf}){
    const panel=mount?.querySelector("[data-earn-actual-activity]");
    const owner=validOwner(state);
    if(!panel||panel.dataset.earnActivityOwner!==(owner||""))return;
    const today=statusDay(asOf)?asOf:H.pacificToday();
    const a=reportedActivity(revenueBaseline,today,owner);
    panel.replaceChildren();
    node(panel,"h3","Actual YouTube Analytics activity");
    if(a.status==="signed-out"){
      note(panel,"Connect your channel to see its latest 30 completed reporting days.");
      return;
    }
    if(a.status==="loading"){
      note(panel,"Loading the latest 30 completed reporting days…");
      return;
    }
    if(a.status==="unavailable"){
      note(panel,"YouTube did not return a usable 30-day reading. This does not mean zero activity.");
      return;
    }
    note(panel,a.start+" to "+a.end+" · 30 completed reporting days · Pacific time · YouTube Analytics");
    const values=node(panel,"dl","","earn-actual-values");
    for(const [label,val] of [["Total views",a.views],["Engaged views",a.engagedViews]]){
      const valHost=node(values,"div");
      node(valHost,"dt",label);
      node(valHost,"dd",val===null?"Not reported":fmt(val));
    }
    note(panel,"Channel-wide counts, not Studio Earn qualified counts. They are displayed for reference only and do not populate or change the revenue examples below.");
  }
  function storageKey(owner){return owner?H.key("hangar78-build-bench-earn-planning-v2",owner):null;}
  function retained(owner){
    try {const k=storageKey(owner);return k?coerce(JSON.parse(localStorage.getItem(k))):empty();}catch{return empty();}
  }
  function effectiveQuarter(today){
    return {year:Number(today.slice(0,4)),q:Math.ceil(Number(today.slice(5,7))/3)};
  }
  function monthEnds(year,q){
    return [0,1,2].map(i=>new Date(Date.UTC(year,(q-1)*3+i+1,0)).toISOString().slice(0,10));
  }
  function gapPace(current,target,today,deadline,unit){
    if(!good(current)||!good(target)||target===0||deadline<today)return null;
    const days=dayGap(deadline,today)+1;
    return "Needs "+fmt(Math.max(0,target-current)*7/days)+" "+unit+"/week through "+deadline;
  }
  function render({mount,state,report,rolling,asOf,allowDerived=false,capture,revenueBaseline}){
    if(!mount)return;
    const owner=validOwner(state), today=statusDay(asOf)?asOf:H.pacificToday();
    const waiting=owner&&!report?"Loading authenticated Analytics…":"";
    if(UI.owner!==owner||!UI.when){UI.owner=owner;UI.when=effectiveQuarter(today);UI.tier="ads";UI.quickVolume=demoVolume;UI.quickType="standard";}
    let settings=retained(owner);
    const channel=owner?state.channelInfo:null;
    const latest=latestEarn(owner?state.earn:[],today), subCount=good(channel?.subscriberCount)?channel.subscriberCount:null;
    const weekly=report?B.summarize(report,true):null;
    const pace=weeklyPace(report,weekly);
    const savedTrailing=owner&&state.lifetime?.channelId===owner?H.trailing(state.lifetime?.watchTimeDailySeries):null;
    const automaticTrailing=owner&&(!rolling?.channelId||rolling.channelId===owner)&&good(rolling?.total)&&statusDay(rolling.asOf)&&rolling.asOf<=today?rolling:null;
    const trailing=savedTrailing??automaticTrailing;
    const trailingHours=good(trailing?.total)?trailing.total:null;
    // Reuse the existing owner-scoped form, its event listener, and its entered values.
    // Keep node references before replacing the layout, including when redrawing Earn.
    const earnForm=capture?.form||document.getElementById("earnForm");
    const earnHistory=capture?.history||document.getElementById("earnHistory");
    mount.replaceChildren();
    function save(next,status,refresh){
      if(validOwner(state)!==owner)return;
      if(owner){try{localStorage.setItem(storageKey(owner),JSON.stringify(next));}catch{status.textContent="Could not save in this browser.";return;}}
      settings=coerce(next);
      refresh();
      status.textContent=owner?"Saved for this channel in this browser.":"Demo updated for this visit only.";
    }
    function drawMilestones(host){
      host.replaceChildren();
      const p=node(host,"div","","earn-switch");
      for(const [id,name] of [["ads","Ads & Premium"],["expanded","Expanded YPP"]]){
        const b=node(p,"button",name);b.type="button";b.setAttribute("aria-pressed",String(UI.tier===id));
        b.onclick=()=>{UI.tier=id;drawMilestones(host);host.querySelector('[aria-pressed=true]')?.focus();};
      }
      const target=thresholds(today,UI.tier);
      const stale=latest&&dayGap(today,latest.date)>14;
      note(host,latest?"Studio Earn entry: "+latest.date+(stale?" · Stale. Record a fresh reading before relying on these bars.":""):"Record dated values from Studio Earn below. Ordinary Analytics hours never fill a qualified bar.");
      for(const [key,label,color] of criteria){
        const useApi=key==="subs"&&(!latest||stale||!good(latest.subs))&&subCount!==null;
        const value=useApi?subCount:latest?.[key];
        eligibleBar(host,label,good(value)?value:null,target[key],color,
          key==="hours"?"Studio Earn qualified window only.":key==="shorts"?"Studio Earn 90-day qualified window only.":useApi?"Source: current YouTube channel count (API may round). Not a Studio Earn entry.":latest?"Source: dated Studio Earn entry.":null);
      }
      const when=today<"2027-02-01"?" Current ads counts shown; new-applicant thresholds change February 1, 2027.":" Ads counts shown apply to new applicants.";
      note(host,(UI.tier==="ads"?"Subscribers plus either qualifying viewing path.":"Subscriber count plus one qualifying viewing path and three public uploads in 90 days. The upload condition is not checked here.")+(UI.tier==="ads"?when:"")+" YouTube Studio determines eligibility; percentages do not show approval.");
      const src=node(host,"p","","earn-note");link(src,"YouTube eligibility guidance",UI.tier==="ads"?currentPage:expandedPage);
      if(UI.tier==="ads"){src.append(document.createTextNode(" · "));link(src,"February 2027 requirements",futurePage);}
    }
    const mile=section(mount,"01 / ELIGIBILITY","Monetization milestone tracker");
    const columns=node(mile,"div","","earn-milestone-layout");
    drawMilestones(node(columns,"div","","earn-milestone-readings"));
    const spot=node(columns,"aside","","earn-capture");
    node(spot,"h3","Update qualified counts");
    note(spot,"Open Studio Earn, then enter the three counts from that screen and save them as one dated reading. Nothing is read automatically.");
    const openStudio=link(spot,"Open YouTube Studio Earn",owner?"https://studio.youtube.com/channel/"+owner+"/monetization":"https://studio.youtube.com/");
    openStudio.className="earn-open-studio";openStudio.target="_blank";openStudio.rel="noopener noreferrer";
    if(earnForm){
      spot.append(earnForm);
      earnForm.hidden=!owner;
      const date=earnForm.elements.namedItem("date");
      if(date&&!date.value)date.value=today;
    }
    if(!owner)note(spot,"Connect the channel to record counts for it here.");
    if(earnHistory){
      const history=node(spot,"details","","earn-capture-history");
      node(history,"summary","Saved Studio Earn readings");
      history.append(earnHistory);
    }
    const progress=node(mile,"details","","earn-forecast");
    node(progress,"summary","Qualified progress readings (optional)");
    const forecastStatus=note(progress,latest?"Open for an observed pace check.":"No Studio Earn history entered. Ordinary Analytics never fills this check.");
    progress.ontoggle=async()=>{
      if(!progress.open||!latest)return;
      const tier=UI.tier;
      if(tier!=="ads"){forecastStatus.textContent="This pace check is for the Ads & Premium entry route. Choose that route above to use it.";return;}
      try{
        const f=await import("./goals-forecast.mjs");
        if(!progress.isConnected||validOwner(state)!==owner||UI.tier!==tier)return;
        const snapshots=state.earn.filter(e=>statusDay(e.date)&&e.date<=today).map(e=>({
          date:e.date,source:"studio-earn",subscribers:e.subs,qualifiedWatchHours:e.hours,qualifiedShortsViews:e.shorts
        }));
        const result=f.forecastGoals({asOf:today,snapshots});
        forecastStatus.replaceChildren();
        for(const [name,item] of [["Subscribers",result.activeMetrics.subscribers],["Qualified hours",result.activeMetrics.qualifiedWatchHours],["Qualified Shorts views",result.activeMetrics.qualifiedShortsViews]]){
          const median=item.pace?.observedMedianPerDay;
          node(forecastStatus,"span",name+": "+(Number.isFinite(median)?paceText(median*7,"net/week in recent dated readings"):"Not enough comparable dated checks")+(item.dates?.base?" · Conditional threshold pace: "+item.dates.base:""),"earn-pace-row");
        }
        node(forecastStatus,"span","The rolling counters can fall as older views expire. These are not eligibility or payout dates.","earn-pace-row");
      }catch{if(progress.isConnected)forecastStatus.textContent="Could not compare Studio Earn entries. Check their dates and values.";}
    };
    const planning=section(mount,"02 / QUARTER PLAN","Quarterly SMART milestones");
    const data=node(planning,"div","","earn-reading");
    note(data,waiting||(pace.start?"Latest seven reporting dates: "+pace.start+" to "+pace.end+" (Pacific time).":"No completed seven-day Analytics window available."));
    note(data,(owner?"":"Synthetic example · ")+"Observed weekly pace: "+paceText(pace.subs,"net subscribers")+" · "+paceText(pace.hours,"general Analytics watch hours")+". This is a reading, not a projection.");
    note(data,"Current subscribers: "+fmt(subCount)+" · General rolling Analytics watch time: "+fmt(trailingHours)+" h"+(trailing?.asOf?" through "+trailing.asOf:"")+". This watch time is not qualified for YPP. Refresh Lifetime under Stats when the rolling reading is unavailable.");
    const plan=node(planning,"div");
    function drawQuarter(){
      plan.replaceChildren();
      const bar=node(plan,"div","","earn-switch");
      const prev=node(bar,"button","‹");prev.type="button";prev.setAttribute("aria-label","Previous quarter");
      const next=node(bar,"button","›");next.type="button";next.setAttribute("aria-label","Next quarter");
      const {year,q}=UI.when;
      prev.disabled=year===2000&&q===1;next.disabled=year===2099&&q===4;
      function jump(delta){const n=year*4+q-1+delta;UI.when={year:Math.floor(n/4),q:n%4+1};drawQuarter();plan.querySelector('[aria-label="'+(delta<0?"Previous quarter":"Next quarter")+'"]')?.focus();}
      prev.onclick=()=>jump(-1);next.onclick=()=>jump(1);
      const ql=node(bar,"label","Quarter ","earn-control"), qs=node(ql,"select");
      qs.setAttribute("aria-label","Quarter");
      quarters.forEach((label,i)=>{const o=node(qs,"option","Q"+(i+1)+" · "+label);o.value=String(i+1);});
      qs.value=String(q);qs.onchange=()=>{UI.when.q=Number(qs.value);drawQuarter();plan.querySelector("select")?.focus();};
      const yl=node(bar,"label","Year ","earn-control"), ys=node(yl,"select");
      ys.setAttribute("aria-label","Year");
      for(let y=Math.max(2000,year-3);y<=Math.min(2099,year+3);y++){const o=node(ys,"option",String(y));o.value=String(y);}
      ys.value=String(year);ys.onchange=()=>{UI.when.year=Number(ys.value);drawQuarter();plan.querySelectorAll("select")[1]?.focus();};
      note(plan,"Targets are cumulative subscriber and rolling 365-day general Analytics milestones. Bars compare the latest reading against each target; they are not historical month-end readings or eligibility forecasts.");
      const form=node(plan,"form","","earn-plan-form"), cards=node(form,"div","","earn-months");
      const key=year+"-Q"+q;
      const legacy=owner?state.quarterPlans?.[key]?.targets:null;
      const rows=own(settings.quarterTargets,key)?settings.quarterTargets[key]:coerce({quarterTargets:{[key]:legacy}}).quarterTargets[key]||[];
      const ends=monthEnds(year,q);
      const fields=ends.map((end,i)=>{
        const card=node(cards,"div","","earn-month"), title=new Date(end+"T00:00:00Z").toLocaleDateString("en-US",{month:"long",year:"numeric",timeZone:"UTC"});
        node(card,"h3",title);
        const subs=input(card,"Subscriber target","subs"+i,rows[i]?.subs,1e9);
        eligibleBar(card,"Subscribers",subCount,rows[i]?.subs,"subs",gapPace(subCount,rows[i]?.subs,today,end,"net subscribers"));
        const hrs=input(card,"General Analytics hours target","hours"+i,rows[i]?.hours,1e9,"any");
        eligibleBar(card,"General Analytics hours",trailingHours,rows[i]?.hours,"hours",gapPace(trailingHours,rows[i]?.hours,today,end,"net rolling hours"));
        return {subs,hours:hrs};
      });
      const saveButton=node(form,"button","Save quarter targets");saveButton.type="submit";
      const msg=node(form,"span","","earn-note");msg.setAttribute("role","status");
      form.onsubmit=e=>{
        e.preventDefault();
        const targets=fields.map(r=>({subs:fieldValue(r.subs),hours:fieldValue(r.hours)}));
        if(!form.checkValidity()||targets.some(r=>r.subs!==null&&!Number.isSafeInteger(r.subs)))return;
        save({...settings,quarterTargets:{...settings.quarterTargets,[key]:targets}},msg,()=>{drawQuarter();plan.querySelector('[role=status]').textContent=owner?"Targets saved.":"Demo targets updated.";});
      };
    }
    drawQuarter();
    const revenue=section(mount,"03 / WHAT-IF","Revenue scenarios");
    const actual=node(revenue,"section","","earn-actual-activity");
    actual.setAttribute("data-earn-actual-activity","");
    actual.dataset.earnActivityOwner=owner||"";
    actual.setAttribute("aria-live","polite");
    updateRevenueBaseline({mount,state,revenueBaseline,asOf:today});
    const quick=node(revenue,"div","","earn-quick");
    node(quick,"h3","Quick 30-day illustration");
    note(quick,"Starts with an arbitrary example: 10,000 views and three round assumed RPMs. These numbers are not channel data, niche rates, predictions, or payouts.");
    const quickInputs=node(quick,"div","","earn-quick-inputs");
    const viewLabel=node(quickInputs,"label","Count type","earn-control");
    const viewType=node(viewLabel,"select");viewType.setAttribute("aria-label","Illustration count type");
    for(const [v,name] of [["standard","Uploads or live: total views"],["shorts","Shorts: engaged views"]]){
      const o=node(viewType,"option",name);o.value=v;
    }
    viewType.value=UI.quickType;
    const q=input(quickInputs,"Views in 30 days","quick-views",UI.quickVolume,1e9);
    q.setAttribute("aria-label","Illustration views in 30 days");
    const quickCards=node(quick,"div","","earn-quick-cards");
    quickCards.setAttribute("aria-live","polite");
    const quickSource=note(quick,"");
    function paintQuick(){
      quickCards.replaceChildren();
      const v=fieldValue(q), rows=quickIllustration(v===null?demoVolume:v);
      const unit=viewType.value==="shorts"?"engaged views":"views";
      quickSource.textContent=!rows.length?"Enter a whole view count from 0 to 1 billion.":(v===null||v===demoVolume?"Example volume: ":"Entered illustration volume: ")+fmt(rows[0].volume)+" "+unit+". Math: "+unit+" ÷ 1,000 × assumed RPM. USD.";
      for(const r of rows){
        const card=node(quickCards,"div","","earn-quick-card");
        node(card,"strong",r.name+" · "+usd(r.rpm)+" assumed RPM");
        node(card,"b",usd(r.illustratedUsd));
      }
    }
    q.oninput=()=>{UI.quickVolume=fieldValue(q);paintQuick();};viewType.onchange=()=>{UI.quickType=viewType.value;paintQuick();};paintQuick();
    const advanced=node(revenue,"details","","earn-advanced");
    node(advanced,"summary","Adjust detailed assumptions by format");
    note(advanced,"Enter format-level USD RPM from Studio or your own hypothetical rates. Blank means unknown, not $0; CPM is not RPM. Use total views for uploads and live/replays and engaged views for Shorts.");
    const base=revenueInputs(owner&&allowDerived?weekly:null);
    const form=node(advanced,"form","","earn-revenue-form");
    const rpms=Object.fromEntries(base.map(f=>[f.id,input(form,f.name+" RPM (USD)",f.id,settings.rpm[f.id],1000,"0.01")]));
    const volumes=Object.fromEntries(base.map(f=>[f.id,input(form,f.name+" assumed "+f.unit+" / 30 days", "vol-"+f.id,settings.volume[f.id],1e9)]));
    const multipliers=Object.fromEntries(scenarios.map(([id,name])=>[id,input(form,name+" volume (% of assumption)","m-"+id,settings.multipliers[id],500,"1")]));
    const run=node(form,"button","Update scenarios");run.type="submit";
    const status=node(form,"span","","earn-note");status.setAttribute("role","status");
    note(advanced,"Optional volumes are 30-day assumptions. Blank stays unknown unless an approved measured baseline is available. Missing rate or volume stays unknown.");
    if(weekly?.current.length===28&&owner&&allowDerived){
      note(advanced,"Approved YouTube Analytics baseline: "+weekly.current.at(-1)+" to "+weekly.current[0]+" (Pacific time), normalized ×30/28 after date reconciliation.");
    }else note(advanced,"No automatic channel revenue forecast. This calculator does not use API data unless the separate YouTube approval is verified.");
    const tableHost=node(advanced,"div","","earn-table-wrap");
    function paint(){
      tableHost.replaceChildren();
      const table=node(tableHost,"table","","earn-scenario-table");
      const h=node(node(table,"thead"),"tr"), rows=node(table,"tbody");
      for(const name of ["Format","30-day scenario volume","Low","Base","High"]){
        const th=node(h,"th",name);th.scope="col";
      }
      const resolved=scenarioVolumes(base,settings.volume);
      const values=scenarios.map(([id])=>scenarioResult(resolved,settings.rpm,settings.multipliers[id]));
      for(const [i,f] of resolved.entries()){
        const r=node(rows,"tr"), th=node(r,"th",f.name);th.scope="row";
        node(r,"td",f.volume===null?"— (missing)":fmt(f.volume)+" "+f.unit+(f.basis==="manual"?" · manual assumption":" · normalized from 28 days"));
        for(const item of values)node(r,"td",usd(item.results[i].value));
      }
      const totals=node(rows,"tr"), th=node(totals,"th","Combined");th.scope="row";node(totals,"td","Only if all formats known");
      for(const item of values)node(totals,"td",item.total!==null?usd(item.total):item.partial!==null?usd(item.partial)+" known only":"—");
    }
    form.onsubmit=e=>{
      e.preventDefault();
      if(!form.checkValidity())return;
      const entries=Object.entries(rpms).map(([id,x])=>[id,fieldValue(x)]);
      const rpm=Object.fromEntries(entries.filter(([,v])=>v!==null));
      const factor=Object.fromEntries(scenarios.map(([id,,defaultValue])=>[id,fieldValue(multipliers[id])??defaultValue]));
      for(const [id,value] of Object.entries(factor))multipliers[id].value=String(value);
      const volume=Object.fromEntries(Object.entries(volumes).map(([id,x])=>[id,fieldValue(x)]).filter(([,v])=>v!==null));
      save({...settings,rpm,volume,multipliers:factor},status,paint);
    };
    paint();
    const info=node(revenue,"p","","earn-note");link(info,"YouTube: how RPM is calculated",moneyPage);
    note(revenue,"Plans, quarter targets and RPM assumptions stay in this browser for the connected channel and are not included in snapshot backups. No account or revenue permissions are requested.");
  }
  return {updateRevenueBaseline,reportedActivity,quickIllustration,thresholds,latestEarn,weeklyPace,revenueInputs,scenarioVolumes,scenarioResult,coerce,effectiveQuarter,monthEnds,gapPace,render};
})();
if(typeof module!=="undefined")module.exports=H78Earn;
