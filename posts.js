"use strict";
const postForm=document.getElementById("postsForm");
const postsEnd=document.getElementById("postsEnd");
const sampleEnd="2026-12-11";
let demoPosts=[["2026-12-09","Winter paint",140,12],["2026-12-07","Kit choices",160,0],
  ["2026-12-02","Decal choices",120,8],["2026-11-30","Winter kits",100,null]].map(
  ([date,name,impressions,votes])=>({date,name,impressions,votes,kind:"Poll",reactions:null}));
function resetPostForm(){
  postForm.reset();postForm.elements.votes.disabled=true;postsEnd.value="";
  for(const id of ["postsStatus","postsSummary","postsHistory"])document.getElementById(id).replaceChildren();
}
postForm.elements.kind.onchange=()=>{
  const votes=postForm.elements.votes;
  votes.disabled=postForm.elements.kind.value!=="Poll";
  if(votes.disabled)votes.value="";
};
function drawPosts(){
  const connected=!!state.channelInfo;
  const rows=connected?(state.posts||[]):demoPosts;
  const latest=connected?H78G05.shift(H78G05.pacificToday(),-1):sampleEnd;
  postsEnd.max=latest;postForm.elements.date.max=latest;
  if(!postsEnd.value)postsEnd.value=latest;
  const summary=document.getElementById("postsSummary");
  summary.replaceChildren();
  function line(text){const p=document.createElement("p");p.textContent=text;summary.append(p);}
  if(postsEnd.validity.valid){
    const periods=[0,7].map(offset=>{
      const end=H78G05.shift(postsEnd.value,-offset),start=H78G05.shift(end,-6);
      const posts=rows.filter(p=>p.date>=start&&p.date<=end);
      const count=posts.filter(p=>p.impressions!==null).length;
      const total=count && count===posts.length?posts.reduce((n,p)=>n+p.impressions,0).toLocaleString():"—";
      line(start+" – "+end+" · "+posts.length+" recorded posts · "+total+" impressions ("+count+"/"+posts.length+" recorded)");
      return posts;
    });
    const kinds=[...new Set(periods[0].map(p=>p.kind))].sort();
    for(const kind of kinds){
      const groups=periods.map(group=>group.filter(p=>p.kind===kind));
      if(groups.some(group=>group.length<2||group.some(p=>p.impressions===null)))continue;
      const [current,prior]=groups.map(group=>group.reduce((sum,p)=>sum+p.impressions,0)/group.length);
      line(kind+" posts averaged "+current.toLocaleString()+" first-day impressions versus "+prior.toLocaleString()+" previously ("+groups.map(g=>g.length).join(" vs ")+" recorded posts).");
      break;
    }
  } else line("Choose a completed comparison date.");
  const history=document.getElementById("postsHistory");history.replaceChildren();
  if(!rows.length)history.textContent="No posts recorded for this channel.";
  for(const p of [...rows].sort((a,b)=>b.date.localeCompare(a.date))){
    const item=document.createElement("p");
    item.textContent=p.date+" · "+p.name+" · "+p.kind+" · impressions "+(p.impressions??"—")+" · reactions "+(p.reactions??"—")+(p.kind==="Poll"?" · votes "+(p.votes??"—"):"");
    history.append(item);
  }
}
postsEnd.onchange=drawPosts;
postForm.onsubmit=event=>{
  event.preventDefault();
  const f=postForm.elements, row={date:f.date.value,name:f.name.value.trim(),kind:f.kind.value};
  for(const key of ["impressions","reactions","votes"])row[key]=f[key].value===""?null:f[key].valueAsNumber;
  const connected=!!state.channelInfo,existing=connected?(state.posts||[]):demoPosts;
  const posts=existing.filter(p=>H78G05.postKey(p)!==H78G05.postKey(row)).concat(row);
  const status=document.getElementById("postsStatus");
  if(!H78G05.validPosts(posts)){status.textContent="Check the name, date and counts. Counts must be whole numbers.";return;}
  try{
    if(connected){saveBundle({...state,posts});state.posts=posts;}else demoPosts=posts;
    postForm.reset();f.votes.disabled=true;drawPosts();
    status.textContent=connected?"Post saved for this channel.":"Demo post saved for this session.";
  }catch{status.textContent="Could not save the post in this browser.";}
};
document.getElementById("postCsv").onchange=async event=>{
  const input=event.target,file=input.files[0],epoch=state.sessionEpoch,id=state.channelInfo?.id;
  input.value="";
  if(!file)return;
  const status=document.getElementById("postsStatus");
  try{
    if(file.size>1024*1024)throw Error("CSV exceeds 1 MiB.");
    const text=await file.text();
    if(epoch!==state.sessionEpoch||id!==state.channelInfo?.id)return;
    const imported=parsePostCsv(text,postForm.elements.date.max,H78G05);
    const merged=new Map((id?(state.posts||[]):demoPosts).map(p=>[H78G05.postKey(p),p]));
    for(const post of imported)merged.set(H78G05.postKey(post),post);
    const posts=[...merged.values()];
    if(!H78G05.validPosts(posts))throw Error("Combined records exceed the allowed size.");
    if(id){saveBundle({...state,posts});state.posts=posts;}else demoPosts=posts;
    drawPosts();status.textContent="Imported "+imported.length+" first-day records"+(id?" for this channel.":" into this demo session.");
  }catch(error){if(epoch===state.sessionEpoch&&id===state.channelInfo?.id)status.textContent="Import failed. "+error.message;}
};
