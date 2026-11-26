import {readFileSync} from 'node:fs';
import {createCatalog} from '../lib/planner/data/catalog.ts';
import type {RawGame} from '../lib/planner/data/catalog.ts';
import type {Preset} from '../lib/planner/domain/types.ts';
import {blankPart} from '../lib/planner/domain/covenant.ts';
import {fresh} from '../lib/planner/storage/schema-v4.ts';
export const NOW='2026-11-25T04:00:00.000Z';
export const game=JSON.parse(readFileSync(new URL('../data-source/game.json',import.meta.url),'utf8'))as RawGame;
export const catalog=createCatalog(game);
export const state=()=>fresh(catalog.version,NOW);
export function preset(id='preset1',status:Preset['status']='unclassified'):Preset {
  const p:Preset={id,name:id,status,setId:'',customSet:'custom',note:'',createdAt:NOW,updatedAt:NOW,parts:Array.from({length:6},(_,i)=>blankPart(i+1))as Preset['parts']};
  p.parts[0].mainStat.statId='crit';return p;
}
export function legacyV3() {
  const s=state();return {schemaVersion:3,catalogVersion:s.catalogVersion,decks:s.decks,next:s.next,inventory:s.inventory,season:true,covenants:s.covenants,notes:s.notes};
}
