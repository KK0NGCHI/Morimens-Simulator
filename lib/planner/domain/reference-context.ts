import type {Arg,EffectNode} from './types.ts';

export function createReferenceContext(root:unknown) {
  const contexts=new WeakMap<object,{args:Record<string,Arg>;maxLevel:number|undefined}>();
  const patches=new WeakSet<object>(),seen=new WeakSet<object>();
  const own=(row:EffectNode)=>row.descriptionArgs||{};
  function index(value:unknown,inherited:Record<string,Arg>={},level?:number,patch=false):void {
    if(!value||typeof value!=='object'||seen.has(value))return;
    seen.add(value);const row=value as EffectNode;
    const independent=Object.hasOwn(row,'descriptionTemplate')&&!patch;
    const args={...(independent?{}:inherited),...own(row)};
    const maxLevel=Object.hasOwn(row,'maxLevel')?row.maxLevel:independent?undefined:level;
    contexts.set(value,{args,maxLevel});if(patch)patches.add(value);
    for(const [key,child]of Object.entries(value))if(key!=='descriptionArgs')index(child,args,maxLevel,key==='patch');
  }
  index(root);
  function args(row:EffectNode,parent?:EffectNode):Record<string,Arg> {
    return parent?{...args(parent),...own(row)}:patches.has(row)?contexts.get(row)!.args:own(row);
  }
  function maxLevel(row:EffectNode,parent?:EffectNode):number|undefined {
    return Object.hasOwn(row,'maxLevel')?row.maxLevel:parent?maxLevel(parent):patches.has(row)?contexts.get(row)?.maxLevel:undefined;
  }
  return {args,maxLevel};
}
