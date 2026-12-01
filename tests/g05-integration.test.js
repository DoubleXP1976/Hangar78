"use strict";
const fs=require("node:fs"),path=require("node:path");
const H=require("../g05-analytics.js");
const html=fs.readFileSync(path.join(__dirname,"../index.html"),"utf8");
const script=html.match(/<script>\s*\/\/ ================= VERSION =================([\s\S]*?)<\/script>/)[1];
async function integration(H,script){
 const out=[];function check(n,c){if(!c)throw Error("FAIL "+n);out.push(n)}
 const id="UC"+"a".repeat(22),other="UC"+"b".repeat(22),range={start:"2026-11-01",end:"2026-11-02"};
 const p={id:"pull_1_fixture",channelId:id,label:"<img onerror=alert(1)>",savedAt:"2026-11-03T00:00:00Z",range,totals:{views:4,subscribers:-1},videos:[{id:"abcdefghijk",title:"<svg/onload=alert(1)>",contentType:"VIDEO_ON_DEMAND",isLive:false,views:4}],dailySeries:{points:[{date:range.end,value:4}]},watchTimeDailySeries:[{date:range.end,value:2}],trafficSources:null,geography:null,contentTypes:null,quality:{traffic:"failed",geography:"failed",contentTypes:"failed",topVideos:"ok"},freshness:H.freshness([{date:range.end,value:4}],range.end)};
 check("valid snapshot",H.validPull(p,id));
 for(const [n,bad] of [["HTML numeric payload",{...p,totals:{views:"<svg/onload=x>"}}],["duplicate daily row",{...p,dailySeries:{points:[p.dailySeries.points[0],p.dailySeries.points[0]]}}],["out of range row",{...p,watchTimeDailySeries:[{date:"2026-10-31",value:1}]}],["bad coordinates",{...p,geography:[{code:"US",lat:999,lon:0,name:"US",flag:"x",pctViews:10}]}],["wrong channel",{...p,channelId:other}],["forged content type",{...p,videos:[{...p.videos[0],isLive:true}]}],["malformed freshness",{...p,freshness:{...p.freshness,observedThrough:"<img>"}}]])check(n,!H.validPull(bad,id));
 const b=H.backup({channelInfo:{id},pulls:[{...p,accessToken:"never-export-this"}],lifetime:null,recent28:null,quarterPlans:{}});
 check("nested extra token stripped",!JSON.stringify(b).includes("never-export-this"));check("roundtrip",H.sanitizeBackup(b,id).pulls[0].totals.views===4);
 check("wrong channel backup blocked",!H.validBackup(b,other));check("duplicate snapshot blocked",!H.validBackup({...b,pulls:[p,p]},id));
 check("unsafe thumbnail blocked",H.safeThumbnail("javascript:alert(1)")===""&&H.safeThumbnail("https://evil.example/x")==="");
 check("YouTube thumbnail accepted",H.safeThumbnail("https://i.ytimg.com/vi/x/default.jpg").startsWith("https://"));
 check("overlapping dates not comparable",!H.comparable(p,p));
 check("equal nonoverlapping windows",H.comparable(p,{...p,range:{start:"2026-11-03",end:"2026-11-04"},freshness:{observedThrough:"2026-11-04"}}));
 check("null daily metric no coverage",H.freshness([{date:range.end,value:null}],range.end).status==="unknown");
 const nodes=new Map(),store=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,{innerHTML:"",textContent:"",style:{},value:"",disabled:false,classList:{add(){},remove(){},toggle(){}}});return nodes.get(id)};
 const document={getElementById:get,querySelectorAll:()=>[]},localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
 const gapi={client:{setToken(){},youtubeAnalytics:{reports:{query:async params=>({result:{params}})}}}},window={},google={accounts:{oauth2:{revoke(){}}}};
 const app=new Function("H78G05","window","document","localStorage","gapi","google","confirm","console",script+"\nreturn {state,queryAnalytics,apiCallWithRetry,handleSignOut,saveBundle,loadLocalData,renderGrades,renderEngagedViewsSpotlight,renderPerformanceSummary,fmt,setFetchStatus,svgLineChart,render};")(H,window,document,localStorage,gapi,google,()=>true,{log(){},error(){}});
 app.state.isSignedIn=true;app.state.sessionEpoch=1;app.state.channelInfo={id,title:"Fixture",subscriberCount:5};
 const rr=await app.queryAnalytics({ids:"channel==MINE"});check("explicit channel query",rr.params.ids==="channel=="+id);
 app.state.pulls=[p];app.saveBundle();check("single scoped bundle",store.size===1&&[...store.keys()][0].endsWith(id));
 app.state.pulls=[];app.loadLocalData();check("bundle reloaded",app.state.pulls.length===1);
 check("status escaped",(app.setFetchStatus("err","<img onerror=x>"),!get("fetchStatus").innerHTML.includes("<img")));
 check("numeric HTML blocked",app.fmt("<img>")==="—");
 check("chart label escaped",!app.svgLineChart([{label:"<svg>",views:1}]).includes("><svg>"));
 check("derived score hold",app.renderGrades().includes("disabled")&&app.renderPerformanceSummary().includes("pending")&&app.renderEngagedViewsSpotlight().includes("held"));
 app.render();check("mock dashboard renders snapshot",get("dashboardArea").innerHTML.includes("Latest snapshot")&&!get("dashboardArea").innerHTML.includes("Dashboard failed"));
 let resolve;const wait=app.apiCallWithRetry(()=>new Promise(r=>{resolve=r}));app.handleSignOut(false);app.state.isSignedIn=true;app.state.sessionEpoch++;app.state.channelInfo={id};resolve({late:true});let rejected=false;try{await wait}catch{rejected=true}check("same-channel late response rejected",rejected);
 app.state.channelInfo={id:other};app.state.pulls=[];app.loadLocalData();check("other channel data not loaded",app.state.pulls.length===0);
 let expired=false;try{await app.apiCallWithRetry(async()=>{throw {status:401}})}catch{expired=true}check("401 fails closed",expired&&!app.state.isSignedIn&&app.state.channelInfo===null);
 check("production keys untouched",[...store.keys()].every(k=>k.startsWith("hangar78-g05-dev-")));
 return out;
}
integration(H,script).then(r=>{r.forEach(n=>console.log("PASS "+n));console.log(r.length+" tests passed");}).catch(e=>{console.error(e);process.exitCode=1;});
