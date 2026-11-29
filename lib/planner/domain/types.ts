export const STAT_IDS = ['mastery','keyflare','amp','aliemus','resist','sigil','crit','critDmg'] as const;
export type StatId = typeof STAT_IDS[number];
export type StatVector = Partial<Record<StatId, number>>;
export type Json = null | boolean | number | string | Json[] | {[key: string]: Json};
export type Arg = {kind:'scaling';values:(string|number)[];suffix?:string;stat?:string}
  | {kind:'linear';base:string|number;gainPerLevel:string|number;suffix?:string;stat?:string}
  | {kind:'fixed';value:string|number;suffix?:string;stat?:string};
export interface EffectNode {
  id?:string;kind?:string;name?:string;ownerAwakenerId?:string;family?:string;slot?:string;
  maxLevel?:number;descriptionTemplate?:string;descriptionArgs?:Record<string,Arg>;
  upgrades?:{id:string;upgraderId:string;operation:string;patch:EffectNode}[];
  [key:string]:unknown;
}
export interface Actor {id:string;kind:string;name:string;realm:string;availabilityType?:string;[key:string]:unknown}
export interface Item {id:string;kind:'character'|'wheel'|'key'|'covenant';name:string;sourceId?:string;realm?:string;rarity?:string;mainStatType?:string;[key:string]:unknown}
export interface Catalog {
  version:string;items:Record<string,Item>;actors:Record<string,Actor>;
  records:Record<string,EffectNode>;slotPools:StatId[][];
  wheelSources:Record<string,{id:string;rarity:string;mainstatKey:string;lineupToken?:string}>;
  math:{growthStartLevel:number;series:{seriesKey:string;baseValue:string;perLevel:string}[]};
}
export interface Member {id:string|null;wheels:[string|null,string|null];covenant?:string|null}
export interface Deck {id:number;name:string;stage:string;characters:[Member,Member,Member,Member];key:string|null}
export type LevelValue = {state:'recorded';value:number}|{state:'fixed';value:5;reason:'limited-potential'};
export interface Progression {level:number|null;talents:Record<string,LevelValue>;skills:Record<string,{state:'recorded';value:number}>}
export interface InventoryEntry {owned:boolean;exalt:number;progression?:Progression}
export interface SubOption {statId:StatId|'';rank:number|null;target:{statId:StatId|'';rank:number|null}}
export interface Part {slot:number;upgradeLevel:number|null;mainStat:{statId:StatId|''};subStats:[SubOption,SubOption,SubOption];note:string;bonded?:boolean}
export interface Preset {id:string;name:string;setId:string;customSet:string;status:'owned'|'planned'|'unclassified';note:string;parts:[Part,Part,Part,Part,Part,Part];createdAt:string|null;updatedAt:string|null}
export interface Orphan {id:string;reason:string;location:string;original:Json;detectedCatalogVersion:string}
export interface ArchiveRef {id:string;sha256:string;bytes:number;kind:'legacyV2'|'orphans'|'source'}
export interface PlannerV4 {
  schemaVersion:4;format:'morimens.planner';formatRevision:1;catalogVersion:string;
  revision:number;commitId:string;parentCommitId:string|null;updatedAt:string;
  decks:Deck[];next:number;inventory:Record<string,InventoryEntry>;season:boolean;
  covenants:{presets:Preset[]};bonds:Record<string,string>;notes:Record<string,string>;
  legacyV2?:Json;orphans:Orphan[];extensions:Record<string,Json>;archiveRefs:ArchiveRef[];
  migration:{from:string;migratedAt:string;sourceDigest:string|null;recoveryId:string|null;warnings:string[]};
}
export interface RecordState {decks:Deck[];inventory:Record<string,InventoryEntry>;covenants:{presets:Preset[]};bonds:Record<string,string>}
