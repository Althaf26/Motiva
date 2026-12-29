import {readFileSync,writeFileSync} from 'node:fs';
const url=new URL('./tokens.json',import.meta.url);
const t=JSON.parse(readFileSync(url,'utf8'));
const declarations = o => Object.entries(o).map(([k,v])=>'  --m-'+k+': '+v+';').join('\n');
const root=selector=>selector+' {\n'+declarations(t.semantic.dark)+'\n  color-scheme: dark;\n}';
const css=['/* Generated from tokens.json. Do not edit manually. */',':root {\n'+declarations(t.primitive)+'\n'+declarations(t.semantic.light)+'\n'+declarations(t.component)+'\n  color-scheme: light;\n}',root(':root[data-theme="dark"]'),'@media (prefers-color-scheme: dark) {\n'+root(':root:not([data-theme]), :root[data-theme="system"]').split('\n').map(s=>'  '+s).join('\n')+'\n}','@media (prefers-reduced-motion: reduce) {\n  :root { --m-motion-fast: 0ms; --m-motion-normal: 0ms; }\n}'].join('\n\n')+'\n';
writeFileSync(new URL('./tokens.css',import.meta.url),css);
const all=(theme)=>({...t.primitive,...t.semantic[theme],...t.component});
function resolve(o,key,chain=[]){if(chain.includes(key))throw Error('Circular alias '+key);if(!(key in o))throw Error('Missing '+key);return String(o[key]).replace(/var\(--m-([\w-]+)\)/g,(_,k)=>resolve(o,k,[...chain,key]));}
const rgb=h=>h.replace('#','').match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
const lum=h=>rgb(h).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
const contrast=(a,b)=>{let [l,h]=[lum(a),lum(b)].sort((a,b)=>a-b);return (h+.05)/(l+.05)};
let report=[];
for(const theme of ['light','dark']){
 const o=all(theme);if(Object.keys(t.semantic.light).sort().join()!==Object.keys(t.semantic.dark).sort().join())throw Error('Theme token mismatch');
 for(const k in o)resolve(o,k);
 const pairs=[
  ['text','canvas',4.5],['text-muted','surface',4.5],['text-muted','canvas',4.5],['text-secondary','surface',4.5],['text-secondary','canvas',4.5],
  ['primary-fg','primary-bg',4.5],['primary-fg','primary-hover',4.5],['primary-fg','primary-active',4.5],['danger-fg','danger-bg',4.5],['danger-fg','danger-hover',4.5],['focus','surface',3],['focus','canvas',3],['control-border','surface',3],['control-border','canvas',3],['disabled-fg','disabled-bg',4.5],
  ...['overdue','due','scheduled','unknown'].map(s=>[s+'-fg',s+'-bg',4.5]),
  ...['overdue','due','scheduled','unknown'].map(s=>[s+'-fg','surface',4.5]),
  ...['overdue','due','scheduled','unknown'].map(s=>[s+'-fg','canvas',4.5])
 ];
 for(const [fg,bg,min] of pairs){let score=contrast(resolve(o,fg),resolve(o,bg));report.push({theme,fg,bg,ratio:+score.toFixed(2),target:min,pass:score>=min});}
}
writeFileSync(new URL('./contrast-audit.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
const failures=report.filter(x=>!x.pass);console.table(failures.length?failures:report.filter(x=>['primary-bg','due-bg','control-border','surface'].includes(x.bg)));
console.log(report.length+' contrast checks; '+failures.length+' failed.');
if(failures.length)process.exitCode=1;
