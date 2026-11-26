import type {ArchiveRef,Catalog,Json,PlannerV4} from '../domain/types.ts';
import {applyCommand,destructive} from './commands.ts';
import type {Command} from './commands.ts';
import {assertJson,deepFreeze,fresh,OLD_KEY,STORE_KEY,validateCanonical} from './schema-v4.ts';
import {inspectAndMigrate} from './migrations.ts';
import type {MigrationPlan} from './migrations.ts';
import type {RecoveryEntry,RecoveryMeta,RecoveryStore} from './recovery.ts';
import {digest,verifyEntry,writeVerified} from './recovery.ts';
import {inspectSize,utf8Bytes} from './limits.ts';
import {PlannerError,ensure} from './errors.ts';
import type {WriteLock} from './locks.ts';
import {decodeBackup} from './backup.ts';
import {diagnoseRecords} from '../domain/diagnostics.ts';
import type {DataIssue} from '../domain/diagnostics.ts';

export interface KeyValue {getItem(key:string):string|null;setItem(key:string,value:string):void}
export interface RepositoryOptions {kv:KeyValue;recovery:RecoveryStore;lock:WriteLock;catalog:Catalog;now:()=>string;uuid:()=>string}
export interface CommitStamp {revision:number;commitId:string}
export interface EditorDraft {editorId:string;version:number;base:CommitStamp;value:Json}
export type DraftSubmission=Pick<EditorDraft,'editorId'|'version'>;
export interface ArchiveHealth {status:'unchecked'|'checking'|'healthy'|'degraded';issues:{id:string;code:string}[]}
export interface Snapshot {confirmed:PlannerV4|null;draft:Command|null;editorDraft:EditorDraft|null;editorDrafts:Record<string,EditorDraft>;archiveHealth:ArchiveHealth;status:'uninitialized'|'ready'|'migration'|'corrupt'|'dirty'|'saving'|'error'|'conflict'|'outcome-unknown';error:string|null;warnings:string[];migration:MigrationPlan|null;issues:DataIssue[]}
export type CommitResult={ok:true;state:PlannerV4}|{ok:false;code:string};
export class PlannerRepository {
  private options:RepositoryOptions;
  private current:Snapshot={confirmed:null,draft:null,editorDraft:null,editorDrafts:{},archiveHealth:{status:'unchecked',issues:[]},status:'uninitialized',error:null,warnings:[],migration:null,issues:[]};
  private expectedRaw:string|null=null;
  private sourceKey=STORE_KEY;
  private sourceRaw:string|null=null;
  private listeners=new Set<()=>void>();
  private limitedAcknowledged=false;
  private editorVersion=0;
  private archiveCheck=0;
  constructor(options:RepositoryOptions){this.options=options;}
  getSnapshot=():Snapshot=>this.current;
  subscribe=(listener:()=>void):(()=>void)=>{this.listeners.add(listener);return()=>this.listeners.delete(listener);};
  private publish(patch:Partial<Snapshot>):void {const next={...this.current,...patch};if(Object.hasOwn(patch,'confirmed'))next.issues=next.confirmed?diagnoseRecords(next.confirmed,this.options.catalog):[];this.current=deepFreeze(next);for(const listener of this.listeners){try{listener();}catch(error){console.error('planner subscriber failed',error);}}}
  private warnLimited():string[] {return this.options.lock.mode==='limited'?['limited_single_tab_mode_no_atomic_guarantee']:[];}
  acknowledgeLimitedMode():void {this.limitedAcknowledged=true;}
  stageEditorDraft(value:Json,base:CommitStamp,editorId='default'):DraftSubmission {
    assertJson(value);ensure(editorId.length>0&&!['__proto__','constructor','prototype'].includes(editorId),'invalid_editor_id');
    const state=this.current.confirmed;ensure(state,'no_confirmed_record');
    const matches=state.revision===base.revision&&state.commitId===base.commitId;
    const draft={editorId,version:++this.editorVersion,base:structuredClone(base),value:structuredClone(value)};
    this.publish({editorDraft:draft,editorDrafts:{...this.current.editorDrafts,[editorId]:draft},status:['conflict','outcome-unknown','corrupt','migration'].includes(this.current.status)?this.current.status:matches?(this.current.status==='saving'?'saving':'dirty'):'conflict',error:matches?this.current.error:'storage_conflict'});
    return {editorId,version:draft.version};
  }
  reviewEditorDraft(editorId:string,expected:CommitStamp):DraftSubmission {
    const state=this.current.confirmed,draft=this.current.editorDrafts[editorId];
    ensure(state&&draft,'editor_draft_not_found');
    ensure(!['saving','outcome-unknown','corrupt','migration','uninitialized'].includes(this.current.status)&&!this.current.draft,'pending_command_requires_review');
    ensure(state.revision===expected.revision&&state.commitId===expected.commitId,'storage_conflict');
    this.checkBase(); // A different tab's data must be loaded/compared, not silently rebased.
    const reviewed={...draft,base:structuredClone(expected),version:++this.editorVersion};
    this.publish({editorDraft:reviewed,editorDrafts:{...this.current.editorDrafts,[editorId]:reviewed},status:'dirty',error:null});
    return {editorId,version:reviewed.version};
  }
  discardEditorDraft(editorId:string):void {
    ensure(this.current.status!=='saving','repository_busy');
    const drafts={...this.current.editorDrafts};delete drafts[editorId];
    this.publish({editorDrafts:drafts,editorDraft:Object.values(drafts).at(-1)??null,...(this.current.status==='dirty'&&!Object.keys(drafts).length&&!this.current.draft?{status:'ready' as const}: {})});
  }
  async refreshArchiveHealth():Promise<ArchiveHealth> {
    const state=this.current.confirmed,check=++this.archiveCheck;
    if(!state){const health:ArchiveHealth={status:'unchecked',issues:[]};this.publish({archiveHealth:health});return health;}
    if(!state.archiveRefs.length){const health:ArchiveHealth={status:'healthy',issues:[]};this.publish({archiveHealth:health});return health;}
    this.publish({archiveHealth:{status:'checking',issues:this.current.archiveHealth.issues}});
    const issues:ArchiveHealth['issues']=[];
    for(const ref of state.archiveRefs){try{const entry=await this.options.recovery.get(ref.id);ensure(entry&&entry.sha256===ref.sha256&&entry.bytes===ref.bytes,'referenced_archive_missing');await verifyEntry(entry);}catch(error){issues.push({id:ref.id,code:this.code(error)});}}
    const health:ArchiveHealth={status:issues.length?'degraded':'healthy',issues};
    if(check===this.archiveCheck&&state===this.current.confirmed)this.publish({archiveHealth:health});
    return health;
  }
  load(options:{discardDrafts?:boolean}={}):Snapshot {
    if((this.current.editorDraft||this.current.draft)&&!options.discardDrafts){this.publish({status:'conflict',error:'reload_requires_draft_decision'});return this.current;}
    this.archiveCheck++;this.publish({editorDraft:null,editorDrafts:{},archiveHealth:{status:'unchecked',issues:[]}});
    try {
      const raw=this.options.kv.getItem(STORE_KEY);this.expectedRaw=raw;this.sourceKey=STORE_KEY;this.sourceRaw=raw;
      if(raw===null){const old=this.options.kv.getItem(OLD_KEY);if(old!==null){this.sourceKey=OLD_KEY;this.sourceRaw=old;}}
      if(this.sourceRaw===null){this.publish({confirmed:fresh(this.options.catalog.version,this.options.now()),status:'ready',error:null,draft:null,migration:null,warnings:this.warnLimited()});void this.refreshArchiveHealth();return this.current;}
      const plan=inspectAndMigrate(this.sourceRaw,this.options.catalog,this.options.now());
      if(plan.requiresMigration)this.publish({confirmed:null,status:'migration',error:null,draft:null,migration:plan,warnings:[...plan.warnings,...this.warnLimited()]});
      else this.publish({confirmed:plan.state,status:'ready',error:null,draft:null,migration:null,warnings:[...plan.warnings,...this.warnLimited(),...(inspectSize(this.sourceRaw).warning?[inspectSize(this.sourceRaw).warning!]:[])]});
    }catch(error){this.publish({confirmed:null,status:'corrupt',error:this.code(error),draft:null,migration:null,warnings:this.warnLimited()});}
    void this.refreshArchiveHealth();return this.current;
  }
  private code(error:unknown):string {return error instanceof PlannerError?error.code:error instanceof Error?error.message:'storage_failure';}
  private checkBase():void {ensure(this.options.kv.getItem(STORE_KEY)===this.expectedRaw,'storage_conflict');if(this.sourceKey===OLD_KEY)ensure(this.options.kv.getItem(OLD_KEY)===this.sourceRaw,'storage_conflict');}
  private checkCapability(unsafe:boolean,reason=''):void {
    if(this.options.lock.mode==='limited'){ensure(!(unsafe&&['migration','restore','reset','delete-recovery'].includes(reason)),'web_locks_required_for_destructive_operation');ensure(this.limitedAcknowledged,'single_tab_acknowledgement_required');ensure(!this.options.lock.otherWriterActive?.(),'another_tab_detected');}
  }
  private async checkpoint(raw:string,reason:string,sourceKey=STORE_KEY):Promise<RecoveryEntry> {
    const entry:RecoveryEntry={id:this.options.uuid(),kind:'checkpoint',reason,createdAt:this.options.now(),bytes:utf8Bytes(raw),sha256:await digest(raw),raw,sourceKey,sourceRevision:this.current.confirmed?.revision??null};
    await writeVerified(this.options.recovery,entry);return entry;
  }
  private async stageArchive(raw:string,kind:ArchiveRef['kind']):Promise<ArchiveRef> {
    const sha256=await digest(raw),id='archive-'+kind+'-'+sha256,bytes=utf8Bytes(raw),existing=await this.options.recovery.get(id);
    if(existing){ensure(existing.sha256===sha256,'archive_collision');await verifyEntry(existing);}
    else await writeVerified(this.options.recovery,{id,kind,reason:'long_term_archive',createdAt:this.options.now(),bytes,sha256,raw,sourceKey:STORE_KEY,sourceRevision:this.current.confirmed?.revision??null});
    return {id,sha256,bytes,kind};
  }
  private async separateArchives(state:PlannerV4,required:boolean):Promise<PlannerV4> {
    // Work on a clone: failed archive writes must never erase inline source data.
    const x=structuredClone(state);
    try {
      if(x.legacyV2!==undefined){const ref=await this.stageArchive(JSON.stringify(x.legacyV2),'legacyV2');x.archiveRefs=x.archiveRefs.filter(r=>r.kind!=='legacyV2');x.archiveRefs.push(ref);delete x.legacyV2;}
      if(x.orphans.length){const ref=await this.stageArchive(JSON.stringify(x.orphans),'orphans');if(!x.archiveRefs.some(r=>r.id===ref.id))x.archiveRefs.push(ref);x.orphans=[];}
      for(const [key,raw]of Object.entries(x.extensions))if(key.startsWith('source-archive:')&&typeof raw==='string') {const ref=await this.stageArchive(raw,'source');if(!x.archiveRefs.some(r=>r.id===ref.id))x.archiveRefs.push(ref);delete x.extensions[key];}
      return x;
    }catch(error){if(required)throw error;return structuredClone(state);}
  }
  private async verifyReferences(state:PlannerV4):Promise<void> {
    for(const ref of state.archiveRefs){const entry=await this.options.recovery.get(ref.id);ensure(entry&&entry.sha256===ref.sha256&&entry.bytes===ref.bytes,'referenced_archive_missing');await verifyEntry(entry);}
  }
  private async write(next:PlannerV4,unsafe:boolean,reason:string,checkpointRaw?:string|null,importRaw?:string,submission?:DraftSubmission,editorsAtStart:Snapshot['editorDrafts']=this.current.editorDrafts):Promise<CommitResult> {
    let wrote=false;
    try {
      this.checkCapability(unsafe,reason);this.checkBase();validateCanonical(next,this.options.catalog);
      let checkpoint:RecoveryEntry|undefined;
      if(unsafe&&checkpointRaw!==null&&checkpointRaw!==undefined)checkpoint=await this.checkpoint(checkpointRaw,reason,this.sourceKey);
      const state=await this.separateArchives(next,unsafe);
      state.catalogVersion=this.options.catalog.version;
      if(importRaw!==undefined){const ref=await this.stageArchive(importRaw,'source');if(!state.archiveRefs.some(r=>r.id===ref.id))state.archiveRefs.push(ref);state.migration.sourceDigest=ref.sha256;state.migration.recoveryId=ref.id;}
      state.revision=(this.current.confirmed?.revision||0)+1;state.parentCommitId=this.current.confirmed?.commitId==='uncommitted'?null:this.current.confirmed?.commitId??null;state.commitId=this.options.uuid();state.updatedAt=this.options.now();
      if(reason==='migration'){state.migration.sourceDigest=await digest(this.sourceRaw!);state.migration.recoveryId=checkpoint?.id??null;if(checkpoint)state.archiveRefs.push({id:checkpoint.id,sha256:checkpoint.sha256,bytes:checkpoint.bytes,kind:'source'});}
      validateCanonical(state,this.options.catalog);if(unsafe)await this.verifyReferences(state);
      const raw=JSON.stringify(state),size=inspectSize(raw);this.checkBase();
      this.options.kv.setItem(STORE_KEY,raw);wrote=true;
      ensure(this.options.kv.getItem(STORE_KEY)===raw,'write_readback_mismatch');
      this.expectedRaw=raw;this.sourceKey=STORE_KEY;this.sourceRaw=raw;
      const drafts={...this.current.editorDrafts};
      if(submission&&drafts[submission.editorId]?.version===submission.version)delete drafts[submission.editorId];
      const newer=Object.values(drafts).some(d=>editorsAtStart[d.editorId]?.version!==d.version);
      const remaining=Object.values(drafts).at(-1)??null;
      // An unrelated save does not consume an editor draft, nor silently rebase its old stamp.
      this.publish({confirmed:state,draft:null,editorDraft:remaining,editorDrafts:drafts,status:newer?'conflict':remaining?'dirty':'ready',error:newer?'newer_draft_requires_review':null,migration:null,warnings:[...this.warnLimited(),...(size.warning?[size.warning]:[])]});
      void this.refreshArchiveHealth();
      return {ok:true,state:this.current.confirmed!};
    }catch(error){const code=this.code(error);this.publish({status:wrote?'outcome-unknown':code==='storage_conflict'?'conflict':'error',error:code});return {ok:false,code};}
  }
  async dispatch(command:Command,expected?:CommitStamp,submission?:DraftSubmission):Promise<CommitResult> {
    if(!this.current.confirmed||['migration','corrupt','conflict','outcome-unknown','saving'].includes(this.current.status))return {ok:false,code:'repository_not_ready'};
    const submitted=submission?this.current.editorDrafts[submission.editorId]:undefined;
    if(submission&&submitted?.version!==submission.version)return {ok:false,code:'stale_editor_submission'};
    if(submission&&/^(growth|note|preset):/.test(submission.editorId)){
      const editorKey=command.type==='set-progression'?'growth:'+command.id:command.type==='set-note'?'note:'+command.id:command.type==='update-preset'?'preset:'+command.preset.id:null;
      if(editorKey!==submission.editorId)return {ok:false,code:'editor_command_mismatch'};
    }
    const stamp=expected??submitted?.base;
    if(submitted&&stamp&&(submitted.base.revision!==stamp.revision||submitted.base.commitId!==stamp.commitId))return {ok:false,code:'stale_editor_submission'};
    if(stamp&&(stamp.revision!==this.current.confirmed.revision||stamp.commitId!==this.current.confirmed.commitId)){this.publish({draft:structuredClone(command),status:'conflict',error:'storage_conflict'});return {ok:false,code:'storage_conflict'};}
    const draft=structuredClone(command),base=this.current.confirmed,baseRaw=this.expectedRaw,editorsAtStart=this.current.editorDrafts;
    this.publish({draft,status:'saving',error:null});
    try {
      return await this.options.lock.run(async()=>{
        ensure(this.current.confirmed===base&&this.expectedRaw===baseRaw,'storage_conflict');
        const next=applyCommand(base!,draft,this.options.catalog,this.options.now());
        const unsafe=destructive(draft,base!);
        return this.write(next,unsafe,draft.type,unsafe?this.expectedRaw:undefined,undefined,submission,editorsAtStart);
      });
    }catch(error){const code=this.code(error);this.publish({status:'error',error:code});return {ok:false,code};}
  }
  async commitMigration(confirmed=false):Promise<CommitResult> {
    const plan=this.current.migration;if(!plan)return {ok:false,code:'no_migration'};
    if(plan.requiresConfirmation&&!confirmed)return {ok:false,code:'migration_confirmation_required'};
    const expected=this.expectedRaw,source=this.sourceRaw;
    this.publish({status:'saving'});
    try{return await this.options.lock.run(()=>{ensure(this.current.migration===plan&&this.expectedRaw===expected&&this.sourceRaw===source,'storage_conflict');return this.write(structuredClone(plan.state),true,'migration',plan.raw);});}
    catch(error){const code=this.code(error);this.publish({status:'error',error:code});return {ok:false,code};}
  }
  async prepareRestore(payloadRaw:string):Promise<{plan:MigrationPlan;baseRaw:string|null;token:string}> {
    const decoded=await decodeBackup(payloadRaw),plan=inspectAndMigrate(decoded,this.options.catalog,this.options.now());
    return {plan,baseRaw:this.expectedRaw,token:await digest(decoded)};
  }
  async commitRestore(preview:{plan:MigrationPlan;baseRaw:string|null;token:string},confirmed:boolean):Promise<CommitResult> {
    if(!confirmed)return {ok:false,code:'restore_confirmation_required'};
    // Reparse the exact preview bytes, never trust a caller-mutated preview object.
    if(await digest(preview.plan.raw)!==preview.token||preview.baseRaw!==this.expectedRaw)return {ok:false,code:'stale_restore_preview'};
    const plan=inspectAndMigrate(preview.plan.raw,this.options.catalog,this.options.now()),editorsAtStart=this.current.editorDrafts;
    if(this.current.draft||this.current.editorDraft){try{await this.checkpoint(this.exportDraft(),'unsaved_draft_before_restore');}catch(error){return {ok:false,code:this.code(error)};}}
    this.publish({status:'saving'});
    try{return await this.options.lock.run(()=>{ensure(preview.baseRaw===this.expectedRaw,'storage_conflict');return this.write(plan.state,true,'restore',this.sourceRaw,plan.requiresMigration?plan.raw:undefined,undefined,editorsAtStart);});}
    catch(error){const code=this.code(error);this.publish({status:'error',error:code});return {ok:false,code};}
  }
  observeExternal():void {
    try {if(this.options.kv.getItem(STORE_KEY)===this.expectedRaw&&(this.sourceKey!==OLD_KEY||this.options.kv.getItem(OLD_KEY)===this.sourceRaw))return;
      if(this.current.draft||this.current.editorDraft||this.current.migration||this.current.status==='saving')this.publish({status:'conflict',error:'storage_conflict'});
      else this.load();
    }catch(error){this.publish({status:'error',error:this.code(error)});}
  }
  async rebaseDraft():Promise<CommitResult> {
    // Do not silently replay an old field edit. The UI must compare and explicitly resubmit.
    return {ok:false,code:'explicit_merge_required'};
  }
  exportDraft():string {return JSON.stringify({baseCommitId:this.current.confirmed?.commitId??null,baseRevision:this.current.confirmed?.revision??null,command:this.current.draft,editor:this.current.editorDraft,editors:this.current.editorDrafts});}
  exportCurrentRaw():string|null {return this.sourceRaw;}
  async exportActiveRecovery():Promise<string> {
    const state=this.current.confirmed;ensure(state,'no_confirmed_record');const health=await this.refreshArchiveHealth();
    ensure(this.current.confirmed===state,'partial_recovery_state_changed');
    return JSON.stringify({format:'morimens.planner.partial-recovery',formatRevision:1,complete:false,exportedAt:this.options.now(),archiveHealth:health,activeRecord:state});
  }
  async portableSnapshot():Promise<PlannerV4> {
    ensure(this.current.confirmed,'no_confirmed_record');const state=structuredClone(this.current.confirmed);
    for(const ref of state.archiveRefs){const entry=await this.options.recovery.get(ref.id);ensure(entry&&entry.sha256===ref.sha256,'referenced_archive_missing');await verifyEntry(entry);
      if(ref.kind==='source'){state.extensions['source-archive:'+ref.id]=entry.raw;continue;}
      const value:unknown=JSON.parse(entry.raw);
      if(ref.kind==='legacyV2')state.legacyV2=value as Json;
      if(ref.kind==='orphans'){ensure(Array.isArray(value),'orphan_archive_shape');state.orphans.push(...value);}
    }
    state.archiveRefs=[];validateCanonical(state,this.options.catalog);return state;
  }
  async recoverySummary():Promise<{entries:RecoveryMeta[];count:number;bytes:number}> {const entries=await this.options.recovery.list();return {entries,count:entries.length,bytes:entries.reduce((n,e)=>n+e.bytes,0)};}
  async exportRecovery(id:string):Promise<string> {const e=await this.options.recovery.get(id);ensure(e,'recovery_not_found');await verifyEntry(e);return e.raw;}
  async deleteRecovery(id:string,confirmed:boolean):Promise<void> {
    ensure(confirmed,'confirmation_required');
    return this.options.lock.run(async()=>{
      this.checkCapability(true,'delete-recovery');this.checkBase();ensure(!this.current.confirmed?.archiveRefs.some(r=>r.id===id),'archive_still_referenced');
      for(const meta of await this.options.recovery.list())if(meta.id!==id){const entry=await this.options.recovery.get(meta.id);if(!entry)continue;let value:unknown;try{value=JSON.parse(entry.raw);}catch{continue;}
        if(value&&typeof value==='object'&&'archiveRefs'in value&&Array.isArray(value.archiveRefs))ensure(!value.archiveRefs.some(r=>r&&typeof r==='object'&&r.id===id),'recovery_archive_dependency');
      }
      await this.options.recovery.remove(id);
    });
  }
}
