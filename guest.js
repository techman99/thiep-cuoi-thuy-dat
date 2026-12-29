'use strict';
const $=id=>document.getElementById(id);
const stage=$('stage-3d-wrap'),scene=$('turntable-3d'),viewport=scene.parentElement,reader=$('reader');
const phones=matchMedia('(max-width: 720px)'),reduced=matchMedia('(prefers-reduced-motion:reduce)');
const home=()=>phones.matches?'popup':'studio';
let key,serial=0,zoom=1,tilt=53,yaw=9,angle=90,dx=0,dy=0,frame=0;
const model=()=>key==='studio'||key==='popup';
function svg(name,box){
  const [w,h,body]=panels[name];
  const prefix='part'+(++serial)+'-';
  return '<svg viewBox="'+(box||[0,0,w,h]).join(' ')+'" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" stroke-linecap="round" stroke-linejoin="round">'+
    body.replace(/(id="|url\(#)(lim\d+)/g,'$1'+prefix+'$2')+'</svg>';
}
for(const [id,name] of Object.entries({'3d-env-host':'envelope','3d-vuquy-host':'vuquy','3d-front-cover':'front','3d-back-cover':'back',
  '3d-inside-top':'top','3d-moon-layer':'moon','3d-inside-bottom':'bottom','lotus-print':'lotus'})) $(id).innerHTML=svg(name);
$('popup-tier-couple').classList.add('wide');
$('couple-print').innerHTML=svg('wide',[25,0,80,108]);
for(const [side,x] of [['left',-14],['right',105]]){
  $('wing-'+side).innerHTML=svg('wide',[x,0,39,108]);
  $('reverse-'+side).innerHTML=svg('reverse',[x,0,39,108]);
}
$('env-3d').style.transform='translateZ(1px) rotateZ(-6deg)';
$('vuquy-3d').style.transform='translateZ(1px) rotateZ(7deg)';
const struts=[...scene.querySelectorAll('.paper-strut')];
function fold(a){
  angle=a;
  const depth=1.6+(1-Math.min(1,a/15))*3.3;
  $('upper-flap-3d').style.transform='translateZ('+depth+'px) rotateX('+a+'deg)';
  $('popup-tier-couple').style.transform='translateZ(1.6px) rotateX('+(a-180)+'deg)';
  $('popup-tier-lotus').style.transform='translateZ(1.35px) rotateX('+(a-180)+'deg)';
  for(const strut of struts) strut.style.transform='translateZ(-.2px) rotateX('+(180-a)+'deg)';
  const p=Math.min(1,Math.max(0,(90-a)/7));
  const wing=180*p*p*(3-2*p);
  $('fold-left').style.transform='translateZ('+(p*.55)+'px) rotateY('+wing+'deg)';
  $('fold-right').style.transform='translateZ('+(p*.55)+'px) rotateY('+(-wing)+'deg)';
  $('3d-moon-layer').style.visibility=a<2?'hidden':'inherit';
}
function draw(){
  const w=stage.clientWidth,h=stage.clientHeight;
  const controls=matchMedia("(max-height:580px) and (orientation:landscape)").matches?12:58;
  if(!model()){
    const [pw,ph]=panels[key],ratio=Math.min((w-32)/pw,(h-controls-28)/ph);
    const pic=reader.firstElementChild;
    pic.style.width=pw*ratio+'px';
    pic.style.height=ph*ratio+'px';
    pic.style.transform='translate('+dx+'px,'+(dy-controls/2)+'px) scale('+zoom+')';
    return;
  }
  const single=key==='popup',opening=1-angle/90;
  const fit=Math.min((w-16)/(single?503:1240),(h-controls-8)/(single?808:835));
  viewport.style.perspective=fit*1880+'px';
  const aimY=(single?129:119)-opening*194,rot=tilt-opening*28;
  scene.style.transform='translate3d('+dx+'px,'+(dy+aimY*fit*zoom-controls/2)+'px,0) scale3d('+(fit*zoom)+','+(fit*zoom)+','+fit+') rotateX('+rot+'deg) rotateZ('+yaw+'deg)';
}
function select(k){
  cancelAnimationFrame(frame);
  key=k;zoom=1;dx=dy=0;tilt=53;yaw=9;
  viewport.hidden=!model();
  reader.hidden=model();
  scene.classList.toggle('solo',key==='popup');
  reader.innerHTML=model()?'':svg(k);
  for(const b of document.querySelectorAll('[data-view]')) b.setAttribute('aria-pressed',String(b.dataset.view===k));
  $('hint').textContent=model()?'Kéo để xoay · Chụm hai ngón hoặc cuộn để thu phóng':'Phóng to và kéo để đọc từng chi tiết';
  $('replay').lastChild.nodeValue=model()?'Mở lại thiệp':'Mở thiệp 3D';
  fold(90); draw();
}
function replay(){
  select(model()?key:home());
  if(reduced.matches) return;
  fold(0);draw();
  const start=performance.now()+450;
  function step(t){
    const f=Math.max(0,Math.min(1,(t-start)/2300));
    fold(f<.74?83*(1-(1-f/.74)**2):83+7*(f-.74)/.26);
    draw();if(f<1)frame=requestAnimationFrame(step);
  }
  frame=requestAnimationFrame(step);
}
function magnify(n){
  zoom=Math.min(2.85,Math.max(.65,n));
  if(zoom<=1)dx=dy=0;
  draw();
}
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>select(b.dataset.view));
$('replay').onclick=replay;
$('reset').onclick=()=>select(key);
$('plus').onclick=()=>magnify(zoom*1.2);
$('minus').onclick=()=>magnify(zoom/1.2);
const fingers=new Map();
function gap(){
  const [a,b]=fingers.values();return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
}
stage.onpointerdown=e=>{
  fingers.set(e.pointerId,e);stage.setPointerCapture(e.pointerId);
};
function drag(x,y,pan){
  if(pan || !model()){
    const limitX=stage.clientWidth*zoom*.46,limitY=stage.clientHeight*zoom*.46;
    dx=Math.min(limitX,Math.max(-limitX,dx+x));dy=Math.min(limitY,Math.max(-limitY,dy+y));
  }else{
    yaw+=x*.45;tilt=Math.max(6,Math.min(84,tilt-y*.36));
  }
  draw();
}
stage.onpointermove=e=>{
  const old=fingers.get(e.pointerId);
  if(!old)return;
  const before=fingers.size===2?gap():0;
  fingers.set(e.pointerId,e);
  if(before>0)magnify(zoom*gap()/before);
  else if(fingers.size===1)drag(e.clientX-old.clientX,e.clientY-old.clientY,e.shiftKey||zoom>1.25);
};
stage.onlostpointercapture=stage.onpointerup=stage.onpointercancel=e=>fingers.delete(e.pointerId);
stage.addEventListener('wheel',e=>{e.preventDefault();magnify(zoom*Math.exp(-.0015*e.deltaY))},{passive:false});
stage.onkeydown=e=>{
  if(e.key==='+'||e.key==='=')magnify(zoom*1.2);
  else if(e.key==='-')magnify(zoom/1.2);
  else if(e.key==='Home')select(key);
  else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))
    drag(({ArrowRight:26,ArrowLeft:-26})[e.key]||0,({ArrowUp:-24,ArrowDown:24})[e.key]||0,e.shiftKey);
  else return;
  e.preventDefault();
};
let notice;
$('share').onclick=async()=>{
  const url=location.origin+location.pathname;
  if(navigator.share){
    try{await navigator.share({title:document.title,url});return}catch(e){if(e.name==='AbortError')return}
  }
  try{await navigator.clipboard.writeText(url);$('toast').textContent='Đã sao chép liên kết thiệp'}
  catch{$('toast').textContent=url}
  clearTimeout(notice);
  notice=setTimeout(()=>$('toast').textContent='',3800);
};
select(home());
new ResizeObserver(draw).observe(stage);
