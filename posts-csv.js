"use strict";
// A small CSV reader for the app's fixed import format, including quoted commas and escaped quotes.
function parsePostCsv(text,latest,H){
  const records=[],row=[];
  let field="",quoted=false,closed=false;
  text=text.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n");
  function finishField(){row.push(field.trim());field="";closed=false;}
  function finishRow(){finishField();if(row.some(Boolean))records.push(row.splice(0));else row.length=0;}
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(quoted){
      if(ch!=='"'){field+=ch;continue;}
      if(text[i+1]==='"'){field+='"';i++;continue;}
      quoted=false;closed=true;continue;
    }
    if(ch===","){finishField();continue;}
    if(ch==="\n"){finishRow();continue;}
    if(ch==='"'&&!field&&!closed){quoted=true;continue;}
    if(closed||ch==='"')throw Error("Unexpected quotation mark near record "+(records.length+1));
    field+=ch;
  }
  if(quoted)throw Error("Unclosed quoted field.");
  finishRow();
  const header=["date","name","type","window","impressions","reactions","poll_votes"];
  if(records.shift()?.join("|")!==header.join("|"))throw Error("Use the template column names and order.");
  if(!records.length||records.length>4000)throw Error("Include 1 to 4,000 post records.");
  const keys=new Set();
  return records.map((fields,index)=>{
    const fail=message=>{throw Error("Record "+(index+1)+": "+message);};
    const [date,name,kind,window,...counts]=fields;
    if(fields.length!==7||window!=="first_24h")fail("Expected seven columns and window first_24h.");
    if(counts.some(c=>c!==""&&!/^\d+$/.test(c)))fail("Counts must be whole numbers or blank.");
    const [impressions,reactions,votes]=counts.map(c=>c===""?null:Number(c));
    const post={date,name,kind,impressions,reactions,votes};
    if(date>latest||!H.validPosts([post]))fail("Check the date, name, type and counts. Votes apply only to Poll.");
    const key=H.postKey(post);
    if(keys.has(key))fail("Duplicate date, name and type in this file.");
    keys.add(key);return post;
  });
}
if(typeof module!=="undefined")module.exports=parsePostCsv;
