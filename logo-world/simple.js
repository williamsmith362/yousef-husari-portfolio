import { descriptions } from './captions.mjs';
import { mountGallery } from './viewer.mjs?v=swipe-light-3';
import { orderCatalogProjects } from './catalog-order.mjs?v=grouped-trousers-1';
import { EMPTY_IMAGE } from './photos.mjs?v=momentum-images-1';
import { createImageQueue, replaceDecodedImage } from './image-loading.mjs?v=momentum-images-1';

const pieces=JSON.parse(document.getElementById('portfolio-data').textContent);
const covers=[...document.querySelectorAll('.photo-portfolio button.piece')];
const coverQueue=createImageQueue({concurrency:innerWidth<620?2:4});
const coverLoaded=new Set();
let viewerOpen=false, observer=null;
for (const tile of covers) {
  const image=tile.querySelector('img');
  const caption=document.createElement('span'); caption.className='hover-caption'; caption.textContent=descriptions[pieces[Number(tile.dataset.piece)].id] || ''; caption.setAttribute('aria-hidden','true'); tile.querySelector('.product-photo').append(caption);
  image.src=EMPTY_IMAGE;image.dataset.imageReady='false';image.decoding='async';
  image.removeAttribute('srcset');
}
function requestCover(tile,priority=1) {
  if(coverLoaded.has(tile)) return;
  const image=tile.querySelector('img'),piece=pieces[Number(tile.dataset.piece)];
  coverQueue.request(tile,'/pieces/'+piece.images[0].file+'.webp',{
    priority,wanted:()=>!viewerOpen && tile.isConnected,
    ready(photo){replaceDecodedImage(image,photo);coverLoaded.add(tile);observer?.unobserve(tile);}
  });
}
let pendingMeasure=false;
let gallery=null;
function getGallery() {
  if(!gallery) {
    gallery=mountGallery({pieces,sequence:orderCatalogProjects(pieces).map(p=>pieces.indexOf(p)),onOpen(){viewerOpen=true;coverQueue.pause();},onClose(){viewerOpen=false;coverQueue.resume();
    for(const tile of covers){
      const rect=tile.getBoundingClientRect();
      if(rect.bottom>-250 && rect.top<innerHeight+250)requestCover(tile);
    }
    if(pendingMeasure){pendingMeasure=false;measure();}}});
  }
  return gallery;
}
for(const tile of covers) tile.addEventListener('click',()=>getGallery().open(Number(tile.dataset.piece),0,tile));
const grid=document.querySelector('.masonry-grid');
const order=new Map(orderCatalogProjects(pieces).map((piece,index)=>[piece.id,index]));
grid.replaceChildren(...[...grid.children].sort((a,b)=>order.get(pieces[Number(a.dataset.piece)].id)-order.get(pieces[Number(b.dataset.piece)].id)));
if('IntersectionObserver' in window) {
  observer=new window.IntersectionObserver(entries=>{for(const entry of entries) if(entry.isIntersecting) requestCover(entry.target);},{rootMargin:'240px'});
  for(const tile of covers) observer.observe(tile);
} else for(const tile of covers) requestCover(tile,2);
requestCover(covers[0],0);
document.addEventListener('visibilitychange',()=>{if(document.hidden) coverQueue.pause();else if(!viewerOpen) coverQueue.resume();});
let width=0, frame=0;
function measure() {
  if(viewerOpen){pendingMeasure=true;return;}
  width=innerWidth;
  const tiles=[...grid.children];
  const rows=tiles.map(tile=>Math.ceil(tile.querySelector('.product-photo').getBoundingClientRect().height+parseFloat(getComputedStyle(tile).paddingBottom)));
  tiles.forEach((tile,index)=>{tile.style.gridRowEnd='span '+rows[index];});
  grid.dataset.masonry='true';
}
addEventListener('resize',()=>{if(innerWidth!==width){cancelAnimationFrame(frame);frame=requestAnimationFrame(measure);}});
measure();document.fonts.ready.then(measure);


const requested=new URL(location.href).searchParams.get('piece');
const first=pieces.findIndex(p=>p.id===requested);
if(first>=0)getGallery().open(first,Number(new URL(location.href).searchParams.get('photo'))-1);

