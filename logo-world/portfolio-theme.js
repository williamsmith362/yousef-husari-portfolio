// Apply the saved appearance before the page paints.
(()=>{
 const key='sp_theme';
 function readTheme(){
  try{return localStorage.getItem(key)==='parchment'?'parchment':'midnight';}catch{return 'midnight';}
 }
 function apply(theme,notify=false){
  const dark=theme==='midnight'||theme==='indigo';
  const value=dark?'midnight':'parchment';
  document.documentElement.dataset.theme=value;
  const buttons=document.querySelectorAll('.portfolio-theme-toggle');
  for(const button of buttons){button.setAttribute('aria-pressed',String(dark));button.setAttribute('aria-label',dark?'Switch to light mode':'Switch to dark mode');button.title=dark?'Switch to light mode':'Switch to dark mode';}
  const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.content=dark?'#171717':'#ffffff';
  if(notify)document.dispatchEvent(new CustomEvent('appearance:change',{detail:{theme:value,external:false}}));
 }
 apply(readTheme());
 document.addEventListener('appearance:apply',e=>apply(e.detail));
 document.addEventListener('DOMContentLoaded',()=>{
  apply(document.documentElement.dataset.theme);
  document.querySelectorAll('.portfolio-theme-toggle').forEach(button=>button.addEventListener('click',()=>{
   if(document.documentElement.classList.contains('theme-swoosh'))return;
   const next=document.documentElement.dataset.theme==='parchment'?'midnight':'parchment';
   try{localStorage.setItem(key,next);}catch{}
   if(document.startViewTransition&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    document.documentElement.classList.add('theme-swoosh');
    const transition=document.startViewTransition(()=>apply(next,true));
    transition.finished.catch(()=>{}).finally(()=>document.documentElement.classList.remove('theme-swoosh'));
   }else apply(next,true);
  }));
 });
 window.addEventListener('storage',e=>{if(e.key===key||e.key===null)apply(readTheme(),true);});
 window.addEventListener('pageshow',e=>{if(e.persisted)apply(readTheme(),true);});
})();

document.addEventListener('DOMContentLoaded', () => {
  if (!document.querySelector('.photo-portfolio, .world-viewport')) return;
  const cloth = document.createElement('canvas');
  cloth.className = 'fabric-backdrop';
  cloth.setAttribute('aria-hidden', 'true');
  const context = cloth.getContext('2d', {alpha:false});
  if (!context) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let pixels, frame, previous = 0, time = 0;
  const {sin, cos, exp} = Math;

  function draw() {
    const dark = document.documentElement.dataset.theme === 'midnight';
    const {width, height} = cloth;
    const data = pixels.data;
    const aspect = Math.min(1.65, Math.max(.82, width / height));
    const sway = sin(time * .43);
    const rise = cos(time * .55);
    let offset = 0;
    for (let row = 0; row < height; row++) {
      const y = row / height - .5;
      const curl = .17 * sin(4.6*y + .8*sway) + .065 * cos(7*y + time*.52);
      for (let col = 0; col < width; col++) {
        const x = col / width - .5;
        const u = x * aspect;
        // A drifting bias and varying tension bend the crests of the folds.
        const bias = u + .82*y + curl + .12*sway;
        const phase = 9*bias + 1.6*sin(4*u - 2.3*y + time*.46)
                    + .82*cos(5*y + 2*u - time*.67);
        const fold = sin(phase + .65*sin(phase + rise));
        const shoulder = cos(.52*phase + 3*y + time*.38);
        const center = exp(-6*x*x - 5*y*y);
        const depth = .65*fold + .35*shoulder;
        const value = dark ? 49 + 37*center + (26-13*center)*depth
                           : 222 + 15*center + 14*depth;
        data[offset++] = value + (dark ? -1 : 4);
        data[offset++] = value;
        data[offset++] = value + (dark ? 2 : -6);
        data[offset++] = 255;
      }
    }
    context.putImageData(pixels,0,0);
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    if (now - previous < 39) return;
    time += Math.min(80,now-previous)/1000;
    previous = now;
    draw();
  }
  function refresh() {
    cancelAnimationFrame(frame);
    if (document.hidden) return;
    const target = document.querySelector('dialog#look[open]') || document.body;
    if (cloth.parentNode !== target) target.prepend(cloth);
    const {width, height} = cloth.getBoundingClientRect();
    const scale = (matchMedia('(pointer:coarse)').matches ? 250 : 310) / Math.max(width,height,1);
    if (pixels && cloth.width === Math.round(width*scale) && cloth.height === Math.round(height*scale)) {
      draw();
      if (!reduced.matches) frame = requestAnimationFrame(tick);
      return;
    }
    cloth.width = Math.max(1,Math.round(width*scale));
    cloth.height = Math.max(1,Math.round(height*scale));
    pixels = context.createImageData(cloth.width,cloth.height);
    draw();
    if (!reduced.matches) frame = requestAnimationFrame(tick);
  }
  new MutationObserver(refresh).observe(document.documentElement,{
    attributes:true, subtree:true, attributeFilter:['open','data-theme']
  });
  window.addEventListener('resize',refresh);
  window.addEventListener('pageshow',refresh);
  document.addEventListener('visibilitychange',refresh);
  reduced.addEventListener('change',refresh);
  refresh();
});
