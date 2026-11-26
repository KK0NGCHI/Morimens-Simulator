import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';
const root=process.argv[2]||'dist-static';const manifest=JSON.parse(fs.readFileSync(path.join(root,'planner/data/manifest.json'),'utf8'));
for(const key of ['game','translations','catalog']){const v=manifest[key];const bytes=fs.readFileSync(path.join(root,'planner/data',v.url));if(crypto.createHash('sha256').update(bytes).digest('hex')!==v.sha256)throw Error(key+' digest');}
for(const name of ['.openai','_export','work','db','api','planner/admin.html','planner/js/legacy.js','.env','node_modules'])if(fs.existsSync(path.join(root,name)))throw Error('forbidden deployment path: '+name);
const walk=(d)=>fs.readdirSync(d,{withFileTypes:true}).reduce((n,e)=>n+(e.isDirectory()?walk(path.join(d,e.name)):fs.statSync(path.join(d,e.name)).size),0);const size=walk(root);if(size>1024**3)throw Error('GitHub Pages size limit');
console.log('static artifact verified',size,'bytes',manifest.version);
