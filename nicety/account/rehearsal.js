// A stand-in for firebase.js, for looking at the account-deletion page without touching an account: it signs nobody
// in and deletes nothing. Written out only by `NICETY_REHEARSE=1 node nicety/build.mjs`; never part of a real build.
// ?as=blocked | closed | failed | new | removing | unchecked | expired | undone | pending rehearses that outcome.
export function start() {
  const as = new URLSearchParams(location.search).get('as')
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  const fail = (reason) => { throw Object.assign(new Error(reason), { reason }) }
  let tried = false
  return {
    async signIn(which, checking) {
      await wait(600)
      if (['blocked', 'closed', 'failed'].includes(as) && !tried) { tried = true; fail(as) }
      checking?.()
      await wait(900)
      if (['new', 'removing', 'unchecked'].includes(as) && !tried) { tried = true; fail(as === 'removing' ? 'pending' : as) }
      return { who: which, email: which === 'google' ? 'reader@example.com' : null }
    },
    async remove() {
      await wait(1400)
      if (as === 'expired') fail('expired')
      if (as === 'undone' && !tried) { tried = true; fail('failed') }
      return as === 'pending' ? 'pending' : 'deleted'
    },
    leave: async () => {},
  }
}
