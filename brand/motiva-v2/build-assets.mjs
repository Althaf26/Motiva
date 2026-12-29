// Motiva Switchback / v2. Original outlined geometry; no runtime fonts.
// Run: node brand/motiva-v2/build-assets.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
const root=path.dirname(fileURLToPath(import.meta.url));
const palette={petrol:'#173C53',white:'#FFFFFF',canvas:'#F3F5F6',graphite:'#12181E',instrument:'#8ABFCC',darkIcon:'#26333D'};
const mark='M0 43 Q0 36 8 32 L79 2 Q91 -3 99 4 Q105 9 105 19 V31 L154 2 Q166 -4 174 4 Q180 9 180 19 V104 H150 V39 L105 65 V104 H75 V38 L30 62 V104 H0 Z';
const glyphs=[
{d:mark,x:0},
{d:'M53 -2 C83 -2 106 20 106 52 C106 84 83 106 53 106 C23 106 0 84 0 52 C0 20 23 -2 53 -2 Z M53 24 C37 24 29 36 29 52 C29 68 37 80 53 80 C69 80 77 68 77 52 C77 36 69 24 53 24 Z',x:192},
{d:'M16 -29 H45 V0 H72 V25 H45 V65 Q45 81 61 81 Q67 81 72 79 V103 Q63 107 52 107 Q16 107 16 70 V25 H0 V0 H16 Z',x:309},
{d:'M1 0 H31 V104 H1 Z M16 -39 C25 -39 32 -32 32 -23 C32 -14 25 -7 16 -7 C7 -7 0 -14 0 -23 C0 -32 7 -39 16 -39 Z',x:393},
{d:'M0 0 H32 L54 72 L76 0 H108 L69 104 H39 Z',x:435},
{d:'M6 13 C22 2 37 -2 57 -2 C86 -2 103 13 103 40 V104 H74 V91 C65 101 53 106 37 106 C14 106 0 94 0 74 C0 53 16 40 42 40 H74 V37 C74 26 66 21 54 21 C41 21 31 25 20 32 Z M74 61 H47 C35 61 29 66 29 75 C29 84 36 89 47 89 C61 89 74 81 74 68 Z',x:548}
];
const write=(n,s)=>fs.writeFileSync(path.join(root,n),s);
function svg(viewBox,body,title){return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+viewBox+'" role="img" aria-labelledby="title"><title id="title">'+title+'</title>'+body+'</svg>\n'}
function wordBody(color){return '<g fill="'+color+'" fill-rule="evenodd">'+glyphs.map(g=>'<path d="'+g.d+'" transform="translate('+g.x+' 0)"/>').join('')+'</g>'}
function markBody(color){return '<path fill="'+color+'" fill-rule="evenodd" d="'+mark+'"/>'}
write('wordmark-light.svg',svg('-4 -44 659 155',wordBody(palette.petrol),'Motiva — Switchback'));
write('wordmark-dark.svg',svg('-4 -44 659 155',wordBody(palette.white),'Motiva — Switchback reversed'));
write('wordmark-monochrome.svg',svg('-4 -44 659 155',wordBody('#000000'),'Motiva — monochrome'));
write('monogram-light.svg',svg('-4 -4 188 112',markBody(palette.petrol),'Motiva monogram'));
write('monogram-dark.svg',svg('-4 -4 188 112',markBody(palette.white),'Motiva monogram reversed'));
// Square, solid icon substrate: browser and OS masking provides corners as needed.
function iconSvg(bg,fg,scale){const x=(512-180*scale)/2,y=(512-104*scale)/2;return svg('0 0 512 512','<rect width="512" height="512" fill="'+bg+'"/><g transform="translate('+x+' '+y+') scale('+scale+')">'+markBody(fg)+'</g>','Motiva app icon')}
write('app-icon.svg',iconSvg(palette.petrol,palette.white,1.83));
write('app-icon-dark.svg',iconSvg(palette.darkIcon,palette.instrument,1.83));
write('app-icon-maskable.svg',iconSvg(palette.petrol,palette.white,1.78));
write('favicon.svg',svg('0 0 32 32','<style>path{fill:#173C53}@media(prefers-color-scheme:dark){path{fill:#FFFFFF}}</style><g transform="translate(2 7.9) scale(.15555556)"><path d="'+mark+'"/></g>','Motiva favicon'));
// Minimal deterministic vector rasterizer. Every rendered asset uses the exact source paths above.
function contours(d){
 const t=d.match(/[A-Z]|-?(?:\d*\.)?\d+/g), out=[];let i=0,x=0,y=0,sx=0,sy=0,current=[];
 const n=()=>Number(t[i++]), add=(a,b)=>{current.push([a,b]);x=a;y=b};
 while(i<t.length){const cmd=t[i++];if(cmd==='M'){if(current.length)out.push(current);current=[];sx=n();sy=n();add(sx,sy)}else if(cmd==='L'){add(n(),n())}else if(cmd==='H'){add(n(),y)}else if(cmd==='V'){add(x,n())}else if(cmd==='Q'){const a=n(),b=n(),c=n(),e=n(),ox=x,oy=y;for(let j=1;j<=24;j++){let u=j/24,v=1-u;add(v*v*ox+2*v*u*a+u*u*c,v*v*oy+2*v*u*b+u*u*e)}}else if(cmd==='C'){const a=n(),b=n(),c=n(),e=n(),f=n(),g=n(),ox=x,oy=y;for(let j=1;j<=32;j++){let u=j/32,v=1-u;add(v*v*v*ox+3*v*v*u*a+3*v*u*u*c+u*u*u*f,v*v*v*oy+3*v*v*u*b+3*v*u*u*e+u*u*u*g)}}else if(cmd==='Z'){add(sx,sy);out.push(current);current=[]}else throw Error(cmd)}if(current.length)out.push(current);return out
}
const glyphContours=glyphs.map(g=>({x:g.x,c:contours(g.d)}));
const color=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16),255];
function raster(w,h,bg=null,ss=3){const W=w*ss,H=h*ss,buf=Buffer.alloc(W*H*4);if(bg){const c=color(bg);for(let i=0;i<buf.length;i+=4){buf[i]=c[0];buf[i+1]=c[1];buf[i+2]=c[2];buf[i+3]=255}}
 function fillRect(x,y,w0,h0,hex){const c=color(hex);for(let j=Math.max(0,Math.round(y*ss));j<Math.min(H,Math.round((y+h0)*ss));j++)for(let k=Math.max(0,Math.round(x*ss));k<Math.min(W,Math.round((x+w0)*ss));k++){const p=(j*W+k)*4;buf[p]=c[0];buf[p+1]=c[1];buf[p+2]=c[2];buf[p+3]=255}}
 function draw(cs,x,y,s,hex){const c=color(hex), polys=cs.map(p=>p.map(([a,b])=>[(x+a*s)*ss,(y+b*s)*ss]));let min=H,max=0;for(let p of polys)for(let [,b] of p){min=Math.min(min,b);max=Math.max(max,b)};for(let j=Math.max(0,Math.floor(min));j<Math.min(H,Math.ceil(max));j++){const scan=j+.5,ints=[];for(let p of polys)for(let i=0;i<p.length-1;i++){let [x0,y0]=p[i],[x1,y1]=p[i+1];if((y0<=scan&&y1>scan)||(y1<=scan&&y0>scan))ints.push(x0+(scan-y0)*(x1-x0)/(y1-y0))}ints.sort((a,b)=>a-b);for(let k=0;k+1<ints.length;k+=2){for(let l=Math.max(0,Math.ceil(ints[k]-.5));l<Math.min(W,Math.ceil(ints[k+1]-.5));l++){const p=(j*W+l)*4;buf[p]=c[0];buf[p+1]=c[1];buf[p+2]=c[2];buf[p+3]=255}}}}
 function word(x,y,s,hex){for(const g of glyphContours)draw(g.c,x+g.x*s,y,s,hex)}
 function mono(x,y,s,hex){draw(glyphContours[0].c,x,y,s,hex)}
 function pixels(){let out=Buffer.alloc(w*h*4);for(let j=0;j<h;j++)for(let i=0;i<w;i++){let a=0,r=0,g=0,b=0;for(let dy=0;dy<ss;dy++)for(let dx=0;dx<ss;dx++){const q=((j*ss+dy)*W+i*ss+dx)*4,al=buf[q+3]/255;a+=al;r+=buf[q]*al;g+=buf[q+1]*al;b+=buf[q+2]*al}let q=(j*w+i)*4;out[q]=a?Math.round(r/a):0;out[q+1]=a?Math.round(g/a):0;out[q+2]=a?Math.round(b/a):0;out[q+3]=Math.round(a*255/(ss*ss))}return out}
 return {word,mono,fillRect,pixels,w,h};
}
const table=Array.from({length:256},(_,i)=>{let c=i;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
function chunk(n,data){let tag=Buffer.from(n),crc=0xffffffff;for(let b of Buffer.concat([tag,data]))crc=table[(crc^b)&255]^(crc>>>8);let out=Buffer.alloc(data.length+12);out.writeUInt32BE(data.length,0);tag.copy(out,4);data.copy(out,8);out.writeUInt32BE((crc^0xffffffff)>>>0,data.length+8);return out}
function png(r){let header=Buffer.alloc(13);header.writeUInt32BE(r.w,0);header.writeUInt32BE(r.h,4);header[8]=8;header[9]=6;let pix=r.pixels(),raw=Buffer.alloc((r.w*4+1)*r.h);for(let j=0;j<r.h;j++)pix.copy(raw,j*(r.w*4+1)+1,j*r.w*4,(j+1)*r.w*4);return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))])}
function icon(size,bg,fg,frac=.643){let r=raster(size,size,bg,4),s=size*frac/180;r.mono((size-180*s)/2,(size-104*s)/2,s,fg);return png(r)}
for(const size of [192,512]){write('icon-'+size+'.png',icon(size,palette.petrol,palette.white));write('icon-dark-'+size+'.png',icon(size,palette.darkIcon,palette.instrument));write('icon-maskable-'+size+'.png',icon(size,palette.petrol,palette.white,.625))}
const favs=[];for(const size of [16,32,48]){let b=icon(size,null,palette.petrol,.875),d=icon(size,null,palette.white,.875);write('favicon-'+size+'.png',b);write('favicon-dark-'+size+'.png',d);favs.push({size,b})}
let ico=Buffer.alloc(6+16*favs.length);ico.writeUInt16LE(1,2);ico.writeUInt16LE(favs.length,4);let offset=ico.length;for(let [i,{size,b}] of favs.entries()){const j=6+i*16;ico[j]=size;ico[j+1]=size;ico.writeUInt16LE(1,j+4);ico.writeUInt16LE(32,j+6);ico.writeUInt32LE(b.length,j+8);ico.writeUInt32LE(offset,j+12);offset+=b.length}write('favicon.ico',Buffer.concat([ico,...favs.map(x=>x.b)]));
for(const [name,fg] of [['light',palette.petrol],['dark',palette.white]]){let r=raster(1318,310,null,3);r.word(8,88,2,fg);write('wordmark-'+name+'.png',png(r))}
// Exact raster proof: equal panels show default and reverse wordmark; actual icon and tiny sizes on matching surfaces.
const proof=raster(1200,760,palette.canvas,2);proof.fillRect(600,0,600,760,palette.graphite);
for(const [x,bg,fg,iconbg,iconfg] of [[0,palette.canvas,palette.petrol,palette.petrol,palette.white],[600,palette.graphite,palette.white,palette.darkIcon,palette.instrument]]){
 proof.word(x+42,165,.795,fg);proof.mono(x+58,305,1.04,fg);
 proof.fillRect(x+310,280,222,222,iconbg);proof.mono(x+350,347,142/180,iconfg);
 for(const [i,size] of [16,32,48].entries()){let s=size*.875/180;proof.mono(x+70+i*77+(48-size)/2,620+(48-104*s)/2,s,fg)}
}
proof.fillRect(600,0,1,760,'#C4D0D7');
write('switchback-light-dark-proof.png',png(proof));
console.log('Generated SVG, transparent PNG, ICO, PWA icons and actual raster proof.');
