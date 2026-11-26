import {ensure} from './errors.ts';
export const DEFAULT_IMPORT_LIMIT=64*1024*1024;
export const utf8Bytes=(s:string)=>new TextEncoder().encode(s).byteLength;
export function inspectSize(raw:string) {
  const utf8=utf8Bytes(raw),utf16=raw.length*2;
  return {utf8Bytes:utf8,utf16Bytes:utf16,warning:Math.max(utf8,utf16)>2*1024*1024?'large_active_record':null};
}
export function checkImportSize(raw:string,limit=DEFAULT_IMPORT_LIMIT):void {ensure(utf8Bytes(raw)<=limit,'import_too_large');}
