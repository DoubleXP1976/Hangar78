/** Hangar 78 isolated forecasting helpers. No I/O or analytics API. */
const DAY = 86400000;
export const CUTOVER = '2027-02-01';
export const SOURCE_DOCS = Object.freeze({
  current: 'https://support.google.com/youtube/answer/72851',
  change: 'https://support.google.com/youtube/answer/12843009'
});
export const METRICS = Object.freeze(['subscribers','qualifiedWatchHours','qualifiedShortsViews']);
export const GUARDRAILS = Object.freeze({lookbackDays: 56, minSnapshots: 4, minSpanDays: 21, minIntervalDays: 5, maxIntervalDays: 21, maxAgeDays: 14, maxProjectionDays: 56});
const toDay = (date) => {
  if(typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new TypeError('Use YYYY-MM-DD dates');
  const time=Date.parse(date+'T00:00:00Z');
  if(!Number.isFinite(time) || new Date(time).toISOString().slice(0,10)!==date) throw new RangeError('Invalid calendar date: '+date);
  return time/DAY;
};
const iso = (day) => new Date(day*DAY).toISOString().slice(0,10);
export function adsPolicy(date) {
  const future=toDay(date)>=toDay(CUTOVER);
  return {id:future?'feb-2027-new-applicants':'pre-feb-2027',effectiveFrom:future?CUTOVER:null,
    appliesTo:'New YPP applicants seeking ads and Premium revenue; already-enrolled status is separate',
    targets:{subscribers:1000,qualifiedWatchHours:future?8000:4000,qualifiedShortsViews:future?20000000:10000000},
    windows:{qualifiedWatchHours:future?'365 days':'12 months',qualifiedShortsViews:'90 days'}};
}
const has = (o,k)=>Object.prototype.hasOwnProperty.call(o,k);
function validate(rows, now) {
  if(!Array.isArray(rows)) throw new TypeError('snapshots must be an array');
  const dates=new Set();
  return rows.map(r=>{
    if(!r || typeof r!=='object') throw new TypeError('Snapshot must be an object');
    const day=toDay(r.date);
    if(day>now) throw new RangeError('Future snapshot: '+r.date);
    if(dates.has(day)) throw new RangeError('Duplicate snapshot date: '+r.date);
    dates.add(day);
    if(!['studio-earn','youtube-studio','youtube-analytics'].includes(r.source)) throw new TypeError('Unrecognized snapshot source');
    const sample={day,date:r.date};
    for(const key of METRICS) {
      if(!has(r,key) || r[key]==null) continue;
      // Analytics cannot supply the rolling YPP windows or a subscriber total.
      if(r.source==='youtube-analytics' || (key!=='subscribers' && r.source!=='studio-earn')) continue;
      const value=r[key];
      if(typeof value!=='number' || !Number.isFinite(value) || value<0 || value>Number.MAX_SAFE_INTEGER ||
        (key!=='qualifiedWatchHours' && !Number.isSafeInteger(value))) throw new RangeError('Invalid '+key+' on '+r.date);
      sample[key]=value;
    }
    return sample;
  }).sort((a,b)=>a.day-b.day);
}
function netPace(points, now) {
  if(!points.length)return {reason:'missing'};
  const latest=points[points.length-1];
  if(now-latest.day>GUARDRAILS.maxAgeDays)return {reason:'stale'};
  const partition=adsPolicy(iso(now)).id;
  const recent=points.filter(p=>now-p.day<=GUARDRAILS.lookbackDays && adsPolicy(p.date).id===partition);
  if(recent.length<GUARDRAILS.minSnapshots)return {reason:'insufficient_same_policy_snapshots'};
  // Thin to no more than one observation per five days. Drop excess dense samples,
  // keeping the best current evidence. Do not bridge large holes in the retained series.
  const used=[];
  for(let i=recent.length-1;i>=0;i--)if(!used.length || used[used.length-1].day-recent[i].day>=GUARDRAILS.minIntervalDays)used.push(recent[i]);
  used.reverse();
  if(used.length<GUARDRAILS.minSnapshots || latest.day-used[0].day<GUARDRAILS.minSpanDays)return {reason:'insufficient_spread'};
  const slopes=[];
  for(let i=1;i<used.length;i++) {
    const n=used[i].day-used[i-1].day;
    if(n>GUARDRAILS.maxIntervalDays)return {reason:'inconsistent_sampling'};
    slopes.push((used[i].value-used[i-1].value)/n);
  }
  const rates=slopes.slice().sort((a,b)=>a-b);
  const i=Math.floor(rates.length/2);
  const base=rates.length%2?rates[i]:(rates[i-1]+rates[i])/2;
  const summary={n:used.length,from:used[0].date,to:latest.date,observedLowPerDay:rates[0],observedMedianPerDay:base,observedHighPerDay:rates[rates.length-1]};
  if(base<=0 || slopes.at(-1)<=0)return {reason:'nonpositive_base_or_latest_pace',...summary};
  if(rates[0]<=0)return {reason:'unstable_nonpositive_interval',...summary};
  return {reason:null,low:rates[0],base,high:rates[rates.length-1],...summary};
}
export function forecastGoals({asOf,targetDate,snapshots,goals={}}) {
  const now=toDay(asOf), aim=targetDate==null?null:toDay(targetDate);
  if(aim!==null && aim<now) throw new RangeError('Target date precedes asOf');
  if(!goals || typeof goals!=='object' || Array.isArray(goals)) throw new TypeError('goals must be an object');
  const points=validate(snapshots,now), active=adsPolicy(asOf), targetPolicy=targetDate==null?active:adsPolicy(targetDate);
  const states={};
  for(const key of METRICS){
    if(has(goals,key) && (typeof goals[key]!=='number' || !Number.isFinite(goals[key]) || goals[key]<=0 || goals[key]>Number.MAX_SAFE_INTEGER ||
      (key!=='qualifiedWatchHours'&&!Number.isSafeInteger(goals[key])))) throw new RangeError('Invalid personal goal: '+key);
    const series=points.filter(p=>has(p,key)).map(p=>({day:p.day,date:p.date,value:p[key]}));
    const latest=series.at(-1), stale=latest?now-latest.day>GUARDRAILS.maxAgeDays:false;
    states[key]={latest,stale,pace:netPace(series,now)};
  }
  function compare(targets, comparisonPolicyId) {
    const metrics=Object.fromEntries(METRICS.map(key=>{
      const {latest,stale,pace}=states[key], target=targets[key];
      const out={target,latest:latest?.value??null,snapshotDate:latest?.date??null,
        ageDays:latest?now-latest.day:null,status:!latest?'missing':stale?'stale':latest.value>=target?'met_at_snapshot':'below_at_snapshot',
        remaining:latest?Math.max(0,target-latest.value):null,
        requiredNetPerDay:null, pace, dates:{low:null,base:null,high:null}, reason:null};
      if(!latest){out.reason='missing';return [key,out];}
      if(stale){out.reason='stale';return [key,out];}
      if(aim!==null && aim>now)out.requiredNetPerDay=out.remaining/(aim-now);
      if(out.remaining===0)return [key,out];
      if(now>=toDay(CUTOVER) && latest.day<toDay(CUTOVER)){
        out.reason='pre_cutover_snapshot';return [key,out];
      }
      if(pace.reason){out.reason=pace.reason;return [key,out];}
      const withheld={};
      for(const scenario of ['low','base','high']){
        const elapsed=Math.ceil(out.remaining/pace[scenario]);
        const crossing=latest.day+elapsed;
        if(crossing<=now)withheld[scenario]='not_confirmed_by_current_snapshot';
        else if(active.id!==comparisonPolicyId || (now<toDay(CUTOVER) && crossing>=toDay(CUTOVER)))withheld[scenario]='policy_cutover';
        else if(elapsed>GUARDRAILS.maxProjectionDays)withheld[scenario]='beyond_short_horizon';
        else out.dates[scenario]=iso(crossing);
      }
      if(Object.keys(withheld).length)out.withheld=withheld;
      if(out.dates.base===null)out.reason=withheld.base;
      return [key,out];
    }));
    return metrics;
  }
  const activeMetrics=compare(active.targets,active.id);
  // Observed joint comparison uses one date and must not treat pre-cutover readings
  // as verifying current new-policy thresholds.
  const observed = (path) => {
    const a=activeMetrics.subscribers,b=activeMetrics[path];
    if(a.ageDays===null || b.ageDays===null || a.status==='stale' || b.status==='stale' ||
      a.snapshotDate!==b.snapshotDate || adsPolicy(a.snapshotDate).id!==active.id)return 'not_verified';
    return a.remaining===0&&b.remaining===0?'thresholds_met_at_snapshot':'below_thresholds_at_snapshot';
  };
  const pathways={watch:observed('qualifiedWatchHours'),shorts:observed('qualifiedShortsViews')};
  const personalTargets={...targetPolicy.targets,...goals};
  const personalMetrics=compare(personalTargets,targetPolicy.id);
  for(const k of METRICS) if(!has(goals,k))delete personalMetrics[k];
  return {asOf,targetDate:targetDate??null,activePolicy:active,targetDatePolicy:targetPolicy,
    activeMetrics,targetDateMetrics:compare(targetPolicy.targets,targetPolicy.id),personalMetrics,pathways,
    numericAdsThresholds:Object.values(pathways).includes('thresholds_met_at_snapshot')?'met_at_snapshot':
      Object.values(pathways).every(v=>v==='below_thresholds_at_snapshot')?'below_at_snapshot':'not_verified',
    notes:[
      'Numeric thresholds only. Studio Earn and YouTube review determine eligibility, not this estimate.',
      'Qualified watch hours and Shorts views must come from dated Studio Earn rolling counters; Shorts Feed hours are not the watch-hour path.',
      'Paces are recent net changes, including expiration and revisions, not gross acquisition or confidence intervals.',
      'Single-metric crossings are conditional scenarios, not a date both requirements will be met. A rolling counter may drop before another threshold is reached.',
      'Target-date requirements are arithmetic net increases from the latest fresh snapshot, not forecasts; use absolute thresholds separately for personal goals.'
    ]};
}

