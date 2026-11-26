export interface WriteLock {mode:'web-locks'|'limited';run<T>(task:()=>Promise<T>):Promise<T>;otherWriterActive?():boolean;close?():void}

export function createBrowserWriteLock(namespace='morimens:planner'):WriteLock {
  if(typeof navigator!=='undefined'&&navigator.locks)return {mode:'web-locks',async run<T>(task:()=>Promise<T>):Promise<T>{return await navigator.locks.request(namespace+'-write',{mode:'exclusive'},task);}};
  // Advisory presence detection only. This is not a cross-tab atomic lock.
  const id=crypto.randomUUID(),peers=new Map<string,number>();let queue:Promise<unknown>=Promise.resolve();
  const channel=typeof BroadcastChannel!=='undefined'?new BroadcastChannel(namespace+'-presence'):null;
  if(channel)channel.onmessage=event=>{
    const message=event.data;if(!message||typeof message.id!=='string'||message.id===id)return;
    if(message.type==='bye')peers.delete(message.id);
    else if(message.type==='hello'||message.type==='alive'){peers.set(message.id,Date.now());if(message.type==='hello')channel.postMessage({type:'alive',id});}
  };
  channel?.postMessage({type:'hello',id});
  const timer=channel?setInterval(()=>channel.postMessage({type:'alive',id}),3000):null;
  return {mode:'limited',run<T>(task:()=>Promise<T>):Promise<T>{const next=queue.then(task,task);queue=next.catch(()=>{});return next;},otherWriterActive:()=>[...peers.values()].some(t=>Date.now()-t<10000),close:()=>{if(timer)clearInterval(timer);channel?.postMessage({type:'bye',id});channel?.close();}};
}
