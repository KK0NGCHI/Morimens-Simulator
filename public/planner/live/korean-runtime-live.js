import { pointerPart, translatedField } from './data-model.js';

export function installKoreanRuntime(global, translations, getName) {
  const { entries, terms, controls } = translations;
  const paths = new WeakMap();
  const searchCache = new WeakMap();
  function index(value, path) {
    if (!value || typeof value !== 'object') return;
    paths.set(value, path);
    for (const [key, child] of Object.entries(value)) index(child, path + '/' + pointerPart(key));
  }
  index(global.MORIMENS_SOURCE_RECORDS, '');
  const isEnglish = () => typeof uiLang !== 'undefined' && uiLang === 'EN';
  const lookup = (row, field) => {
    const path = paths.get(row);
    return path === undefined ? undefined : entries[path + '/' + pointerPart(field)];
  };
  function text(row, field) {
    if (!row) return '';
    const original = row[field] ?? '';
    if (isEnglish()) return original;
    if (field === 'name' && row.id) {
      const current = getName(row.id);
      if (current !== undefined) return current;
    }
    return translatedField(original, field, lookup(row, field));
  }
  const usesEnglish = (row, field) => !row || isEnglish() || translatedField(row[field], field, lookup(row, field)) === row[field];
  const term = (value, sourceEnglish = false) => (sourceEnglish || isEnglish()) ? String(value ?? '') : (terms[value] || String(value ?? ''));
  function control(row, token, following = '', sourceEnglish = false) {
    if (sourceEnglish || isEnglish()) return token.replace(/^derived:/, '');
    const translated = controls[token];
    if (token.startsWith('ordinal:')) {
      const number = typeof translated === 'string' ? translated : token.slice(8).replace(/(\d+)(?:st|nd|rd|th)\b/g, '$1');
      return number + (/^\s*번째/.test(following) ? '' : '번째');
    }
    if (typeof translated === 'string') return translated;
    if (/^(derived|overlay):/.test(token)) {
      const body = token.slice(token.indexOf(':') + 1).split('|').pop();
      return terms[body] || body;
    }
    return terms[token] || token;
  }
  function insideArgument(value, offset) {
    const start = value.lastIndexOf('[', offset), end = value.indexOf(']', offset);
    return start > value.lastIndexOf(']', offset) && end > offset &&
      /^\[[^\[\]\n]*?(?:StateArg\d+|DescArg\d+|Arg\d+|Talent_[A-Za-z0-9_]+)\]$/.test(value.slice(start, end + 1));
  }
  function searchText(value, seen = new Set()) {
    if (!value || typeof value !== 'object' || seen.has(value)) return '';
    seen.add(value);
    const immutable = Object.isFrozen(value);
    if (immutable && searchCache.has(value)) return searchCache.get(value);
    const out = [];
    for (const [key, child] of Object.entries(value)) {
      if (typeof child === 'string') {
        const translated = translatedField(child, key, lookup(value, key));
        if (translated !== child) {
          out.push(translated.replace(/\{([^{}]+)\}/g, (_, token) => controls[token] || terms[token] || token));
        }
        if (terms[child]) out.push(terms[child]);
      } else if (child && typeof child === 'object') {
        out.push(searchText(child, seen));
      }
    }
    const result = out.join(' ');
    if (immutable) searchCache.set(value, result);
    return result;
  }
  function searchNames(value) {
    return [value?.source, value?.skills, value?.talents, value?.enlightens].flat()
      .filter(row => row?.id).map(row => getName(row.id)).filter(Boolean).join(' ');
  }
  global.MorimensKR = { text, term, control, insideArgument, searchText, searchNames, usesEnglish };
}
