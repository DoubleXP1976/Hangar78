"use strict";
const assert=require("node:assert/strict"),B=require("../briefing.js"),H=require("../g05-analytics.js");
const fixture=B.fixture(),daily=B.summarize(fixture,false),weekly=B.summarize(fixture,true);
assert.equal(daily.end,"2026-12-11");
assert.deepEqual(daily.previous,["2026-12-04","2026-11-27","2026-11-20","2026-11-13"]);
assert.equal(weekly.current.length,28);
assert.equal(weekly.previous.length,28);
assert.equal(H.shift(weekly.previous[0],1),weekly.current.at(-1));
assert.ok(weekly.now.reconciled && weekly.prior.reconciled);
fixture.days.find(d=>d.date===daily.previous[0]).views=null;
assert.equal(B.summarize(fixture,false).previous.length,3);
assert.equal(B.summarize(fixture,true).now,null);
fixture.days.at(-1).views=0;
assert.equal(B.summarize(fixture,false).now.views,0);
assert.equal(B.summarize(fixture,false).now.reconciled,false);
assert.equal(B.summarize({...fixture,days:[]},false),null);
const id="UC"+"S".repeat(22),earn=[{date:"2026-11-01",hours:0,shorts:14,subs:4}];
const bundle=H.backup({channelInfo:{id},pulls:[],lifetime:null,recent28:null,quarterPlans:{},earn});
assert.deepEqual(H.sanitizeBackup(bundle,id).earn,earn);
assert.equal(H.validBackup({...bundle,earn:[...earn,...earn]},id),false);
console.log("Briefing comparison, coverage, reconciliation and Earn backup checks passed");
const post={date:"2026-11-11",kind:"Poll",name:"Fixture",impressions:null,reactions:0,votes:0};
assert.deepEqual(H.sanitizeBackup({...bundle,posts:[{...post,extra:"omit"}]},id).posts,[post]);
assert.deepEqual(H.sanitizeBackup({...bundle,posts:undefined},id).posts,[]);
for(const bad of [[post,post],[{...post,kind:"Text"}],[{...post,reactions:-1}],[{...post,votes:0.5}],[{...post,name:""}]]){
  assert.equal(H.validBackup({...bundle,posts:bad},id),false);
}
console.log("Posts backup compatibility, allowlist and invalid-entry checks passed");
