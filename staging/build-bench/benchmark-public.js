"use strict";
const HangarBenchmark = (() => {
  const DAY = 864e5;
  const channelId = /^UC[\w-]{22}$/;
  const videoId = /^[\w-]{11}$/;
  const leaders = Object.freeze([
    Object.freeze({id:"UCowMgqWFV83mFHLKo32_O4w", label:"Mecha Gaikotsu", lens:"Kit reviews and packaging"}),
    Object.freeze({id:"UCAgGBehH9xUCSuGvbatgVzg", label:"ZakuAurelius", lens:"Builds, reviews and community"}),
    Object.freeze({id:"UCmTirt4GHaPXVBDOYfW3nDg", label:"Studio G", lens:"Cinematic custom builds"}),
    Object.freeze({id:"UCkZSITj2mlYvFbursVms1pg", label:"Kakarot197", lens:"Universal Century lore"}),
    Object.freeze({handle:"@Senasuke", label:"せなすけの模型", lens:"Japanese-language painting and builds"})
  ]);
  function asCount(s) {
    if (typeof s !== "string" || !/^\d+$/.test(s)) return null;
    const x=Number(s);
    return Number.isSafeInteger(x) ? x : null;
  }
  function lookup(input) {
    if(typeof input!=="string") throw Error("Use a YouTube handle or channel ID");
    const ids=input.trim();
    if(channelId.test(ids)) return {id:ids};
    if(/^@[^\s/<>?#]{1,80}$/u.test(ids)) return {forHandle:ids};
    throw Error("Use a YouTube handle or channel ID");
  }
  function median(values) {
    const exact=values.filter(Number.isFinite).sort((a,b)=>a-b);
    const mid=Math.floor(exact.length/2);
    return !exact.length ? null : exact.length%2 ? exact[mid] : (exact[mid-1]+exact[mid])/2;
  }
  function summarize(videos, now, {minAge=7,maxAge=28,minSample=3}={}) {
    if(!Number.isFinite(now)||!Number.isInteger(minAge)||!Number.isInteger(maxAge)||minAge<0||maxAge<=minAge||!Number.isInteger(minSample)||minSample<2)throw Error("Invalid comparison window");
    const rows=[], seen=new Set;
    for(const v of videos || []) {
      if(!videoId.test(v?.id || "")||seen.has(v.id))continue;
      seen.add(v.id);
      if(v.status?.privacyStatus!=="public"||["upcoming","live"].includes(v.snippet?.liveBroadcastContent))continue;
      if(v.snippet?.liveBroadcastContent!=="none")continue;
      const live=!!v.liveStreamingDetails?.actualStartTime;
      if(live&&!v.liveStreamingDetails?.actualEndTime)continue;
      const date=Date.parse(live?v.liveStreamingDetails.actualEndTime:v.snippet?.publishedAt);
      const age=(now-date)/DAY;
      if(!Number.isFinite(age)||age<minAge||age>=maxAge)continue;
      rows.push({id:v.id, kind:live?"Live replay":"Unclassified public video",views:asCount(v.statistics?.viewCount), title:v.snippet?.title??null, ageDays:age});
    }
    const rec={};
    for(const kind of ["Live replay","Unclassified public video"]) {
      const x=rows.filter(r=>r.kind===kind), v=x.map(r=>r.views).filter(Number.isFinite);
      rec[kind]={observedCount:x.length,countWithViews:v.length,medianLifetimeViews:v.length>=minSample?median(v):null};
    }
    return {startAgeDaysInclusive:minAge,endAgeDaysExclusive:maxAge,groups:rec,rows};
  }
  async function read(input, request, {maxPages=2,now=Date.now()}={}) {
    if(!Number.isInteger(maxPages)||maxPages<1||maxPages>5)throw Error("Invalid comparison page cap");
    const c=(await request("channels.list",{...lookup(input),part:"snippet,statistics,contentDetails"}))?.items;
    if(c?.length!==1)throw Error("Public channel not uniquely resolved");
    const ch=c[0], uploads=ch.contentDetails?.relatedPlaylists?.uploads;
    if(!channelId.test(ch.id||"")||typeof uploads!=="string"||!uploads)throw Error("YouTube did not return a public uploads list");
    let tab, ids=new Set(), examined=0;
    for(let i=0;i<maxPages;i++) {
      const p=await request("playlistItems.list",{playlistId:uploads,part:"contentDetails",maxResults:50,...(tab?{pageToken:tab}:{})});
      for(const item of p?.items??[]) {
        const vid=item.contentDetails?.videoId;
        if(videoId.test(vid||""))ids.add(vid);
      }
      examined+=p?.items?.length??0;
      const next=p?.nextPageToken;
      if(!next||next===tab){tab=next;break;}
      tab=next;
    }
    let detail=[], idsArray=[...ids];
    for(let i=0;i<idsArray.length;i+=50) {
      const v=await request("videos.list",{part:"snippet,status,statistics,liveStreamingDetails",id:idsArray.slice(i,i+50).join(",")});
      detail.push(...(v?.items??[]));
    }
    return {id:ch.id,title:ch.snippet?.title??null,
      subscribers:ch.statistics?.hiddenSubscriberCount?null:asCount(ch.statistics?.subscriberCount),
      observedAt:new Date(now).toISOString(),playlistRowsScanned:examined,scannedEntirePlaylist:!tab,
      coverageNote:"Recent public playlist sample; view counts are lifetime totals observed today in the same video-age band, not first-week historical counts. Unclassified includes Shorts and edited uploads. No competitor private analytics.",
      ...summarize(detail,now)};
  }
  function stage(subscribers, ownerSubscribers) {
    if(!Number.isFinite(subscribers)||!Number.isFinite(ownerSubscribers)||ownerSubscribers<=0)return "Size unverified";
    const x=subscribers/ownerSubscribers;
    return x>=.5&&x<=5?"Peer-size candidate":x>5?"Aspirational benchmark":"Smaller channel";
  }
  function agePairs(owner,peer,tolerance=3){
    if(!Array.isArray(owner?.rows)||!Array.isArray(peer?.rows))return [];
    const options=[];
    for(const a of owner.rows)for(const b of peer.rows){
      const gap=Math.abs(a.ageDays-b.ageDays);
      if(a.kind===b.kind&&Number.isFinite(a.views)&&Number.isFinite(b.views)&&gap<=tolerance)options.push({a,b,gap});
    }
    const left=new Set(),right=new Set(),pairs=[];
    for(const pair of options.sort((x,y)=>x.gap-y.gap)){
      if(left.has(pair.a.id)||right.has(pair.b.id))continue;
      left.add(pair.a.id);right.add(pair.b.id);pairs.push(pair);
      if(pairs.length>=12)break;
    }
    return pairs;
  }
  async function discoverPeers(request, ownerId, ownerSubscribers, now=Date.now()){
    if(!channelId.test(ownerId||"")||!Number.isFinite(now))throw Error("A verified owner channel is required");
    const after=new Date(now-90*DAY).toISOString(), found=new Map();
    const searches=[
      {q:"Gunpla build review Gundam model kit",relevanceLanguage:"en",regionCode:"US"},
      {q:"Gunpla live build Gundam model kit",relevanceLanguage:"en",regionCode:"US",order:"date"},
      {q:"ガンプラ 製作 レビュー",relevanceLanguage:"ja",regionCode:"JP"},
      {q:"ガンプラ 組み立て 塗装",relevanceLanguage:"ja",regionCode:"JP",order:"date"}
    ];
    let completed=0;
    for(const query of searches){
      let res;
      try{res=await request("search.list",{...query,part:"snippet",type:"video",publishedAfter:after,maxResults:25});completed++;}
      catch{continue;}
      for(const item of res?.items??[]){
        const id=item.snippet?.channelId,itemId=item.id?.videoId;
        if(id===ownerId||!channelId.test(id||"")||!videoId.test(itemId||""))continue;
        if(!found.has(id))found.set(id,{hits:new Set(),languages:new Set()});
        found.get(id).hits.add(itemId);found.get(id).languages.add(query.relevanceLanguage);
      }
    }
    if(!completed)throw Error("YouTube search unavailable");
    const ids=[...found.keys()], eligible=[];
    for(let i=0;i<ids.length;i+=50){
      const r=await request("channels.list",{part:"snippet,statistics",id:ids.slice(i,i+50).join(",")});
      for(const c of r?.items??[]){
        const candidate=found.get(c.id);
        const n=c.statistics?.hiddenSubscriberCount?null:asCount(c.statistics?.subscriberCount);
        if(!candidate||n==null||n>=1000)continue;
        const country=/^[A-Z]{2}$/.test(c.snippet?.country??"")?c.snippet.country:null;
        if(country&&country!=="US"&&country!=="JP")continue;
        eligible.push({id:c.id,title:c.snippet?.title??null,subscribers:n,country,matchedVideos:candidate.hits.size,searchLanguages:[...candidate.languages],sizeDistance:Number.isFinite(ownerSubscribers)&&ownerSubscribers>0?Math.abs(Math.log(Math.max(n,1)/ownerSubscribers)):0});
      }
    }
    eligible.sort((a,b)=>Number(!!b.country)-Number(!!a.country)||b.matchedVideos-a.matchedVideos||a.sizeDistance-b.sizeDistance);
    const picks=[],known=new Set();
    for(const lang of ["en","ja"])for(const item of eligible.filter(x=>x.searchLanguages.includes(lang)).slice(0,3))if(!known.has(item.id)){picks.push(item);known.add(item.id);}
    return picks;
  }
  return {leaders,lookup,median,summarize,read,stage,discoverPeers,agePairs};
})();
if(typeof module!=="undefined")module.exports=HangarBenchmark;
