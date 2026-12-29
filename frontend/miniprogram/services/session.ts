import { ApiError, send } from '../api/http'
import type { RequestOptions } from '../api/http'

export type CampusStatus = 'UNVERIFIED' | 'PENDING' | 'VERIFIED' | 'REJECTED'
export interface LoginResult {
  userID: string
  accountStatus: string
  campusStatus: CampusStatus
  accessToken: string
  expiresIn: number
}

const storageKey = 'pinfriends.session'
type Session = Pick<LoginResult, 'userID' | 'accessToken'>
type SessionListener = (session: Readonly<Session> | null) => void

function restore(): Session | null {
  try {
    const saved = wx.getStorageSync(storageKey)
    if (!saved?.loggedOut && typeof saved?.accessToken === 'string' && saved.accessToken &&
        typeof saved.userID === 'string' && saved.userID) {
      return { userID: saved.userID, accessToken: saved.accessToken }
    }
  } catch {
    // 无法读取本地记录时，等待用户手动登录。
  }
  return null
}

let current = restore()
let generation = 0
let pending: Promise<LoginResult> | undefined
const listeners = new Set<SessionListener>()

export function onSessionChange(listener: SessionListener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getSession(): Readonly<Session> | null {
  return current
}

function save(session: Session | null, loggedOut = false) {
  try {
    wx.setStorageSync(storageKey, session ?? { loggedOut })
  } catch {
    // 持久化失败时不能让重启后的客户端继续使用旧令牌。
    session = null
    wx.removeStorageSync(storageKey)
    throw new ApiError(-1, '会话存储失败，请重新登录')
  } finally {
    current = session
    listeners.forEach(listener => {
      try {
        listener(session)
      } catch {
        // 单个订阅方异常不能阻断注销请求或其他订阅方。
      }
    })
  }
}

function requireGeneration(id: number) {
  if (id !== generation) throw new ApiError(401, '登录状态已变更')
}

async function authenticate(id: number, previous?: Session): Promise<LoginResult> {
  const code = await new Promise<string>((resolve, reject) => {
    wx.login({
      success: res => res.code ? resolve(res.code) : reject(new ApiError(-1, '微信登录凭证为空')),
      fail: () => reject(new ApiError(-1, '微信登录失败'))
    })
  })
  requireGeneration(id)
  const result = await send<LoginResult>('/sessions/wechat', { method: 'POST', data: { code } })
  requireGeneration(id)
  if (!result?.userID || !result.accessToken || (previous && previous.userID !== result.userID)) {
    throw new ApiError(401, '登录信息无效，请手动登录')
  }
  save({ userID: result.userID, accessToken: result.accessToken })
  return result
}

function startLogin(previous?: Session): Promise<LoginResult> {
  if (pending) return pending
  const id = generation
  pending = authenticate(id, previous).catch(error => {
    if (previous && id === generation) {
      save(null)
      wx.showToast({ title: '登录已失效，请手动登录', icon: 'none' })
    }
    throw error
  }).finally(() => {
    if (id === generation) pending = undefined
  })
  return pending
}

// 由用户手动触发。滑动过期由服务端判断，不按签发时的 expiresIn 强制退出。
export function login(): Promise<LoginResult> {
  if (pending) return pending
  generation++
  return startLogin()
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const session = current
  if (!session) throw new ApiError(401, '请先登录')
  const id = generation
  try {
    const result = await send<T>(path, options, session.accessToken)
    requireGeneration(id)
    return result
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error
    requireGeneration(id)
    // 迟到的 401 可能来自已经失效的旧令牌，复用本轮已完成的登录。
    if (current === session) await startLogin(session)
    requireGeneration(id)
    if (!current || (options.method ?? 'GET') !== 'GET') throw error
    const refreshed = current
    try {
      const result = await send<T>(path, options, refreshed.accessToken)
      requireGeneration(id)
      return result
    } catch (retryError) {
      if (retryError instanceof ApiError && retryError.status === 401 &&
          generation === id && current === refreshed) {
        save(null)
        wx.showToast({ title: '请手动登录', icon: 'none' })
      }
      throw retryError
    }
  }
}

export async function logout(): Promise<{ loggedOut: boolean }> {
  const token = current?.accessToken
  generation++
  pending = undefined
  save(null, true)
  if (!token) return { loggedOut: true }
  try {
    return await send<{ loggedOut: boolean }>('/sessions/current', { method: 'DELETE' }, token)
  } catch (error) {
    const status = error instanceof ApiError ? error.status : 0
    throw new ApiError(status || -1, '已在本地退出，服务端注销尚未确认', status)
  }
}
