'use strict';
const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
const motionKey='arcada-motion-choice-v4';
let savedMotion=null;
try{savedMotion=localStorage.getItem(motionKey);}catch{}
let motionPaused=savedMotion==='paused'||(savedMotion!=='active'&&reduced.matches);
const motionToggle=document.querySelector('#motion-toggle');
const motionStart=document.querySelector('#motion-start');
const revealNodes=[...document.querySelectorAll('[data-reveal]')];
const revealed=new Set();
let pending=new Set(),observer=null,scheduled=false;

function showNode(node){
  if(!pending.delete(node))return;
  revealed.add(node);
  node.classList.remove('pending');
  node.classList.add('shown');
  observer?.unobserve(node);
}
function checkVisible(){
  scheduled=false;
  for(const node of pending){
    const rect=node.getBoundingClientRect();
    const visibleHeight=Math.min(rect.bottom,innerHeight)-Math.max(rect.top,0);
    if(visibleHeight>=Math.min(45,rect.height*.16))showNode(node);
  }
}
function scheduleReveal(){
  if(scheduled||!pending.size)return;
  scheduled=true;
  requestAnimationFrame(checkVisible);
}
function setReveals(){
  observer?.disconnect();
  pending.clear();
  for(const node of revealNodes)node.classList.remove('pending');
  document.documentElement.classList.toggle('motion-ready',!motionPaused);
  if(motionPaused)return;
  if('IntersectionObserver' in window){
    observer=new IntersectionObserver(entries=>{
      for(const entry of entries)if(entry.isIntersecting)showNode(entry.target);
    },{threshold:.14});
  }
  for(const node of revealNodes){
    if(revealed.has(node))continue;
    if(node.getBoundingClientRect().bottom<0){revealed.add(node);node.classList.add('shown');continue;}
    pending.add(node);
    node.classList.add('pending');
    observer?.observe(node);
  }
  scheduleReveal();
}
window.addEventListener('scroll',scheduleReveal,{passive:true});
window.addEventListener('resize',scheduleReveal,{passive:true});

const clips=[...document.querySelectorAll('.clip-media')].map(container=>{
  const picture=container.querySelector('picture'),img=picture.querySelector('img'),source=picture.querySelector('source'),video=container.querySelector('video');
  return {container,img,source,video,animated:img.getAttribute('src'),still:source.getAttribute('srcset'),visible:false,failed:false,attempt:0};
});
function showStill(clip){
  clip.source.media='all';
  clip.img.src=clip.still;
}
function showAnimatedFallback(clip){
  clip.video.hidden=true;
  clip.source.media='not all';
  clip.img.src=clip.animated;
}
function stopClip(clip){
  clip.attempt++;
  clip.video.pause();
  clip.video.hidden=true;
  showStill(clip);
}
function playClip(clip){
  if(motionPaused||!clip.visible)return;
  if(clip.failed||!clip.video.canPlayType('video/mp4')){showAnimatedFallback(clip);return;}
  const attempt=++clip.attempt;
  showStill(clip);
  clip.video.muted=true;
  clip.video.defaultMuted=true;
  if(!clip.video.getAttribute('src'))clip.video.src=clip.video.dataset.src;
  clip.video.hidden=false;
  clip.video.play().catch(()=>{
    if(attempt!==clip.attempt||motionPaused||!clip.visible)return;
    clip.failed=true;
    showAnimatedFallback(clip);
  });
}
if('IntersectionObserver' in window){
  const clipObserver=new IntersectionObserver(entries=>{
    for(const entry of entries){
      const clip=clips.find(item=>item.container===entry.target);
      clip.visible=entry.isIntersecting;
      if(clip.visible)playClip(clip);
      else stopClip(clip);
    }
  },{threshold:.12});
  clips.forEach(clip=>clipObserver.observe(clip.container));
}else clips.forEach(clip=>{clip.visible=true;});

function applyMotion(){
  document.documentElement.classList.toggle('motion-paused',motionPaused);
  document.documentElement.classList.toggle('motion-on',!motionPaused);
  motionToggle.setAttribute('aria-pressed',String(motionPaused));
  motionToggle.textContent=motionPaused?'Ativar demonstrações':'Pausar demonstrações';
  motionStart.hidden=!motionPaused;
  for(const clip of clips){
    if(motionPaused||!clip.visible)stopClip(clip);
    else {clip.failed=false;playClip(clip);}
  }
  if(motionPaused)document.querySelector('#modal-video').pause();
  setReveals();
}
function toggleMotion(){
  motionPaused=!motionPaused;
  savedMotion=motionPaused?'paused':'active';
  try{localStorage.setItem(motionKey,savedMotion);}catch{}
  applyMotion();
}
motionToggle.addEventListener('click',toggleMotion);
motionStart.addEventListener('click',()=>{if(motionPaused)toggleMotion();});
reduced.addEventListener('change',()=>{if(!savedMotion){motionPaused=reduced.matches;applyMotion();}});
applyMotion();

const dialog=document.querySelector('#media-dialog');
const dialogImage=document.querySelector('#media-image');
const dialogVideo=document.querySelector('#modal-video');
const dialogTitle=document.querySelector('#media-title');
let previousFocus=null;
function openMedia(button){
  const file=motionPaused&&button.dataset.static?button.dataset.static:button.dataset.media;
  if(!file||!file.startsWith('assets/'))return;
  previousFocus=button;
  dialogTitle.textContent=button.dataset.caption||'Demonstração';
  dialogImage.src=file;
  dialogImage.alt=button.dataset.caption||'Demonstração do Arcada';
  dialogImage.hidden=false;
  dialogVideo.hidden=true;
  dialog.showModal();
  document.body.classList.add('dialog-open');
  if(!motionPaused&&button.dataset.video&&dialogVideo.canPlayType('video/mp4')){
    dialogVideo.muted=true;
    dialogVideo.src=button.dataset.video;
    dialogVideo.hidden=false;
    dialogImage.hidden=true;
    dialogVideo.play().catch(()=>{dialogVideo.hidden=true;dialogImage.hidden=false;});
  }
}
document.addEventListener('click',event=>{
  const button=event.target.closest('.media-open');
  if(button&&!dragMoved)openMedia(button);
});
document.querySelector('#close-dialog').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
dialog.addEventListener('close',()=>{
  document.body.classList.remove('dialog-open');
  dialogVideo.pause();dialogVideo.removeAttribute('src');dialogVideo.load();dialogVideo.hidden=true;
  dialogImage.removeAttribute('src');dialogImage.hidden=false;
  if(previousFocus?.isConnected)previousFocus.focus();
});

const rail=document.querySelector('#carousel');
const originals=[...rail.children];
let cycle=0, visible=false, hovering=false, focused=false, manualPause=false, dragging=false, dragMoved=false, last=0, manualUntil=0;
let dragStart=0,dragScroll=0,scrollRemainder=0;
function measure(){cycle=originals.length>1?originals.at(-1).offsetLeft-originals[0].offsetLeft+originals.at(-1).offsetWidth+16:rail.scrollWidth;}
for(const original of originals){
  const clone=original.cloneNode(true);
  clone.setAttribute('aria-hidden','true');
  clone.tabIndex=-1;
  rail.append(clone);
}
measure();
window.addEventListener('resize',measure);
if('ResizeObserver' in window)new ResizeObserver(measure).observe(rail);
if('IntersectionObserver' in window)new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;},{threshold:.15}).observe(rail);
else visible=true;
function tick(now){
  const elapsed=last?Math.min(now-last,40):0;
  last=now;
  if(visible&&!motionPaused&&!hovering&&!focused&&!manualPause&&!dragging&&!dialog.open&&now>manualUntil&&cycle>0){
    const distance=elapsed*.057+scrollRemainder;
    const pixels=Math.floor(distance);
    scrollRemainder=distance-pixels;
    rail.scrollLeft+=pixels;
    if(rail.scrollLeft>=cycle)rail.scrollLeft-=cycle;
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
rail.addEventListener('mouseenter',()=>hovering=true);
rail.addEventListener('mouseleave',()=>hovering=false);
rail.addEventListener('focusin',()=>focused=true);
rail.addEventListener('focusout',e=>{if(!rail.contains(e.relatedTarget))focused=false;});
function slide(direction){
  manualUntil=performance.now()+2300;
  if(direction<0&&rail.scrollLeft<10&&cycle)rail.scrollLeft=cycle;
  if(direction>0&&rail.scrollLeft>=cycle)rail.scrollLeft-=cycle;
  const width=originals[0]?.getBoundingClientRect().width||300;
  rail.scrollBy({left:direction*(width+16),behavior:motionPaused?'instant':'smooth'});
}
document.querySelector('#previous').addEventListener('click',()=>slide(-1));
document.querySelector('#next').addEventListener('click',()=>slide(1));
const pause=document.querySelector('#pause');
pause.addEventListener('click',()=>{
  manualPause=!manualPause;
  pause.setAttribute('aria-pressed',String(manualPause));
  pause.setAttribute('aria-label',manualPause?'Retomar carrossel':'Pausar carrossel');
  pause.textContent=manualPause?'▶':'Ⅱ';
});
rail.addEventListener('keydown',event=>{if(['ArrowLeft','ArrowRight'].includes(event.key)){event.preventDefault();slide(event.key==='ArrowLeft'?-1:1);}});
rail.addEventListener('pointerdown',event=>{
  if(event.pointerType!=='mouse'){manualUntil=performance.now()+5000;return;}
  if(event.button!==0)return;
  dragging=true;dragMoved=false;dragStart=event.clientX;dragScroll=rail.scrollLeft;
});
rail.addEventListener('pointermove',event=>{
  if(!dragging)return;
  const delta=event.clientX-dragStart;
  if(Math.abs(delta)>6){
    dragMoved=true;rail.classList.add('dragging');
    if(!rail.hasPointerCapture(event.pointerId))rail.setPointerCapture(event.pointerId);
    rail.scrollLeft=dragScroll-delta;
  }
});
function endDrag(event){
  if(!dragging)return;
  dragging=false;rail.classList.remove('dragging');manualUntil=performance.now()+2600;
  if(rail.hasPointerCapture(event.pointerId))rail.releasePointerCapture(event.pointerId);
  setTimeout(()=>{dragMoved=false;},50);
}
window.addEventListener('pointerup',endDrag);
window.addEventListener('pointercancel',endDrag);
document.querySelectorAll('.faq details').forEach(details=>{
  details.addEventListener('toggle',()=>{
    if(details.open)for(const other of document.querySelectorAll('.faq details[open]'))if(other!==details)other.open=false;
  });
});

// Contagem ilustrativa da prévia comercial. O prazo é mantido no mesmo navegador.
const timer=document.querySelector('#offer-time');
const duration=Number(timer.dataset.duration)*1000;
const timerKey='arcada-preview-offer-end-v4';
let deadline=0;
try{deadline=Number(localStorage.getItem(timerKey));}catch{}
if(!Number.isFinite(deadline)||deadline<=0){
  deadline=Date.now()+duration;
  try{localStorage.setItem(timerKey,String(deadline));}catch{}
}
function renderTimer(){
  const seconds=Math.max(0,Math.ceil((deadline-Date.now())/1000));
  timer.textContent=seconds===0?'Encerrada':`${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;
  return seconds>0;
}
if(renderTimer()){
  const timerInterval=setInterval(()=>{if(!renderTimer())clearInterval(timerInterval);},1000);
}
