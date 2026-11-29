import type { Catalog, Deck, Member } from './types.ts';
import { SUPPORT_ID } from './deck-rules.ts';
import { COVENANT_LINEUP_TOKENS, KEY_LINEUP_TOKENS } from './ingame-tokens.ts';

const EMPTY = 'a';
const WRAP = '@@';

export interface EncodedIngameDeck {
  code: string;
  warnings: string[];
}

export interface DecodedIngameDeck {
  characters: [Member, Member, Member, Member];
  key: string | null;
  warnings: string[];
}

interface Dictionaries {
  actorToToken: Map<string, string>;
  tokenToActor: Map<string, string>;
  wheelToToken: Map<string, string>;
  tokenToWheel: Map<string, string>;
  covToToken: Map<string, string>;
  tokenToCov: Map<string, string>;
  keyToToken: Map<string, string>;
  tokenToKey: Map<string, string>;
}

function buildDictionaries(catalog: Catalog): Dictionaries {
  const actorToToken = new Map<string, string>();
  const tokenToActor = new Map<string, string>();
  const wheelToToken = new Map<string, string>();
  const tokenToWheel = new Map<string, string>();
  const covToToken = new Map<string, string>();
  const tokenToCov = new Map<string, string>();
  const keyToToken = new Map<string, string>();
  const tokenToKey = new Map<string, string>();

  for (const item of Object.values(catalog.items)) {
    if (item.kind === 'character' && item.sourceId) {
      const tok = catalog.actors[item.sourceId]?.lineupToken;
      if (typeof tok === 'string' && tok) {
        actorToToken.set(item.id, tok);
        if (!tokenToActor.has(tok)) tokenToActor.set(tok, item.id);
      }
    } else if (item.kind === 'wheel' && item.sourceId) {
      const tok = catalog.wheelSources[item.sourceId]?.lineupToken;
      if (typeof tok === 'string' && tok) {
        wheelToToken.set(item.id, tok);
        if (!tokenToWheel.has(tok)) tokenToWheel.set(tok, item.id);
      }
    } else if (item.kind === 'covenant' && item.sourceId) {
      const tok = COVENANT_LINEUP_TOKENS[item.sourceId];
      if (tok) {
        covToToken.set(item.id, tok);
        if (!tokenToCov.has(tok)) tokenToCov.set(tok, item.id);
      }
    } else if (item.kind === 'key') {
      const tok = KEY_LINEUP_TOKENS[item.id];
      if (tok) {
        keyToToken.set(item.id, tok);
        if (!tokenToKey.has(tok)) tokenToKey.set(tok, item.id);
      }
    }
  }
  return { actorToToken, tokenToActor, wheelToToken, tokenToWheel, covToToken, tokenToCov, keyToToken, tokenToKey };
}

export function encodeIngameDeckCode(deck: Deck, catalog: Catalog): EncodedIngameDeck {
  const d = buildDictionaries(catalog);
  const warnings: string[] = [];
  const actorPart: string[] = [];
  const wheelPart: string[] = [];
  const covPart: string[] = [];

  for (let i = 0; i < 4; i++) {
    const m = deck.characters[i];
    if (!m.id) {
      actorPart.push(EMPTY);
    } else if (m.id === SUPPORT_ID) {
      actorPart.push(EMPTY);
      warnings.push(`${i + 1}번 슬롯의 조력 각성체는 인게임 코드에서 빈 슬롯으로 처리됩니다.`);
    } else {
      const tok = d.actorToToken.get(m.id);
      if (tok) actorPart.push(tok);
      else {
        actorPart.push(EMPTY);
        warnings.push(`${i + 1}번 각성체(${m.id})의 인게임 토큰이 없어 빈 슬롯으로 처리되었습니다.`);
      }
    }

    for (let s = 0; s < 2; s++) {
      const wid = m.id === SUPPORT_ID ? null : m.wheels[s];
      if (!wid) wheelPart.push(EMPTY);
      else {
        const tok = d.wheelToToken.get(wid);
        if (tok) wheelPart.push(tok);
        else {
          wheelPart.push(EMPTY);
          warnings.push(`${i + 1}번 슬롯 명륜 ${s + 1}(${wid})의 인게임 토큰이 없어 빈 슬롯으로 처리되었습니다.`);
        }
      }
    }

    const cid = m.id === SUPPORT_ID ? null : (m.covenant ?? null);
    if (!cid) covPart.push(EMPTY);
    else {
      const tok = d.covToToken.get(cid);
      if (tok) covPart.push(tok);
      else {
        covPart.push(EMPTY);
        warnings.push(`${i + 1}번 슬롯 비밀계약(${cid})의 인게임 토큰이 없어 빈 슬롯으로 처리되었습니다.`);
      }
    }
  }

  let keyPart = EMPTY;
  if (deck.key) {
    const tok = d.keyToToken.get(deck.key);
    if (tok) keyPart = tok;
    else warnings.push(`은열쇠(${deck.key})의 인게임 토큰이 없어 빈 슬롯으로 처리되었습니다.`);
  }

  return { code: WRAP + actorPart.join('') + wheelPart.join('') + covPart.join('') + keyPart + WRAP, warnings };
}

function sortedTokens(map: Map<string, string>): string[] {
  const set = new Set<string>([EMPTY, ...map.keys()]);
  return [...set].sort((a, b) => b.length - a.length || a.localeCompare(b));
}

export function extractIngameCodePayload(raw: string): string {
  const m = raw.match(/@@([A-Za-z0-9]+)@@/);
  if (!m) throw new Error('유효한 인게임 덱 코드(@@...@@)를 찾지 못했습니다.');
  return m[1];
}

export function decodeIngameDeckCode(raw: string, catalog: Catalog): DecodedIngameDeck {
  const payload = extractIngameCodePayload(raw);
  const d = buildDictionaries(catalog);
  const actorTokens = sortedTokens(d.tokenToActor);
  const wheelTokens = sortedTokens(d.tokenToWheel);
  const covTokens = sortedTokens(d.tokenToCov);
  const keyTokens = sortedTokens(d.tokenToKey);

  // Backtracking match over exact 17 slots: 4 actors + 8 wheels + 4 covenants + 1 key
  const sectionFor = (slot: number) => slot < 4 ? actorTokens : slot < 12 ? wheelTokens : slot < 16 ? covTokens : keyTokens;
  const parsed: string[] = new Array(17);
  const memo = new Set<string>();

  function solve(slot: number, pos: number): boolean {
    if (slot === 17) return pos === payload.length;
    if (pos >= payload.length) return false;
    const stateKey = slot + ':' + pos;
    if (memo.has(stateKey)) return false;

    const list = sectionFor(slot);
    for (const tok of list) {
      if (payload.startsWith(tok, pos)) {
        parsed[slot] = tok;
        if (solve(slot + 1, pos + tok.length)) return true;
      }
    }
    memo.add(stateKey);
    return false;
  }

  if (!solve(0, 0)) {
    throw new Error('인게임 덱 코드를 해석하지 못했습니다. 미지원 신규 항목이 포함되었거나 코드가 손상되었을 수 있습니다.');
  }

  const warnings: string[] = [];
  const characters = [0, 1, 2, 3].map(i => {
    const at = parsed[i];
    const id = at === EMPTY ? null : (d.tokenToActor.get(at) ?? null);
    const w0 = parsed[4 + i * 2];
    const w1 = parsed[4 + i * 2 + 1];
    const wheels: [string | null, string | null] = [
      w0 === EMPTY ? null : (d.tokenToWheel.get(w0) ?? null),
      w1 === EMPTY ? null : (d.tokenToWheel.get(w1) ?? null),
    ];
    const ct = parsed[12 + i];
    const covenant = ct === EMPTY ? null : (d.tokenToCov.get(ct) ?? null);
    const member: Member = covenant ? { id, wheels, covenant } : { id, wheels };
    return member;
  }) as [Member, Member, Member, Member];

  const kt = parsed[16];
  const key = kt === EMPTY ? null : (d.tokenToKey.get(kt) ?? null);
  return { characters, key, warnings };
}
