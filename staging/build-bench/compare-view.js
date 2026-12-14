"use strict";
const HangarCompareView=(()=>{
  function render(target, mine, theirs, {title="Compare videos at similar ages", replace=true}={}){
    if(!target)return;
    if(replace)target.replaceChildren();
    function add(parent,tag,txt,cls){const n=document.createElement(tag);if(txt)n.textContent=txt;if(cls)n.className=cls;parent.append(n);return n;}
    const section=add(target,"section",null,"h78-match");
    section.setAttribute("aria-label","Age-matched public comparison");
    add(section,"h3",title);
    add(section,"p","Creator grade: not available. The comparison below shows which video led in each public matchup. An automatic grade requires separate YouTube approval and is not a measure of a competitor’s private analytics.","h78-grade-note");
    const pairs=HangarBenchmark.agePairs(mine,theirs);
    const verified=pairs.some(({a})=>a.kind==="Live replay");
    const summary=verified?"Start with the verified replay pairs. Pick a higher-view replay and compare how clearly its title and thumbnail promise a build. Test one idea on your next stream; the counts don’t establish what caused it."
      :pairs.length?"Use the pairs as title or topic examples only. This section can mix Shorts and edited videos, so a lead is not a verdict on a format."
      :"No age-matched public view counts returned. Try a more active channel or check again after its newer uploads are at least a week old.";
    add(section,"p","What to do next: "+summary,"h78-compare-note");
    const views=new Intl.NumberFormat("en-US"), age=new Intl.NumberFormat("en-US",{maximumFractionDigits:1});
    for(const [kind,label] of [["Live replay","Verified livestream replays"],["Unclassified public video","Mixed public videos · format unverified"]]){
      const group=pairs.filter(({a})=>a.kind===kind);
      if(!group.length)continue;
      add(section,"h4",label);
      const list=add(section,"div",null,"h78-pair-list");
      for(const {a,b} of group){
        const row=add(list,"article",null,"h78-pair-row");
        for(const [item,other,name] of [[a,b,mine?.title||"Your channel"],[b,a,theirs?.title||"Compared channel"]]){
          const side=add(row,"div",null,"h78-pair-side");if(item.views>other.views)side.dataset.lead="true";
          add(side,"small",name);
          const link=add(side,"a",item.title||item.id);link.href="https://www.youtube.com/watch?v="+encodeURIComponent(item.id);link.target="_blank";link.rel="noopener noreferrer";
          add(side,"strong",views.format(item.views)+" public views");
          add(side,"small",age.format(item.ageDays)+" days old");
          if(item.views>other.views)add(side,"span","Higher public views in this pair","h78-lead");
          else if(item.views===other.views)add(side,"small","Tied public views");
        }
      }
    }
    add(section,"p","Matched within 3 days of age, 7–27 days old, each video used once. Counts are public lifetime views at lookup, not first-week historical views. Competitor CTR, retention, watch hours and viewer geography are unavailable.","h78-compare-note");
    const context=add(section,"p",null,"h78-compare-note");
    const help=add(context,"a","YouTube’s CTR guidance");help.href="https://support.google.com/youtube/answer/7628154";help.target="_blank";help.rel="noopener noreferrer";
    context.append(" is context for your own Studio data, not a score or an industry grade for these channels.");
  }
  return {render};
})();
