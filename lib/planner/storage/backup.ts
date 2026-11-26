import type {PlannerV4} from '../domain/types.ts';
import {digest} from './recovery.ts';
import {assertJson,plain} from './schema-v4.ts';
import {checkImportSize} from './limits.ts';
import {ensure} from './errors.ts';

export async function encodeBackup(payload:PlannerV4,now:string):Promise<string> {
  const payloadSha256=await digest(JSON.stringify(payload));
  const raw=JSON.stringify({format:'morimens.planner.backup',formatRevision:1,schemaVersion:4,exportedAt:now,catalogVersion:payload.catalogVersion,payload,payloadSha256});checkImportSize(raw);return raw;
}
export async function decodeBackup(raw:string):Promise<string> {
  checkImportSize(raw);const value:unknown=JSON.parse(raw);assertJson(value);ensure(plain(value),'backup_object');
  if(value.format==='morimens.planner.backup') {
    ensure(value.formatRevision===1&&value.schemaVersion===4&&plain(value.payload),'backup_format');
    const body=JSON.stringify(value.payload);ensure(value.payloadSha256===await digest(body),'backup_digest');return body;
  }
  ensure(value.format!=='morimens.planner.partial-recovery','partial_recovery_not_full_backup');
  ensure(value.schemaVersion!==1,'public_names_backup_is_separate');return raw;
}
