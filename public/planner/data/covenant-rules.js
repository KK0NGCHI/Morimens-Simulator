(function(global){
 const units={crit:0.2,critDmg:0.3,keyflare:0.3,amp:0.2,sigil:0.15,resist:0.7,aliemus:0.1,mastery:0.5};
 const round=n=>Math.round(n*1000000)/1000000;
 const mainValues={},subValues={};
 for(const [id,unit]of Object.entries(units)){
  subValues[id]=Array.from({length:8},(_,i)=>round(unit*(i+1)));
  mainValues[id]=Array.from({length:13},(_,i)=>round(unit*(8+i)));
 }
 const value=(table,id,level,offset)=>Number.isInteger(level)&&table[id]?.[level-offset]!==undefined?table[id][level-offset]:null;
 global.MorimensCovenantRules={mainValues,subValues,mainLevelMin:0,mainLevelMax:12,subRankMin:1,subRankMax:8,subCount:3,
  mainValue:(id,level)=>value(mainValues,id,level,0),subValue:(id,rank)=>value(subValues,id,rank,1),
  inferRank:(id,n)=>{if(n===null||n===undefined)return null;const i=subValues[id]?.findIndex(v=>Math.abs(v-n)<1e-6)??-1;return i<0?null:i+1},
  blankSub:()=>({statId:'',rank:null,target:{statId:'',rank:null}}),
  blankPart:slot=>({slot,upgradeLevel:12,mainStat:{statId:''},subStats:Array.from({length:3},()=>({statId:'',rank:null,target:{statId:'',rank:null}}))}),
 };
})(typeof window!=='undefined'?window:globalThis);
