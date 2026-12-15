// These paths use the original Teddy photos' pixel coordinates.
// Clip just inside the photographed outline so the grass and old mask debris
// can't become part of either the visible edge or the moving rim light.
export const contours = {
  'teddy-jacket-front': [
    638,587,
    'M32 134 Q34 128 46 124 L83 108 Q108 95 124 92 L160 68 Q167 53 181 38 Q198 44 216 39 L259 20 Q264 15 269 22 Q284 36 312 33 Q342 28 369 18 Q386 21 392 19 L436 11 Q443 11 445 25 L454 39 Q487 72 506 97 L558 151 Q575 173 586 210 C602 262 614 318 622 382 L622 406 L627 431 Q612 434 591 437 L548 454 L413 503 L406 510 L368 521 L359 516 Q305 530 261 542 L206 562 L178 573 Q171 552 155 533 L143 517 C90 455 35 372 13 295 Q12 281 16 255 L33 170 Z'
  ],
  'teddy-jacket-back': [
    633,574,
    'M13 349 L17 322 Q28 273 35 230 Q43 182 55 161 Q86 129 111 103 L144 82 L159 61 Q175 55 186 46 Q192 22 206 11 L236 17 L297 23 L355 39 Q363 40 371 28 Q376 21 387 24 Q414 31 446 55 Q455 63 458 82 Q489 96 514 108 L542 135 L592 156 Q598 158 596 171 C600 223 622 291 621 354 Q622 398 607 424 L556 478 L510 527 L497 561 L420 530 L404 550 Q328 508 242 472 L212 459 L200 449 Q138 415 68 392 L68 379 L59 375 Z'
  ],
  'teddy-jacket-right-detail': [
    1069,1080,
    'M10 12 L127 37 L207 65 Q219 71 249 56 Q271 43 294 62 L344 101 L411 128 Q418 129 418 148 Q417 167 435 202 L477 231 L540 272 L590 317 L646 361 L771 513 Q800 542 807 573 L815 600 L868 668 L922 746 L997 851 L1042 920 L1059 1026 L936 1065 L903 1026 Q808 911 743 827 L657 721 L576 644 Q558 619 552 601 Q534 588 497 608 L481 635 Q461 692 431 736 Q384 808 332 874 L281 943 L230 1021 L10 889 Z'
  ],
  'teddy-jacket-left-detail': [
    885,1080,
    'M14 322 Q20 297 45 280 L116 240 L165 200 L217 179 L289 120 L310 55 L358 71 Q376 75 411 51 L472 12 Q492 8 506 18 L542 39 L592 39 L655 12 L875 11 L875 881 L761 946 L734 952 L714 944 L549 1005 L400 1067 L359 984 L297 862 Q181 818 124 777 Q72 701 49 632 Q28 575 28 520 L16 392 Z'
  ],
  'teddy-lining': [
    1080,734,
    'M9 278 L152 186 L176 142 L213 124 L435 55 L549 35 L567 11 L637 31 L654 22 L766 46 L834 56 Q871 70 906 107 L956 150 L1070 206 L1070 331 L1035 327 L934 418 L767 531 L678 586 L591 637 L524 665 L438 684 L342 699 L208 717 L10 722 L47 462 L9 477 Z'
  ]
};
const ns='http://www.w3.org/2000/svg';
const svg=document.createElementNS(ns,'svg');
svg.style.cssText='width:0;height:0;position:absolute;pointer-events:none';
svg.setAttribute('aria-hidden','true');
const css=document.createElement('style');
for(const [file,[w,h,d]] of Object.entries(contours)){
  const clip=document.createElementNS(ns,'clipPath');
  const path=document.createElementNS(ns,'path');
  clip.setAttribute('clipPathUnits','objectBoundingBox');
  clip.id='cut-'+file;
  path.setAttribute('transform','scale('+(1/w)+' '+(1/h)+')');
  path.setAttribute('d',d);
  clip.append(path);
  svg.append(clip);
  css.textContent+='img[src$="/'+file+(file==='teddy-lining'?'.svg':'.webp')+'"]{clip-path:url(#cut-'+file+')}';
}
document.head.append(css);
document.body.append(svg);
