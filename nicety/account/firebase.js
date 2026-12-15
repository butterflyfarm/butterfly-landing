// The account-deletion page's way to Firebase: sign-in with Apple or Google, and the call that deletes the account.
// Bundled by nicety/build.mjs into /nicety/delete-account-firebase.js, which the page fetches only when the reader
// presses Continue. Nothing here runs on any other page.
import { initializeApp } from 'firebase/app'
import {
  GoogleAuthProvider, OAuthProvider, browserPopupRedirectResolver, browserSessionPersistence, deleteUser, getAdditionalUserInfo, initializeAuth,
  revokeAccessToken, signInWithPopup, signOut,
} from 'firebase/auth'
import { getFunctions, httpsCallable } from 'firebase/functions'

export function start(config) {
  const app = initializeApp(config.firebase)
  // the sign-in is kept for this tab only, and ends with it
  const auth = initializeAuth(app, { persistence: browserSessionPersistence, popupRedirectResolver: browserPopupRedirectResolver })
  const providers = {
    // No scopes are asked of Apple: no name, no email. (That holds while the Firebase project keeps "multiple
    // accounts per identity provider"; under "one account per email" Firebase asks Apple for both.)
    apple: () => new OAuthProvider('apple.com'),
    google: () => { const p = new GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); return p },
  }
  let appleToken = null // Apple's token for this sign-in, to hand back when the account is deleted
  const leave = () => { appleToken = null; return signOut(auth).catch(() => {}) }
  return {
    /** Signs the reader in, in a window of the provider's own. Resolves with the account's email, where there is one.
     *  Firebase makes an account for a sign-in it has not met. That is never the one the reader came to delete, so it
     *  is taken away again and they are signed out: rejects with reason 'new', whether or not taking it away worked. */
    async signIn(which) {
      let made = null
      try {
        const result = await signInWithPopup(auth, providers[which]()), { user } = result
        appleToken = which === 'apple' ? OAuthProvider.credentialFromResult(result)?.accessToken ?? null : null
        if (getAdditionalUserInfo(result)?.isNewUser) made = user
        else return { email: user.email ?? user.providerData.find((d) => d.email)?.email ?? null }
      } catch (e) {
        const reason = e.code === 'auth/popup-blocked' ? 'blocked'
          : ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'].includes(e.code) ? 'closed' : 'failed'
        throw Object.assign(new Error(e.code ?? String(e)), { reason, detail: e.message })
      }
      if (appleToken) await revokeAccessToken(auth, appleToken).catch(() => {})
      await deleteUser(made).catch((e) => console.error('Nicety account deletion: the empty account was not removed:', e.code ?? e))
      await leave()
      throw Object.assign(new Error('no account'), { reason: 'new' })
    },
    /** Deletes the signed-in account: Nicety's callable function `deleteAccount`, which takes nothing from the web
     *  and answers { status: 'deleted' } or { status: 'pending' } (marked, and finished by a job within a day). It is
     *  safe to call twice. Resolves with that status; rejects with reason 'expired' (sign in again) or 'failed'.
     *  For an Apple sign-in, Apple's token is revoked first, as Apple requires when an account is deleted; if that
     *  fails the account is deleted all the same. */
    async remove() {
      if (appleToken) await revokeAccessToken(auth, appleToken).catch(() => {})
      try {
        const { data } = await httpsCallable(getFunctions(app, config.deleteAccount.region), config.deleteAccount.name)()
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
