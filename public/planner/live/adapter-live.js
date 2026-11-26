const statKeys = {
  CRIT_RATE: 'crit', CRIT_DMG: 'critDmg', REALM_MASTERY: 'mastery', DMG_AMP: 'amp',
  ALIEMUS_REGEN: 'aliemus', KEYFLARE_REGEN: 'keyflare', SIGIL_YIELD: 'sigil', DEATH_RESISTANCE: 'resist'
};

function freezeTree(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) freezeTree(child);
  return Object.freeze(value);
}
function generatedId(prefix, sourceId) {
  return prefix + '_skey_' + encodeURIComponent(sourceId.replace(/^[^-]+-/, ''));
}

export function buildPlannerModel(game) {
  const index = freezeTree(game.sourceIndex);
  const records = freezeTree(game.records);
  const englishNames = { ...game.englishNames };
  const details = Object.create(null);
  const mapping = Object.create(null);
  const core = game.core.map(item => ({ ...item }));
  const additions = game.masterAdditions.map(item => ({ ...item }));
  const stats = new Map(game.catalog.stats.map(stat => [stat.id, stat.name]));
  const sources = new Map([...index.awakeners, ...index.wheels].map(row => [row.id, row]));
  const ownedRecords = new Map();
  for (const row of Object.values(records)) {
    const group = { skill: 'skills', talent: 'talents', enlighten: 'enlightens' }[row.kind];
    if (!group || !row.ownerAwakenerId) continue;
    if (!ownedRecords.has(row.ownerAwakenerId)) {
      ownedRecords.set(row.ownerAwakenerId, { skills: [], talents: [], enlightens: [] });
    }
    ownedRecords.get(row.ownerAwakenerId)[group].push(row);
  }
  function link(item) {
    const indexed = sources.get(item.sourceId);
    const source = records[item.sourceId] || indexed;
    if (!source) return;
    mapping[item.sourceId] = item.id;
    details[item.id] = {
      sourceId: item.sourceId, source, role: indexed?.type || source.type,
      ...(ownedRecords.get(item.sourceId) || { skills: [], talents: [], enlightens: [] })
    };
  }
  for (const item of [...core, ...additions]) link(item);
  for (const row of sources.values()) {
    if (mapping[row.id]) continue;
    const character = row.kind === 'awakener';
    const id = generatedId(character ? 'c' : 'w', row.id);
    const base = { id, sourceId: row.id, name: row.name, nameEn: row.name, img: game.sourceIcons[row.id] || '' };
    const item = character ? { ...base, kind: 'character', realm: String(row.realm).toLowerCase() } :
      { ...base, kind: 'wheel', rarity: row.rarity, mainStatType: stats.get(statKeys[row.mainstatKey]) || row.mainstatKey || '—' };
    additions.push(item);
    englishNames[id] = row.name;
    link(item);
  }

  const previousSets = new Map(game.catalog.sets.filter(set => set.sourceId).map(set => [set.sourceId, set]));
  const sourceSets = new Map();
  for (const row of Object.values(records)) {
    if (row.kind !== 'covenant') continue;
    const previous = previousSets.get(row.id);
    const id = previous?.id || generatedId('cv', row.id);
    const canonicalPath = row.route?.canonicalPath;
    const link = typeof canonicalPath === 'string' && canonicalPath.startsWith('/database/') ?
      new URL(canonicalPath, 'https://skeydb.com').href : 'https://skeydb.com/';
    sourceSets.set(row.id, {
      statId: '', threeValue: null, ...previous, id, sourceId: row.id, kind: 'covenant',
      sourceRecord: row, name: row.name, source: link,
      six: row.setEffects.find(effect => effect.set === 6)?.descriptionTemplate || '',
      img: game.sourceIcons[row.id] || previous?.img || ''
    });
  }
  const sets = game.catalog.sets.map(previous => sourceSets.get(previous.sourceId) || previous);
  for (const [sourceId, set] of sourceSets) {
    if (!previousSets.has(sourceId)) sets.push(set);
  }
  const finalIds = [...core, ...additions, ...sets].map(item => item.id);
  if (new Set(finalIds).size !== finalIds.length) {
    throw new Error('Planner items have conflicting IDs');
  }
  const catalog = {
    ...game.catalog, sets, details, mapping, statKeys, sourceRevision: index.revision,
    importedWheels: additions.filter(item => item.kind === 'wheel').map(item => item.id)
  };
  return { core, additions, englishNames, catalog, index, records };
}
