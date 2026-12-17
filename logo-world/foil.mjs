import {contours} from './contours.mjs';
const shimmerIntensity=.75;
// Material lighting only. Do not deform or resample the base photograph.
const vert = `#version 300 es
precision highp float;
out vec2 uv;
void main(){
  uv=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
  vec2 plane=2.*uv-1.;
  gl_Position=vec4(plane.x,-plane.y,0.,1.);
}`;

const frag = `#version 300 es
precision highp float;
uniform sampler2D fabric;
uniform vec2 tilt, lightAt;
uniform float time, strength, sweep, dark, exposure;
in vec2 uv;
out vec4 pixel;

float luminance(vec3 rgb) {return dot(rgb,vec3(.23,.67,.10));}
float lumaAt(vec2 p){return luminance(textureLod(fabric,p,1.4).rgb);}
float hash(vec2 p){
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
void main(){
  vec2 p=(uv-.5)*1.32;
  vec4 tex=texture(fabric,uv);
  vec4 broad=textureLod(fabric,uv,5.35);
  if(tex.a<.001 && broad.a<.001) {pixel=vec4(0.);return;}
  float a=tex.a;
  vec3 base=tex.rgb/max(.001,a);
  vec2 delta=1./vec2(textureSize(fabric,0));
  vec2 unit=delta*max(.9,1./max(delta.x,delta.y)/960.);
  vec2 grad=vec2(lumaAt(uv+vec2(unit.x*2.,0.))-lumaAt(uv-vec2(unit.x*2.,0.)),
                 lumaAt(uv+vec2(0.,unit.y*2.))-lumaAt(uv-vec2(0.,unit.y*2.)));
  float weave=length(grad);
  float nearEdge=textureLod(fabric,uv,1.8).a;
  float spread=textureLod(fabric,uv,3.7).a;
  float rim=clamp(2.35*(1.-nearEdge)+.64*(1.-spread),0.,1.);
  vec2 toLight=p-lightAt;
  float hotspot=exp(-9.*dot(toLight,toLight));
  float axis=p.x+.42*p.y;
  float bend=(luminance(tex.rgb)-luminance(broad.rgb))*.13 + dot(grad,vec2(.12,.08));
  float gap=axis+bend-sweep;
  float band=exp(-78.*gap*gap);
  float sharp=exp(-1500.*gap*gap);
  float side=sin(5.*p.x-4.*p.y+time*.88+tilt.x*2.5-tilt.y);
  // One intensity for all three channels keeps the moving light neutral.
  float power=.24+.27*(.5+.5*side)+.42*hotspot+.67*band;
  // Translucent light outside the actual alpha, never a rectangular aura.
  float halo=(1.-a)*min(.85, (.35*broad.a+.56*spread+.75*nearEdge)*power);
  halo*=mix(.68,1.,dark);
  float outside=mix(.42,.72,dark)*halo;
  
  float relief=clamp(weave*4.,0.,1.);
  vec3 normal=normalize(vec3(-grad*3.8,1.));
  vec3 halfDir=normalize(vec3(-toLight*1.8+tilt*.25,1.));
  float spec=pow(max(0.,dot(normal,halfDir)),17.);
  float reflectance=.40+.60*clamp(luminance(base)*1.6,0.,1.);
  float light=.71*rim*power;
  const float shimmer=${shimmerIntensity};
  light+=shimmer*band*(.10+.10*strength+.18*relief)*reflectance;
  light+=shimmer*sharp*(.025+.09*relief+.02*strength);
  light+=hotspot*(.035+.06*strength)*(.60+relief);
  light+=spec*(.04+.065*strength+relief*.12);
  // Fine flecks light up briefly where the moving reflection crosses the weave.
  vec2 cell=uv*vec2(textureSize(fabric,0))*.40;
  float seed=hash(floor(cell));
  float grain=1.-smoothstep(.03,.48,length(fract(cell)-.5));
  float twinkle=pow(max(0.,cos(seed*4721.+time*4.1)),6.);
  float glint=step(.927,seed)*grain*twinkle*(shimmer*band*1.3+hotspot*.46+rim*.40);
  light+=.48*glint;
  light+=(exposure-1.)*luminance(base);
  float glow=min(light,1.)*a+outside;
  pixel=vec4(glow);
}`;

// The three reusable lighting layers share one scratch surface for uploads.
const source=document.createElement('canvas');
const ctx=source.getContext('2d');
function renderer(canvas){
  const gl=canvas.getContext('webgl2',{alpha:true, antialias:false, depth:false, stencil:false, premultipliedAlpha:true,powerPreference:'low-power'});
  if(!gl)return null;
  const program=gl.createProgram();
  for(const [type,src] of [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,src);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const u={};
  for(const name of ['time','tilt','lightAt','sweep','strength','dark','exposure'])u[name]=gl.getUniformLocation(program,name);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  return {
    upload(image,b,dark,boost){
      // The CDN may deliver a smaller copy than the catalog's source file.
      const sx=image.naturalWidth/b.sourceWidth;
      const sy=image.naturalHeight/b.sourceHeight;
      const limit=innerWidth<=700?1024:1536;
      const size=Math.min(1,sx,sy,limit/Math.max(b.width,b.height));
      source.width=Math.round(b.width*size*1.32);
      source.height=Math.round(b.height*size*1.32);
      ctx.save();
      const path=contours[image.src.split('/').pop().split('.')[0]];
      if(path){
        ctx.setTransform(size,0,0,size,(b.width*.16-b.x)*size,(b.height*.16-b.y)*size);
        ctx.clip(new Path2D(path[2]));
        ctx.resetTransform();
      }
      ctx.drawImage(image,b.x*sx,b.y*sy,b.width*sx,b.height*sy,b.width*size*.16,b.height*size*.16,b.width*size,b.height*size);
      ctx.restore();
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.uniform1f(u.dark,Number(dark));
      gl.uniform1f(u.exposure,dark&&boost?1.095:1.);
      if(gl.getError()!==gl.NO_ERROR)throw Error('Texture not available');
    },
    draw(x,y,lx,ly,sweep,strength,time){
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.uniform1f(u.time,time);
      gl.uniform2f(u.tilt,x,y);
      gl.uniform2f(u.lightAt,lx,ly);
      gl.uniform1f(u.sweep,sweep);
      gl.uniform1f(u.strength,strength);
      gl.drawArrays(gl.TRIANGLES,0,3);
    }
  };
}

export function makeFoil(subject){
  const canvas=document.createElement('canvas');
  canvas.setAttribute('aria-hidden','true');
  const sheen=document.createElement('span');
  sheen.className='foil';
  sheen.setAttribute('aria-hidden','true');
  subject.append(canvas,sheen);
  let gpu,mode='plain',request=null,uploaded=null;
  function setMode(value){
    subject.classList.remove('gpu','fallback','plain');
    mode=value;
    subject.classList.add(mode);
  }
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();
    gpu=null;uploaded=null;
    if(mode==='gpu')setMode('fallback');
  });
  canvas.addEventListener('webglcontextrestored',()=>{gpu=undefined});
  return {
    attach(el){
      subject=el;
      el.append(canvas,sheen);
      setMode(mode);
    },
    hide(){
      request=null;
      setMode('plain');
    },
    load(image,b,enabled,boost){
      if(!enabled){this.hide();return}
      const dark=document.documentElement.dataset.theme==='midnight';
      const key=image.src+'|'+dark+'|'+boost;
      request={image,b,dark,boost,key};
      if(gpu&&uploaded===key&&mode==='gpu')return;
      // A lightweight, masked light is immediately available even on a cold swipe.
      const pos=(start,total,range)=> total===range?0:start/(total-range)*100;
      sheen.style.setProperty('--pos',pos(b.x,b.sourceWidth,b.width)+'% '+pos(b.y,b.sourceHeight,b.height)+'%');
      sheen.style.setProperty('--size',b.sourceWidth/b.width*100+'% '+b.sourceHeight/b.height*100+'%');
      sheen.style.setProperty('--cutout','url("'+image.src+'")');
      // Reuse only the inside of the garment if WebGL isn't available.
      const contour = contours[image.src.split('/').pop().split('.')[0]];
      if(contour){
        sheen.style.clipPath='url(#cut-'+image.src.split('/').pop().split('.')[0]+')';
        sheen.style.inset='auto';
        for(const key of ['top','left','width','height'])sheen.style[key]=image.style[key];
        sheen.style.height=b.sourceHeight/b.height*100+'%';
        sheen.style.setProperty('--pos','0 0');
        sheen.style.setProperty('--size','100% 100%');
      }else{
        sheen.style.clipPath='none';sheen.style.inset='0';sheen.style.width=sheen.style.height='auto';
      }
      setMode(gpu&&uploaded===key?'gpu':'fallback');
    },
    get pending(){return mode==='fallback'&&gpu!==null&&request!==null},
    warm(){
      if(!this.pending)return;
      const {image,b,dark,boost,key}=request;
      try{
        if(gpu===undefined)gpu=renderer(canvas);
        if(!gpu)return;
        gpu.upload(image,b,dark,boost);
        uploaded=key;
        setMode('gpu');
      }catch(error){
        console.warn('Using the masked reflection.',error);
        gpu=null;uploaded=null;
      }
    },
    size(w,h){
      const ratio=Math.min(2,devicePixelRatio||1,1440/(Math.max(w,h)*1.32));
      const width=Math.round(w*1.32*ratio),height=Math.round(h*1.32*ratio);
      // Even assigning the same dimensions clears the WebGL buffer in Safari.
      if(canvas.width!==width)canvas.width=width;
      if(canvas.height!==height)canvas.height=height;
    },
    draw(x,y,lx,ly,sweep,strength,time){
      if(mode==='gpu')gpu.draw(x,y,lx,ly,sweep,strength,time);
      if(mode==='fallback'){
        sheen.style.backgroundPosition=(50-sweep*50)+'% 50%';
        sheen.style.opacity=shimmerIntensity*(.5+.45*strength);
      }
    }
  };
}
