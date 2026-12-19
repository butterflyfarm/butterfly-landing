// Nicety's pages work without this. It adds the shelf's arrangements and its spines' covers, and the arrow keys
// between a Book's passages. Nothing is stored but the shelf's arrangement, for the visit, in this browser.
(() => {
  const d = document
  // The shelf. Its spines stand by color, by date or by writer, and a spine touched tips out to show its cover:
  // under a finger the first touch shows it and the second opens the Book; a mouse or the keyboard shows it in passing.
  const wall = d.querySelector('.spines')
  if (wall) {
    const sort = d.querySelector('.sort')
    const by = (how) => {
      for (const b of sort.children) b.setAttribute('aria-pressed', String(b.dataset.sort === how))
      wall.append(...[...wall.children].sort((a, b) => a.dataset[how] - b.dataset[how]))
      try { sessionStorage.setItem('nicety-shelf', how) } catch {}
    }
    sort.hidden = false
    sort.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && b.getAttribute('aria-pressed') !== 'true') { shut(); by(b.dataset.sort) } })
    try { const kept = sessionStorage.getItem('nicety-shelf'); if (kept === 'date' || kept === 'writer') by(kept) } catch {}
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
    wall.addEventListener('focusin', (e) => { const li = e.target.closest('li'); if (li && e.target.matches(':focus-visible')) tip(li) })
    wall.addEventListener('focusout', () => { if (!finger) shut() })
    d.addEventListener('click', (e) => { if (!e.target.closest('.spines')) shut() })
    d.addEventListener('keydown', (e) => { if (e.key === 'Escape') shut() })
    addEventListener('pageshow', (e) => { if (e.persisted) shut() })
    // A shelf too long for the screen. Its Books stand spine out, and the ones in front of the reader are turned to
    // face them; going along the shelf (a swipe, a drag, the arrows at its ends, the Tab key, a touch on a spine)
    // turns the next ones out and the last ones back. The row's sideways scroll says how far along the reader is,
    // and this sets each Book's place and turn from it. Where less motion is asked for, and on a touch screen, the shelf is a
    // plain row.
    const calm = matchMedia('(prefers-reduced-motion: reduce)'), mouse = matchMedia('(hover: hover) and (pointer: fine)').matches
    for (const m of d.querySelectorAll('.mood')) {
      const row = m.querySelector('.row'), head = m.querySelector('.mood-head'), items = [...row.children], n = items.length
      const bks = items.map((li) => li.querySelector('.bk'))
      const sps = items.map((li) => { const sp = d.createElement('span'), st = d.createElement('span'); sp.className = 'sp'; sp.setAttribute('aria-hidden', 'true'); st.className = 'st'; st.textContent = li.dataset.spine; sp.append(st); li.prepend(sp); return sp })
      const was = items.map(() => ({}))
      let S = null, rest = 0, held = false, drag = null
      const plain = () => {
        S = null; row.classList.remove('turns')
        for (const [i, li] of items.entries()) { li.style.transform = bks[i].style.transform = bks[i].style.filter = bks[i].style.opacity = ''; li.classList.remove('far'); was[i] = {} }
      }
      const measure = () => {
        m.style.removeProperty('--w'); row.style.removeProperty('--s'); row.classList.add('turns')
        const pad = parseFloat(getComputedStyle(head).paddingLeft), port = row.clientWidth, use = port - 2 * pad
        // widths as laid out, to the fraction of a pixel: six Books that fill a shelf exactly do fit it
        const W = parseFloat(getComputedStyle(bks[0]).width), s = parseFloat(getComputedStyle(sps[0]).width), g = parseFloat(getComputedStyle(row).columnGap) || 0, sg = 2
        const fits = Math.floor((use + g + 1) / (W + g))
        if (calm.matches || !W || n <= fits) return plain()
        // a Book or two too many: every cover stands out, a little smaller
        const small = (use - (n - 1) * g) / n - 0.05
        if (small >= 0.82 * W) { plain(); m.style.setProperty('--w', `${small}px`); return }
        // under a finger the Books stay as they are and the row is simply drawn along: Books turning beneath a
        // moving thumb were hard on the eye (the user, 15 Dec 2026: "makes dizzy")
        if (!mouse) return plain()
        // a shelf that can show all its Books at once: as many covers as it can, and spines of the width that
        // fills it from end to end, so nothing on it shifts but the Books that turn
        let k = 0, wide = 0
        for (let c = fits; c >= Math.max(2, fits - 2) && !k; c--) {
          const each = (use - c * W - (c - 1) * g - (g + sg) / 2 - (n - c - 1) * sg) / (n - c)
          if (each >= 0.8 * s && each <= 1.8 * s) { k = c; wide = each }
        }
        // a longer one: as many covers as leave room for five spines, and the rest stand beyond its ends
        if (!k) k = Math.max(Math.min(2, fits), Math.min(fits, Math.floor((use - 5 * (s + sg) + g) / (W + g))))
        if (wide) row.style.setProperty('--s', `${wide}px`)
        S = { W, g, s: wide || s, sg, pad, port, use, k, whole: wide > 0, last: n - k, step: W + g, room: use - (k * (W + g) - g) }
        row.style.setProperty('--port', `${port}px`); row.style.setProperty('--track', `${port + S.last * S.step}px`)
      }
      const at = () => S ? Math.min(S.last, Math.max(0, row.scrollLeft / S.step)) : 0
      const lay = () => {
        if (!S) return
        const { W, g, sg, pad, port, use, k, last, room, whole } = S
        // a scroll comes to rest a fraction of a pixel off: that near a Book, the shelf is at it
        const here = at(), p = Math.abs(here - Math.round(here)) < 0.02 ? Math.round(here) : here, L = pad + room * p / last
        const turned = (i) => { const off = i < p ? p - i : i > p + k - 1 ? i - (p + k - 1) : 0; return off >= 1 ? 0 : 1 - off }
        const half = (t) => (sg + (g - sg) * t) / 2
        // on a shelf shown whole, the spines take up exactly what the covers leave, whichever Books are turning
        let s = S.s, x
        if (whole) {
          let taken = 0, spines = 0
          for (let i = 0; i < n; i++) { const t = turned(i); taken += W * t + 2 * half(t); spines += 1 - t }
          s = (use - taken + half(turned(0)) + half(turned(n - 1))) / spines
          x = pad - half(turned(0))
        } else x = L - p * (s + sg) - g / 2 // the first cover's edge is the page's margin
        for (let i = 0; i < n; i++) {
          const off = i < p ? p - i : i > p + k - 1 ? i - (p + k - 1) : 0, t = turned(i)
          const w = s + (W - s) * t, e = s + sg + (W + g - s - sg) * t, turn = Math.cos(t * Math.PI / 2), back = turn * s
          const o = was[i], far = off > 4, li = `translate3d(${(x + (e - w) / 2).toFixed(1)}px,0,0)`
          if (o.li !== li) items[i].style.transform = o.li = li
          if (o.t !== t || o.s !== s) {
            o.t = t; o.s = s
            sps[i].style.transform = `scaleX(${(turn * s / S.s).toFixed(4)})`
            bks[i].style.transform = `translate3d(${back.toFixed(1)}px,0,0) scaleX(${Math.max(0.0001, (w - back) / W).toFixed(4)})`
            bks[i].style.filter = t > 0 && t < 1 ? `brightness(${(0.7 + 0.3 * t).toFixed(2)})` : ''
            bks[i].style.opacity = t ? '' : 0 // a cover turned away casts nothing
            sps[i].style.filter = t > 0 && t < 1 ? `brightness(${(0.72 + 0.28 * turn).toFixed(2)})` : ''
          }
          if (o.far !== far) items[i].classList.toggle('far', o.far = far)
          x += e
        }
        // the ends are in shade where Books stand beyond them
        const l = !whole && p * (s + sg) > L + 1 ? 1 : 0, r = !whole && (last - p) * (s + sg) > port - (L + k * (W + g) - g) + 1 ? 1 : 0
        if (S.l !== l) row.style.setProperty('--more-l', S.l = l)
        if (S.r !== r) row.style.setProperty('--more-r', S.r = r)
      }
      const go = (p) => row.scrollTo({ left: Math.min(S.last, Math.max(0, Math.round(p))) * S.step, behavior: calm.matches ? 'auto' : 'smooth' })
      // let go between two Books, the shelf settles on the nearer
      const settle = () => { clearTimeout(rest); rest = setTimeout(() => { if (!S || held) return; const to = Math.round(at()) * S.step; if (Math.abs(to - row.scrollLeft) > 1) row.scrollTo({ left: to, behavior: 'smooth' }) }, 140) }
      let ends = () => {}
      row.addEventListener('scroll', () => { lay(); settle(); ends() }, { passive: true })
      row.addEventListener('touchstart', () => { held = true }, { passive: true })
      for (const up of ['touchend', 'touchcancel']) row.addEventListener(up, () => { held = false; settle() }, { passive: true })
      // a spine touched is turned out; a Book reached with the Tab key is turned out before it is opened
      row.addEventListener('click', (e) => {
        if (drag?.moved) { e.preventDefault(); drag = null; return }
        const li = S && !e.target.closest('a') && e.target.closest('li'); if (li) go(items.indexOf(li) - Math.floor((S.k - 1) / 2))
      })
      row.addEventListener('focusin', (e) => { const i = S ? items.indexOf(e.target.closest('li')) : -1, p = at(); if (i >= 0 && (i < p - 0.01 || i > p + S.k - 0.99)) go(i < p ? i : i - S.k + 1) })
      // with a mouse the shelf is drawn along by hand, or by a button at each end
      if (mouse) {
        row.addEventListener('dragstart', (e) => e.preventDefault())
        row.addEventListener('pointerdown', (e) => { drag = S && e.pointerType === 'mouse' && e.button === 0 ? { x: e.clientX, left: row.scrollLeft, moved: false } : null })
        row.addEventListener('pointermove', (e) => {
          if (!drag || !(e.buttons & 1)) return
          if (!drag.moved && Math.abs(e.clientX - drag.x) < 5) return
          if (!drag.moved) { drag.moved = held = true; row.setPointerCapture(e.pointerId) }
          row.scrollLeft = drag.left - (e.clientX - drag.x)
        })
        for (const up of ['pointerup', 'pointercancel']) row.addEventListener(up, () => { if (drag?.moved) { held = false; settle(); setTimeout(() => { drag = null }) } else drag = null })
        const box = d.createElement('div'); box.className = 'along'; box.setAttribute('aria-hidden', 'true')
        // one press brings on as many Books as the shelf shows whole
        const turn = () => { const [a, b] = items, one = b.getBoundingClientRect().left - a.getBoundingClientRect().left, pad = parseFloat(getComputedStyle(row).paddingLeft); return one * Math.max(1, Math.floor((row.clientWidth - 2 * pad + one - a.offsetWidth + 1) / one)) }
        const [back, on] = [['‹', -1], ['›', 1]].map(([t, way]) => { const b = d.createElement('button'); b.type = 'button'; b.tabIndex = -1; b.textContent = t; b.addEventListener('click', () => S ? go(at() + way * S.k) : row.scrollBy({ left: way * turn(), behavior: calm.matches ? 'auto' : 'smooth' })); return b })
        ends = () => { box.hidden = row.scrollWidth <= row.clientWidth + 4; back.disabled = row.scrollLeft < 4; on.disabled = row.scrollLeft > row.scrollWidth - row.clientWidth - 4 }
        box.append(back, on); m.append(box)
      }
      const set = () => { const p = at(); measure(); if (S) row.scrollLeft = Math.round(p) * S.step; lay(); ends() }
      new ResizeObserver(set).observe(m)
      calm.addEventListener('change', set)
    }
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
      ask.firstElementChild.addEventListener('click', () => { ask.hidden = true; quiz.hidden = false; quiz.querySelector('.choices button').focus({ preventScroll: true }) })
      know.addEventListener('click', () => {
        book.querySelector('[data-learning]').textContent = '1'; book.querySelector('[data-known]').textContent = '1'
        const row = book.querySelector('[data-saved="quizzed"]'); row.classList.add('known')
        row.querySelector('.tag').insertAdjacentHTML('afterend', ' <span class="tag is">Known</span>')
        know.parentElement.hidden = true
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
  // Find a Book: the list narrows to the titles and writers that hold what is typed.
  const find = d.getElementById('find')
  if (find) {
    const rows = [...d.querySelectorAll('.titles li')], none = d.querySelector('.find-none')
    const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[‘’]/g, "'").toLowerCase().trim()
    const narrow = () => { const q = fold(find.value).split(/\s+/).filter(Boolean); let n = 0; for (const li of rows) { const on = q.every((w) => li.dataset.find.includes(w)); li.hidden = !on; n += on }; none.hidden = n > 0 }
    find.parentElement.hidden = false
    find.addEventListener('input', narrow)
    narrow() // a box the browser filled again on the way back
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
