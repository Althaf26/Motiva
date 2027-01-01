
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../client'));
const read=f=>fs.readFileSync(f,'utf-8');
const data=(f,t)=>'data:'+t+';base64,'+fs.readFileSync(f).toString('base64');
const images=Object.fromEntries(['nmax','cbr','neutral'].map(k=>[k,k==='neutral'?data('neutral.svg','image/svg+xml'):data(k+'.webp','image/webp')]));
const fonts=[['DM Sans','DMSans_400Regular',400],['DM Sans','DMSans_700Bold',700],['Space Grotesk','SpaceGrotesk_700Bold',700],['Moto','Montserrat_700Bold_Italic',700]];
const fontCSS=fonts.map(([name,file,w])=>`@font-face{font-family:"${name}";src:url("${data('fonts/'+file+'.woff','font/woff')}") format('woff');font-weight:${w};font-style:${name==='Moto'?'italic':'normal'};font-display:swap}`).join('\n');
const license=['dm-sans','space-grotesk','montserrat'].map(f=>read('fonts/'+f+'-LICENSE.txt')).join('\n');
const pkg=(name,file)=>path.join('../node_modules',name,file);
const libs=['leaflet','jsqr'];
const libLicense=libs.map(name=>read(pkg(name,'LICENSE'))).join('\n');
const leafletCSS=read(pkg('leaflet','dist/leaflet.css')).replace(/url\(images\/([a-z0-9-]+\.png)\)/g,(_,name)=>'url('+data(pkg('leaflet','dist/images/'+name),'image/png')+')');
const vendors=[read(pkg('leaflet','dist/leaflet.js')),read(pkg('jsqr','dist/jsQR.js'))].map(s=>s.replace(/^\/\/# sourceMappingURL=.*$/gm,'')).join(';\n');
new vm.Script(vendors);
const modules=['icons','model','home','garage','service','trip','shop','auth'];
const js=modules.map(m=>'// '+m+'.js\n'+read(m+'.js')).join('\n')+'\nboot();';
new vm.Script(js);
const html=`<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#101215">
<meta name="description" content="Garasi digital untuk memantau kondisi komponen, odometer, perjalanan, dan servis motor.">
<title>Motiva — Beranda</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 52 34'%3E%3Cpath fill='%23c2f960' d='M0 32 14 2h10l1 14L39 2h12L37 32H26l8-17-16 17h-1l-1.5-17L8 32z'/%3E%3C/svg%3E">
<link rel="manifest" href="/manifest.webmanifest">
<style>
${leafletCSS}
${fontCSS}
${read('style.css')}
</style></head>
<body><header></header><main class="container" id="main"></main><footer class="container"></footer>
<dialog id="dialog" aria-labelledby="dtitle"></dialog><div id="toast" role="status"></div><div class="bookprint"></div>
<noscript>Aktifkan JavaScript untuk menggunakan Motiva.</noscript>
<script>${vendors}</script>
<script>
'use strict';
const images=${JSON.stringify(images)};
${js}
</script>
<!--
${license}
${libLicense}
-->
</body></html>`;
fs.mkdirSync('../public',{recursive:true});
fs.writeFileSync('../public/motiva.html',html);
console.log(html.length+' chars');

