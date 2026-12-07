"""Doc + deck -> one self-contained HTML file.

Slides are SVG, so PNG export is a serialize-and-draw with no library, no CDN and
no network. Nothing in the output file reaches the internet.
"""
from __future__ import annotations
import json
from .schema import Doc
from .themes import THEMES, DEFAULT


def _meta(doc: Doc) -> dict:
    c = doc.coverage
    return {
        "source": doc.source, "unit": doc.unit, "subject": doc.subject,
        "value_unit": doc.value_unit or "", "value_name": doc.value_name or "",
        "year_start": c.year_start.isoformat(), "year_end": c.year_end.isoformat(),
        "measured_start": c.measured_start.isoformat(), "measured_end": c.measured_end.isoformat(),
        "year_days": c.year_days, "measured_days": c.measured_days,
        "share": round(c.share, 4), "method": c.method,
        "gaps": [{"start": g.start.isoformat(), "end": g.end.isoformat(), "reason": g.reason} for g in c.gaps],
        "active_days": sorted({e.at.date().isoformat() for e in doc.events}),
    }


def render(doc: Doc, deck: list[dict], theme: str = DEFAULT) -> str:
    payload = json.dumps({"meta": _meta(doc), "deck": deck, "themes": THEMES,
                          "theme": theme if theme in THEMES else DEFAULT}, default=str)
    return TEMPLATE.replace("/*__DATA__*/", payload).replace(
        "__TITLE__", f"{doc.source} Wrapped {doc.coverage.year_end.year}")


TEMPLATE = r"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>__TITLE__</title>
<style>
:root{--bg:#0D0C0B;--card:#171614;--ink:#F5F2EA;--dim:#8B857A;--a1:#F5F2EA;--a2:#C8B68A;--grid:#2A2724}
*{box-sizing:border-box}
html,body{margin:0;height:100%}
body{background:var(--bg);color:var(--ink);font:15px/1.5 ui-sans-serif,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;overflow:hidden}
#bar{position:fixed;inset:0 0 auto 0;z-index:9;display:flex;align-items:center;gap:14px;padding:10px 16px;background:color-mix(in srgb,var(--bg) 88%,transparent);backdrop-filter:blur(8px);border-bottom:1px solid var(--grid)}
#bar .lab{font:500 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.12em;text-transform:uppercase;color:var(--dim);white-space:nowrap}
#cov{flex:1;height:16px;display:block;min-width:60px}
select,button{font:inherit;font-size:12px;background:var(--card);color:var(--ink);border:1px solid var(--grid);border-radius:4px;padding:5px 9px;cursor:pointer}
button:hover,select:hover{border-color:var(--dim)}
button:focus-visible,select:focus-visible{outline:2px solid var(--a1);outline-offset:1px}
#deck{height:100%;overflow-y:auto;scroll-snap-type:y mandatory;scroll-behavior:smooth}
.slide{height:100%;scroll-snap-align:center;display:grid;place-items:center;padding:60px 16px 70px}
.slide svg{width:min(100%,460px);height:auto;border-radius:14px;box-shadow:0 18px 50px rgba(0,0,0,.35)}
#nav{position:fixed;inset:auto 0 0 0;z-index:9;display:flex;gap:8px;align-items:center;justify-content:center;padding:10px;background:color-mix(in srgb,var(--bg) 88%,transparent);border-top:1px solid var(--grid)}
#dots{display:flex;gap:5px;margin:0 6px}
#dots i{width:6px;height:6px;border-radius:50%;background:var(--grid);display:block;cursor:pointer}
#dots i.on{background:var(--a1)}
@media (prefers-reduced-motion:reduce){#deck{scroll-behavior:auto}}
</style>
</head>
<body>
<div id="bar">
  <span class="lab" id="src"></span>
  <svg id="cov" preserveAspectRatio="none" aria-label="Coverage across the year"></svg>
  <span class="lab" id="covlab"></span>
  <select id="theme" aria-label="Theme"></select>
</div>
<div id="deck"></div>
<div id="nav">
  <button id="prev" aria-label="Previous slide">&#8592;</button>
  <span id="dots"></span>
  <button id="next" aria-label="Next slide">&#8594;</button>
  <button id="png">Save PNG</button>
  <button id="share">Share card</button>
</div>
<script>
(function(){
"use strict";
var D = /*__DATA__*/;
var M = D.meta, DECK = D.deck, T = D.themes[D.theme] || D.themes.ink, W = 1080, H = 1350;

/* ---------- tiny svg helpers ---------- */
function esc(s){return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");}
function t(x,y,s,o){o=o||{};return '<text x="'+x+'" y="'+y+'" fill="'+(o.fill||T.ink)+'" font-size="'+(o.size||40)+
  '" font-weight="'+(o.weight||400)+'" font-family="'+(o.mono?'ui-monospace,SFMono-Regular,Menlo,monospace':'ui-sans-serif,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif')+
  '" letter-spacing="'+(o.ls||0)+'" text-anchor="'+(o.anchor||"start")+'" opacity="'+(o.op==null?1:o.op)+'">'+esc(s)+'</text>';}
function rect(x,y,w,h,f,r){return '<rect x="'+x+'" y="'+y+'" width="'+Math.max(w,0)+'" height="'+Math.max(h,0)+'" fill="'+f+'" rx="'+(r||0)+'"/>';}
function wrap(s,per){var w=String(s).split(/\s+/),l=[],c="";w.forEach(function(x){if((c+" "+x).trim().length>per){l.push(c.trim());c=x;}else c+=" "+x;});if(c.trim())l.push(c.trim());return l;}
function fit(s,max,base){var n=String(s).length;return n<=max?base:Math.max(base*max/n,base*0.42);}
function nf(n){return (Math.round(n*100)/100).toLocaleString();}

/* ---------- slide painters ---------- */
function frame(inner){return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+W+' '+H+'" width="'+W+'" height="'+H+'">'+
  rect(0,0,W,H,T.bg)+inner+
  t(92,H-70,M.source+" "+String(M.year_end).slice(0,4),{size:26,fill:T.dim,mono:true,ls:2})+
  t(W-92,H-70,Math.round(M.share*100)+"% of the year measured",{size:26,fill:T.dim,mono:true,anchor:"end"})+
  '</svg>';}
function kicker(s){return t(92,170,s,{size:28,fill:T.a2,mono:true,ls:4});}

function sCover(){
  var y0=String(M.year_start).slice(0,4),y1=String(M.year_end).slice(0,4);
  var ttl=wrap(M.source+" Wrapped",11),y=430,o=kicker(y0===y1?y0:y0+" to "+y1);
  ttl.forEach(function(l){o+=t(92,y,l,{size:fit(l,11,118),weight:800});y+=128;});
  if(M.subject&&M.subject!==y1)o+=t(92,y+40,M.subject,{size:40,fill:T.dim});
  o+=rect(92,H-250,W-184,3,T.grid);
  o+=t(92,H-180,M.measured_days+" of "+M.year_days+" days on record",{size:30,fill:T.dim,mono:true});
  return frame(o);
}
function sHeadline(s){
  var o=kicker("THE YEAR"),big=nf(s.count),y=470;
  o+=t(92,y,big,{size:fit(big,5,230),weight:800,fill:T.a1});
  o+=t(92,y+96,s.unit,{size:56,weight:600});
  if(s.value!=null){o+=t(92,y+230,(M.value_unit||"")+nf(s.value),{size:92,weight:800});
    o+=t(92,y+290,M.value_name||"total",{size:30,fill:T.dim,mono:true,ls:2});}
  o+=t(92,y+430,s.active_days+" active days",{size:40,fill:T.dim});
  var lines=wrap(s.method,46),yy=H-370;
  o+=rect(92,yy-56,W-184,2,T.grid);
  lines.slice(0,3).forEach(function(l){o+=t(92,yy,l,{size:27,fill:T.dim});yy+=38;});
  return frame(o);
}
function bars(vals,labels,opts){
  opts=opts||{};var x0=92,x1=W-92,y0=opts.y||520,h=opts.h||420,n=vals.length;
  var max=Math.max.apply(null,vals.concat([1])),gap=opts.gap==null?10:opts.gap;
  var bw=(x1-x0-gap*(n-1))/n,o="";
  for(var i=0;i<n;i++){
    var bh=Math.max(vals[i]/max*h,vals[i]>0?6:2);
    o+=rect(x0+i*(bw+gap),y0+h-bh,bw,bh,vals[i]>0?(opts.fill||T.a1):T.grid,3);
    if(labels&&(n<=12||i%2===0))o+=t(x0+i*(bw+gap)+bw/2,y0+h+42,labels[i],{size:opts.ls||24,fill:T.dim,anchor:"middle",mono:true});
    if(opts.showVals&&vals[i]>0)o+=t(x0+i*(bw+gap)+bw/2,y0+h-bh-18,vals[i],{size:24,fill:T.ink,anchor:"middle",weight:600});
  }
  return o;
}
function sClock(s){
  var hrs=[],lab=[];for(var h=0;h<24;h++){hrs.push(s.hours[h]||0);lab.push(h%3===0?(h%12||12)+(h<12?"a":"p"):"");}
  var pk=s.peak==null?"":((s.peak%12||12)+(s.peak<12?" AM":" PM"));
  var o=kicker("THE CLOCK");
  o+=t(92,300,"Peak hour",{size:36,fill:T.dim});
  o+=t(92,400,pk,{size:104,weight:800,fill:T.a1});
  o+=bars(hrs,lab,{y:560,h:380,gap:6});
  o+=t(92,H-250,Math.round(s.late_share*100)+"% after 7pm",{size:40,fill:T.ink});
  return frame(o);
}
var FULLDAY={Mon:"Monday",Tue:"Tuesday",Wed:"Wednesday",Thu:"Thursday",Fri:"Friday",Sat:"Saturday",Sun:"Sunday"};
function sWeek(s){
  var k=Object.keys(s.days),v=k.map(function(d){return s.days[d];});
  var top=k[v.indexOf(Math.max.apply(null,v))];
  var o=kicker("THE WEEK");
  o+=t(92,300,"Your day is",{size:36,fill:T.dim});
  o+=t(92,400,FULLDAY[top]||top,{size:96,weight:800,fill:T.a1});
  o+=bars(v,k,{y:580,h:360,showVals:true});
  return frame(o);
}
function sRhythm(s){
  var o=kicker("THE RHYTHM");
  o+=t(92,300,"Longest run",{size:32,fill:T.dim});
  o+=t(92,400,s.streak+" days",{size:96,weight:800,fill:T.a1});
  o+=t(92,452,"from "+s.streak_from,{size:28,fill:T.dim,mono:true});
  o+=rect(92,560,W-184,2,T.grid);
  o+=t(92,680,"Longest silence",{size:32,fill:T.dim});
  o+=t(92,780,s.gap+" days",{size:96,weight:800,fill:T.a2});
  o+=t(92,832,s.gap_from+" → "+s.gap_to,{size:28,fill:T.dim,mono:true});
  return frame(o);
}
function sTop(s){
  var rows=s.rows.slice(0,6),max=Math.max.apply(null,rows.map(function(r){return r.count;}).concat([1]));
  var o=kicker("TOP "+String(s.dim).toUpperCase()),y=300;
  o+=t(92,y,s.distinct+" distinct, "+s.total+" in total",{size:30,fill:T.dim});
  y=400;
  var GUT=118,track=W-184-GUT;
  rows.forEach(function(r,i){
    var bw=Math.max(track*r.count/max,6);
    o+=rect(92,y,bw,56,i===0?T.a1:T.grid,4);
    var lab=r.label.length>26?r.label.slice(0,25)+"...":r.label;
    var inside=bw>lab.length*16+28;
    o+=t(inside?108:92+bw+14,y+38,lab,{size:30,weight:i===0?700:400,fill:(inside&&i===0)?T.bg:T.ink});
    o+=t(W-92,y+38,String(r.count),{size:30,anchor:"end",fill:T.dim,mono:true});
    y+=84;
  });
  return frame(o);
}
function sPhase(s){
  var r=s.rows[0],o=kicker("A PHASE");
  var ln=wrap(r.label,16),y=320;
  ln.slice(0,2).forEach(function(l){o+=t(92,y,l,{size:fit(l,16,78),weight:800,fill:T.a2});y+=86;});
  o+=t(92,y+60,r.n+"× in "+r.span_days+" days",{size:56,weight:600});
  o+=t(92,y+120,r.from+"  →  "+r.to,{size:30,fill:T.dim,mono:true});
  var x0=92,wTot=W-184,d0=Date.parse(M.measured_start),d1=Date.parse(M.measured_end);
  var fx=(Date.parse(r.from)-d0)/(d1-d0||1),tx=(Date.parse(r.to)-d0)/(d1-d0||1),yy=y+230;
  o+=rect(x0,yy,wTot,10,T.grid,5);
  o+=rect(x0+wTot*fx,yy,Math.max(wTot*(tx-fx),8),10,T.a2,5);
  o+=t(92,H-250,"Then nothing for "+r.silent_since+" days.",{size:44,weight:600});
  return frame(o);
}
function sRepeats(s){
  var r=s.rows[0]||{label:"—",n:0},o=kicker("THE REPEAT");
  o+=t(92,300,s.distinct+" different combinations",{size:34,fill:T.dim});
  o+=t(92,390,s.in_repeats+" of "+s.total+" were repeats",{size:46,weight:600});
  o+=rect(92,470,W-184,2,T.grid);
  o+=t(92,580,"You kept coming back to",{size:30,fill:T.dim,mono:true,ls:2});
  var ln=wrap(r.label,20),y=670;
  ln.slice(0,3).forEach(function(l){o+=t(92,y,l,{size:fit(l,20,66),weight:800,fill:T.a1});y+=78;});
  o+=t(92,y+50,r.n+" times",{size:48,weight:600});
  return frame(o);
}
function sConverge(s){
  var o=kicker("THE DRIFT");
  o+=t(92,320,"Early in the year",{size:32,fill:T.dim});
  o+=t(92,420,s.early_variety+" kinds",{size:82,weight:800});
  o+=t(92,560,"By the end",{size:32,fill:T.dim});
  o+=t(92,660,s.late_variety+" kinds",{size:82,weight:800,fill:T.a1});
  var ln=wrap("Settled on "+s.settled_on,22),y=820;
  ln.slice(0,3).forEach(function(l){o+=t(92,y,l,{size:42,fill:T.ink});y+=56;});
  return frame(o);
}
function sCoverage(){
  var o=kicker("WHAT THIS COULD NOT SEE");
  o+=t(92,330,Math.round(M.share*100)+"%",{size:200,weight:800,fill:T.a1});
  o+=t(92,420,"of the year is on record",{size:40,fill:T.ink});
  var x0=92,wTot=W-184,yy=540,d0=Date.parse(M.year_start),d1=Date.parse(M.year_end);
  o+=rect(x0,yy,wTot,44,T.grid,6);
  var fx=(Date.parse(M.measured_start)-d0)/(d1-d0||1),tx=(Date.parse(M.measured_end)-d0)/(d1-d0||1);
  o+=rect(x0+wTot*fx,yy,Math.max(wTot*(tx-fx),6),44,T.a1,6);
  o+=t(92,yy+96,M.measured_start+"  →  "+M.measured_end,{size:28,fill:T.dim,mono:true});
  var y=yy+190;
  wrap(M.method,42).slice(0,4).forEach(function(l){o+=t(92,y,l,{size:32,fill:T.ink});y+=46;});
  (M.gaps||[]).slice(0,2).forEach(function(g){
    y+=30;wrap(g.start+" to "+g.end+": "+g.reason,44).slice(0,2).forEach(function(l){o+=t(92,y,l,{size:28,fill:T.a2});y+=40;});
  });
  return frame(o);
}

var PAINT={headline:sHeadline,clock:sClock,week:sWeek,rhythm:sRhythm,top:sTop,phases:sPhase,
           repeats:sRepeats,convergence:sConverge};

function slides(){
  var out=[{svg:sCover(),name:"cover"}];
  DECK.forEach(function(s){
    if(s.kind==="phases"&&(!s.rows||!s.rows.length))return;
    if(s.kind==="convergence"&&!s.enough)return;
    if(s.kind==="top"&&(!s.rows||!s.rows.length))return;
    var f=PAINT[s.kind];if(f)out.push({svg:f(s),name:s.kind+(s.dim?"-"+s.dim:"")});
  });
  out.push({svg:sCoverage(),name:"coverage"});
  return out;
}

/* ---------- page ---------- */
var deckEl=document.getElementById("deck"),dotsEl=document.getElementById("dots"),cur=0,S=[];
function paint(){
  for(var k in T)document.documentElement.style.setProperty("--"+k,T[k]);
  S=slides();
  deckEl.innerHTML=S.map(function(s){return '<section class="slide">'+s.svg+'</section>';}).join("");
  dotsEl.innerHTML=S.map(function(_,i){return '<i data-i="'+i+'"></i>';}).join("");
  mark();
}
function mark(){var d=dotsEl.children;for(var i=0;i<d.length;i++)d[i].className=i===cur?"on":"";}
function go(i){cur=Math.max(0,Math.min(S.length-1,i));deckEl.children[cur].scrollIntoView({block:"center"});mark();}
document.getElementById("prev").onclick=function(){go(cur-1);};
document.getElementById("next").onclick=function(){go(cur+1);};
dotsEl.onclick=function(e){if(e.target.dataset.i)go(+e.target.dataset.i);};
addEventListener("keydown",function(e){
  if(e.key==="ArrowDown"||e.key==="ArrowRight"||e.key===" "){e.preventDefault();go(cur+1);}
  if(e.key==="ArrowUp"||e.key==="ArrowLeft"){e.preventDefault();go(cur-1);}
});
deckEl.onscroll=function(){var i=Math.round(deckEl.scrollTop/deckEl.clientHeight);if(i!==cur){cur=i;mark();}};

/* coverage strip in the bar */
(function(){
  var svg=document.getElementById("cov"),d0=Date.parse(M.year_start),d1=Date.parse(M.year_end),n=M.year_days;
  var act={};M.active_days.forEach(function(d){act[d]=1;});
  var s='<rect x="0" y="0" width="'+n+'" height="16" fill="'+T.grid+'"/>';
  var ms=(Date.parse(M.measured_start)-d0)/864e5,me=(Date.parse(M.measured_end)-d0)/864e5;
  s+='<rect x="'+ms+'" y="0" width="'+Math.max(me-ms,1)+'" height="16" fill="'+T.a1+'" opacity=".28"/>';
  M.active_days.forEach(function(d){var x=(Date.parse(d)-d0)/864e5;s+='<rect x="'+x+'" y="0" width="1" height="16" fill="'+T.a1+'"/>';});
  svg.setAttribute("viewBox","0 0 "+n+" 16");svg.innerHTML=s;
  document.getElementById("src").textContent=M.source;
  document.getElementById("covlab").textContent=M.measured_days+"/"+M.year_days+" days";
})();

/* themes */
var sel=document.getElementById("theme");
Object.keys(D.themes).forEach(function(k){var o=document.createElement("option");o.value=k;o.textContent=k;if(k===D.theme)o.selected=true;sel.appendChild(o);});
sel.onchange=function(){T=D.themes[sel.value];paint();
  var svg=document.getElementById("cov");svg.innerHTML="";
  var d0=Date.parse(M.year_start);
  var s='<rect x="0" y="0" width="'+M.year_days+'" height="16" fill="'+T.grid+'"/>';
  var ms=(Date.parse(M.measured_start)-d0)/864e5,me=(Date.parse(M.measured_end)-d0)/864e5;
  s+='<rect x="'+ms+'" y="0" width="'+Math.max(me-ms,1)+'" height="16" fill="'+T.a1+'" opacity=".28"/>';
  M.active_days.forEach(function(d){s+='<rect x="'+((Date.parse(d)-d0)/864e5)+'" y="0" width="1" height="16" fill="'+T.a1+'"/>';});
  svg.innerHTML=s;go(cur);};

/* PNG export: serialize the live SVG, draw it, save. No library, no network. */
function toPNG(svgText,w,h,name,scale){
  scale=scale||2;
  var img=new Image(),url=URL.createObjectURL(new Blob([svgText],{type:"image/svg+xml;charset=utf-8"}));
  img.onload=function(){
    var c=document.createElement("canvas");c.width=w*scale;c.height=h*scale;
    var x=c.getContext("2d");x.drawImage(img,0,0,c.width,c.height);
    URL.revokeObjectURL(url);
    c.toBlob(function(b){
      var a=document.createElement("a");a.href=URL.createObjectURL(b);a.download=name+".png";
      document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(a.href);},2000);
    },"image/png");
  };
  img.onerror=function(){alert("Could not render this slide to PNG in this browser.");URL.revokeObjectURL(url);};
  img.src=url;
}
document.getElementById("png").onclick=function(){
  toPNG(S[cur].svg,W,H,(M.source+"-wrapped-"+S[cur].name).toLowerCase().replace(/[^a-z0-9-]+/g,"-"));
};
document.getElementById("share").onclick=function(){
  var hl=DECK.filter(function(s){return s.kind==="headline";})[0];
  var ow=1200,oh=630,o=rect(0,0,ow,oh,T.bg);
  o+=t(72,150,M.source+" Wrapped "+String(M.year_end).slice(0,4),{size:34,fill:T.a2,mono:true,ls:3});
  o+=t(72,300,nf(hl?hl.count:0)+" "+M.unit,{size:112,weight:800,fill:T.a1});
  if(hl&&hl.value!=null)o+=t(72,390,(M.value_unit||"")+nf(hl.value)+" · "+hl.active_days+" active days",{size:40,fill:T.ink});
  o+=t(72,oh-90,Math.round(M.share*100)+"% of the year measured · "+M.measured_start+" to "+M.measured_end,{size:28,fill:T.dim,mono:true});
  var svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+ow+' '+oh+'" width="'+ow+'" height="'+oh+'">'+o+'</svg>';
  toPNG(svg,ow,oh,(M.source+"-wrapped-card").toLowerCase(),2);
};

paint();
})();
</script>
</body>
</html>
"""
