import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { readNames, writeName, isOwner } from '../lib/names-service.mts';

const catalog = new Set(['unit1']);
const payload = {key:'unit1', name:' 한글 ', expectedVersion:0};
function post(body, origin = 'https://planner.test') {
  return new Request('https://planner.test/api/admin/names', {method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)});
}
const owner = {email:'Owner@example.test'};
const save = (db, body, user = owner, configured = 'owner@example.test', origin) =>
  writeName(post(body,origin),user,configured,catalog,db);
function database() {
  const sql = new DatabaseSync(':memory:');
  const dir = new URL('../drizzle/',import.meta.url);
  for(const file of readdirSync(dir).filter(name=>name.endsWith('.sql')).sort()) sql.exec(readFileSync(new URL(file,dir),'utf8'));
  function prepared(query,values = []) {
    const statement = sql.prepare(query);
    const execute = () => query.startsWith('SELECT')
      ? {results:statement.all(...values)}
      : {meta:statement.run(...values)};
    return {bind:(...args)=>prepared(query,args),all:execute,execute};
  }
  function batch(statements) {
    sql.exec('BEGIN');
    try {
      const results = statements.map(statement => statement.execute());
      sql.exec('COMMIT');
      return results;
    } catch (error) {
      sql.exec('ROLLBACK');
      throw error;
    }
  }
  return {prepare:prepared, batch};
}
test('owner verification denies absent identity, incorrect email and unconfigured owner',async()=>{
  assert.equal(isOwner(owner,undefined),false);
  assert.equal((await save(undefined,payload,null)).status,401);
  assert.equal((await save(undefined,payload,{email:'other@example.test'})).status,403);
  assert.equal((await save(undefined,payload,owner,'')).status,403);
  assert.equal((await save(undefined,payload,owner,'owner@example.test','https://foreign.test')).status,403);
});
test('input validation precedes storage access',async()=>{
  for(const edit of [{key:'missing'},{name:''},{name:'\n한글'},{name:'x'.repeat(121)},{expectedVersion:-1},{expectedVersion:0.5}]) {
    assert.equal((await save(undefined,{...payload,...edit})).status,400);
  }
  assert.equal((await save(undefined,{...payload,name:'한'.repeat(2000)})).status,413);
  assert.equal((await save(undefined,payload)).status,503);
  assert.equal((await readNames(undefined)).status,503);
});
test('SQL writes advance versions, return shared snapshots and retain reset history',async()=>{
  const db=database();
  const created=await save(db,payload);
  assert.equal(created.status,200);
  assert.deepEqual(await created.json(),{revision:1,overrides:{unit1:{name:'한글',version:1}}});
  const conflict=await save(db,payload);
  assert.equal(conflict.status,409);
  assert.deepEqual((await conflict.json()).current,{name:'한글',version:1});
  const results=await Promise.all(['A','B'].map(name=>save(db,{...payload,name,expectedVersion:1})));
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  assert.equal((await save(db,{...payload,name:null,expectedVersion:2})).status,200);
  const fresh=await readNames(db);
  assert.match(fresh.headers.get('cache-control'),/no-store/);
  assert.deepEqual(await fresh.json(),{revision:3,overrides:{unit1:{name:null,version:3}}});
  assert.equal((await save(db,payload)).status,409);
});

