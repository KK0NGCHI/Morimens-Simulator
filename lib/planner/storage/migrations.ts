import {reconcileSharedExalt} from '../domain/shared-exalt.ts';
import type {Catalog,Deck,InventoryEntry,Json,Part,PlannerV4,Preset,Progression,StatId} from '../domain/types.ts';
import {emptyDeck} from '../domain/deck-rules.ts';
import {blankPart,inferRank} from '../domain/covenant.ts';
import {enforceFixedGrowth,validateRecordedGrowth} from '../domain/growth.ts';
import {actorForUI} from '../domain/catalog.ts';
import {assertJson,fresh,plain,text,validId,validateCanonical} from './schema-v4.ts';
import {checkImportSize} from './limits.ts';
import {ensure} from './errors.ts';

const object=(v:unknown):Record<string,unknown>=>{ensure(plain(v),'legacy_object');return v;};
const list=(v:unknown):unknown[]=>{ensure(Array.isArray(v),'legacy_array');return v;};
const string=(v:unknown,fallback='')=>typeof v==='string'?v:fallback;
export interface PresetSplit {originalId:string;originalName:string;originalSlots:number[];outputs:{id:string;name:string;setId:string;customSet:string;slots:number[]}[]}
export interface MigrationPlan {presetSplits:PresetSplit[];state:PlannerV4;from:string;requiresMigration:boolean;requiresConfirmation:boolean;warnings:string[];raw:string}
export function inspectAndMigrate(raw:string,catalog:Catalog,now:string):MigrationPlan {
  checkImportSize(raw);const input:unknown=JSON.parse(raw);assertJson(input);const original=object(input);
  if(original.format==='morimens.planner'&&original.schemaVersion===4) {
    validateCanonical(original,catalog);
    const state=structuredClone(original),changed=reconcileSharedExalt(state);
    return {state,from:'canonical-v4',requiresMigration:false,requiresConfirmation:false,warnings:changed?['ramona_exalt_shared_using_higher_value']:[],raw,presetSplits:[]};
  }
  if(original.schemaVersion===4)ensure(original.format===undefined,'unsupported_format');
  ensure(original.schemaVersion===undefined||[2,3,4].includes(original.schemaVersion as number),'unsupported_schema');
  ensure(Array.isArray(original.decks)&&plain(original.inventory),'not_planner_backup');
  const from=original.schemaVersion===undefined?'v05':original.schemaVersion===4?'candidate-v4':'v'+original.schemaVersion;
  const presetSplits:PresetSplit[]=[],warnings:string[]=[],x=fresh(catalog.version,now);
  const preserve=(value:Record<string,unknown>,allowed:string[],path:string)=>{
    const extra=Object.fromEntries(Object.entries(value).filter(([key])=>!allowed.includes(key)));
    if(Object.keys(extra).length){x.extensions[path]=extra as Json;warnings.push('preserved_extra:'+path);}
  };
  const orphan=(location:string,value:unknown,reason:string)=>{assertJson(value);x.orphans.push({id:'orphan-'+x.orphans.length,reason,location,original:structuredClone(value),detectedCatalogVersion:catalog.version});warnings.push(reason+':'+location);};
  preserve(original,['schemaVersion','decks','next','inventory','season','covenants','notes','catalogVersion','legacyV2'],'root');
  x.season=typeof original.season==='boolean'?original.season:true;
  x.catalogVersion=string(original.catalogVersion,catalog.version);
  const deckIds=new Set<number>();x.decks=[];
  ensure(original.decks.length<=100,'deck_count');
  for(const [index,value]of original.decks.entries()) {
    if(!plain(value)){if(from!=='v05')throw Error('legacy_deck_shape');orphan('decks/'+index,value,'invalid_legacy_deck');continue;}
    let id=Number(value.id);
    if(!Number.isSafeInteger(id)||id<1||deckIds.has(id)) {
      ensure(from==='v05','duplicate_legacy_deck');id=Math.max(0,...deckIds)+1;warnings.push('reassigned_legacy_deck:'+index);
    }
    deckIds.add(id);const d=emptyDeck(id);
    d.name=string(value.name,d.name);d.stage=string(value.stage);d.key=value.key===null||validId(value.key)?value.key:null;
    const members=Array.isArray(value.characters)?value.characters:[];
    if(from!=='v05')ensure(members.length===4,'legacy_member_count');
    d.characters=d.characters.map((blank,i)=>{
      const m:Record<string,unknown>=plain(members[i])?members[i]:{};const wheels=Array.isArray(m.wheels)?m.wheels:[];
      if(from!=='v05')ensure(plain(members[i])&&wheels.length===2,'legacy_member_shape');
      if(!(m.id===null||validId(m.id))&&from!=='v05')throw Error('legacy_character_id');
      if(from!=='v05')ensure(wheels.every(id=>id===null||validId(id)),'legacy_wheel_id');
      preserve(m,['id','wheels'],`decks/${index}/characters/${i}`);
      return {id:validId(m.id)?m.id:null,wheels:[0,1].map(j=>validId(wheels[j])?wheels[j]:null)as [string|null,string|null]};
    })as Deck['characters'];
    preserve(value,['id','name','stage','characters','key'],`decks/${index}`);x.decks.push(d);
  }
  while(x.decks.length<5){const id=Math.max(0,...deckIds)+1;deckIds.add(id);x.decks.push(emptyDeck(id));warnings.push('padded_empty_deck');}
  x.next=Math.max(...x.decks.map(d=>d.id))+1;
  const candidateBonds:[string,string][]=[];
  for(const [id,value]of Object.entries(original.inventory)) {
    if(!validId(id)||!plain(value)){orphan('inventory/'+id,value,'invalid_inventory_entry');continue;}
    let exalt=value.exalt;
    if(from==='v05'){exalt=Math.max(0,Math.min(15,Math.trunc(Number(exalt)||0)));if(exalt!==value.exalt)warnings.push('legacy_exalt_normalized:'+id);}
    const entry:InventoryEntry={owned:from==='v05'?!!value.owned:value.owned as boolean,exalt:exalt as number};
    if(catalog.items[id]?.kind==='key'&&entry.exalt!==0){orphan('inventory/'+id+'/exalt',entry.exalt,'key_exalt_preserved');entry.exalt=0;}
    if(value.progression!==undefined) {
      try {
        const previous=object(value.progression),p:Progression={level:previous.level as number|null,talents:{},skills:{}};
        for(const [field,key]of [['talents','talentLevels'],['skills','skillLevels']]as const) {
          const levels=object(previous[key]||{});
          for(const [rid,n]of Object.entries(levels)) {
            const row=catalog.records[rid],kind=field==='talents'?'talent':'skill';
            if(!row||row.ownerAwakenerId!==actorForUI(catalog,id)?.id||row.kind!==kind){orphan(`inventory/${id}/${key}/${rid}`,n,'unresolved_growth');continue;}
            p[field][rid]={state:'recorded',value:n as number};
          }
        }
        preserve(previous,['level','talentLevels','skillLevels'],`inventory/${id}/progression`);
        const normalized=enforceFixedGrowth(id,p,catalog)!;validateRecordedGrowth(id,normalized,catalog);entry.progression=normalized;
      }catch(error){orphan('inventory/'+id+'/progression',value.progression,'unresolved_progression');}
    }
    if(entry.owned)entry.progression=enforceFixedGrowth(id,entry.progression,catalog);
    if(entry.progression===undefined)delete entry.progression;
    if(validId(value.boundCovenantPresetId))candidateBonds.push([value.boundCovenantPresetId,id]);
    preserve(value,['owned','exalt','progression','boundCovenantPresetId'],'inventory/'+id);x.inventory[id]=entry;
  }
  const oldCovenants=original.covenants===undefined?{presets:[]}:object(original.covenants);
  const oldPresets=list(oldCovenants.presets||[]);ensure(oldPresets.length<=6000,'preset_count');
  const used=new Set<string>();
  if(from==='v2') {
    x.legacyV2=(original.legacyV2??input)as Json;
    const pieces=object(oldCovenants.pieces||{});
    const reservedIds=new Set(oldPresets.map(value=>string(object(value).id))); 
    for(const value of oldPresets) {
      const p=object(value),id=string(p.id);ensure(validId(id)&&!used.has(id),'duplicate_preset');used.add(id);
      const links=list(p.pieceIds);ensure(links.length===6,'legacy_piece_links');
      const groups=new Map<string,{setId:string;customSet:string;parts:Preset['parts'];slots:number[]}>();
      links.forEach((link,i)=>{
        if(link===null)return;const piece=object(pieces[string(link)]);ensure(piece.slot===i+1,'legacy_piece_slot');
        const setId=string(piece.setId),customSet=setId?'':string(piece.customSet),groupKey=JSON.stringify([setId,customSet]);
        if(!groups.has(groupKey))groups.set(groupKey,{setId,customSet,slots:[],parts:Array.from({length:6},(_,i)=>blankPart(i+1))as Preset['parts']});
        const part=blankPart(i+1),main=object(piece.mainStat);
        part.upgradeLevel=Number.isInteger(piece.upgradeLevel)&&(piece.upgradeLevel as number)>=0&&(piece.upgradeLevel as number)<=12?piece.upgradeLevel as number:null;
        part.mainStat.statId=catalog.slotPools[i].includes(main.statId as StatId)?main.statId as StatId:'';
        part.subStats=part.subStats.map((s,j)=>{const old:Record<string,unknown>=Array.isArray(piece.subStats)&&plain(piece.subStats[j])?piece.subStats[j]:{};const stat=Object.hasOwn({mastery:1,keyflare:1,amp:1,aliemus:1,resist:1,sigil:1,crit:1,critDmg:1},string(old.statId))?old.statId as StatId:'';return {...s,statId:stat,rank:inferRank(stat,old.value)};})as Part['subStats'];
        part.note=string(piece.note);groups.get(groupKey)!.parts[i]=part;groups.get(groupKey)!.slots.push(i+1);
      });
      if(!groups.size)groups.set('',{setId:string(p.setId),customSet:string(p.customSet),slots:[],parts:Array.from({length:6},(_,i)=>blankPart(i+1))as Preset['parts']});
      const split:PresetSplit={originalId:id,originalName:string(p.name),originalSlots:links.flatMap((link,i)=>link===null?[]:[i+1]),outputs:[]};
      let n=0;for(const group of groups.values()) {
        let pid=id;if(n){let suffix=n;do{pid=id.slice(0,105)+'_set_'+suffix++;}while(used.has(pid)||reservedIds.has(pid));used.add(pid);}
        const name=(string(p.name)+(n?' '+(n+1):'')).slice(0,200);
        const {slots,...presetGroup}=group;split.outputs.push({id:pid,name,setId:group.setId,customSet:group.customSet,slots});
        x.covenants.presets.push({id:pid,name,note:string(p.note),...presetGroup,status:'unclassified',createdAt:text(p.createdAt,100)?p.createdAt:null,updatedAt:text(p.updatedAt,100)?p.updatedAt:null});n++;
      }
      if(split.outputs.length>1){presetSplits.push(split);warnings.push('mixed_preset_split:'+id);}
    }
    warnings.push('legacy_v2_complete_archive_preserved');
  }else for(const value of oldPresets) {
    const p=object(value);const id=string(p.id);ensure(validId(id)&&!used.has(id),'duplicate_preset');used.add(id);
    const parts=list(p.parts);ensure(parts.length===6,'part_count');
    const converted=parts.map((part,i)=>{
      const v=object(part),main=object(v.mainStat),subs=list(v.subStats);ensure(subs.length===3,'sub_count');
      preserve(v,['slot','upgradeLevel','mainStat','subStats','note'],`presets/${id}/parts/${i}`);
      preserve(main,['statId'],`presets/${id}/parts/${i}/mainStat`);
      return {slot:v.slot as number,upgradeLevel:v.upgradeLevel as number|null,mainStat:{statId:main.statId as StatId|''},subStats:subs.map((s,j)=>{
        const sub=object(s),target=object(sub.target);preserve(sub,['statId','rank','target'],`presets/${id}/parts/${i}/subs/${j}`);preserve(target,['statId','rank'],`presets/${id}/parts/${i}/subs/${j}/target`);
        return {statId:sub.statId as StatId|'',rank:sub.rank as number|null,target:{statId:target.statId as StatId|'',rank:target.rank as number|null}};
      })as Part['subStats'],note:string(v.note)};
    })as Preset['parts'];
    x.covenants.presets.push({id,name:p.name as string,setId:p.setId as string,customSet:p.customSet as string,note:p.note as string,status:from==='candidate-v4'?p.status as Preset['status']:'unclassified',parts:converted,createdAt:text(p.createdAt,100)?p.createdAt:null,updatedAt:text(p.updatedAt,100)?p.updatedAt:null});
    preserve(p,['id','name','setId','customSet','note','status','parts','createdAt','updatedAt'],`presets/${id}`);
  }
  if(original.legacyV2!==undefined)x.legacyV2=structuredClone(original.legacyV2)as Json;
  x.notes=structuredClone(original.notes||{})as Record<string,string>;
  for(const [pid,owner]of candidateBonds) {
    const valid=actorForUI(catalog,owner)&&x.inventory[owner]?.owned&&x.covenants.presets.find(p=>p.id===pid)?.status==='owned';
    const conflicts=candidateBonds.filter(([p,o])=>p===pid||o===owner).length!==1;
    if(!valid||conflicts)orphan('bonds/'+pid,{presetId:pid,owner},'unresolved_bond');else x.bonds[pid]=owner;
  }
  x.migration={from,migratedAt:now,sourceDigest:null,recoveryId:null,warnings};
  if(reconcileSharedExalt(x))warnings.push('ramona_exalt_shared_using_higher_value');
  validateCanonical(x,catalog);
  return {state:x,from,requiresMigration:true,requiresConfirmation:warnings.some(w=>!['padded_empty_deck','legacy_v2_complete_archive_preserved'].includes(w)),warnings,raw,presetSplits};
}
