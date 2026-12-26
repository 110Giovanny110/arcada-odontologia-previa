'use strict';
const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
const revealNodes=[...document.querySelectorAll('[data-reveal]')];
if(!reduced.matches&&'IntersectionObserver' in window){
  document.documentElement.classList.add('motion-ready');
  const pending=new Set(revealNodes);
  const show=node=>{
    if(!pending.delete(node))return;
    node.classList.remove('pending');
    node.classList.add('shown');
    observer.unobserve(node);
  };
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries)if(entry.isIntersecting)show(entry.target);
  },{threshold:0,rootMargin:'100px 0px'});
  for(const node of revealNodes){node.classList.add('pending');observer.observe(node);}
  let scheduled=false;
  const checkVisible=()=>{
    scheduled=false;
    for(const node of pending){
      const rect=node.getBoundingClientRect();
      if(rect.bottom>=-100&&rect.top<=innerHeight+100)show(node);
    }
  };
  const onScroll=()=>{
    if(scheduled||!pending.size)return;
    scheduled=true;requestAnimationFrame(checkVisible);
  };
  window.addEventListener('scroll',onScroll,{passive:true});
  window.addEventListener('resize',onScroll,{passive:true});
  onScroll();
}
const dialog=document.querySelector('#media-dialog');
const dialogImage=document.querySelector('#media-image');
const dialogTitle=document.querySelector('#media-title');
let previousFocus=null;
let motionPaused=false;
const motionToggle=document.querySelector('#motion-toggle');
const motionImages=[...document.querySelectorAll('picture img')].map(img=>({img,animated:img.getAttribute('src'),still:img.parentElement.querySelector('source')?.getAttribute('srcset')})).filter(item=>item.still);
motionToggle.addEventListener('click',()=>{
  motionPaused=!motionPaused;
  document.documentElement.classList.toggle('motion-paused',motionPaused);
  motionToggle.setAttribute('aria-pressed',String(motionPaused));
  motionToggle.textContent=motionPaused?'Retomar demonstrações':'Pausar demonstrações';
  for(const item of motionImages)item.img.src=motionPaused?item.still:item.animated;
});
function openMedia(button){
  const file=(reduced.matches||motionPaused)&&button.dataset.static?button.dataset.static:button.dataset.media;
  if(!file||!file.startsWith('assets/'))return;
  previousFocus=button;
  dialogTitle.textContent=button.dataset.caption||'Demonstração';
  dialogImage.src=file;
  dialogImage.alt=button.dataset.caption||'Demonstração do Arcada';
  dialog.showModal();
  document.body.classList.add('dialog-open');
}
document.addEventListener('click',event=>{
  const button=event.target.closest('.media-open');
  if(button&&!dragMoved)openMedia(button);
});
document.querySelector('#close-dialog').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
dialog.addEventListener('close',()=>{
  document.body.classList.remove('dialog-open');
  dialogImage.removeAttribute('src');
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
  if(visible&&!reduced.matches&&!hovering&&!focused&&!manualPause&&!dragging&&!dialog.open&&now>manualUntil&&cycle>0){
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
  rail.scrollBy({left:direction*(width+16),behavior:reduced.matches?'instant':'smooth'});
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
