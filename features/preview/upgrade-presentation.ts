import type {EffectNode} from '../../lib/planner/domain/types.ts';
import type {Catalog} from '../../lib/planner/domain/types.ts';
export type Upgrade = NonNullable<EffectNode['upgrades']>[number];
export interface UpgradePresentation {row?:EffectNode;parent?:EffectNode;templateOwner?:EffectNode;source?:EffectNode;keywords:{id:string;value?:string|number}[];linked?:boolean}
export function upgradePresentation(row:EffectNode,upgrade:Upgrade,catalog:Catalog):UpgradePresentation{
 const patch=upgrade.patch, source=catalog.records[upgrade.upgraderId];
 const keywords=Array.isArray(patch.cardKeywords)?patch.cardKeywords.filter((x):x is {id:string;value?:string|number}=>!!x&&typeof x.id==='string'):[];
 if(patch.descriptionTemplate)return {row:patch,parent:row,source,keywords};
 if(patch.descriptionArgs&&Object.keys(patch.descriptionArgs).length&&row.descriptionTemplate)return {row:patch,parent:row,templateOwner:row,source,keywords};
 if(keywords.length)return {source,keywords};
 // A link-only patch has no local effect text. Show the linked effect as a reference, not an invented replacement.
 if(source?.descriptionTemplate)return {row:source,source,keywords,linked:true};
 return {source,keywords};
}
