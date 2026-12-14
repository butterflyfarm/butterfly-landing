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
      // the subjects' row keeps its place, so the shelf does not move
      tags.style.visibility = w ? 'hidden' : ''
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
  const next = d.querySelector('a[rel=next]'), prev = d.querySelector('a[rel=prev]')
  if (next || prev) d.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    if (/^(INPUT|TEXTAREA|SELECT|SUMMARY)$/.test(e.target.tagName) || e.target.isContentEditable) return
    const a = e.key === 'ArrowRight' ? next : e.key === 'ArrowLeft' ? prev : null
    if (a) a.click()
  })
})()
