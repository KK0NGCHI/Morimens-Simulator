export type Page = 'deck' | 'inventory' | 'covenant' | 'codex' | 'sim';
export type CollectionKind = 'character' | 'wheel' | 'key';
export type PreviewRoute = {page:'deck';deckId:number} | {page:'inventory';kind:CollectionKind;actorId?:string} | {page:'codex';actorId?:string;kind?:'wheel'|'key'|'covenant';itemId?:string} | {page:'covenant';presetId?:string} | {page:'sim';mode:'owned'|'virtual';actorId?:string};
const safeId=(s:string|undefined)=>s&&/^[A-Za-z0-9_.:-]{1,160}$/.test(s)?s:undefined;
export function parsePreviewRoute(hash:string):PreviewRoute {
 let parts:string[];try{parts=hash.replace(/^#\/?/,'').split('/').map(decodeURIComponent);}catch{return {page:'deck',deckId:1};}
 const [page,kind,id]=parts;
 switch(page){
 case 'deck':{const n=Number(kind);return {page,deckId:Number.isSafeInteger(n)&&n>0?n:1};}
 case 'inventory':{const k=kind==='wheel'||kind==='key'?kind:'character';return {page,kind:k,...(k==='character'&&safeId(id)?{actorId:id}:{})};}
 case 'codex':{if(kind==='wheel'||kind==='key'||kind==='covenant')return {page,kind,...(safeId(id)?{itemId:id}:{})};const actorId=safeId(kind==='character'?id:kind);return {page,...(actorId?{actorId}:{})};}
 case 'sim':return {page,mode:kind==='virtual'?'virtual':'owned',...(safeId(id)?{actorId:id}:{})};
 case 'covenants':
 case 'covenant':{const presetId=safeId(kind);return {page:'covenant',...(presetId?{presetId}:{})};}
 default:return {page:'deck',deckId:1};
 }
}
export function previewHash(route:PreviewRoute):string {
 switch(route.page){
 case 'deck':return '#deck/'+route.deckId;
 case 'inventory':return '#inventory/'+route.kind+(route.actorId&&route.kind==='character'?'/'+encodeURIComponent(route.actorId):'');
 case 'codex':return '#codex'+(route.kind?'/'+route.kind+(route.itemId?'/'+encodeURIComponent(route.itemId):''):route.actorId?'/character/'+encodeURIComponent(route.actorId):'');
 case 'sim':return '#sim/'+route.mode+(route.actorId?'/'+encodeURIComponent(route.actorId):'');
 case 'covenant':return '#covenant'+(route.presetId?'/'+encodeURIComponent(route.presetId):'');
 }
}
