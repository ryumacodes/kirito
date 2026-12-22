// Run with node scripts/generate-swords.mjs. Requires librsvg and Tauri.
import { writeFileSync, copyFileSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const assets = new URL('../src/assets/', import.meta.url).pathname;
const ink = '#0a101a', black = '#182331', silver = '#cfdae2';
const aqua = '#59cfc9', light = '#c5fff5', deep = '#197d89';
const poly = (pts,fill,stroke='none',w=0) =>
  `<polygon points="${pts.map(p=>p.join(',')).join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="round"/>`;
const mirror = side => [...side,...side.slice().reverse().map(([x,y])=>[-x,y])];
const gem = (y,w,h,c) => poly([[0,y-h],[w,y],[0,y+h],[-w,y]],c);
const grip = (edge,face) => poly(mirror([[5,54],[4,88],[7,92],[7,98],[0,102]]),face,edge,2)
  + [61,86,93].map(y=>poly(mirror([[5,y],[5,y+2]]),edge)).join('');
const elucidator = grip(silver,black)
  + poly(mirror([[0,-118],[9,-97],[9,43],[12,51]]),black,silver,2.6)
  + poly(mirror([[0,-102],[.9,-95],[5,-94],[1,-93],[0,-82]]),silver)
  + poly([[-12,54],[-9,28],[-4,46],[9,46],[21,32],[23,25],[28,30],[26,41],[14,55],[7,58],[-7,58]],black,silver,2.6)
  + poly([[-27,47],[-14,44],[-9,48],[-9,54],[-25,53]],black,silver,2)
  + gem(51,5,6,silver)+gem(51,2.5,3,black);
const repulser = grip(light,deep)
  + poly(mirror([[0,-118],[8,-99],[8,25],[13,36],[10,51]]),aqua,light,1.8)
  + poly([[0,-114],[6.8,-98],[6.8,34],[0,46]],deep)
  + poly(mirror([[0,17],[12,34],[10,50],[0,42]]),light)
  + gem(35,5,13,aqua)
  + poly(mirror([[0,42],[13,46],[35,50],[20,56],[10,55],[0,61]]),light)
  + poly(mirror([[0,49],[30,50],[17,54],[0,53]]),deep)
  + gem(51,10,12,deep)+gem(51,7,9,light)+gem(51,4.5,6,aqua);
const angle = Math.atan2(1,1)*180/Math.PI;
const rotate = (a,s) => `<g transform="rotate(${a})">${s}</g>`;
// The cutout is perpendicular to the black blade and leaves three units of air.
const pair = '<defs><clipPath id="split"><path d="M-40 -125H40V-14H-40Z M-40 14H40V110H-40Z"/></clipPath></defs>'
  +rotate(-angle,`<g clip-path="url(#split)">${repulser}</g>`)+rotate(angle,elucidator);
const tile = `<rect x="-128" y="-128" width="256" height="256" rx="56" fill="${ink}"/>`;
for(const [name,body] of Object.entries({elucidator,'dark-repulser':repulser,crossed:pair,'kirito-swords-source':tile+pair})){
  const box = ['elucidator','dark-repulser'].includes(name) ? 'width="400" height="1200" viewBox="-40 -128 80 240"' : 'width="1024" height="1024" viewBox="-128 -128 256 256"';
  writeFileSync(join(assets,name+'.svg'),`<svg xmlns="http://www.w3.org/2000/svg" ${box}>${body}</svg>\n`);
}
const png = join(assets, 'kirito-icon.png');
execFileSync('rsvg-convert', [join(assets, 'kirito-swords-source.svg'), '-o', png]);
const out = mkdtempSync(join(tmpdir(), 'kirito-icons-'));
execFileSync('pnpm', ['exec','tauri','icon',png,'-o',out], {stdio:'ignore'});
for (const name of readdirSync(out)) {
  if (/^(icon\.|[0-9]+x|Square)/.test(name)) copyFileSync(join(out,name), join('src-tauri/icons',name));
}
