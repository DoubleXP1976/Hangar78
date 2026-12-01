const H = require("../g05-analytics.js");
"use strict";

function runTests(H){
 const passed=[];function check(name,ok){if(!ok)throw Error("FAIL "+name);passed.push(name)}
 const id="UC"+"a".repeat(22),other="UC"+"b".repeat(22);
 const now=new Date("2026-12-01T05:00:00Z");
 const range=H.period(28,now);
 check("Pacific date",H.pacificToday(now)==="2026-11-30");
 check("28 inclusive days",range.start==="2026-11-02"&&range.end==="2026-11-29");
 check("365 inclusive days",H.period(365,now).start==="2025-11-30");
 check("leap day",H.shift("2024-03-01",-1)==="2024-02-29");
 check("invalid calendar date",!H.validRange({start:"2026-02-30",end:"2026-03-01"},now));
 check("inverted dates",!H.validRange({start:"2026-11-03",end:"2026-11-02"},now));
 check("future or partial day",!H.validRange({start:"2026-11-29",end:"2026-11-30"},now));
 check("API live classification",H.type("LIVE_STREAM")==="LIVE_STREAM");
 check("API short classification",H.type("SHORTS")==="SHORTS");
 check("API uploaded classification",H.type("VIDEO_ON_DEMAND")==="VIDEO_ON_DEMAND");
 check("unknown classification",H.type("other")==="UNSPECIFIED");
 const rows=[{creatorContentType:"VIDEO_ON_DEMAND",views:12,estimatedMinutesWatched:60,subscribersGained:2},{creatorContentType:"VIDEO_ON_DEMAND",views:3,estimatedMinutesWatched:30,subscribersGained:1},{creatorContentType:"SHORTS",views:2,estimatedMinutesWatched:0,subscribersGained:0}];
 const c=H.classifyRows(rows);
 check("type aggregate independent of ranked list",c.VIDEO_ON_DEMAND.views===15&&c.VIDEO_ON_DEMAND.subscribersGained===3);
 check("missing metric stays null",c.VIDEO_ON_DEMAND.engagedViews===null);
 check("minutes to hours",H.displayContent(c.VIDEO_ON_DEMAND).watchTimeHours===1.5);
 check("zero preserved",H.displayContent(c.SHORTS).watchTimeHours===0);
 check("missing type not invented",H.displayContent(c.LIVE_STREAM)===null);
 check("storage channel isolation",H.key("dev",id)!==H.key("dev",other));
 check("HTML escaping",H.escapeHTML("<img>")=== "&lt;img&gt;");
 check("trailing cutoff includes 365 not 366 days",H.trailing([{date:"2025-11-30",value:99},{date:"2025-12-01",value:1},{date:"2026-11-30",value:2}]).total===3);
 check("duplicate days rejected",H.trailing([{date:"2026-11-30",value:1},{date:"2026-11-30",value:2}])===null);
 check("missing freshness unknown",H.freshness([],"2026-11-29",now).status==="unknown");
 check("stale data flagged",H.freshness([{date:"2026-11-20",value:1}],"2026-11-29",now).status==="stale");
 check("recent data flagged",H.freshness([{date:"2026-11-29",value:1}],"2026-11-29",now).status==="recent");
 check("two correct thresholds",H.thresholds[0].publicWatchHours===3000&&H.thresholds[1].publicWatchHours===4000);
 const state={channelInfo:{id},pulls:[],lifetime:null,recent28:null,quarterPlans:{},accessToken:"secret-not-exported"};
 const b=H.backup(state,now);
 check("versioned backup",b.schemaVersion==="1.0.0"&&H.validBackup(b,id));
 check("no token export",!JSON.stringify(b).includes("secret-not-exported"));
 check("eligibility unknown not zero",b.monetization.eligiblePublicWatchHours===null);
 check("wrong channel restore blocked",!H.validBackup(b,other));
 check("legacy backup not silently migrated",!H.validBackup({pulls:[]},id));
 check("malformed quarter plans rejected",!H.validBackup({...b,quarterPlans:{"2026-Q4":{targets:[]}}},id));
 return passed;
}
const passed=runTests(H); for(const n of passed) console.log("PASS "+n); console.log(passed.length+" tests passed");
