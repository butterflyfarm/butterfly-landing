// The account-deletion page's way to Firebase: sign-in with Apple or Google, and the call that deletes the account.
// Bundled by nicety/build.mjs into /nicety/delete-account-firebase.js, which the page fetches only when the reader
// presses Continue. Nothing here runs on any other page.
import { initializeApp } from 'firebase/app'
import {
  GoogleAuthProvider, OAuthProvider, browserPopupRedirectResolver, inMemoryPersistence, initializeAuth, revokeAccessToken, signInWithPopup, signOut,
} from 'firebase/auth'
import { getFunctions, httpsCallable } from 'firebase/functions'

export function start(config) {
  const app = initializeApp(config.firebase)
  // the sign-in is kept in this page only: leaving it, or loading it again, ends the sign-in
  const auth = initializeAuth(app, { persistence: inMemoryPersistence, popupRedirectResolver: browserPopupRedirectResolver })
  const providers = {
    // No scopes are asked of Apple: no name, no email. (That holds while the Firebase project keeps "multiple
    // accounts per identity provider"; under "one account per email" Firebase asks Apple for both.)
    apple: () => new OAuthProvider('apple.com'),
    google: () => { const p = new GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); return p },
  }
  let appleToken = null // Apple's token for this sign-in, to hand back when the account is deleted
  const leave = () => { appleToken = null; return signOut(auth).catch(() => {}) }
  // both functions take nothing from the web: they act on whoever is signed in
  const call = (name) => httpsCallable(getFunctions(app, config.deleteAccount.region), name)()
  return {
    /** Signs the reader in, in a window of the provider's own, then asks the server whether the sign-in holds a
     *  notebook (`checking` is called as that begins). Only one that does stays signed in, and resolves with { who,
     *  email }: `who` is the provider's own id for this person, the same however often their account here is made anew.
     *  One that holds nothing is removed by the server, which alone can tell that no phone is saving to it meanwhile.
     *  Every other end signs them out and rejects, with `who` where it is known and a reason: 'new' (nothing is kept
     *  under the sign-in, which is gone), 'pending' (the same, but the sign-in is still being removed), 'unchecked',
     *  'blocked', 'closed' or 'failed'.
     *  Apple's token is not handed back here: an account that is kept needs it, and one that is gone can no longer. */
    async signIn(which, checking) {
      let user
      try {
        const result = await signInWithPopup(auth, providers[which]())
        user = result.user
        appleToken = which === 'apple' ? OAuthProvider.credentialFromResult(result)?.accessToken ?? null : null
      } catch (e) {
        const reason = e.code === 'auth/popup-blocked' ? 'blocked'
          : ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'].includes(e.code) ? 'closed' : 'failed'
        throw Object.assign(new Error(e.code ?? String(e)), { reason, detail: e.message })
      }
      const given = user.providerData.find((d) => d.uid), who = `${which}:${given?.uid ?? user.uid}`
      checking?.()
      let status, wrong = null
      try { status = (await call('removeEmptyAccount')).data?.status } catch (e) { wrong = e }
      if (status === 'kept') return { who, email: user.email ?? user.providerData.find((d) => d.email)?.email ?? null }
      await leave()
      if (status === 'deleted') throw Object.assign(new Error('no notebook'), { reason: 'new', who })
      if (status === 'pending') throw Object.assign(new Error('no notebook'), { reason: 'pending', who })
      throw Object.assign(new Error(wrong?.code ?? 'unexpected answer'), { reason: 'unchecked', who, detail: wrong?.message })
    },
    /** Deletes the signed-in account: Nicety's callable function `deleteAccount`, which takes nothing from the web
     *  and answers { status: 'deleted' } or { status: 'pending' } (marked, and finished by a job within a day). It is
     *  safe to call twice. Resolves with that status; rejects with reason 'expired' (sign in again) or 'failed'.
     *  For an Apple sign-in, Apple's token is revoked first, as Apple requires when an account is deleted; if that
     *  fails the account is deleted all the same. */
    async remove() {
      if (appleToken) await revokeAccessToken(auth, appleToken).catch(() => {})
      try {
        const { data } = await call(config.deleteAccount.name)
        if (data?.status !== 'deleted' && data?.status !== 'pending') throw new Error('unexpected answer')
        await leave()
        return data.status
      } catch (e) {
        if (e.code === 'functions/unauthenticated') await leave()
        throw Object.assign(new Error(e.code ?? String(e)), { reason: e.code === 'functions/unauthenticated' ? 'expired' : 'failed', detail: e.message })
      }
    },
    leave,
  }
}
