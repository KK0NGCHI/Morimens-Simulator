(function(global){
 'use strict';
 const translations=global.MORIMENS_KOREAN_TRANSLATIONS||{entries:{},terms:{}};
 const rows=translations.entries||{},terms=translations.terms||{},paths=new WeakMap(),searchCache=new WeakMap();
 const escapePointer=s=>String(s).replace(/~/g,'~0').replace(/\//g,'~1');
 function index(value,path){if(!value||typeof value!=='object')return;paths.set(value,path);for(const [key,child]of Object.entries(value))index(child,path+'/'+escapePointer(key));}
 index(global.MORIMENS_SOURCE_RECORDS,'');
 const isEnglish=()=>{try{return typeof uiLang!=='undefined'&&uiLang==='EN';}catch(_){return false;}};
 const lookup=(row,field)=>rows[(paths.get(row)||'')+'/'+escapePointer(field)];
 function text(row,field){if(!row)return '';const original=row[field]??'';if(isEnglish())return original;const entry=lookup(row,field);return entry?.korean||original;}
 const term=value=>isEnglish()?String(value??''):(terms[value]||String(value??''));
 function control(row,token,following=''){
  if(isEnglish())return token.replace(/^derived:/,'');
  const translated=translations.controls?.[token];
  if(token.startsWith('ordinal:')){const number=typeof translated==='string'?translated:token.slice(8).replace(/(\d+)(?:st|nd|rd|th)\b/g,'$1');return number+(/^\s*번째/.test(following)?'':'번째');}
  if(typeof translated==='string')return translated;
  if(/^(derived|overlay):/.test(token)){const body=token.slice(token.indexOf(':')+1).split('|').pop();return terms[body]||body;}
  return terms[token]||token;
 }
 function insideArgument(text,offset){const start=text.lastIndexOf('[',offset),end=text.indexOf(']',offset);return start>text.lastIndexOf(']',offset)&&end>offset&&/^\[[^\[\]\n]*?(?:StateArg\d+|DescArg\d+|Arg\d+|Talent_[A-Za-z0-9_]+)\]$/.test(text.slice(start,end+1));}
 function searchText(value,seen=new Set()){
  if(!value||typeof value!=='object'||seen.has(value))return '';
  if(searchCache.has(value))return searchCache.get(value);
  seen.add(value);let out=[];
  for(const [key,child]of Object.entries(value)){if(typeof child==='string'){const translated=lookup(value,key);if(translated?.korean)out.push(translated.korean.replace(/\{([^{}]+)\}/g,(full,token)=>translations.controls?.[token]||terms[token]||token));if(terms[child])out.push(terms[child]);}else if(child&&typeof child==='object')out.push(searchText(child,seen));}
  const result=out.join(' ');searchCache.set(value,result);return result;
 }
 const terminology=global.MORIMENS_TERMINOLOGY=global.MORIMENS_TERMINOLOGY||{};
 for(const item of global.MORIMENS_CORE||[]){if(/[가-힣]/.test(item.name))terminology[item.id]=item.name;}
 for(const item of [...(global.MORIMENS_MASTER_ADDITIONS||[]),...(global.MORIMENS_CATALOG?.sets||[])]){
  const source=global.MORIMENS_SOURCE_RECORDS?.[item.sourceId];const name=source?lookup(source,'name')?.korean:'';
  if(name&&/[가-힣]/.test(name))terminology[item.id]=name;
 }
 global.MorimensKR={text,term,control,insideArgument,searchText};
})(typeof window!=='undefined'?window:globalThis);
