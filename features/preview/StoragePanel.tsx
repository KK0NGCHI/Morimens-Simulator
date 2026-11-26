import React from 'react';
import type {PreviewModel} from './model.ts';
import type {Snapshot} from '../../lib/planner/storage/repository.ts';
import {encodeBackup} from '../../lib/planner/storage/backup.ts';
function download(raw:string,name:string){const u=URL.createObjectURL(new Blob([raw],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
type Props={model:PreviewModel;snapshot:Snapshot;flush?:()=>Promise<unknown>};
export class StoragePanel extends React.Component<Props,{message:string;busy:boolean;ack:boolean;recoveries:Awaited<ReturnType<PreviewModel['repository']['recoverySummary']>>|null}>{
 state={message:'',busy:false,ack:false,recoveries:null as Awaited<ReturnType<PreviewModel['repository']['recoverySummary']>>|null};
 render(){const {model,snapshot,flush}=this.props,{message,busy,ack,recoveries}=this.state;
 const repo=model.repository,setMessage=(message:string)=>this.setState({message}),setAck=(ack:boolean)=>this.setState({ack}),setRecoveries=(recoveries:Awaited<ReturnType<PreviewModel['repository']['recoverySummary']>>|null)=>this.setState({recoveries});
 const run=async(fn:()=>Promise<void>)=>{this.setState({busy:true,message:''});try{await fn();}catch(e){setMessage(String(e instanceof Error?e.message:e));}finally{this.setState({busy:false});}};
 return <section className="mp-panel mp-storage-panel"><h3>개인 기록</h3>{model.limited&&!ack&&<p role="alert">이 브라우저는 배타적 저장 잠금을 지원하지 않습니다. 한 탭에서만 편집할 수 있습니다. <button onClick={()=>{repo.acknowledgeLimitedMode();setAck(true);}}>단일 탭 사용 확인</button></p>}
 {snapshot.migration&&<><p>이전 기록 {snapshot.migration.from} → v4 · 덱 {snapshot.migration.state.decks.length}개 · 비밀계약 {snapshot.migration.state.covenants.presets.length}개</p>{snapshot.migration.warnings.map((w,i)=><small key={i}>{w}<br/></small>)}<button disabled={busy} onClick={()=>void run(async()=>{if(!confirm('원문 복구 사본을 만든 뒤 이전하시겠습니까?'))return;const r=await repo.commitMigration(true);if(!r.ok)throw Error(r.code);setMessage('이전 완료');})}>기록 이전</button></>}
 {snapshot.error&&<p role="alert">저장 상태: {snapshot.error}</p>}
 <div className="mp-row mp-wrap"><button disabled={busy||!snapshot.confirmed} onClick={()=>void run(async()=>{await flush?.();const latest=repo.getSnapshot();if(latest.draft||Object.keys(latest.editorDrafts).length)throw Error('미저장 변경을 먼저 해결하십시오.');download(await encodeBackup(await repo.portableSnapshot(),new Date().toISOString()),'morimens-backup.json');})}>전체 백업</button>
 <button disabled={busy} onClick={()=>{const raw=repo.exportCurrentRaw();if(raw)download(raw,'morimens-original.json');else setMessage('원문이 없습니다.');}}>원문 내보내기</button>
 <label className="mp-file-input">백업 복원 <input type="file" accept=".json,application/json" disabled={busy} onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(!file)return;void run(async()=>{if(await flush?.()===false)throw Error('미저장 변경을 먼저 해결하십시오.');const latest=repo.getSnapshot();if(latest.draft||Object.keys(latest.editorDrafts).length)throw Error('미저장 변경을 먼저 해결하십시오.');const plan=await repo.prepareRestore(await file.text());const p=plan.plan;if(!confirm(`덱 ${p.state.decks.length}개, 비밀계약 ${p.state.covenants.presets.length}개로 복원합니다. 기존 기록은 복구 사본으로 보존합니다.\n${p.warnings.join('\n')}`))return;const r=await repo.commitRestore(plan,true);if(!r.ok)throw Error(r.code);setMessage('복원 완료');});}}/></label>
 <button disabled={busy} onClick={()=>void run(async()=>setRecoveries(await repo.recoverySummary()))}>복구 사본</button>
 {snapshot.archiveHealth.status==='degraded'&&<button disabled={busy} onClick={()=>void run(async()=>download(await repo.exportActiveRecovery(),'morimens-partial-recovery.json'))}>부분 복구 내보내기</button>}</div>
 {recoveries&&<div><p>복구 사본 {recoveries.count}개 · {recoveries.bytes} bytes</p>{recoveries.entries.map(r=><div key={r.id} className="mp-row mp-wrap"><small>{r.createdAt} · {r.reason}</small><button onClick={()=>void run(async()=>download(await repo.exportRecovery(r.id),'morimens-recovery-'+r.id+'.json'))}>내보내기</button><button onClick={()=>void run(async()=>{if(confirm('이 복구 사본을 삭제하시겠습니까?')){await repo.deleteRecovery(r.id,true);setRecoveries(await repo.recoverySummary());}})}>삭제</button></div>)}</div>}
 {message&&<p role="status">{message}</p>}</section>;
}
}
