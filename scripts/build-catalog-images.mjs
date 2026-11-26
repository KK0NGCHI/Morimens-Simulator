// Stable ASCII aliases; original assets are never moved or removed.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const root=path.resolve('public/planner'), game=JSON.parse(fs.readFileSync('data-source/game.json','utf8'));
const items=[...game.core,...game.masterAdditions,...game.catalog.sets];
const sources=new Set(items.map(i=>i.sourceId));
const generated=(prefix,id)=>prefix+'_skey_'+encodeURIComponent(id.replace(/^[^-]+-/,''));
for(const [prefix,rows] of [['c',game.sourceIndex.awakeners],['w',game.sourceIndex.wheels],['cv',Object.values(game.records).filter(r=>r.kind==='covenant')]])for(const row of rows)if(!sources.has(row.id))items.push({id:generated(prefix,row.id),sourceId:row.id});
const dir=path.join(root,'assets/catalog');fs.mkdirSync(dir,{recursive:true});
let count=0;const missing=[];
for(const item of items){const original=item.img||game.sourceIcons[item.sourceId];if(!original){missing.push(item.id);continue;}
 if(!/^assets\//.test(original)||original.split('/').includes('..'))throw Error('invalid asset path '+original);
 const from=path.resolve(root,original);if(!fs.existsSync(from))throw Error('missing original '+original);
 const extension=path.extname(original).toLowerCase();if(!/^\.(webp|png|jpg|jpeg|svg)$/.test(extension))throw Error('invalid asset extension');
 // Encode even future IDs with unsafe characters without introducing URL escapes.
 const safe=/^[A-Za-z0-9_-]+$/.test(item.id)?item.id:'encoded-'+Buffer.from(item.id).toString('hex');
 const to=path.join(dir,safe+extension);const bytes=fs.readFileSync(from);
 if(!fs.existsSync(to)||!fs.readFileSync(to).equals(bytes))fs.writeFileSync(to,bytes);count++;
}
console.log(JSON.stringify({aliases:count,missing}));
