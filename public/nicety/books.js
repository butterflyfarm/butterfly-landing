// Nicety's pages work without this. It adds the shelf's two arrangements and its subjects, and the arrow keys
// between a Book's passages. Nothing is stored but the shelf's arrangement, for the visit, in this browser.
(() => {
  const d = document
  const arrange = d.querySelector('.arrange')
  if (arrange) {
    const tags = d.querySelector('.tags'), subject = d.getElementById('by-subject'), writer = d.getElementById('by-writer')
    const status = d.getElementById('shelf-count')
    const press = (group, b) => group.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)))
    const show = (how) => {
      const w = how === 'writer'
      press(arrange, arrange.querySelector(`[data-arrange="${w ? 'writer' : 'subject'}"]`))
      writer.hidden = !w; subject.hidden = w
      tags.hidden = w
      try { sessionStorage.setItem('nicety-shelf', w ? 'writer' : 'subject') } catch {}
    }
    arrange.hidden = false; tags.hidden = false
    arrange.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) show(b.dataset.arrange) })
    tags.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return
      press(tags, b)
      let n = 0
      for (const li of subject.children) { const on = !b.dataset.tag || li.dataset.tags.split(' ').includes(b.dataset.tag); li.hidden = !on; n += on }
      status.textContent = `${b.textContent}: ${n} ${n === 1 ? 'Book' : 'Books'}`
    })
    try { if (sessionStorage.getItem('nicety-shelf') === 'writer') show('writer') } catch {}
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
    })
  }
  // A distinction's card: under In the books, one word's passages at a time, as in the app.
  const pick = d.querySelector('.pick')
  if (pick) {
    const words = [...pick.children], groups = [...pick.parentNode.querySelectorAll('.for')]
    const choose = (i) => { words.forEach((b, n) => b.setAttribute('aria-pressed', String(n === i))); groups.forEach((g, n) => { g.hidden = n !== i }) }
    for (const g of groups) g.querySelector('.for-word').hidden = true
    pick.hidden = false; choose(0)
    pick.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) choose(words.indexOf(b)) })
  }
  const next = d.querySelector('a[rel=next]'), prev = d.querySelector('a[rel=prev]')
  if (next || prev) d.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    if (/^(INPUT|TEXTAREA|SELECT|SUMMARY)$/.test(e.target.tagName) || e.target.isContentEditable) return
    const a = e.key === 'ArrowRight' ? next : e.key === 'ArrowLeft' ? prev : null
    if (a) a.click()
  })
})()
