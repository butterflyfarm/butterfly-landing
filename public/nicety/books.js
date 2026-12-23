// Nicety's pages work without this. It adds the Library's views and search, and the arrow keys between a Book's passages.
// Nothing is stored but the reader's choice of English, in this browser.
(() => {
  const d = document
  // The Library: one view at a time, chosen in its bar. In Find, what is typed narrows the list from A to Z where it
  // stands, by Book or by writer: each word typed must begin a word of a Book's title or its writer's name (a writer
  // answers to the titles of their Books too). Enter opens the one left.
  const lib = d.querySelector('.library')
  if (lib) {
    const find = lib.querySelector('#find'), say = lib.querySelector('.lib-count'), bar = lib.querySelector('.lib-bar')
    const parts = { shelf: lib.querySelector('#lib-shelf'), time: lib.querySelector('#lib-time'), index: lib.querySelector('#lib-index') }
    const none = parts.index.querySelector('.lib-none')
    const tabs = [...lib.querySelectorAll('.lib-views a')], entries = [...lib.querySelectorAll('.ix li[data-find]')]
    const calm = matchMedia('(prefers-reduced-motion: reduce)')
    const JOINING = new Set(['a', 'an', 'the', 'of', 'for', 'about', 'and', 'book', 'books'])
    const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[‘’]/g, "'").toLowerCase().replace(/[^\p{L}\p{N}']+/gu, ' ').trim()
    let view = lib.dataset.view
    const lay = () => {
      fall()
      for (const [k, el] of Object.entries(parts)) el.hidden = k !== view
      if (view === 'shelf') allEnds()
      for (const t of tabs) if (t.dataset.view === view) t.setAttribute('aria-current', 'true'); else t.removeAttribute('aria-current')
      if (view === 'time') hang()
    }
    // a view chosen from below the bar's place begins under the bar, not where the last left the page
    const top = () => { if (lib.getBoundingClientRect().top < 0) parts[view].scrollIntoView({ block: 'start' }) }
    const choose = (v) => {
      view = v; lay(); top()
      // with a keyboard to hand, Find is ready to be typed in
      if (v === 'index' && matchMedia('(hover: hover) and (pointer: fine)').matches) find.focus({ preventScroll: true })
    }
    const plainClick = (e) => !e.button && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey
    // a day's passage keeps its address; otherwise the view chosen is the address
    for (const t of tabs) t.addEventListener('click', (e) => { if (!plainClick(e)) return; e.preventDefault(); choose(t.dataset.view); if (!/^#\d/.test(location.hash)) history.replaceState(null, '', t.hash) })
    const fromHash = () => {
      const h = location.hash, v = h === '#lib-shelf' ? 'shelf' : h === '#lib-time' ? 'time' : h === '#lib-index' || /^#ix-/.test(h) ? 'index' : null
      if (v) view = v
      // a letter of one list shows that list
      const of = /^#ix-([bw])-/.exec(h)?.[1]
      if (of) { const b = ixSw.querySelector(`[data-list="${of === 'b' ? 'books' : 'writers'}"]`); if (b && b.getAttribute('aria-pressed') !== 'true') b.click() }
    }
    const shown = () => parts.index.querySelector('.ix-list:not([hidden])')
    // the list narrowed where it stands: the letters with nothing left go, from the list and from its row of letters
    const narrow = () => {
      fall()
      const q = fold(find.value).split(' ').filter(Boolean)
      // as the app finds (lib/library-views.ts): every word begins a word of the title or writer, or, from its fourth
      // letter, of the kinds of book it is; joining words alone ask for no kind
      const kind = q.filter((w) => !JOINING.has(w))
      for (const li of entries) {
        const named = (w) => li.dataset.find.includes(' ' + w)
        li.hidden = q.length > 0 && !q.every(named) && !(kind.length > 0 && kind.every((w) => named(w) || (w.length >= 4 && li.dataset.kinds.includes(' ' + w))))
      }
      for (const g of parts.index.querySelectorAll('.ix-l')) {
        const empty = !g.querySelector('.rows > li:not([hidden])')
        g.hidden = empty
        const to = parts.index.querySelector(`.az a[href="#${g.id}"]`)
        if (to) { to.classList.toggle('none', empty); if (empty) to.setAttribute('aria-hidden', 'true'); else to.removeAttribute('aria-hidden') }
      }
      const list = shown(), n = list.querySelectorAll('.rows > li:not([hidden])').length, books = list.dataset.list === 'books'
      none.hidden = !q.length || n > 0
      parts.index.classList.toggle('asking', q.length > 0) // its row of letters is for the whole list
      say.textContent = q.length && n ? `${n} ${books ? (n === 1 ? 'Book' : 'Books') : (n === 1 ? 'writer' : 'writers')}` : ''
      return n
    }
    find.addEventListener('input', narrow)
    find.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return
      e.preventDefault()
      const left = [...shown().querySelectorAll('.rows > li:not([hidden]) > a')]
      if (left.length === 1) left[0].click(); else find.blur()
    })
    // the shelf: each mood's row moved along by its arrows, a screen at a time, the arrow at an end resting
    const rowsOf = [...lib.querySelectorAll('.mood-row')]
    const ends = (row) => {
      const ol = row.querySelector('.covers'), [back, on] = row.querySelectorAll('[data-go]')
      back.disabled = ol.scrollLeft < 4; on.disabled = ol.scrollLeft + ol.clientWidth > ol.scrollWidth - 4
    }
    for (const row of rowsOf) {
      const ol = row.querySelector('.covers'), go = row.querySelector('.mood-go')
      go.hidden = false
      go.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) ol.scrollBy({ left: +b.dataset.go * ol.clientWidth * 0.85, behavior: calm.matches ? 'auto' : 'smooth' }) })
      ol.addEventListener('scroll', () => ends(row), { passive: true })
    }
    const allEnds = () => rowsOf.forEach(ends)
    addEventListener('resize', allEnds)
    // A Book or a writer clicked or touched is lifted where it is, as the app's covers are, and clicked again opens
    // its page; a click anywhere else, or Escape, puts it back. From the keyboard a link opens at once.
    //   On the shelf the cover is drawn forward in its row: it grows, standing on its ledge, its neighbours move aside
    //     and the shelf grows taller to hold it, and the row moves just enough for the whole of it to be seen.
    //   In Find its row opens: the cover (or the face) grows in it, the title beside it, the rows below
    //     moving down.
    //   On the line it rises where it hangs, as the app's (components/risen-cover.tsx there): it grows about its own
    //     middle and straightens, over the rest, keeping to its own side, clear of the years. It is drawn again over the
    //     page; a face rises as a card with its name and dates at their own size beneath it.
    let risen = null
    const LINE = '.tl-wall.hung li > a', SHELF = '.covers li > a', FOUND = '.rows > li > a'
    const putBack = () => { for (const li of lib.querySelectorAll('.covers li.out, .rows > li.open')) li.classList.remove('out', 'open') }
    const fall = () => {
      putBack()
      if (!risen) return
      const { card, from, home } = risen
      risen = null
      Object.assign(card.style, home)
      card.classList.remove('up')
      const gone = () => { card.remove(); from.style.visibility = '' }
      if (calm.matches) gone(); else { card.addEventListener('transitionend', gone, { once: true }); setTimeout(gone, 700) }
    }
    const rise = (a) => {
      const li = a.closest('li'), img = a.querySelector('img'), face = !!li.closest('.tl-writers')
      const r = img.getBoundingClientRect(), w = img.offsetWidth, h = img.offsetHeight, cx = r.left + r.width / 2, cy = r.top + r.height / 2
      // how large, and where: on its own side of the line, clear of the years
      const box = wall.getBoundingClientRect(), middle = box.left + box.width / 2, at = li.dataset.at ?? '', clear = (at.length <= 4 ? 20 : at.length <= 7 ? 30 : 38) + 4
      const [least, most] = li.dataset.side === 'l' ? [box.left + 16, middle - clear] : [middle + clear, box.right - 16]
      const W = Math.round(Math.min(w * 2.3, most - least, 330)), H = Math.round(W * h / w), more = face ? 64 : 0
      const x = Math.max(least, Math.min(most - W, cx - W / 2))
      const top = Math.max(0, bar.getBoundingClientRect().bottom) + 10
      const y = Math.max(top, Math.min(innerHeight - 10 - H - more, cy - H / 2))
      const card = d.createElement('div'), copy = a.cloneNode(true)
      card.className = `risen${face ? ' face' : ''}`
      for (const k of li.classList) if (/^k\d+$/.test(k)) card.classList.add(k) // its colour, behind a cover still coming
      copy.setAttribute('tabindex', '-1'); copy.setAttribute('aria-hidden', 'true')
      card.append(copy)
      if (face) { const dates = d.createElement('span'); dates.className = 'rd'; dates.textContent = (a.getAttribute('aria-label') ?? '').split(', ').slice(1).join(', '); copy.append(dates) }
      const turned = getComputedStyle(a).rotate
      const home = { left: `${r.left + scrollX + (r.width - w) / 2}px`, top: `${r.top + scrollY + (r.height - h) / 2}px`, width: `${w}px`, rotate: turned === 'none' ? '0deg' : turned }
      Object.assign(card.style, home)
      d.body.append(card)
      const from = li.firstElementChild; from.style.visibility = 'hidden'
      risen = { card, from, home }
      card.getBoundingClientRect()
      card.classList.add('up')
      Object.assign(card.style, { left: `${x + scrollX}px`, top: `${y + scrollY}px`, width: `${W}px`, rotate: '0deg' })
    }
    const lift = (li, cls) => {
      li.classList.add(cls)
      if (cls !== 'out') return
      // once it has grown, the row moves along no more than it must for the whole of it to be seen; the page stays
      const show = () => {
        if (!li.classList.contains('out')) return
        const ol = li.parentElement, box = ol.getBoundingClientRect(), at = li.getBoundingClientRect(), fade = 48
        const by = at.left < box.left + 16 ? at.left - box.left - 16 : at.right > box.right - fade ? at.right - box.right + fade : 0
        if (by) ol.scrollBy({ left: by, behavior: calm.matches ? 'auto' : 'smooth' })
      }
      if (calm.matches) show(); else setTimeout(show, 420)
    }
    lib.addEventListener('click', (e) => {
      const a = e.target.closest(`${LINE}, ${SHELF}, ${FOUND}`)
      if (!a || e.detail === 0 || !plainClick(e)) return
      const li = a.closest('li')
      if (li.classList.contains('out') || li.classList.contains('open')) return // the second click opens it
      e.preventDefault(); fall()
      if (a.matches(LINE)) rise(a); else lift(li, a.matches(SHELF) ? 'out' : 'open')
    })
    d.addEventListener('click', (e) => { if (!e.target.closest(`${LINE}, ${SHELF}, ${FOUND}, .risen`)) fall() })
    addEventListener('keydown', (e) => { if (e.key === 'Escape') fall() })
    addEventListener('resize', () => { if (risen) fall() })
    // a page left with a cover risen is found again with it in its place
    addEventListener('pagehide', () => { putBack(); if (!risen) return; risen.card.remove(); risen.from.style.visibility = ''; risen = null })
    let scrolledFrom = 0
    addEventListener('scroll', () => { if (!risen) { scrolledFrom = scrollY; return } if (Math.abs(scrollY - scrolledFrom) > innerHeight * 0.6) fall() }, { passive: true })
    // Find: by Book or by writer
    const ixSw = parts.index.querySelector('.ix-switch')
    ixSw.hidden = false
    ixSw.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return
      for (const x of ixSw.children) x.setAttribute('aria-pressed', String(x === b))
      for (const l of parts.index.querySelectorAll('.ix-list')) l.hidden = l.dataset.list !== b.dataset.list
      narrow()
    })
    // The line of years, hung as the app hangs it (lib/book-timeline.ts there): the newest at the head, the pictures of
    // a year together about one height, turn about to left and right of one line that carries each year once, a dotted
    // break where the centuries leap, and the line ending in a bead level with the oldest. Two of a year stand side by
    // side, a third across the line; down either side one stands close to the line and the next far out, each leaning
    // the other way.
    const tl = parts.time, wall = tl.querySelector('.tl-wall'), sw = tl.querySelector('.tl-switch')
    const lines = { books: tl.querySelector('.tl-books'), writers: tl.querySelector('.tl-writers') }
    let line = lines.writers.hidden ? 'books' : 'writers', hungAt = null
    const CENTURIES = ['', 'one century', 'two centuries', 'three centuries', 'four centuries', 'five centuries', 'six centuries', 'seven centuries', 'eight centuries', 'nine centuries', 'ten centuries', 'eleven centuries', 'twelve centuries', 'thirteen centuries', 'fourteen centuries', 'fifteen centuries']
    const halfWidth = (t) => (t.length <= 4 ? 20 : t.length <= 7 ? 30 : 38)
    function hang() {
      const width = wall.clientWidth, ol = lines[line]
      if (!width || hungAt === `${line} ${width}`) return
      hungAt = `${line} ${width}`
      const big = width >= 640, SHAPE = 1.25, WIDEST = big ? 136 : 84, BETWEEN = big ? 14 : 10, AIR = big ? 16 : 12, EDGE = 16, STEP = 0.64, DROP = big ? 26 : 18
      const YH = 13, CLEAR = 4, ARM = 10, LEAP_YEARS = 300, LEAP = 97, NAME = line === 'writers' ? (big ? 44 : 38) : 0
      const items = [...ol.children], groups = []
      for (const li of items) { const last = groups[groups.length - 1]; if (last && last[0].dataset.year === li.dataset.year && last[0].dataset.at === li.dataset.at) last.push(li); else groups.push([li]) }
      const middle = width / 2, w = Math.min(WIDEST, Math.floor((middle - EDGE - halfWidth('1813') - CLEAR - ARM - BETWEEN) / 2)), h = Math.round(w * SHAPE) + NAME
      const decor = d.createElement('div'); decor.className = 'tl-decor'; decor.setAttribute('aria-hidden', 'true')
      const put = (cls, css, text) => { const e = d.createElement('span'); e.className = cls; Object.assign(e.style, css); if (text) e.textContent = text; decor.append(e); return e }
      let y = 12, from = 0
      const foot = { left: 0, right: 0 }
      const draw = (to) => { if (to > from) put('tl-line', { top: `${from}px`, height: `${to - from}px` }) }
      groups.forEach((group, i) => {
        const before = groups[i - 1]?.[0], year = +group[0].dataset.year
        if (before && +before.dataset.year - year >= LEAP_YEARS) {
          const c = Math.round((+before.dataset.year - year) / 100), head = Math.max(foot.left, foot.right) + AIR
          draw(head)
          put('tl-leap', { top: `${head + 6}px`, height: `${LEAP - AIR - 12}px` }, CENTURIES[c] ?? `${c} centuries`)
          from = head + LEAP - AIR; y = head + LEAP; foot.left = foot.right = y - AIR
        }
        const text = group[0].dataset.at, clear = halfWidth(text) + CLEAR, left = i % 2 === 0
        const near = group.filter((_, n) => n % 4 < 2), far = group.filter((_, n) => n % 4 >= 2)
        const sides = [{ left, of: near }, { left: !left, of: far }].filter(({ of }) => of.length)
        const drop = near.length > 1 ? DROP : 0
        const head = Math.max(y, ...sides.map((s) => foot[s.left ? 'left' : 'right'] + AIR)), centre = head + (Math.round(w * SHAPE) + drop) / 2
        for (const side of sides) {
          const across = side.of.length * w + (side.of.length - 1) * BETWEEN, spare = Math.max(0, middle - EDGE - clear - ARM - across)
          const pair = side.of.length > 1, wide = i % 4 === 1 || i % 4 === 2, some = (i * 53 % 11) / 10
          const out = pair ? spare : Math.round(spare * (wide ? 0.8 + 0.2 * some : 0.2 * some)), x = side.left ? middle - clear - ARM - out - across : middle + clear + ARM + out
          side.of.forEach((li, n) => {
            const lower = pair && n === (i >> 1) % 2, lean = pair ? 2 + (i * 41 % 3) * 0.6 : 2.6 + (i * 41 % 5) * 0.55
            Object.assign(li.style, { left: `${x + n * (w + BETWEEN)}px`, top: `${head + (pair ? (lower ? drop : 0) : drop / 2)}px`, width: `${w}px` })
            li.dataset.side = side.left ? 'l' : 'r'
            li.style.setProperty('--tilt', `${(lean * ((pair ? n === 0 : wide === side.left) ? -1 : 1)).toFixed(2)}deg`)
          })
          // a name that runs to more lines than allowed for keeps the next pictures clear of it
          const tallest = Math.max(...side.of.map((li, n) => (pair ? (n === (i >> 1) % 2 ? drop : 0) : drop / 2) + (NAME ? li.firstElementChild.offsetHeight : 0)))
          foot[side.left ? 'left' : 'right'] = head + Math.max(pair ? h + drop : h + drop / 2, tallest)
          const arm = side.left ? { x: x + w - 2, width: middle - clear - (x + w - 2) } : { x: middle + clear, width: x + across - w + 2 - middle - clear }
          put('tl-arm', { top: `${centre}px`, left: `${arm.x}px`, width: `${arm.width}px` })
        }
        put('tl-year', { top: `${centre - YH}px` }, text)
        draw(centre - YH); from = centre + YH
        y = head + Math.round(w * SHAPE * STEP + drop / 2) + (NAME ? Math.round(NAME * 0.5) : 0)
      })
      const end = Math.max(foot.left, foot.right)
      draw(end); put('tl-bead', { top: `${end - 3.5}px` })
      wall.querySelector('.tl-decor')?.remove(); wall.prepend(decor)
      wall.style.height = `${end + 8}px`; wall.classList.add('hung')
    }
    const showLine = (v) => {
      line = v; hungAt = null; fall()
      for (const [k, ol] of Object.entries(lines)) ol.hidden = k !== v
      for (const b of sw.children) b.setAttribute('aria-pressed', String(b.dataset.line === v))
      hang()
    }
    sw.hidden = false
    sw.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) showLine(b.dataset.line) })
    // names are measured, so again once the typefaces have come
    if (d.fonts) d.fonts.ready.then(() => { hungAt = null; if (parts.time.hidden) return; if (risen) fall(); hang() })
    if (window.ResizeObserver) new ResizeObserver(() => { if (!parts.time.hidden) hang() }).observe(wall); else addEventListener('resize', () => { if (!parts.time.hidden) hang() })
    // the bar's height, for the places it leads to: each comes to rest just under it
    const tall = () => lib.style.setProperty('--bar', `${bar.offsetHeight}px`)
    tall(); if (window.ResizeObserver) new ResizeObserver(tall).observe(bar); else addEventListener('resize', tall)
    find.parentElement.hidden = false
    lib.classList.add('live')
    // a letter asked for in the address, once its list is shown
    const toLetter = () => {
      if (!/^#ix-/.test(location.hash)) return
      const g = d.getElementById(location.hash.slice(1))
      if (g?.hidden) { find.value = ''; narrow() } // a letter asked for is shown whatever was being looked for
      g?.scrollIntoView({ block: 'start' })
    }
    fromHash()
    lay(); narrow() // a box the browser filled again on the way back
    toLetter()
    addEventListener('pageshow', (e) => { if (e.persisted) narrow() })
    addEventListener('hashchange', () => { fromHash(); lay(); toLetter() })
    // /writers/ opens at the writers' line
    if (lib.dataset.view === 'time' && !location.hash) parts.time.scrollIntoView({ block: 'start' })
  }
  // A question from a quiz, answered as the app answers it: the choices shuffled, the word that fits set in the
  // blank, the reason given whichever was chosen. Nothing is kept.
  const quiz = d.querySelector('.quiz')
  if (quiz) {
    const box = quiz.querySelector('.choices'), blank = quiz.querySelector('.blank'), why = quiz.querySelector('.why')
    const all = [...box.children]
    for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]] }
    box.append(...all)
    quiz.querySelector('.unscripted').hidden = true; box.hidden = false
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || b.hasAttribute('aria-disabled')) return
      for (const x of all) {
        const fits = x.textContent === quiz.dataset.answer
        x.setAttribute('aria-disabled', 'true')
        if (fits || x === b) { x.classList.add(fits ? 'fits' : 'miss'); x.insertAdjacentHTML('beforeend', `<span class="sr">: ${fits ? 'fits' : 'does not fit'}</span>`) }
      }
      blank.textContent = quiz.dataset.answer; blank.classList.add('filled')
      why.hidden = false
      // in the notebook: a right answer may be filed as known; a miss comes round again
      const after = quiz.querySelector(b.classList.contains('fits') ? '.after.right' : '.after.miss')
      if (after) after.hidden = false
    })
  }
  // The app's page. Its question: two close words, one line, and which it is.
  const slip = d.querySelector('.slip')
  if (slip) {
    const two = slip.querySelector('.two'), told = slip.querySelector('.told')
    slip.querySelector('.unscripted').hidden = true; two.hidden = false
    two.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || b.hasAttribute('aria-disabled')) return
      for (const x of two.children) {
        const fits = x.textContent === slip.dataset.answer
        x.setAttribute('aria-disabled', 'true')
        x.classList.add(fits ? 'fits' : x === b ? 'miss' : 'out')
        if (fits || x === b) x.insertAdjacentHTML('beforeend', `<span class="sr">: ${fits ? 'fits' : 'does not fit'}</span>`)
      }
      told.querySelector(b.textContent.startsWith(slip.dataset.answer) ? '.wrong' : '.right').hidden = true
      told.hidden = false
      told.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    })
    // its own road: a stop lights at each step reached
    const steps = d.querySelector('.steps'), acts = [...d.querySelectorAll('.act[id]')]
    if (steps && 'IntersectionObserver' in window) {
      steps.hidden = false
      const io = new IntersectionObserver((seen) => {
        for (const e of seen) if (e.isIntersecting) [...steps.children].forEach((x, n) => x.classList.toggle('on', n <= acts.indexOf(e.target)))
      }, { rootMargin: '-45% 0px -45% 0px' })
      acts.forEach((a) => io.observe(a))
    }
    // each step comes up as it is reached
    if ('IntersectionObserver' in window) {
      const all = [...d.querySelectorAll('.act')], seen = (a) => a.classList.add('seen')
      seen(all[0]); d.querySelector('.lesson').classList.add('live')
      const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { seen(e.target); io.unobserve(e.target) } }), { rootMargin: '0px 0px -12% 0px' })
      all.slice(1).forEach((a) => io.observe(a))
      addEventListener('beforeprint', () => all.forEach(seen))
    }
    // tomorrow's date on the lock screen
    const day = d.querySelector('[data-tomorrow]')
    if (day) day.textContent = new Date(Date.now() + 864e5).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })
    // a row of names to choose from (the first three lessons, three topics): one is shown at a time
    for (const tabs of d.querySelectorAll('.tabs')) {
      const panels = [...tabs.parentElement.querySelectorAll('.tab-panel')], show = (n) => panels.forEach((x, i) => { x.hidden = i !== n })
      show(0); tabs.hidden = false
      tabs.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return
        ;[...tabs.children].forEach((x, i) => { x.setAttribute('aria-pressed', String(x === b)); if (x === b) show(i) })
      })
    }
    // the pictures the app makes to send: one is shown large, and the small ones choose it
    for (const s of d.querySelectorAll('.shared')) {
      const img = s.querySelector('.shown img'), src = s.querySelector('.shown source'), picks = s.querySelector('.picks')
      picks.hidden = false
      picks.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return
        const at = '/nicety/img/share/' + b.dataset.pic
        src.srcset = `${at}-360.avif 360w, ${at}-720.avif 720w`; img.src = at + '.jpg'; img.alt = b.dataset.alt
        for (const x of picks.children) x.setAttribute('aria-pressed', String(x === b))
      })
    }
    // the notebook: its quiz is asked for, and a word answered right can be filed as known
    const book = d.querySelector('.notebook')
    if (book && quiz) {
      const ask = book.querySelector('.quiz-all'), know = book.querySelector('[data-know]')
      quiz.hidden = true; ask.hidden = false
      ask.firstElementChild.addEventListener('click', () => { ask.hidden = true; quiz.hidden = false; const b = quiz.querySelector('.choices button'); b.focus({ preventScroll: true }); quiz.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) })
      know.addEventListener('click', () => {
        book.querySelector('[data-learning]').textContent = '1'; book.querySelector('[data-known]').textContent = '1'
        const row = book.querySelector('[data-saved="quizzed"]'); row.classList.add('known')
        row.querySelector('.tag').insertAdjacentHTML('afterend', ' <span class="tag is">Known</span>')
        know.parentElement.hidden = true; row.tabIndex = -1; row.focus()
      })
    }
  }
  // Which English: the words change where they stand (nicety/english.mjs), the button touched keeps its place on the
  // screen, and the choice is kept in this browser.
  const english = [...d.querySelectorAll('.english button')]
  const press = () => { for (const b of english) b.setAttribute('aria-pressed', String(b.dataset.set === d.documentElement.dataset.en)) }
  press()
  for (const b of english) b.addEventListener('click', () => {
    try { localStorage.setItem('nicety-english', b.dataset.set) } catch { /* it holds for this page */ }
    const was = b.getBoundingClientRect().top
    window.nicetyEnglish(b.dataset.set === 'british'); press()
    scrollBy({ top: b.getBoundingClientRect().top - was, behavior: 'instant' })
  })
  // chosen on another page or in another tab
  const again = () => { window.nicetyEnglish(); press() }
  addEventListener('storage', (e) => { if (e.key === 'nicety-english') again() })
  addEventListener('pageshow', (e) => { if (e.persisted) again() })
  // A note to the studio, about this page: unfolded where it stands, and sent only when Send is pressed, to Nicety's
  // own function and nowhere else. If it does not go, what was written stays.
  const write = d.querySelector('.write')
  if (write) {
    const form = write.querySelector('form'), open = write.querySelector('.write-open button'), text = form.querySelector('textarea'), email = form.querySelector('[type=email]')
    const say = form.querySelector('.note-say'), send = form.querySelector('[type=submit]'), reply = form.querySelector('[data-reply]'), kinds = [...form.querySelectorAll('[data-kind]')]
    const tell = (t) => { say.textContent = t; say.hidden = !t }
    const none = reply.textContent
    write.hidden = false
    // reached by "Write to us": the form was not on the page when the browser looked for it
    if (location.hash === '#note-form' && !write.querySelector('.write-open')) form.scrollIntoView()
    open?.addEventListener('click', () => {
      const shut = form.hidden; form.hidden = !shut; open.setAttribute('aria-expanded', String(shut))
      if (shut) text.focus()
    })
    for (const k of kinds) k.addEventListener('click', () => kinds.forEach((x) => x.setAttribute('aria-pressed', String(x === k && k.getAttribute('aria-pressed') !== 'true'))))
    email.addEventListener('input', () => { reply.textContent = email.value.trim() ? reply.dataset.reply : none })
    // One id for a note, kept while it is sent again unchanged, so a note whose answer was lost is kept once; a new one
    // once it has been changed, since the first may have arrived and the changed note would be taken for it and lost.
    const fresh = () => crypto.randomUUID?.().replaceAll('-', '') ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) => v.toString(16).padStart(2, '0')).join('')
    let busy = false, id = null, tried = null
    form.addEventListener('submit', async (e) => {
      e.preventDefault()
      if (busy) return
      const note = { text: text.value.trim(), source: 'web', platform: 'web' }, to = email.value.trim(), kind = kinds.find((k) => k.getAttribute('aria-pressed') === 'true')
      if (!note.text) { tell('Write your note first.'); return text.focus() }
      if (to && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) { tell('That email address doesn’t look right.'); return email.focus() }
      const now = JSON.stringify([note.text, kind?.dataset.kind ?? null, to])
      if (!id || tried !== now) id = fresh()
      tried = now; note.id = id
      if (to) note.email = to
      if (kind) note.category = kind.dataset.kind
      if (write.dataset.page) note.page = JSON.parse(write.dataset.page)
      const trap = form.querySelector('.trap input').value; if (trap) note.trap = trap
      const hold = (on) => { text.readOnly = email.readOnly = on; for (const k of kinds) k.disabled = on }
      busy = true; tell(''); hold(true); send.setAttribute('aria-disabled', 'true'); const was = send.textContent; send.textContent = 'Sending…'
      // With no answer, or the server's own failure, the note may have been kept all the same: the same note sent again
      // is kept once, and a changed one is another note.
      const unsure = () => tell('We couldn’t tell whether your note arrived. It’s still here: send it again unchanged, and we’ll keep only one copy.')
      const failed = () => tell('It didn’t send. Your note is still here: try again.')
      const away = navigator.onLine === false
      try {
        const r = await fetch(write.dataset.endpoint, { method: 'POST', signal: AbortSignal.timeout?.(30000), headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: note }) })
        const answer = await r.json().catch(() => null)
        if (r.ok && answer?.result?.ok) {
          const done = write.querySelector('.note-done')
          form.hidden = true; if (open) open.parentElement.hidden = true
          done.hidden = false; done.focus({ preventScroll: true }); id = null; form.reset()
        } else if (r.status === 429 && answer?.error?.message === 'day-full') tell('We have had a great many notes today. Your note is still here: please try again tomorrow.')
        else if (r.status === 429) tell('That is a lot of notes in one hour. Your note is still here: try again later.')
        else if (r.status === 400 && answer?.error?.message === 'email') { tell('That email address doesn’t look right.'); email.focus() }
        else if (r.ok || r.status >= 500) unsure()
        else failed()
      } catch { away ? failed() : unsure() }
      busy = false; hold(false); send.removeAttribute('aria-disabled'); send.textContent = was
    })
  }
  // The size of a passage's text: five steps, kept on this device for the next passage.
  const size = d.querySelector('.size')
  if (size && CSS.supports('zoom', '1.2')) {
    const steps = [0.9, 1, 1.15, 1.3, 1.5], root = d.documentElement
    let at = steps.indexOf(+getComputedStyle(root).getPropertyValue('--z')); if (at < 0) at = 1
    const [less, more] = size.querySelectorAll('button')
    const set = () => { for (const [b, off] of [[less, at === 0], [more, at === steps.length - 1]]) off ? b.setAttribute('aria-disabled', 'true') : b.removeAttribute('aria-disabled') }
    size.hidden = false; set()
    size.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || b.hasAttribute('aria-disabled')) return
      at += +b.dataset.size; root.style.setProperty('--z', steps[at]); set()
      try { at === 1 ? localStorage.removeItem('nicety-text') : localStorage.setItem('nicety-text', steps[at]) } catch { /* the size holds for this page */ }
    })
  }
  const next = d.querySelector('a[rel=next]'), prev = d.querySelector('a[rel=prev]')
  // The taught word's sheet: closed by its own link to the note; where a browser has no such sheets, the word goes
  // straight to the note, or, on a page with no note below, the sheet opens where it stands.
  const sheet = d.getElementById('word-sheet')
  const sheetOpen = () => { try { return !!sheet?.matches(':popover-open') } catch { return false } }
  if (sheet) {
    if (!('popover' in sheet)) {
      let word = null
      for (const w of d.querySelectorAll('mark button')) w.addEventListener('click', () => {
        word = w
        const note = d.getElementById('word-h')
        if (note) return note.scrollIntoView()
        sheet.classList.add('inline'); sheet.tabIndex = -1; sheet.focus({ preventScroll: true }); sheet.scrollIntoView({ block: 'nearest' })
      })
      sheet.querySelector('button')?.addEventListener('click', () => { sheet.classList.remove('inline'); word?.focus() })
    }
    else sheet.querySelector('a')?.addEventListener('click', () => sheet.hidePopover())
  }
  // A leaf is not turned from under a note being written: not by a swipe or a key inside the form, and not at all
  // while the note has words in it, folded away or not.
  const writing = (el) => !!el.closest?.('.write, input, textarea, select, [contenteditable]') || !!d.querySelector('.note-form textarea')?.value.trim()
  // A browser that cannot read AVIF is given the JPEG kept beside each picture.
  const jpeg = (i) => { if (/-(360|400)\.avif$/.test(i.src)) i.src = i.src.replace(/-(360|400)\.avif$/, '.jpg') }
  d.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') jpeg(e.target) }, true)
  for (const i of d.images) if (i.complete && i.currentSrc && !i.naturalWidth) jpeg(i)
  // Leaving a page: a leaf goes the way it is turned, and a Book taken down is the one cover drawn apart, so that
  // it grows into its own page. The page arriving does its half in its own head.
  let touched = null
  d.addEventListener('click', (e) => { touched = e.target.closest?.('a.bk') ?? null }, true)
  addEventListener('pageswap', (e) => {
    // a change the browser skips is let go quietly
    for (const p of ['ready', 'finished', 'updateCallbackDone']) e.viewTransition?.[p]?.catch(() => {})
    const to = e.viewTransition && e.activation?.entry?.url
    if (!to) return
    if (next && next.href === to) return e.viewTransition.types.add('onward')
    if (prev && prev.href === to) return e.viewTransition.types.add('back')
    for (const i of d.querySelectorAll('a.bk img')) i.style.viewTransitionName = ''
    // the cover that grows into its Book's page is the one touched, else one in view
    const all = [...d.querySelectorAll('a.bk img')].filter((i) => i.closest('a').href === to && i.offsetParent)
    const seen = (i) => { const r = i.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth }
    const cover = all.find((i) => i.closest('a') === touched) ?? all.find(seen)
    if (cover) cover.style.viewTransitionName = 'cover'
  })
  addEventListener('pageshow', () => d.querySelectorAll('a.bk img[style]').forEach((i) => { i.style.viewTransitionName = '' }))
  // A swipe turns the leaf, as the arrow keys do: sideways, quick, and not while choosing text.
  if (next || prev) {
    let from = null
    d.addEventListener('touchstart', (e) => {
      // not from the screen's edges, which are the browser's own way back and forward, nor over the word's sheet
      const t = e.touches[0], edge = t.clientX < 28 || t.clientX > innerWidth - 28
      const busy = e.target.closest?.('[popover]') || sheetOpen() || writing(e.target)
      from = e.touches.length === 1 && !edge && !busy ? { x: t.clientX, y: t.clientY, at: e.timeStamp } : null
    }, { passive: true })
    d.addEventListener('touchend', (e) => {
      if (!from) return
      const t = e.changedTouches[0], dx = t.clientX - from.x, dy = t.clientY - from.y, quick = e.timeStamp - from.at < 600
      from = null
      if (!quick || Math.abs(dx) < 70 || Math.abs(dy) > 45 || String(getSelection()).length) return
      const a = dx < 0 ? next : prev
      if (a) a.click()
    }, { passive: true })
    d.addEventListener('touchcancel', () => { from = null }, { passive: true })
  }
  if (next || prev) d.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    if (/^(INPUT|TEXTAREA|SELECT|SUMMARY)$/.test(e.target.tagName) || e.target.isContentEditable || sheetOpen() || writing(e.target)) return
    const a = e.key === 'ArrowRight' ? next : e.key === 'ArrowLeft' ? prev : null
    if (a) a.click()
  })
})()
