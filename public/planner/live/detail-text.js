const escapeText=text=>String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function markNumbers(text){
  return text.split(/([+-]?\d+(?:\.\d+)?%?)/g).map(part=>/^[+-]?\d/.test(part)?`<strong class="effect-number">${escapeText(part)}</strong>`:escapeText(part)).join('');
}
export function formatDescription(text){
  return String(text||'').split(/\n+|(?<=[.!?。])\s+(?=[^\d])/u).filter(line=>line.trim()).map(line=>{
    const condition=line.match(/^(.{1,70}?(?:일 경우|인 경우|했을 때|할 때|시작 시|종료 시|사용 시|피격 시|처치 시|발동 시|사용한 후|진입하면|발동하면))(?=[,:，\s])/u);
    return '<p>'+(condition?`<span class="effect-condition">${escapeText(condition[1])}</span>`+markNumbers(line.slice(condition[1].length)):markNumbers(line))+'</p>';
  }).join('\n');
}
