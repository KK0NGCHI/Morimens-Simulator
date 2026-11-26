import test from 'node:test';
import assert from 'node:assert/strict';
import {realmConflict} from '../public/planner/live/deck-rules.js';
const rows = {a:{kind:'character',realm:'chaos'},b:{kind:'character',realm:'aequor'},
 c:{kind:'character',realm:'caro'},d:{kind:'character',realm:'chaos'},support:{kind:'character',realm:null}};
const lookup=id=>rows[id];
test('third realm is rejected; existing realms and support remain available',()=>{
 const deck=[{id:'a'},{id:'b'},{id:null},{id:null}];
 assert.equal(realmConflict(deck,rows.c,2,lookup),true);
 assert.equal(realmConflict(deck,rows.d,2,lookup),false);
 assert.equal(realmConflict(deck,rows.support,2,lookup),false);
});
test('replacing the last member of a realm permits a new realm',()=>{
 assert.equal(realmConflict([{id:'a'},{id:'b'},{id:null},{id:null}],rows.c,0,lookup),false);
 assert.equal(realmConflict([{id:'a'},{id:'b'},{id:'d'},{id:null}],rows.c,0,lookup),true);
});
