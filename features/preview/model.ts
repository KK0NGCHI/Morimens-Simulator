import { wheelMainValue } from "../../lib/planner/domain/wheel.ts";
import { createCatalog } from '../../lib/planner/data/catalog.ts';
import type { RawGame } from '../../lib/planner/data/catalog.ts';
import type { Catalog, EffectNode, Item, PlannerV4, Preset, Progression, StatId } from '../../lib/planner/domain/types.ts';
import { createDescriptionResolver } from '../../lib/planner/domain/descriptions.ts';
import type { DescriptionServices } from '../../lib/planner/domain/descriptions.ts';
import { describeGrowth, enforceFixedGrowth, initialProgression } from '../../lib/planner/domain/growth.ts';
import { blankPart } from '../../lib/planner/domain/covenant.ts';
import { fresh, STORE_KEY, OLD_KEY, validateCanonical } from '../../lib/planner/storage/schema-v4.ts';
import { PlannerRepository } from '../../lib/planner/storage/repository.ts';
import { IndexedDBRecovery } from '../../lib/planner/storage/recovery.ts';
import { createBrowserWriteLock } from '../../lib/planner/storage/locks.ts';
import type { RecoveryEntry, RecoveryMeta, RecoveryStore } from '../../lib/planner/storage/recovery.ts';
import { loadPlannerData, createNames } from '../../public/planner/live/data-model.js';
import { installKoreanRuntime } from '../../public/planner/live/korean-runtime-live.js';
export const REALMS: Record<string, string> = { chaos: '혼돈', aequor: '심해', caro: '혈육', ultra: '초차원' };
export const STAT_NAMES: Record<StatId, string> = { mastery: '영역 숙련', keyflare: '은열쇠 충전', amp: '피해 증폭', aliemus: '광기 회복', resist: '죽음 저항', sigil: '검은 인장 드롭', crit: '크리티컬 확률', critDmg: '크리티컬 피해' };
export const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
export const FAMILIES = ['madness_omen', 'soulforge_aptitude', 'gnostic_potential'];
export const FAMILY_NAMES: Record<string, string> = { madness_omen: '광기의 징조', soulforge_aptitude: '영혼 단련', gnostic_potential: '기초 능력치 잠재력', passive: '고유 특성' };
export const SLOT_NAMES: Record<string, string> = { Strike: '타격', Defense: '방어', Skill1: '스킬 1', Skill2: '스킬 2', Rouse: '영지 각성', Exalt: '광기 폭발', OverExalt: '계령 7 · 초월 폭발', AbsoluteAxiom: '계령 15 · 최종 법칙', E1: '계령 1', E2: '계령 2', E3: '계령 3' };
export const SKILL_ORDER = ['Strike', 'Defense', 'Skill1', 'Skill2', 'Rouse', 'Exalt', 'OverExalt', 'AbsoluteAxiom'];
export const fmt = (n: number | null | undefined, id?: StatId) => n == null ? '—' : `${Number(n.toFixed(4))}${id && ['crit', 'critDmg', 'amp', 'sigil', 'resist'].includes(id) ? '%' : ''}`;
export type PreviewModel = {
    catalog: Catalog;
    limited?:boolean;
    game: RawGame;
    name: (item: Item) => string;
    effectName: (row: EffectNode) => string;
    resolver: ReturnType<typeof createDescriptionResolver>;
    repository: PlannerRepository;
    dispose?:()=>void;
    assetUrl?: (path: string) => string | null;
    effectTerms?: Record<string,string>;
    effectControls?: Record<string,string>;
};
export function actorEffects(catalog: Catalog, id: string) { const sid = catalog.items[id]?.sourceId; return Object.values(catalog.records).filter(r => sid && r.ownerAwakenerId === sid && ['talent', 'skill', 'enlighten'].includes(r.kind || '')); }
export function newPreset(catalog: Catalog, setId: string, id: string, name: string, status: Preset['status'] = 'unclassified'): Preset {
    const now = new Date().toISOString();
    return { id, name, setId, customSet: setId ? '' : '직접 입력', status, note: '', parts: Array.from({ length: 6 }, (_, i) => blankPart(i + 1)) as Preset['parts'], createdAt: now, updatedAt: now };
}
export function seedPreview(catalog: Catalog): PlannerV4 {
    const s = fresh(catalog.version, '2026-11-25T00:00:00Z');
    const chars = Object.values(catalog.items).filter(i => i.kind === 'character');
    const wheels = Object.values(catalog.items).filter(i => i.kind === 'wheel');
    const keys = Object.values(catalog.items).filter(i => i.kind === 'key');
    const sets = Object.values(catalog.items).filter(i => i.kind === 'covenant');
    for (const [i, item] of chars.slice(0, 12).entries()) {
        let p: Progression = { level: i === 0 ? 90 : 80, talents: {}, skills: {} };
        for (const row of actorEffects(catalog, item.id)) {
            const d = describeGrowth(row, catalog);
            if (d.type !== 'leveled' || !row.id)
                continue;
            if (row.kind === 'talent')
                p.talents[row.id] = d.lockedLevel ? { state: 'fixed', value: 5, reason: 'limited-potential' } : { state: 'recorded', value: i === 0 ? d.max : Math.max(d.min, d.max - 2) };
            else if (row.kind === 'skill')
                p.skills[row.id] = { state: 'recorded', value: i === 0 ? 6 : 4 };
        }
        p = enforceFixedGrowth(item.id, p, catalog) || p;
        s.inventory[item.id] = { owned: true, exalt: i === 0 ? 15 : Math.max(0, 12 - i), progression: p };
    }
    for (const [i, item] of wheels.slice(0, 18).entries())
        s.inventory[item.id] = { owned: true, exalt: i % 2 === 0 ? 15 : 8 };
    for (const item of keys.slice(0, 3))
        s.inventory[item.id] = { owned: true, exalt: 0 };
    for (let i = 0; i < 4; i++)
        s.decks[0].characters[i] = { id: chars[i].id, wheels: [wheels[i * 2].id, wheels[i * 2 + 1].id] };
    s.decks[0].key = keys[0].id;
    s.decks[0].name = '혼돈 주력 편성';
    s.decks[1].name = '두 번째 편성';
    s.decks[1].characters[0] = { id: chars[4].id, wheels: [wheels[8].id, null] };
    const p = newPreset(catalog, sets[0].id, 'preview-preset-1', '주력 비밀계약', 'owned');
    p.parts.forEach((part, i) => { part.mainStat.statId = catalog.slotPools[i][i === 1 ? 1 : 0]; part.upgradeLevel = i === 2 ? 8 : 12; part.subStats[0] = { statId: 'crit', rank: 4, target: { statId: 'crit', rank: 8 } }; part.subStats[1] = { statId: 'critDmg', rank: 6, target: { statId: 'critDmg', rank: 8 } }; part.subStats[2] = { statId: 'mastery', rank: 5, target: { statId: 'mastery', rank: 5 } }; });
    s.covenants.presets = [p, newPreset(catalog, sets[1].id, 'preview-preset-2', '보조 세팅', 'owned'), newPreset(catalog, sets[2].id, 'preview-preset-3', '성장 계획', 'planned')];
    s.bonds[p.id] = chars[0].id;
    s.notes[chars[0].id] = '';
    validateCanonical(s, catalog);
    return s;
}
// Preview owns a separate key namespace, recovery database and lock namespace.
export function createPreviewRepository(catalog:Catalog,persistent=false){
 const values=new Map<string,string>([[STORE_KEY,JSON.stringify(seedPreview(catalog))]]),archives=new Map<string,RecoveryEntry>();
 const prefix='morimens.preview.v4:',storage=persistent?window.localStorage:null;
 if(storage&&storage.getItem(prefix+STORE_KEY)===null)storage.setItem(prefix+STORE_KEY,values.get(STORE_KEY)!);
 const kv={getItem:(k:string)=>storage?storage.getItem(prefix+k):values.get(k)??null,setItem:(k:string,v:string)=>{if(storage)storage.setItem(prefix+k,v);else values.set(k,v);}};
 const browserRecovery=storage?new IndexedDBRecovery('morimens-preview-recovery'):null;
 const recovery:RecoveryStore=browserRecovery||{async put(e){if(archives.has(e.id))throw Error('duplicate_recovery_id');archives.set(e.id,structuredClone(e));},async get(id){const e=archives.get(id);return e&&structuredClone(e);},async list(){return [...archives.values()].map(({raw,...meta})=>structuredClone(meta) as RecoveryMeta);},async remove(id){archives.delete(id);}};
 let queue:Promise<unknown>=Promise.resolve();const lock=storage?createBrowserWriteLock('morimens:preview'):{mode:'web-locks' as const,run<T>(task:()=>Promise<T>){const p=queue.then(task);queue=p.catch(()=>{});return p;}};
 const repository=new PlannerRepository({catalog,kv,recovery,lock,now:()=>new Date().toISOString(),uuid:()=>crypto.randomUUID()});
 repository.load();if(storage&&lock.mode==='limited')repository.acknowledgeLimitedMode();
 const observe=(e:StorageEvent)=>{if(e.key===prefix+STORE_KEY||e.key===null)repository.observeExternal();};if(storage)window.addEventListener('storage',observe);
 return {repository,dispose:()=>{if(storage)window.removeEventListener('storage',observe);if('close' in lock)lock.close?.();browserRecovery?.close();}};
}
// Production uses the real planner key; no fixture data is ever written here.
export function createOperationalRepository(catalog:Catalog){
 const recovery=new IndexedDBRecovery('morimens-planner-recovery'),lock=createBrowserWriteLock('morimens:planner');
 const repository=new PlannerRepository({catalog,kv:window.localStorage,recovery,lock,now:()=>new Date().toISOString(),uuid:()=>crypto.randomUUID()});
 repository.load();
 const observe=(e:StorageEvent)=>{if(e.key===STORE_KEY||e.key===OLD_KEY||e.key===null)repository.observeExternal();};window.addEventListener('storage',observe);
 return {repository,limited:lock.mode==='limited',dispose:()=>{window.removeEventListener('storage',observe);lock.close?.();recovery.close();}};
}
export async function loadPreviewModel(options: {
    base?: URL;
    operational?:boolean;
    fetcher?: typeof fetch;
    assetUrl?: (path: string) => string | null;
} = {}): Promise<PreviewModel> {
    // The legacy JS loader creates these validated fields through computed keys; bridge its inferred type here.
    const bundle = await loadPlannerData({ base: options.base ?? new URL('/planner/data/', window.location.origin), fetcher: options.fetcher ?? fetch, cache: undefined }) as unknown as {
        game: RawGame;
        catalog: {
            key: string;
            existingKorean?: string;
            english: string;
        }[];
        translations: {
            entries: Record<string, {
                english: string;
                korean: string;
            }>;
            terms: Record<string, string>;
            controls: Record<string, string>;
        };
    };
    const game = bundle.game as RawGame, catalog = createCatalog(game), names = createNames(bundle.catalog);
    if(options.operational){const response=await (options.fetcher??fetch)(new URL("public-name-overrides.json",options.base!),{cache:"no-store"});if(!response.ok)throw Error("공개 이름 데이터 로딩 실패");names.apply(await response.json());}
    const scope = { MORIMENS_SOURCE_RECORDS: catalog.records } as {
        MORIMENS_SOURCE_RECORDS: Catalog['records'];
        MorimensKR?: {
            text: NonNullable<DescriptionServices['text']>;
            term: NonNullable<DescriptionServices['term']>;
            control: NonNullable<DescriptionServices['control']>;
            usesEnglish: NonNullable<DescriptionServices['isEnglish']>;
        };
    };
    installKoreanRuntime(scope, bundle.translations, (id: string) => names.get(id));
    const kr = scope.MorimensKR!;
    const resolver = createDescriptionResolver(catalog, { text: kr.text, term: kr.term, control: kr.control, isEnglish: kr.usesEnglish });
    const previewStore=options.operational?createOperationalRepository(catalog):createPreviewRepository(catalog, !options.assetUrl);
    return { catalog, game, name: item => names.get(item.sourceId || 'core:' + item.id) || item.name, effectName: row => kr.text(row, 'name') || row.name || '효과', resolver, ...previewStore, assetUrl: options.assetUrl, effectTerms:bundle.translations.terms, effectControls:bundle.translations.controls };
}
export function catalogAssetPath(item:Item,path:string){const ext=path.match(/\.[A-Za-z0-9]+$/)?.[0].toLowerCase();const safe=/^[A-Za-z0-9_-]+$/.test(item.id)?item.id:'encoded-'+Array.from(new TextEncoder().encode(item.id),b=>b.toString(16).padStart(2,'0')).join('');return ext?`assets/catalog/${safe}${ext}`:null;}
export function imagePath(model: PreviewModel, item: Item | undefined) { const path = item && (typeof item.img === 'string' && item.img || model.game.sourceIcons[item.sourceId || '']); if(!item||!path)return null;const alias=catalogAssetPath(item,path);return model.assetUrl ? (alias&&model.assetUrl(alias)||model.assetUrl(path)) : alias?'/planner/'+alias:null; }
export function actorType(model:PreviewModel,id:string){const type=String(model.catalog.actors[model.catalog.items[id]?.sourceId||'']?.type||'');return ({ASSAULT:'공격형',WARDEN:'방어형',CHORUS:'보조형'} as Record<string,string>)[type]||type;}
export function characterMeta(model:PreviewModel,id:string){return [REALMS[model.catalog.items[id]?.realm||''],actorType(model,id)].filter(Boolean).join(' · ');}
export function wheelOption(model:PreviewModel,id:string){const item=model.catalog.items[id];return STAT_NAMES[item?.mainStatType as StatId]||item?.mainStatType||"";}
export function wheelMeta(model:PreviewModel,data:PlannerV4,id:string){const item=model.catalog.items[id],v=wheelMainValue(item?.sourceId||'',data.inventory[id]?.exalt??0,model.catalog);return `${STAT_NAMES[item?.mainStatType as StatId]||item?.mainStatType||''}${v?' '+v.value+v.unit:''}`.trim();}
export function defaultProgression(catalog:Catalog,id:string,old?:Progression):Progression{return initialProgression(id,catalog,old)||{level:1,talents:{},skills:{}};}
