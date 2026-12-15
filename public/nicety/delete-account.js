// The account-deletion page (/nicety/delete-account/). Until the reader presses Continue nothing is fetched from
// anywhere but this site; Continue fetches the page's way to Firebase (data-backend), and only then can they sign in.
(() => {
  const root = document.querySelector('.account')
  if (!root) return
  const steps = [...root.querySelectorAll('[data-step]')]
  const note = root.querySelector('.account-note')
  const names = { apple: 'Apple', google: 'Google' }
  // `tried`: Delete was pressed and its answer never came, so the account may be gone; nothing said after that may
  // claim otherwise.
  let backend = null, busy = false, tried = false

  // What went wrong is said plainly; the service's own word for it follows in small print, for the reader to quote
  // if they write to us, and is put in the console.
  const say = (text, err) => {
    note.textContent = text; note.hidden = !text
    if (text) requestAnimationFrame(() => note.scrollIntoView({ block: 'nearest' })) // on a short screen too
    if (!err) return
    console.error('Nicety account deletion:', err.message, err.detail ?? '')
    // with the service's own sentence, where it says more than the code does
    const more = err.detail && err.detail.toLowerCase() !== 'internal' && !err.detail.includes(err.message) ? `: ${err.detail}` : ''
    const code = document.createElement('small'); code.textContent = ` (${err.message}${more})`; note.append(code)
  }
  function show(name, focus = true) {
    for (const s of steps) s.hidden = s.dataset.step !== name
    root.dataset.at = name
    if (focus) root.querySelector(`[data-step="${name}"] h2`)?.focus({ preventScroll: true })
    // the step in hand is brought to the middle of the screen
    if (focus) root.querySelector('.account-steps').scrollIntoView({ block: 'center' })
  }
  // one press at a time: a button stays in place and says it is working
  async function working(button, text, job) {
    if (busy) return
    busy = true
    const was = button.textContent
    button.setAttribute('aria-disabled', 'true'); button.textContent = text
    try { await job() } finally { busy = false; button.removeAttribute('aria-disabled'); button.textContent = was }
  }

  root.querySelector('[data-go]').addEventListener('click', (e) => working(e.currentTarget, 'One moment…', async () => {
    say('')
    try {
      backend ??= (await import(root.dataset.backend)).start(JSON.parse(root.dataset.config))
      show('choose')
    } catch { say('Sign-in couldn’t be loaded. Check your connection and try again.') }
  }))

  for (const b of root.querySelectorAll('[data-with]')) b.addEventListener('click', async () => {
    if (busy) return
    busy = true; say('')
    try {
      const { email } = await backend.signIn(b.dataset.with)
      root.querySelector('[data-who]').textContent = `You’re signed in with ${names[b.dataset.with]}${email ? ` as ${email}` : ''}.`
      show('confirm')
    } catch (err) {
      const name = names[b.dataset.with], other = names[b.dataset.with === 'apple' ? 'google' : 'apple']
      if (err.reason === 'new') say(tried ? `We found no Nicety account for that ${name} sign-in. If it’s the one you asked us to delete, it’s gone.`
        : `We found no Nicety account for that ${name} sign-in, and nothing was deleted. If you use ${other} or a different ${name} account in the app, sign in with that.`)
      else if (err.reason === 'blocked') say('Your browser stopped the sign-in window from opening. Press the button again.')
      else if (err.reason !== 'closed') say('Sign-in didn’t work. Try again.', err)
    } finally { busy = false }
  })

  root.querySelector('[data-cancel]').addEventListener('click', async () => {
    if (busy) return
    busy = true
    const both = root.querySelectorAll('[data-delete], [data-cancel]')
    for (const b of both) b.setAttribute('aria-disabled', 'true')
    try { await backend.leave() } finally { busy = false; for (const b of both) b.removeAttribute('aria-disabled') }
    show('start', false)
    say(tried ? 'You’ve been signed out. We couldn’t confirm whether your account was deleted. To check, sign in here again: if it’s gone, we’ll find no account.'
      : 'Nothing was deleted, and you’ve been signed out.')
    root.querySelector('[data-go]').focus()
  })

  root.querySelector('[data-delete]').addEventListener('click', async () => {
    if (busy) return
    busy = true; say('')
    show('deleting')
    try {
      const status = await backend.remove()
      tried = false
      show(status === 'pending' ? 'pending' : 'done')
    } catch (err) {
      if (err.reason === 'expired') { show('choose'); say(tried ? 'We couldn’t confirm whether your account was deleted. Sign in again to check.' : 'Your sign-in ran out before the account could be deleted. Sign in again.') }
      else { tried = true; show('confirm'); say('We couldn’t confirm the deletion. Try again; if it keeps failing, write to hello@butterfly.farm.', err) }
    } finally { busy = false }
  })

  root.classList.add('ready')
})()
