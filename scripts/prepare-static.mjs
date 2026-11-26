// Copy only an explicit static allowlist. No Sites config, DB, backups or legacy writer.
import fs from 'node:fs';import path from 'node:path';
const dest='.static-public';fs.rmSync(dest,{recursive:true,force:true});fs.mkdirSync(dest+'/planner',{recursive:true});
for(const name of ['assets','DATA-LICENSE.md','Morimens.Info.kr-DATA-LICENSE.md','LICENSES-CC-BY-NC-SA-4.0.txt','credits.html','TERMINOLOGY.md','COVENANT_RULES.md'])fs.cpSync('public/planner/'+name,dest+'/planner/'+name,{recursive:true});
const dataDir=dest+'/planner/data';fs.mkdirSync(dataDir,{recursive:true});const manifest=JSON.parse(fs.readFileSync('public/planner/data/manifest.json','utf8'));for(const name of ['manifest.json',...['game','translations','catalog'].map(k=>manifest[k].url)])fs.copyFileSync('public/planner/data/'+name,dataDir+'/'+name);
const bridge='<!doctype html><html lang="ko"><meta charset="utf-8"><title>Morimens</title><script>location.replace(new URL("../"+location.hash,location.href).href)</script><a href="../">Morimens</a></html>';
fs.writeFileSync(dest+'/planner/index.html',bridge);
fs.copyFileSync('data-source/public-name-overrides.json',dest+'/planner/data/public-name-overrides.json');
fs.writeFileSync(dest+'/.nojekyll','');
