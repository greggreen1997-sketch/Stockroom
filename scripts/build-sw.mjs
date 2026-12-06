import {readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root='dist';
async function walk(dir){let files=[];for(const e of await readdir(dir,{withFileTypes:true})){const p=`${dir}/${e.name}`;files.push(...(e.isDirectory()?await walk(p):[p]));}return files;}
const files=(await walk(root)).filter(p=>!p.endsWith('/sw.js')).sort();
const hash=createHash('sha256');for(const p of files)hash.update(p).update(await readFile(p));
const key='stockroom-'+hash.digest('hex').slice(0,16);const release=JSON.parse(await readFile('public/release-notes.json','utf8'));
await writeFile(`${root}/sw.js`, `const CACHE=${JSON.stringify(key)};const FILES=${JSON.stringify(files.map(p=>'./'+p.slice(root.length+1)))};const RELEASE=${JSON.stringify(release)};
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll(FILES.map(p=>new Request(p,{cache:'reload'})));})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{await Promise.all((await caches.keys()).filter(k=>k.startsWith('stockroom-')&&k!==CACHE).map(k=>caches.delete(k)));await self.clients.claim();})()));
self.addEventListener('message',e=>{if(e.data==='ACTIVATE')self.skipWaiting();if(e.data?.type==='RELEASE_INFO')e.ports[0]?.postMessage(RELEASE);});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return;const u=new URL(e.request.url);const path='./'+u.pathname.slice(new URL(self.registration.scope).pathname.length);const key=e.request.mode==='navigate'?'./index.html':FILES.includes(path)?path:null;if(key)e.respondWith((async()=>{const c=await caches.open(CACHE);return await c.match(key)||Response.error()})());});`);
