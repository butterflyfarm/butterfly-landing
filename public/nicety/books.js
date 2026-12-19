// Nicety's pages work without this. It adds the shelf's spines' covers, and the arrow keys between a Book's passages.
// Nothing is stored but the reader's choice of English, in this browser.
(() => {
  const d = document
  // The shelf. Its spines stand by color, and a spine touched tips out to show its cover:
  // under a finger the first touch shows it and the second opens the Book; a mouse or the keyboard shows it in passing.
  const wall = d.querySelector('.spines')
  if (wall) {
    let out = null, finger = false
    const shut = () => { if (!out) return; out.classList.remove('out'); out.querySelector('.face').hidden = true; out = null }
    const tip = (li) => {
      if (li === out) return
      shut()
      const face = li.querySelector('.face'); if (!face) return
      out = li; li.classList.add('out'); face.hidden = false
      // the cover stays on the page, however near the edge its spine stands
      const at = li.getBoundingClientRect(), half = face.offsetWidth / 2, mid = at.left + at.width / 2, edge = 8
      li.style.setProperty('--shift', `${Math.max(edge + half - mid, Math.min(0, innerWidth - edge - half - mid))}px`)
    }
    wall.addEventListener('pointerdown', (e) => { finger = e.pointerType !== 'mouse' }, true)
    wall.addEventListener('click', (e) => { const li = e.target.closest('li'); if (li && finger && e.detail && li !== out && li.querySelector('.face')) { e.preventDefault(); tip(li) } })
    wall.addEventListener('pointerover', (e) => { const li = e.pointerType === 'mouse' && e.target.closest('li'); if (li) tip(li) })
    wall.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') shut() })
    // :focus-visible throws in WebKit before 15.4; there a focus is taken as seen
    const seen = (el) => { try { return el.matches(':focus-visible') } catch { return true } }
    wall.addEventListener('focusin', (e) => { const li = e.target.closest('li'); if (li && seen(e.target)) tip(li) })
    wall.addEventListener('focusout', () => { if (!finger) shut() })
    d.addEventListener('click', (e) => { if (!e.target.closest('.spines')) shut() })
    d.addEventListener('keydown', (e) => { if (e.key === 'Escape') shut() })
    addEventListener('pageshow', (e) => { if (e.persisted) shut() })
  }
  // The Library. What is typed in its bar, and the mood chosen there, leave lit on the shelf and the line the Books
  // that answer both, with their writers, and narrow the index to them: each word typed must begin a word of a
  // Book's title, its writer's name or one of its moods. Enter opens the one Book left, or goes to the index.
  const lib = d.querySelector('.library')
  if (lib) {
    const bar = lib.querySelector('.lib-bar'), find = lib.querySelector('#find'), say = lib.querySelector('.lib-count'), moods = lib.querySelector('.lib-moods')
    const entries = [...lib.querySelectorAll('.ix li[data-b]')], none = lib.querySelector('.ix-none')
    const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[‘’]/g, "'").toLowerCase().replace(/[^\p{L}\p{N}']+/gu, ' ').trim()
    const marks = new Map() // a Book's number: everything on the page that stands for it
    for (const el of lib.querySelectorAll('[data-b]')) { const k = el.dataset.b; marks.set(k, [...(marks.get(k) ?? []), el]) }
    const people = [...lib.querySelectorAll('[data-w]')]
    let mood = ''
    // On a phone the index shows one letter at a time, chosen by the letters at its head, until the bar narrows it.
    const small = matchMedia('(max-width: 39.99em)')
    let letter = lib.querySelector('.az a')?.hash.slice(4)
    lib.querySelector('.az').addEventListener('click', (e) => {
      const a = e.target.closest('a'); if (!a || !small.matches || find.value.trim() || mood) return
      e.preventDefault(); letter = a.hash.slice(4); narrow()
    })
    if (small.addEventListener) small.addEventListener('change', () => narrow())
    const set = (el, on) => { el.classList.toggle('off', !on); if (el.closest('.ix')) el.hidden = !on; else el.inert = !on }
    const narrow = () => {
      const q = fold(find.value).split(' ').filter(Boolean), lit = new Set()
      for (const li of entries) if ((!mood || li.dataset.tags.split(' ').includes(mood)) && q.every((w) => li.dataset.find.includes(' ' + w))) lit.add(li.dataset.b)
      const all = !q.length && !mood
      for (const [k, els] of marks) for (const el of els) set(el, all || lit.has(k))
      for (const p of people) set(p, all || p.dataset.bs.split(' ').some((k) => lit.has(k)))
      const one = all && small.matches ? letter : null // on a phone, the letter chosen
      for (const g of lib.querySelectorAll('.ix-l')) g.hidden = !g.querySelector('li:not([hidden])') || (one && g.id !== `ix-${one}`)
      for (const a of lib.querySelectorAll('.az a')) {
        a.classList.toggle('off', !all && !d.getElementById(a.hash.slice(1)).querySelector('li:not([hidden])'))
        if (one && a.hash === `#ix-${one}`) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current')
      }
      say.textContent = all ? '' : lit.size ? `${lit.size} ${lit.size === 1 ? 'Book' : 'Books'}` : ''
      none.hidden = all || lit.size > 0
      lib.classList.toggle('narrowed', !all)
      rove.reset()
      return lit
    }
    // the line of years: the Books, or the writers, a switch between them; one stop for the Tab key, the arrow keys
    // along it, and a line under it naming what is pointed at (under a finger, the first touch names it and the
    // second opens it)
    const tl = lib.querySelector('.tl'), cap = tl.querySelector('.tl-cap'), scroll = tl.querySelector('.tl-scroll'), sw = tl.querySelector('.tl-switch')
    const lists = { books: tl.querySelector('.tl-books'), writers: tl.querySelector('.tl-writers') }
    let view = lib.dataset.view || 'books', picked = null, finger = false
    const items = () => [...lists[view].querySelectorAll('li:not(.off) > :is(a, span)')]
    const plainCap = () => { cap.innerHTML = cap.dataset[view]; cap.classList.remove('named') }
    const name = (a) => {
      cap.textContent = ''
      const t = d.createElement(a.href ? 'a' : 'span'); if (a.href) { t.href = a.href; t.tabIndex = -1 }
      t.textContent = a.dataset.t; if (view === 'books') { const c = d.createElement('cite'); c.append(t); cap.append(c) } else cap.append(t)
      cap.append(` · ${a.dataset.s}`); cap.classList.add('named')
    }
    const point = (a) => { if (picked) picked.parentElement.classList.remove('at'); picked = a; if (a) { a.parentElement.classList.add('at'); name(a) } else plainCap() }
    const rove = {
      reset() { const all = items(); for (const a of lists[view].querySelectorAll('a, span')) a.tabIndex = -1; if (all[0]) all[0].tabIndex = 0; if (picked && picked.parentElement.classList.contains('off')) point(null) },
      to(a) { for (const x of lists[view].querySelectorAll('[tabindex="0"]')) x.tabIndex = -1; a.tabIndex = 0; a.focus({ preventScroll: true }); a.scrollIntoView({ block: 'nearest', inline: 'nearest' }) },
    }
    const show = (v) => {
      view = v; point(null)
      for (const [k, ol] of Object.entries(lists)) ol.hidden = k !== v
      for (const b of sw.children) b.setAttribute('aria-pressed', String(b.dataset.view === v))
      rove.reset(); latest()
    }
    // on a narrow screen the line opens at its latest years, where most of the Books are, its last one at the edge
    function latest() {
      const last = lists[view].lastElementChild; if (!last || scroll.scrollWidth <= scroll.clientWidth) return
      scroll.scrollLeft += last.getBoundingClientRect().right - scroll.getBoundingClientRect().right + parseFloat(getComputedStyle(scroll).paddingRight)
    }
    sw.hidden = false
    sw.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) show(b.dataset.view) })
    for (const ol of Object.values(lists)) {
      ol.addEventListener('pointerdown', (e) => { finger = e.pointerType !== 'mouse' }, true)
      ol.addEventListener('pointerover', (e) => { const a = e.pointerType === 'mouse' && e.target.closest('li')?.firstElementChild; if (a) point(a) })
      ol.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && d.activeElement?.parentElement?.parentElement !== ol) point(null) })
      ol.addEventListener('click', (e) => { const a = e.target.closest('li')?.firstElementChild; if (a && finger && e.detail && a !== picked) { e.preventDefault(); point(a) } })
      ol.addEventListener('focusin', (e) => { if (e.target.parentElement?.parentElement === ol) point(e.target) })
      ol.addEventListener('keydown', (e) => {
        const all = items(), i = all.indexOf(e.target); if (i < 0) return
        const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: all.length - 1 }[e.key]
        if (to === undefined) return
        e.preventDefault(); if (all[Math.max(0, Math.min(all.length - 1, to))]) rove.to(all[Math.max(0, Math.min(all.length - 1, to))])
      })
    }
    d.addEventListener('click', (e) => { if (picked && !e.target.closest('.tl')) point(null) })
    find.parentElement.hidden = moods.hidden = false
    bar.classList.add('live')
    find.addEventListener('input', narrow)
    find.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return
      e.preventDefault()
      const lit = narrow(), one = lit.size === 1 && entries.find((li) => lit.has(li.dataset.b))?.querySelector('a')
      if (one) one.click(); else if (find.value.trim() || mood) lib.querySelector('#lib-index').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    })
    moods.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return
      mood = b.dataset.mood === mood ? '' : b.dataset.mood
      for (const x of moods.children) x.setAttribute('aria-pressed', String(x.dataset.mood === mood))
      narrow()
    })
    // the bar's height, for the places it leads to: each comes to rest just under it
    const tall = () => lib.style.setProperty('--bar', `${bar.offsetHeight}px`)
    tall(); if (window.ResizeObserver) new ResizeObserver(tall).observe(bar); else addEventListener('resize', tall)
    show(view)
    narrow() // a box the browser filled again on the way back
    addEventListener('pageshow', (e) => { if (e.persisted) narrow() })
    // /writers/ opens at the writers' line
    if (lib.dataset.view && !location.hash) tl.scrollIntoView({ block: 'start' })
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
  const jpeg = (i) => { if (/-360\.avif$/.test(i.src)) i.src = i.src.replace(/-360\.avif$/, '.jpg') }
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
