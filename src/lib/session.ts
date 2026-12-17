/** The signed-in Thapar user. The token is our own signed session, not the Google credential. */
export interface SessionUser {
  email: string
  name: string
}
export interface Session {
  token: string
  user: SessionUser
}

const KEY = 'sc_session'

export const session = {
  get(): Session | null {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? 'null')
    } catch {
      return null
    }
  },
  set(s: Session) {
    localStorage.setItem(KEY, JSON.stringify(s))
  },
  clear() {
    localStorage.removeItem(KEY)
  }
}
