const C='pinou2-1f4ca3a1',F=['./','index.html','manifest.webmanifest','lilita.woff2','figtree.woff2','icon-180.png','icon-192.png','icon-512.png','pirate.mp3','camera-core.js','camera.js'];
/* les fichiers sont repris du serveur, pas du cache du navigateur ; l'ancienne génération, sans avertissement, est remplacée d'office */
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(u=>new Request(u,{cache:'reload'})))).then(()=>caches.keys()).then(k=>{if(k.some(x=>x.startsWith('pinou-'))&&!k.some(x=>x.startsWith('pinou2-')&&x!=C))return self.skipWaiting()})));
self.addEventListener('message',e=>{if(e.data=='go')self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('pinou')&&x!=C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!='GET')return;if(e.request.url.includes('version.json'))return;e.respondWith(caches.open(C).then(c=>c.match(e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request)))});
