import fs from 'node:fs';import crypto from 'node:crypto';
const game=JSON.parse(fs.readFileSync('data-source/game.json','utf8')),translations=JSON.parse(fs.readFileSync('data-source/translations.json','utf8'));
if(game.schemaVersion!==1||!Array.isArray(game.core)||!game.records||!game.sourceIndex?.awakeners||!translations.entries)throw Error('게임 자료 형식이 올바르지 않습니다.');
const idSet=new Set();for(const item of game.core){if(typeof item.id!=='string'||idSet.has(item.id))throw Error('중복되거나 잘못된 목록 ID');idSet.add(item.id);}

const actors=new Map(game.sourceIndex.awakeners.map(row=>[row.id,row]));
for(const row of Object.values(game.records))if(row.family==='gnostic_potential'){
  row.minLevel=0;row.maxLevel=5;
  row.defaultLevel=actors.get(row.ownerAwakenerId)?.availabilityType?.startsWith('LIMITED_')?5:0;
}
const catalog=new Map();const coreBySource=new Map(game.core.filter(i=>i.sourceId).map(i=>[i.sourceId,i]));
for(const row of Object.values(game.records)){if(!row.id||typeof row.name!=='string')continue;const entry=translations.entries['/'+row.id+'/name'],core=coreBySource.get(row.id);catalog.set(row.id,{key:row.id,english:row.name,kind:row.kind,ownerEnglish:row.ownerAwakenerName||'',existingKorean:core&&/[가-힣]/.test(core.name)?core.name:entry?.korean||'',preserveEnglish:entry?.status==='USER_APPROVED_ENGLISH'});}
for(const row of game.sourceIndex.awakeners){const core=coreBySource.get(row.id);catalog.set(row.id,{key:row.id,english:row.name,kind:'character',ownerEnglish:'',existingKorean:core?.name||'',preserveEnglish:false});}
for(const row of game.core.filter(i=>!i.sourceId))catalog.set('core:'+row.id,{key:'core:'+row.id,english:game.englishNames[row.id]||row.name,kind:row.kind,ownerEnglish:'',existingKorean:row.name,preserveEnglish:false});
const values=[...catalog.values()].sort((a,b)=>a.key.localeCompare(b.key));const dir='public/planner/data';fs.mkdirSync(dir,{recursive:true});fs.mkdirSync('lib',{recursive:true});
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
function writeVersioned(prefix,value){const body=JSON.stringify(value),sha256=hash(body),url=prefix+'.'+sha256.slice(0,16)+'.json';const stalePattern=new RegExp('^'+prefix+'\\.[0-9a-f]{16}\\.json$');for(const file of fs.readdirSync(dir))if(stalePattern.test(file)&&file!==url)fs.unlinkSync(dir+'/'+file);fs.writeFileSync(dir+'/'+url,body);return {url,sha256};}
const manifest={schemaVersion:1,version:hash(JSON.stringify({game,translations})),game:writeVersioned('game',game),translations:writeVersioned('translations',translations),catalog:writeVersioned('names',values)};
fs.writeFileSync(dir+'/manifest.json',JSON.stringify(manifest,null,2));fs.writeFileSync('lib/name-catalog.json',JSON.stringify(values));
console.log(JSON.stringify({version:manifest.version,items:game.core.length,records:Object.keys(game.records).length,names:values.length}));
