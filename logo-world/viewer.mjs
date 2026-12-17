import { descriptions } from './captions.mjs';
import { loadDecodedImage } from './image-loading.mjs';
import { makeFoil } from './foil.mjs';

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
      <button class="subject" hidden></button>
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
  const stage=q('.stage'),subject=q('.subject'),effect=q('.effect'),status=q('.status'),note=q('.note');
  const foil=makeFoil(subject);
  const cache=new Map();
  const fadeTargets=[stage,q('.metadata'),q('.number')];
  let fades=[],displayedId=null;
  function stopFade(){
    for(const fade of fades)fade.cancel();
    fades=[];
  }
  function fadeProject(out){
    stopFade();
    fades=fadeTargets.map(el=>el.animate(
      {opacity:out?[1,0]:[0,1]},
      {duration:out?185:345,easing:out?'ease-in':'ease-out',fill:out?'forwards':'none'}
    ));
    return Promise.allSettled(fades.map(a=>a.finished));
  }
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
  function size(){
    if(!shown||!box.open)return;
    const b=shown.bounds;
    const ratio=photo.naturalWidth/photo.naturalHeight*(b.width/b.sourceWidth)/(b.height/b.sourceHeight);
    const scale=Math.min(
      stage.clientWidth*.735,window.innerWidth*.665,560,photo.naturalWidth*b.width/b.sourceWidth,
      Math.min(stage.clientHeight*.79,box.clientHeight*.49,620)*ratio
    );
    w=scale;h=scale/ratio;
    subject.style.width=w+'px';
    subject.style.height=h+'px';
    foil.size(w,h);
    if(glowEnabled)paint(performance.now(),true);
  }
  const resize=new ResizeObserver(size);
  resize.observe(stage);
  function paint(now,force=false){
    if(!glowEnabled||!shown||!box.open||document.hidden)return;
    const t=Math.max(0,(now-origin)/1000);
    const dt=Math.min(.07,(now-last)/1000);
    if(!force && dt<(active||amount>.02||t<2 ? .014:.032))return;
    last=now;
    if(active&&!down&&now-lastMove>1600)active=false;
    const ease=1-Math.exp(-dt*(active?11:5.5));
    amount+=((active?1:0)-amount)*ease;
    x+=((active?tx:0)-x)*ease;
    y+=((active?ty:0)-y)*ease;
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
    subject.style.transform='translateY('+lift+'px) rotateX('+(-ay*7)+'deg) rotateY('+(ax*9)+'deg) rotateZ('+(ax*1.4)+'deg) scale('+(1+amount*.012)+')';
    foil.draw(ax,ay,lx,ly,sweep,strength,t);
  }
  function run(now){
    frame=0;
    if(!glowEnabled||!box.open||!shown||document.hidden)return;
    paint(now);
    frame=requestAnimationFrame(run);
  }
  function startMotion(){
    cancelAnimationFrame(frame);
    origin=performance.now();last=origin;
    x=y=amount=0;
    subject.style.transform='';
    effect.setAttribute('aria-pressed',String(glowEnabled));
    if(!shown)return;
    foil.load(photo,shown.bounds,glowEnabled,/black|charcoal|croc backpack|indigo|raw denim/i.test(pieces[id].name));
    if(glowEnabled){
      paint(origin,true);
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
    if(glowEnabled)text.push(mouse.matches?'Move to tilt':'Drag to tilt');
    text.push(mouse.matches?'Click to '+action:'Swipe for photos');
    note.textContent=text.join('   ·   ');
    note.classList.add('visible');
    hintTimer=setTimeout(()=>note.classList.remove('visible'),4200);
  }
  async function render(direction=0,flip=false){
    const ticket=++revision;
    const p=pieces[id],item=p.images[index];
    const count=p.images.length;
    const previous=shown;
    const crossing=previous&&displayedId!==id;
    const valid=()=>box.open&&ticket===revision;
    let interrupted;
    if(anim?.playState==='running'&&!reduce.matches){
      const style=getComputedStyle(subject);
      interrupted={transform:style.transform,opacity:style.opacity};
    }
    if(anim){anim.cancel();anim=null}
    stopFade();
    clearTimeout(loadingTimer);
    status.hidden=true;
    // If a quick swipe back keeps the current photo, settle it in place.
    if(direction&&item===previous){
      if(interrupted)anim=subject.animate([interrupted,
        {transform:subject.style.transform||'none',opacity:1}],{duration:145,easing:'ease-out'});
      return;
    }
    loadingTimer=setTimeout(()=>{
      if(valid()&&!shown){status.hidden=false;status.textContent='Loading…'}
    },360);
    let incoming;
    try{incoming=await getImage(item)}
    catch{
      if(!valid())return;
      clearTimeout(loadingTimer);
      status.hidden=false;status.textContent='Couldn’t load this photo. Tap to retry.';
      status.onclick=()=>render(direction,flip);
      subject.hidden=true;shown=null;
      return;
    }
    if(!valid())return;
    clearTimeout(loadingTimer);
    status.hidden=true;status.onclick=null;
    // Navigation follows the motion preference independently of the optional lighting and tilt.
    if(crossing&&!reduce.matches){
      await fadeProject(true);
      if(!valid())return;
    }else if(previous&&direction&&!reduce.matches){
      const end=flip?'rotateY('+(-90*direction)+'deg) scale(.95)':'translateX('+(-direction*45)+'px) scale(.97)';
      anim=subject.animate([interrupted||{transform:subject.style.transform||'none',opacity:1},
        {transform:end,opacity:flip?1:0}],{duration:flip?205:125,easing:'ease-in',fill:'both'});
      await anim.finished.catch(()=>{});
      if(!valid())return;
      anim.cancel();anim=null;
    }
    q('h2').textContent=heading(p);
    q('p').textContent=caption(p);
    q('.number').innerHTML=pad(index+1)+'<span>/</span>'+pad(count);
    q('.number').setAttribute('aria-label',item.label+', '+(index+1)+' of '+count);
    q('.prev').disabled=q('.next').disabled=count<2&&sequence.length<2;
    const b=item.bounds;
    subject.querySelector('.spill')?.remove();
    photo?.remove();
    shown=item;photo=incoming;displayedId=id;
    photo.alt=item.alt;
    photo.draggable=false;
    photo.style.cssText='width:'+b.sourceWidth/b.width*100+'%;height:auto;left:'+(-b.x/b.width*100)+'%;top:'+(-b.y/b.height*100)+'%';
    subject.prepend(photo);
    if(item.file==='teddy-jacket-left-detail'){
      const spill=photo.cloneNode();
      spill.alt='';spill.className='spill';spill.setAttribute('aria-hidden','true');
      photo.after(spill);
    }
    subject.hidden=false;
    size();
    startMotion();
    if(crossing){
      if(!reduce.matches)fadeProject(false);
      else stopFade();
    }else if(!reduce.matches){
      const from=flip?'rotateY('+(90*direction)+'deg) scale(.95)':direction?'translateX('+(direction*45)+'px) scale(.97)':'translateY(15px) rotateY(-21deg) scale(.86)';
      anim=subject.animate([{transform:from,opacity:flip?1:0},{transform:subject.style.transform||'none',opacity:1}],
        {duration:flip?315:direction?275:560,easing:'cubic-bezier(.16,.75,.24,1)'});
    }
    hint(!previous||!direction);
    const currentURL=new URL(location.href);
    if(currentURL.searchParams.get('piece')!==p.id||currentURL.searchParams.get('photo')!==String(index+1)){
      currentURL.searchParams.set('piece',p.id);currentURL.searchParams.set('photo',index+1);
      history.replaceState(history.state,'',currentURL);
    }
    // Decode the actual neighboring photos, including those across a project boundary.
    const nearby=[neighbor(1),neighbor(-1)].map(([n,i])=>pieces[n].images[i]);
    nearby.push(p.images.find(i=>/^(back|rear)/i.test(i.label)));
    for(const image of new Set(nearby))if(image&&image!==item)getImage(image,2).catch(()=>{});
  }
  function step(d){
    [id,index]=neighbor(d);
    render(d);
  }
  function turn(){
    const images=pieces[id].images;
    const back=images.findIndex((i,n)=>n>0&&/^back|^rear/i.test(i.label));
    if(back>0&&(index===0||index===back)){
      index=index===0?back:0;
      render(index===0?-1:1,true);
    }else step(1);
  }
  q('.prev').onclick=()=>step(-1);
  q('.next').onclick=()=>step(1);
  effect.onclick=()=>{glowEnabled=!glowEnabled;startMotion();if(shown)hint()};
  reduce.addEventListener('change',e=>{
    if(e.matches){
      glowEnabled=false;
      anim?.cancel();stopFade();
      if(box.open)startMotion();
    }
  });
  q('.home').onclick=q('.close').onclick=()=>box.close();
  box.onclose=()=>{
    ++revision;clearTimeout(loadingTimer);clearTimeout(hintTimer);
    anim?.cancel();stopFade();cancelAnimationFrame(frame);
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
  stage.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    suppressClick=false;
    down={id:e.pointerId,x:e.clientX,y:e.clientY,time:performance.now(),moved:false};
    e.target.setPointerCapture(e.pointerId);
    aim(e);
  };
  stage.onpointermove=e=>{
    if(!e.isPrimary)return;
    if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>7)down.moved=true;
    if(down||e.pointerType==='mouse')aim(e);
  };
  stage.onpointerleave=()=>{if(!down)active=false};
  stage.onpointercancel=()=>{active=false;down=null;suppressClick=true};
  stage.onpointerup=e=>{
    if(!down||e.pointerId!==down.id)return;
    const dx=e.clientX-down.x,dy=e.clientY-down.y,ms=performance.now()-down.time;
    const abs=Math.abs(dx);
    const swipe=abs>Math.min(55,innerWidth*.115)&&abs>Math.abs(dy)*1.4&&
      (!glowEnabled||ms<360||abs/ms>.48||(ms<680&&abs>Math.min(155,innerWidth*.33)));
    suppressClick=swipe||down.moved;
    down=null;
    active=e.pointerType==='mouse'&&!swipe;
    if(swipe)step(dx<0?1:-1);
  };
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
    render();
  }};
}
