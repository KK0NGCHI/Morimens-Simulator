import React from 'react';
import type {PreviewModel} from './model.ts';
import type {Snapshot} from '../../lib/planner/storage/repository.ts';
import {encodeBackup} from '../../lib/planner/storage/backup.ts';

function download(raw:string,name:string){
 const u=URL.createObjectURL(new Blob([raw],{type:'application/json'}));
 const a=document.createElement('a');a.href=u;a.download=name;a.click();
 setTimeout(()=>URL.revokeObjectURL(urlOr(u)),1000);
}
const urlOr=(u:string)=>u;

const ERROR_MESSAGES:Record<string,string>={
 conflict:'다른 탭에서 개인 기록이 변경되었습니다. 새로고침 후 다시 시도해 주세요.',
 quota_exceeded:'브라우저 저장 공간이 부족합니다. 불필요한 복구 사본을 정리하거나 백업 후 다시 시도해 주세요.',
 limited_mode_required:'이 브라우저는 다중 탭 저장 잠금을 지원하지 않습니다. 단일 탭 사용 확인을 먼저 눌러 주세요.',
 backup_object:'올바른 JSON 백업 파일이 아닙니다.',
 backup_format:'지원하지 않는 백업 파일 형식입니다.',
 backup_digest:'백업 파일의 무결성 검증(SHA-256)에 실패했습니다. 파일이 손상되었거나 수정되었을 수 있습니다.',
 partial_recovery_not_full_backup:'부분 복구 파일은 전체 백업으로 바로 복원할 수 없습니다.',
 public_names_backup_is_separate:'공개 이름 백업 파일은 개인 기록 복원에 사용할 수 없습니다.',
 import_too_large:'백업 파일 크기가 허용 한도를 초과했습니다.',
 archive_missing:'참조된 보관 자료가 누락되어 완전한 백업을 생성할 수 없습니다.',
 archive_corrupt:'보관 자료가 손상되어 백업을 완료할 수 없습니다.',
 archive_unavailable:'복구 사본 저장소(IndexedDB)에 접근할 수 없습니다.',
 unsupported_version:'현재 앱보다 상위 버전의 저장 데이터입니다. 최신 버전으로 새로고침해 주세요.',
 stale_base:'복원 준비 이후 기록이 변경되었습니다. 백업 파일을 다시 선택해 주세요.',
 outcome_unknown:'저장 결과를 확인하지 못했습니다. 페이지를 새로고침해 현재 상태를 확인해 주세요.',
 migration_not_ready:'이전할 구버전 기록이 없습니다.',
 confirmation_required:'사용자 확인이 필요한 작업입니다.',
};

function friendlyError(err:unknown):string {
 const raw=err instanceof Error?err.message:String(err);
 if(ERROR_MESSAGES[raw])return ERROR_MESSAGES[raw];
 const matched=Object.keys(ERROR_MESSAGES).find(code=>raw.includes(code));
 return matched?ERROR_MESSAGES[matched]:raw;
}

function formatBytes(bytes:number):string {
 if(bytes<1024)return `${bytes} B`;
 if(bytes<1024*1024)return `${(bytes/1024).toFixed(1)} KB`;
 return `${(bytes/(1024*1024)).toFixed(2)} MB`;
}

type Props={model:PreviewModel;snapshot:Snapshot;flush?:()=>Promise<unknown>};
export class StoragePanel extends React.Component<Props,{message:string;isError:boolean;busy:boolean;ack:boolean;recoveries:Awaited<ReturnType<PreviewModel['repository']['recoverySummary']>>|null}>{
 state={message:'',isError:false,busy:false,ack:false,recoveries:null as Awaited<ReturnType<PreviewModel['repository']['recoverySummary']>>|null};
 render(){
  const {model,snapshot,flush}=this.props,{message,isError,busy,ack,recoveries}=this.state;
  const repo=model.repository;
  const setMessage=(message:string,isError=false)=>this.setState({message,isError});
  const setAck=(ack:boolean)=>this.setState({ack});
  const setRecoveries=(recoveries:Awaited<ReturnType<PreviewModel['repository']['recoverySummary']>>|null)=>this.setState({recoveries});
  const run=async(fn:()=>Promise<void>)=>{
   this.setState({busy:true,message:'',isError:false});
   try{await fn();}catch(e){setMessage(friendlyError(e),true);}finally{this.setState({busy:false});}
  };
  const data=snapshot.confirmed;
  const ownedCount=(kind:'character'|'wheel'|'key')=>data?Object.entries(data.inventory).filter(([id,v])=>v?.owned&&model.catalog.items[id]?.kind===kind).length:0;
  return <section className="mp-panel mp-storage-panel">
   <div className="mp-row mp-between mp-wrap">
    <h3>개인 기록 관리</h3>
    {data&&<div className="mp-storage-summary">
     <span className="mp-tag">각성체 {ownedCount('character')}</span>
     <span className="mp-tag">명륜 {ownedCount('wheel')}</span>
     <span className="mp-tag">은열쇠 {ownedCount('key')}</span>
     <span className="mp-tag">덱 {data.decks.length}</span>
     <span className="mp-tag">비밀계약 {data.covenants.presets.length}</span>
    </div>}
   </div>
   {model.limited&&!ack&&<p role="alert" className="mp-warning">이 브라우저는 다중 탭 저장 잠금을 지원하지 않아 한 탭에서만 편집할 수 있습니다. <button onClick={()=>{repo.acknowledgeLimitedMode();setAck(true);}}>단일 탭 사용 확인</button></p>}
   {snapshot.migration&&<div className="mp-migration-box">
    <p>구버전 기록({snapshot.migration.from} → v4)이 확인되었습니다. 덱 {snapshot.migration.state.decks.length}개 · 비밀계약 {snapshot.migration.state.covenants.presets.length}개</p>
    {snapshot.migration.warnings.map((w,i)=><small key={i}>{w}<br/></small>)}
    <button className="mp-primary" disabled={busy} onClick={()=>void run(async()=>{if(!confirm('기존 원문을 복구 사본으로 보관한 뒤 v4 형식으로 이전할까요?'))return;const r=await repo.commitMigration(true);if(!r.ok)throw Error(r.code);setMessage('기록 이전을 완료했습니다.');})}>기록 이전하기</button>
   </div>}
   {snapshot.error&&<p role="alert" className="mp-warning mp-error">저장 상태 오류: {friendlyError(snapshot.error)}</p>}
   <div className="mp-row mp-wrap mp-storage-actions">
    <button className="mp-primary" disabled={busy||!snapshot.confirmed} onClick={()=>void run(async()=>{await flush?.();const latest=repo.getSnapshot();if(latest.draft||Object.keys(latest.editorDrafts).length)throw Error('저장되지 않은 편집 내용이 있습니다. 잠시 후 다시 시도해 주세요.');download(await encodeBackup(await repo.portableSnapshot(),new Date().toISOString()),'morimens-backup.json');setMessage('전체 백업 파일을 내려받았습니다.');})}>전체 백업 내보내기</button>
    <label className="mp-file-btn">백업 파일 복원<input type="file" accept=".json,application/json" disabled={busy} onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(!file)return;void run(async()=>{if(await flush?.()===false)throw Error('저장되지 않은 편집 내용이 있습니다. 먼저 저장을 완료해 주세요.');const latest=repo.getSnapshot();if(latest.draft||Object.keys(latest.editorDrafts).length)throw Error('저장되지 않은 편집 내용이 있습니다. 먼저 저장을 완료해 주세요.');const plan=await repo.prepareRestore(await file.text());const p=plan.plan;const warnText=p.warnings.length?`\n\n주의 사항:\n${p.warnings.join('\n')}`:'';if(!confirm(`덱 ${p.state.decks.length}개, 비밀계약 ${p.state.covenants.presets.length}개로 복원할까요?\n현재 기록은 복구 사본으로 자동 보존됩니다.${warnText}`))return;const r=await repo.commitRestore(plan,true);if(!r.ok)throw Error(r.code);setMessage('백업 복원을 완료했습니다.');});}}/></label>
    <button disabled={busy} onClick={()=>{const raw=repo.exportCurrentRaw();if(raw){download(raw,'morimens-original.json');setMessage('현재 저장 원문을 내려받았습니다.');}else setMessage('저장된 원문 데이터가 없습니다.',true);}}>원문 JSON 내보내기</button>
    <button disabled={busy} onClick={()=>void run(async()=>setRecoveries(await repo.recoverySummary()))}>복구 사본 보기</button>
    {snapshot.archiveHealth.status==='degraded'&&<button disabled={busy} onClick={()=>void run(async()=>{download(await repo.exportActiveRecovery(),'morimens-partial-recovery.json');setMessage('부분 복구 파일을 내려받았습니다.');})}>부분 복구 내보내기</button>}
   </div>
   {recoveries&&<div className="mp-recovery-list">
    <p><strong>복구 사본 {recoveries.count}개</strong> · {formatBytes(recoveries.bytes)}</p>
    {recoveries.entries.length===0&&<small>저장된 복구 사본이 없습니다.</small>}
    {recoveries.entries.map(r=><div key={r.id} className="mp-row mp-between mp-wrap mp-recovery-row"><small>{new Date(r.createdAt).toLocaleString('ko-KR')} · {r.reason}</small><div className="mp-row"><button onClick={()=>void run(async()=>{download(await repo.exportRecovery(r.id),'morimens-recovery-'+r.id+'.json');setMessage('복구 사본을 내려받았습니다.');})}>내보내기</button><button className="mp-danger" onClick={()=>void run(async()=>{if(confirm('이 복구 사본을 영구 삭제할까요?')){await repo.deleteRecovery(r.id,true);setRecoveries(await repo.recoverySummary());setMessage('복구 사본을 삭제했습니다.');}})}>삭제</button></div></div>)}
   </div>}
   {message&&<p role="status" className={isError?'mp-warning mp-error':'mp-feedback'}>{message}</p>}
  </section>;
 }
}
