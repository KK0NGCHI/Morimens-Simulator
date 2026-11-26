import fs from 'node:fs';
import {pathToFileURL} from 'node:url';

// Only change Korean formal declarative endings. Preserve placeholders and source English.
export function plainKorean(text) {
  return text.replace(/[가-힣]+(?:습니다|ㅂ니다|니다)/gu, word => {
    const verbs = {'쌓입니다':'쌓인다','높입니다':'높인다','줄입니다':'줄인다',
      '되돌립니다':'되돌린다','올립니다':'올린다','늘립니다':'늘린다','아닙니다':'아니다'};
    if (verbs[word]) return verbs[word];
    if (word.endsWith('입니다')) {
      const noun = word.slice(0,-3), last = noun.charCodeAt(noun.length-1);
      return noun + (last >= 0xAC00 && last <= 0xD7A3 && (last-0xAC00)%28 === 0 ? '다' : '이다');
    }
    if (word.endsWith('습니다')) {
      const stem = word.slice(0,-3), last = stem.at(-1);
      return stem + (/[있없않같많좋적낮높깊짧길작크렵]$/u.test(stem) ||
        (last.charCodeAt(0)-0xAC00)%28 === 20 ? '다' : '는다');
    }
    if (word.endsWith('니다')) {
      const stem = word.slice(0,-2), code = stem.charCodeAt(stem.length-1);
      if ((code-0xAC00)%28 !== 17) return word;
      const root = stem.slice(0,-1)+String.fromCharCode(code-17);
      if (/(?:필요하|가능하|불가능하|동일하|유효하|정확하|중요하|안전하|충분하|부족하|다르|빠르|어려우|쉬우)$/u.test(root)) return root+'다';
      return root.slice(0,-1)+String.fromCharCode(root.charCodeAt(root.length-1)+4)+'다';
    }
    return word;
  }).replace(/([가-힣]+)지 않다/gu, (phrase, stem) =>
    /(?:올바르|맞|같|크|작|높|낮|필요하|가능하)$/u.test(stem) ? phrase : stem+'지 않는다');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const path = 'data-source/translations.json';
  const data = JSON.parse(fs.readFileSync(path,'utf8'));
  let changed=0;
  for(const entry of Object.values(data.entries)) {
    if(typeof entry.korean !== 'string') continue;
    const next = plainKorean(entry.korean);
    if(next !== entry.korean) {entry.korean=next;changed++;}
  }
  fs.writeFileSync(path,JSON.stringify(data));
  const gamePath='data-source/game.json',game=JSON.parse(fs.readFileSync(gamePath,'utf8'));
  function rewrite(value) {
    if(!value || typeof value !== 'object') return;
    for(const [key,item] of Object.entries(value)) {
      if(typeof item==='string') value[key]=plainKorean(item);
      else rewrite(item);
    }
  }
  // Curated local descriptions only. Raw source records and original English remain unchanged.
  rewrite(game.catalog);
  fs.writeFileSync(gamePath,JSON.stringify(game)+'\n');
  for(const path of ['public/planner/index.html','public/planner/js/app.js','public/planner/js/legacy.js',
    'public/planner/js/covenants.js','public/planner/js/reference.js','public/planner/live/boot.js',
    'public/planner/live/name-editor.js','public/planner/live/admin-boot.js']) {
    fs.writeFileSync(path,plainKorean(fs.readFileSync(path,'utf8')));
  }
  console.log(JSON.stringify({changedTranslationEntries:changed}));
}
