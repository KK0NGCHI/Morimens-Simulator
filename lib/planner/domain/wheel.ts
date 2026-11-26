import type {Catalog} from './types.ts';
export function wheelEffectRank(exalt:number):1|2|3|4 {if(!Number.isInteger(exalt)||exalt<0||exalt>15)throw Error('wheel_exalt_range');return (Math.min(3,exalt)+1)as 1|2|3|4;}
export function wheelMainValue(sourceId:string,exalt:number,catalog:Catalog):{value:number;unit:string}|null {
  wheelEffectRank(exalt);const source=catalog.wheelSources[sourceId];if(!source)return null;
  const series=catalog.math.series.find(s=>s.seriesKey===source.rarity+':'+source.mainstatKey);if(!series)return null;
  const value=parseFloat(series.baseValue)+Math.max(0,exalt-catalog.math.growthStartLevel+1)*parseFloat(series.perLevel);
  return Number.isFinite(value)?{value:Math.round(value*10000)/10000,unit:series.baseValue.endsWith('%')?'%':''}:null;
}
