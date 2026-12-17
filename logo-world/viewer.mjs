import { descriptions } from './captions.mjs';
import { loadDecodedImage } from './image-loading.mjs';
import { makeFoil } from './foil.mjs?v=swipe-light-3';

const pad=n=>String(n).padStart(2,'0');
const clamp=(n,min=-1,max=1)=>Math.max(min,Math.min(max,n));
const svg=(path,size=20)=>'<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24"><path d="'+path+'"/></svg>';
const original=i=>'/pieces/'+i.file+'.webp';
const link=i=>i.file==='teddy-jacket-interior'?'/teddy-lining.svg':/^(photo-[0-9]+|[0-9][0-9]-)/.test(i.file)?'/full/'+i.file+'.webp':original(i);
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const mouse=matchMedia('(hover:hover) and (pointer:fine)');
const heading=p=>p.id==='51'?'Charcoal Teddy bomber':p.id==='50'?'Red-lined black denim':p.name;
const caption=p=>{
  if(p.id==='51')return 'Leather sleeves, crocodile accents and a quilted lining.';
  if(p.id==='41')return '14 oz Cone denim, plaid pocket lining and bronze hardware.';
  if(p.id==='50')return 'Black broken twill with red cotton pockets and contrast stitching.';
  const desc=descriptions[p.id]||p.description||'';
  if(desc.toLowerCase().replace(/[.]/g,'')===p.name.toLowerCase())return '';
  return desc.slice(0,1).toUpperCase()+desc.slice(1);
};

export function mountGallery({pieces,sequence,onOpen,onClose}){
  const box=document.createElement('dialog');
  box.id='look';
  box.setAttribute('aria-labelledby','project-heading');
  box.innerHTML=`
    <header><button class="home" aria-label="Return to portfolio">Yousef Husari</button>
      <button class="close" aria-label="Close gallery">${svg('M5 5l14 14M19 5 5 19',22)}</button>
    </header>
    <section class="stage" aria-label="Garment photographs">
      <div class="track">
        <div class="neighbor" aria-hidden="true"><div class="subject plain"></div></div>
        <button class="subject" hidden></button>
        <div class="neighbor" aria-hidden="true"><div class="subject plain"></div></div>
      </div>
      <div class="status" role="status" hidden></div>
      <div class="note" aria-hidden="true"></div>
    </section>
    <div class="metadata"><h2 id="project-heading" aria-live="polite"></h2><p></p></div>
    <footer>
      <button class="effect" aria-label="Glow" title="Toggle glow">
        ${svg('M10 3Q11 11 19 12Q11 13 10 21Q9 13 1 12Q9 11 10 3ZM19 1Q19.5 4.5 23 5Q19.5 5.5 19 9Q18.5 5.5 15 5Q18.5 4.5 19 1Z',18)} Glow
      </button>
      <div class="pages">
        <button class="prev" aria-label="Previous image">${svg('M21 12H3m6-6-6 6 6 6',21)}</button>
        <div class="number" aria-live="polite" aria-atomic="true"></div>
        <button class="next" aria-label="Next image">${svg('M3 12h18m-6-6 6 6-6 6',21)}</button>
      </div>
    </footer>`;
  document.body.append(box);
  const q=selector=>box.querySelector(selector);
  const stage=q('.stage'),track=q('.track'),subject=q('button.subject'),effect=q('.effect'),status=q('.status'),note=q('.note');
  let foil=makeFoil(subject);
  const cache=new Map();
  const sides=[...track.querySelectorAll('.neighbor .subject')].map((el,i)=>({
    el,foil:makeFoil(el),direction:i?1:-1,item:null,image:null,boost:false
  }));
  const sideFor=direction=>sides[direction>0?1:0];
  const warmOrder=[sideFor(1),sideFor(-1)];
  let position=0,glide=null,sliding=0,queued=0,flipping=false,captionFade,landed=0;
  function neighbor(direction){
    const target=index+direction;
    if(target>=0&&target<pieces[id].images.length)return [id,target];
    const next=sequence[(sequence.indexOf(id)+direction+sequence.length)%sequence.length];
    return [next,direction>0?0:pieces[next].images.length-1];
  }
  let id,index,shown,photo,revision=0,glowEnabled=!reduce.matches,anim,loadingTimer,hintTimer,lastMove=0;
  let frame=0,origin=0,last=0,w=0,h=0,amount=0,x=0,y=0,tx=0,ty=0,active=false;
  let down=null,wheelTime=0,wheelSum=0,locked=false,suppressClick=false;
  function getImage(item,priority=0){
    const src=link(item);
    if(!cache.has(src)){
      const task=loadDecodedImage(src,{priority}).catch(e=>{
        if(src===original(item))throw e;
        return loadDecodedImage(original(item),{priority});
      }).catch(e=>{cache.delete(src);throw e});
      cache.set(src,task);
      if(cache.size>8)cache.delete(cache.keys().next().value);
    }
    return cache.get(src);
  }
  function layout(el,item,image){
    const b=item.bounds;
    const ratio=image.naturalWidth/image.naturalHeight*(b.width/b.sourceWidth)/(b.height/b.sourceHeight);
    const width=Math.min(
      stage.clientWidth*.665,560,image.naturalWidth*b.width/b.sourceWidth,
      Math.min(stage.clientHeight*.79,box.clientHeight*.49,620)*ratio
    );
    el.style.width=width+'px';
    el.style.height=width/ratio+'px';
    if(el===subject){w=width;h=width/ratio}
    return {width,height:width/ratio};
  }
  function size(){
    if(!shown||!box.open)return;
    layout(subject,shown,photo);
    for(const side of sides)if(side.image){
      side.dimensions=layout(side.el,side.item,side.image);
      if(glowEnabled)drawSide(side);
    }
    if(glowEnabled){
      foil.size(w,h);
      paint(performance.now(),true);
    }
  }
  function putPhoto(el,item,image){
    const b=item.bounds;
    el.querySelector('.spill')?.remove();
    el.querySelector('img')?.remove();
    image.alt=el===subject?item.alt:'';
    image.draggable=false;
    image.style.cssText='width:'+b.sourceWidth/b.width*100+'%;height:auto;left:'+(-b.x/b.width*100)+'%;top:'+(-b.y/b.height*100)+'%';
    el.prepend(image);
    if(item.file==='teddy-jacket-left-detail'){
      const spill=image.cloneNode();
      spill.alt='';spill.className='spill';spill.setAttribute('aria-hidden','true');
      image.after(spill);
    }
    return layout(el,item,image);
  }
  function fillSide(side,item,image){
    if(side.image&&side.item===item)return;
    side.item=item;
    side.image=image.parentNode?image.cloneNode():image;
    side.dimensions=putPhoto(side.el,item,side.image);
    prepareSide(side);
  }
  function prepareNeighbors(){
    // Decode ahead so the next image can enter while the finger is still down.
    for(const side of sides){
      const [n,i]=neighbor(side.direction),item=pieces[n].images[i];
      side.el.querySelectorAll('img').forEach(img=>img.remove());
      side.foil.hide();
      side.boost=boostFor(n);
      side.image=null;side.item=item;
      getImage(item,2).then(img=>{
        if(box.open&&side.item===item)fillSide(side,item,img);
      }).catch(()=>{ /* The next swipe retries a failed preload. */ });
    }
    const back=pieces[id].images.find(i=>/^(back|rear)/i.test(i.label));
    if(back&&back!==shown)getImage(back,2).catch(()=>{});
  }
  const resize=new ResizeObserver(size);
  resize.observe(stage);
  // Begin with the reflection already on the garment. The offscreen preview
  // and the first centered frame use the same lighting and the same canvas.
  const entryTime=.56;
  const boostFor=n=>/black|charcoal|croc backpack|indigo|raw denim/i.test(pieces[n].name);
  function light(layer,t,x=0,y=0,amount=0){
    const enter=Math.max(0,1-t/1.85);
    const orbit=t*.73;
    const free=1-amount;
    const ax=x+.17*Math.sin(orbit)*free-.82*enter*enter*free;
    const ay=y+.125*Math.sin(orbit*.77+.5)*free+.28*enter*free;
    const lx=x*.46+free*.34*Math.sin(orbit+.4);
    const ly=y*.46+free*.28*Math.cos(orbit+.9);
    // Opening sweep, then a slow light pass that yields to the user's hand.
    const idle=t<1.85?(-.88+1.76*(t/1.85)):.88*Math.cos((t-1.85)*.84);
    const sweep=idle*free+.55*x+.24*y;
    const strength=clamp(amount+enter,0,1);
    const lift=-2.8*Math.sin(t*1.32)*free;
    layer.draw(ax,ay,lx,ly,sweep,strength,t);
    return {ax,ay,lift};
  }
  function drawSide(side){
    const {width,height}=side.dimensions;
    side.foil.size(width,height);
    light(side.foil,entryTime);
  }
  function prepareSide(side){
    if(!side.image)return;
    side.foil.load(side.image,side.item.bounds,glowEnabled,side.boost);
    if(glowEnabled)drawSide(side);
  }
  function rotateLights(direction){
    const incoming=sideFor(direction),back=sideFor(-direction);
    // Keep the outgoing texture ready for a reversal. Recycle the far side.
    [foil,back.foil,incoming.foil]=[incoming.foil,foil,back.foil];
    foil.attach(subject);
    back.foil.attach(back.el);
    incoming.foil.attach(incoming.el);
  }
  let warming=false;
  function busy(){return sliding||glide||down||flipping}
  function warmNext(){
    if(warming||busy()||(!foil.pending&&!warmOrder.some(s=>s.foil.pending)))return;
    warming=true;
    const upload=()=>{
      warming=false;
      if(!box.open||document.hidden||!glowEnabled||!shown||busy())return;
      // Only one texture per idle period, and never upload inside a swipe.
      if(foil.pending){
        foil.warm();
        paint(performance.now(),true);
      }else{
        const side=warmOrder.find(s=>s.image&&s.foil.pending);
        if(side){side.foil.warm();drawSide(side)}
      }
    };
    if(window.requestIdleCallback)window.requestIdleCallback(upload,{timeout:120});
    else setTimeout(upload,0);
  }
  function paint(now,force=false){
    if(!glowEnabled||!shown||!box.open||document.hidden||sliding||glide||down?.drag)return;
    const t=Math.max(0,(now-origin)/1000);
    const dt=Math.min(.07,(now-last)/1000);
    if(!force && dt<(active||amount>.02||t<2 ? .014:.032))return;
    last=now;
    if(active&&!down&&now-lastMove>1600)active=false;
    const ease=1-Math.exp(-dt*(active?11:5.5));
    amount+=((active?1:0)-amount)*ease;
    x+=((active?tx:0)-x)*ease;
    y+=((active?ty:0)-y)*ease;
    const {ax,ay,lift}=light(foil,t,x,y,amount);
    const ramp=clamp((now-landed)/260,0,1);
    subject.style.transform='translateY('+lift*ramp+'px) rotateX('+(-ay*7*ramp)+'deg) rotateY('+(ax*9*ramp)+'deg) rotateZ('+(ax*1.4*ramp)+'deg) scale('+(1+amount*.012)+')';
  }
  function run(now){
    frame=0;
    if(!glowEnabled||!box.open||!shown||document.hidden)return;
    paint(now);
    warmNext();
    frame=requestAnimationFrame(run);
  }
  function startMotion(afterSlide=false){
    cancelAnimationFrame(frame);
    const now=performance.now();
    origin=now-(afterSlide?entryTime*1000:0);last=now;landed=afterSlide?now:-1000;
    x=y=amount=0;
    subject.style.transform='';
    effect.setAttribute('aria-pressed',String(glowEnabled));
    if(!shown)return;
    if(glowEnabled)foil.size(w,h);
    foil.load(photo,shown.bounds,glowEnabled,boostFor(id));
    if(glowEnabled){
      paint(now,true);
      frame=requestAnimationFrame(run);
    }
  }
  function hint(show=true){
    clearTimeout(hintTimer);
    const reverse=pieces[id].images.findIndex((item,i)=>i>0&&/^back|^rear/i.test(item.label));
    const canFlip=reverse!==-1&&(index===0||index===reverse);
    const action=canFlip?'flip':'advance';
    subject.setAttribute('aria-label',shown.alt+'. '+(canFlip?'Flip garment':'Next image'));
    if(!show){note.classList.remove('visible');return}
    let text=[];
    if(glowEnabled)text.push(mouse.matches?'Move to tilt':'Drag up or down to tilt');
    text.push(mouse.matches?'Click to '+action:'Swipe for photos');
    note.textContent=text.join('   ·   ');
    note.classList.add('visible');
    hintTimer=setTimeout(()=>note.classList.remove('visible'),4200);
  }
  // One unit is one viewport. A single composited track keeps the two edges together.
  const translate=x=>'translate3d('+(100*x)+'%,0,0)';
  function place(x){
    position=clamp(x);
    track.style.transform=translate(position);
  }
  function stopGlide(){
    if(!glide)return;
    const frame=stage.getBoundingClientRect();
    const x=(track.getBoundingClientRect().left-frame.left)/Math.max(1,frame.width);
    glide.cancel();glide=null;
    place(x);
  }
  async function settle(target,speed=0){
    stopGlide();
    const start=position,remaining=Math.abs(target-start);
    place(target);
    if(reduce.matches||remaining<.001)return;
    const duration=target===0?240:clamp(255+170*remaining-Math.min(85,speed*50),200,425);
    const motion=glide=track.animate([{transform:translate(start)},{transform:translate(target)}],{
      duration,easing:target===0?'cubic-bezier(.2,.75,.25,1)':'cubic-bezier(.22,.65,.25,1)'
    });
    await motion.finished.catch(()=>{});
    if(glide===motion)glide=null;
  }
  function cancelSlide(){
    ++revision;
    clearTimeout(loadingTimer);
    status.hidden=true;status.onclick=null;
    sliding=queued=0;
    stopGlide();
  }
  async function render(n,i,direction=0,flip=false,speed=0){
    const ticket=++revision;
    const valid=()=>box.open&&ticket===revision;
    const p=pieces[n],item=p.images[i],count=p.images.length;
    const slide=direction&&!flip;
    const crossing=shown&&n!==id;
    const side=slide?sideFor(direction):null;
    sliding=slide?direction:0;
    flipping=flip;
    anim?.cancel();captionFade?.cancel();
    clearTimeout(loadingTimer);
    status.hidden=true;status.onclick=null;
    loadingTimer=setTimeout(()=>{
      if(valid()){status.hidden=false;status.textContent='Loading…'}
    },360);
    let incoming;
    try{
      incoming=side?.image||await getImage(item);
    }catch{
      if(!valid())return;
      clearTimeout(loadingTimer);
      sliding=queued=0;flipping=false;
      settle(0);
      status.hidden=false;status.textContent='Couldn’t load this photo. Tap to retry.';
      status.onclick=()=>render(n,i,direction,flip);
      return;
    }
    if(!valid())return;
    clearTimeout(loadingTimer);
    status.hidden=true;
    if(slide){
      fillSide(side,item,incoming);
      await settle(-direction,speed);
      if(!valid())return;
      incoming=side.image;
      rotateLights(direction);
    }else if(flip&&!reduce.matches){
      const end='rotateY('+(-90*direction)+'deg) scale(.95)';
      anim=subject.animate([{transform:subject.style.transform||'none'},{transform:end}],
        {duration:205,easing:'ease-in',fill:'both'});
      await anim.finished.catch(()=>{});
      if(!valid())return;
      anim.cancel();anim=null;
    }
    // Recenter and move the already visible node into the button in the same frame.
    id=n;index=i;shown=item;photo=incoming;
    sliding=0;flipping=false;
    place(0);
    putPhoto(subject,item,photo);
    subject.hidden=false;
    q('h2').textContent=heading(p);
    q('p').textContent=caption(p);
    q('.number').innerHTML=pad(index+1)+'<span>/</span>'+pad(count);
    q('.number').setAttribute('aria-label',item.label+', '+(index+1)+' of '+count);
    q('.prev').disabled=q('.next').disabled=count<2&&sequence.length<2;
    startMotion(Boolean(slide));
    if(crossing&&!reduce.matches){
      captionFade=q('.metadata').animate([{opacity:.35},{opacity:1}],{duration:200,easing:'ease-out'});
    }
    if(!slide&&!reduce.matches){
      const from=flip?'rotateY('+(90*direction)+'deg) scale(.95)':'translateY(15px) rotateY(-21deg) scale(.86)';
      anim=subject.animate([{transform:from,opacity:flip?1:0},{transform:subject.style.transform||'none',opacity:1}],
        {duration:flip?315:560,easing:'cubic-bezier(.16,.75,.24,1)'});
    }
    hint(!direction);
    const currentURL=new URL(location.href);
    if(currentURL.searchParams.get('piece')!==p.id||currentURL.searchParams.get('photo')!==String(index+1)){
      currentURL.searchParams.set('piece',p.id);
      currentURL.searchParams.set('photo',index+1);
      history.replaceState(history.state,'',currentURL);
    }
    prepareNeighbors();
    if(queued){
      const next=Math.sign(queued);
      queued-=next;
      step(next);
    }
  }
  function step(d,speed=0){
    if(!shown||!box.open)return;
    if(queued||flipping||sliding===d){
      queued+=d;
      if(glide)glide.playbackRate=1.65;
      return;
    }
    if(sliding===-d){
      cancelSlide();
      settle(0);
      return;
    }
    stopGlide();
    const [n,i]=neighbor(d);
    render(n,i,d,false,speed);
  }
  function turn(){
    if(!shown||sliding||flipping||glide)return;
    const images=pieces[id].images;
    const back=images.findIndex((i,n)=>n>0&&/^back|^rear/i.test(i.label));
    if(back>0&&(index===0||index===back)){
      render(id,index===0?back:0,index===0?1:-1,true);
    }else step(1);
  }
  q('.prev').onclick=()=>step(-1);
  q('.next').onclick=()=>step(1);
  function toggleGlow(value){
    glowEnabled=value;
    startMotion();
    for(const side of sides)prepareSide(side);
  }
  effect.onclick=()=>{toggleGlow(!glowEnabled);if(shown)hint()};
  reduce.addEventListener('change',e=>{
    if(e.matches){
      glowEnabled=false;
      anim?.cancel();captionFade?.cancel();glide?.finish();
      if(box.open)toggleGlow(false);
    }
  });
  q('.home').onclick=q('.close').onclick=()=>box.close();
  box.onclose=()=>{
    ++revision;clearTimeout(loadingTimer);clearTimeout(hintTimer);
    anim?.cancel();captionFade?.cancel();stopGlide();place(0);cancelAnimationFrame(frame);
    sliding=queued=0;flipping=false;
    foil.hide();
    for(const side of sides){
      side.foil.hide();
      side.item=side.image=null;
      side.el.querySelectorAll('img').forEach(img=>img.remove());
    }
    shown=null;subject.hidden=true;down=null;active=false;
    document.documentElement.style.overflow='';
    if(new URL(location.href).searchParams.has('piece')){
      const url=new URL(location.href);url.searchParams.delete('piece');url.searchParams.delete('photo');
      history.replaceState(history.state,'',url);
    }
    onClose();
  };
  box.onkeydown=e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();step(e.key==='ArrowRight'?1:-1);
    }
  };
  function aim(e){
    lastMove=performance.now();
    const rect=stage.getBoundingClientRect();
    tx=clamp((e.clientX-rect.left-rect.width/2)/Math.max(w*.57,100));
    ty=clamp((e.clientY-rect.top-rect.height/2)/Math.max(h*.57,100));
    active=true;
  }
  function begin(e,source,key){
    if(!shown||!box.open)return;
    suppressClick=false;
    down={source,key,x:e.clientX,y:e.clientY,time:performance.now(),
      width:Math.max(1,stage.clientWidth),moved:false,drag:false};
    if(glowEnabled&&source==='mouse')aim(e);
  }
  function move(e){
    if(!down)return;
    const dx=e.clientX-down.x,dy=e.clientY-down.y;
    if(Math.hypot(dx,dy)>6)down.moved=true;
    if(!down.moved)return;
    if(!down.axis){
      down.axis=Math.abs(dx)>Math.abs(dy)*1.12?'x':'y';
    }
    if(down.axis!=='x'){
      if(glowEnabled)aim(e);
      return;
    }
    active=false;
    if(!down.drag){
      if(flipping||sliding)return;
      stopGlide();
      down.drag=true;
      down.origin=position;
      anim?.cancel();
      note.classList.remove('visible');
    }
    const distance=down.origin+dx/down.width;
    // Don't drag the only photo out of sight on a slow connection.
    const limit=sideFor(distance<0?1:-1).image?1:.34;
    place(clamp(distance,-limit,limit));
  }
  function finish(e,cancelled=false){
    if(!down)return;
    const gesture=down;
    down=null;active=false;
    suppressClick=cancelled||gesture.moved;
    if(cancelled){
      if(gesture.drag)settle(0);
      return;
    }
    const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
    const width=gesture.width;
    const speed=Math.abs(dx)/Math.max(1,performance.now()-gesture.time);
    const horizontal=gesture.axis==='x'||(!gesture.axis&&Math.abs(dx)>Math.abs(dy)*1.12);
    const travel=dx+(gesture.origin||0)*width;
    const enough=Math.abs(travel)>=Math.min(86,width*.15)||
      (speed>.38&&Math.abs(dx)>=Math.min(28,width*.06)&&Math.sign(dx)===Math.sign(travel));
    if(horizontal&&enough){
      suppressClick=true;
      step(travel<0?1:-1,speed);
    }else if(gesture.drag)settle(0);
  }

  // Use the touch stream on phones. Ignore its duplicate pointer events.
  stage.addEventListener('touchstart',e=>{
    if(e.touches.length!==1){finish(null,true);return}
    const point=e.touches[0];
    begin(point,'touch',point.identifier);
  },{passive:true});
  stage.addEventListener('touchmove',e=>{
    if(down?.source!=='touch')return;
    if(e.touches.length!==1){finish(null,true);return}
    move(e.touches[0]);
    if(down?.axis==='x'&&e.cancelable)e.preventDefault();
  },{passive:false});
  stage.addEventListener('touchend',e=>{
    if(down?.source!=='touch')return;
    const point=Array.from(e.changedTouches).find(t=>t.identifier===down.key);
    if(point)finish(point);
  },{passive:true});
  stage.addEventListener('touchcancel',()=>finish(null,true),{passive:true});
  stage.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0||down?.source==='touch')return;
    begin(e,e.pointerType==='mouse'?'mouse':'pointer',e.pointerId);
    if(e.pointerType!=='touch'&&e.target.hasPointerCapture!==undefined&&e.isTrusted)
      e.target.setPointerCapture(e.pointerId);
  };
  stage.onpointermove=e=>{
    if(!e.isPrimary||down?.source==='touch')return;
    if(down&&e.pointerId===down.key)move(e);
    else if(!down&&glowEnabled&&e.pointerType==='mouse')aim(e);
  };
  stage.onpointerleave=()=>{if(!down)active=false};
  stage.onpointercancel=e=>{if(down?.source!=='touch'&&down?.key===e.pointerId)finish(null,true)};
  stage.onpointerup=e=>{if(down?.source!=='touch'&&down?.key===e.pointerId)finish(e)};
  subject.onclick=e=>{if(!suppressClick||e.detail===0)turn();suppressClick=false};
  // Trackpads send a burst of wheel events and inertia for a single swipe.
  stage.addEventListener('wheel',e=>{
    if(e.ctrlKey||Math.abs(e.deltaX)<=Math.abs(e.deltaY)*1.25)return;
    e.preventDefault();
    const now=performance.now();
    if(now-wheelTime>190){wheelSum=0;locked=false}
    wheelTime=now;
    if(locked)return;
    wheelSum+=e.deltaX*(e.deltaMode===1?16:1);
    if(Math.abs(wheelSum)>42){locked=true;step(Math.sign(wheelSum))}
  },{passive:false});
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden&&glowEnabled&&shown&&box.open&&!frame)frame=requestAnimationFrame(run);
  });
  return {open(n,photoIndex=0){
    id=n;index=Number.isInteger(photoIndex)&&photoIndex>=0&&photoIndex<pieces[n].images.length?photoIndex:0;active=false;down=null;suppressClick=false;
    q('h2').textContent=heading(pieces[n]);q('p').textContent=caption(pieces[n]);
    q('.number').textContent='';note.classList.remove('visible');status.hidden=true;
    onOpen();
    document.documentElement.style.overflow='hidden';
    box.showModal();
    box.focus({preventScroll:true});
    render(id,index);
  }};
}
