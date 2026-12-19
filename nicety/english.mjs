// American and British English in one page. Each page is built twice, once from each copy of the data; what is written
// is the American page, whole and plain, with the British words beside the ones they take the place of:
//   <x-en data-gb="colour">color</x-en>      words in a line
//   <dfn data-gb="theorise">theorize</dfn>   a short text that is its element's only content
//   data-gb-a='{"aria-label":"…"}'           attributes
// HEAD puts them in as the page arrives, before anything is painted, where the reader reads British. A page with no
// scripting, and what a search engine keeps, is the American one.

const TOKENS = /<!--[\s\S]*?-->|<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>|[^<]+/g
const ATTRS = /([\w-]+)="([^"]*)"/g
/** Attributes read by machines, or that go out with a note: one English is enough. */
const KEPT = new Set(['data-page', 'content'])
const quoted = (s) => s.replace(/"/g, '&quot;')

/** The words of one text that differ, each run marked with its British words. */
function words(us, gb) {
  const a = us.split(/(\s+)/), b = gb.split(/(\s+)/)
  const wrap = (x, y) => `<x-en data-gb="${quoted(y)}">${x}</x-en>`
  let out = ''
  if (a.length === b.length) {
    for (let i = 0; i < a.length; i += 1) out += a[i] === b[i] ? a[i] : wrap(a[i], b[i])
    return out
  }
  // a different number of words: from the first that differs to the last, with a word on a side that has none
  let from = 0, end = 0
  while (a[from] === b[from]) from += 1
  while (end < Math.min(a.length, b.length) - from && a[a.length - 1 - end] === b[b.length - 1 - end]) end += 1
  if (a.length - end <= from || b.length - end <= from) { if (from) from -= 1; else end -= 1 }
  const cut = (x) => x.slice(from, x.length - end).join('')
  return a.slice(0, from).join('') + wrap(cut(a), cut(b)) + (end ? a.slice(-end).join('') : '')
}

/** The American page with the British one's words in it. The two must be the same page but for their words. */
export function both(us, gb, path) {
  if (us === gb) return us
  const a = us.match(TOKENS), b = gb.match(TOKENS)
  const wrong = (why) => { throw new Error(`${path}: the two Englishes do not pair: ${why}`) }
  if (a.length !== b.length) wrong(`${a.length} and ${b.length} parts`)
  const out = []
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i], y = b[i]
    if (x === y) { out.push(x); continue }
    if (x.startsWith('<script type="application/ld+json"') && y.startsWith('<script type="application/ld+json"')) { out.push(x); continue }
    if (/^<(script|style|!--)/.test(x)) wrong(`a script or style: ${x.slice(0, 80)}`)
    if (x[0] === '<') {
      if (y[0] !== '<' || x.replace(ATTRS, '$1') !== y.replace(ATTRS, '$1')) wrong(`${x.slice(0, 80)} and ${y.slice(0, 80)}`)
      const had = [...x.matchAll(ATTRS)], has = [...y.matchAll(ATTRS)], swap = {}
      had.forEach(([, name, value], k) => {
        if (value === has[k][2] || KEPT.has(name)) return
        if (['id', 'class', 'href', 'src', 'for', 'style'].includes(name)) wrong(`${name} ${value}`)
        swap[name] = has[k][2].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
      })
      out.push(Object.keys(swap).length ? x.replace(/\s*\/?>$/, ` data-gb-a="${JSON.stringify(swap).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')}">`) : x)
      continue
    }
    if (y[0] === '<') wrong(`${x.slice(0, 60)} and ${y.slice(0, 60)}`)
    const alone = /^<[a-z]/.test(a[i - 1]) && /^<\//.test(a[i + 1]) && (x.length < 60 || a[i - 1].startsWith('<title'))
    if (alone && !/\n/.test(x)) { out[i - 1] = out[i - 1].replace(/>$/, ` data-gb="${quoted(y)}">`); out.push(x) } else out.push(words(x, y))
  }
  return out.join('')
}

/** The reader's English, at the head of every page: the one they chose here; else British where the first English their
 *  browser lists with a region is one that writes it, as the app suggests at its welcome; else American. The British
 *  words go in as the page is read, each before it can be painted. `nicetyEnglish(british)` changes the page as it
 *  stands. A text can arrive in pieces, so what had come is remembered and what follows is added to it. */
export const HEAD = `<script>(function(){var h=document.documentElement,K='nicety-english',was=new WeakMap,old=new WeakMap,gb
function want(){try{var k=localStorage.getItem(K);if(k)return k==='british'}catch(e){}
var l=(navigator.languages||[navigator.language]).filter(function(x){return/^en-(?:[a-z]{4}-)?[a-z]{2}\\b/i.test(x)})[0];return!!l&&/-(?:GB|IE|AU|NZ|ZA)\\b/i.test(l)}
function text(n){var p=n.parentElement,g=p&&p.getAttribute('data-gb');if(g==null||n.data===g)return;var w=was.get(n);was.set(n,w==null?n.data:w+n.data.slice(g.length));n.data=g}
function attrs(e){if(old.has(e))return;var s=JSON.parse(e.getAttribute('data-gb-a')),o={};for(var k in s){o[k]=e.getAttribute(k);e.setAttribute(k,s[k])}old.set(e,o)}
function under(e){if(e.nodeType===3)return text(e);if(e.nodeType!==1)return;if(e.hasAttribute('data-gb-a'))attrs(e);if(e.hasAttribute('data-gb')&&e.firstChild)text(e.firstChild);e.querySelectorAll('[data-gb-a]').forEach(attrs);e.querySelectorAll('[data-gb]').forEach(function(x){if(x.firstChild)text(x.firstChild)})}
function name(){h.lang=gb?'en-GB':'en-US';h.setAttribute('data-en',gb?'british':'american')}
gb=want();name()
if(gb){var o=new MutationObserver(function(l){l.forEach(function(m){if(m.type==='characterData')text(m.target);else m.addedNodes.forEach(under)})});o.observe(h,{childList:true,subtree:true,characterData:true});document.addEventListener('DOMContentLoaded',function(){o.disconnect();if(gb)under(h)})}
window.nicetyEnglish=function(b){if(b==null)b=want();if(b===gb)return;gb=b;name();document.dispatchEvent(new Event('nicety-english'));if(gb)return under(h)
document.querySelectorAll('[data-gb]').forEach(function(e){var n=e.firstChild;if(was.has(n)){n.data=was.get(n);was.delete(n)}})
document.querySelectorAll('[data-gb-a]').forEach(function(e){var o=old.get(e);for(var k in o)e.setAttribute(k,o[k]);old.delete(e)})}})()</script>`
