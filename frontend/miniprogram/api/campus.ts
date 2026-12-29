import { request } from '../services/session'
import type { CampusStatus } from '../services/session'

export async function verifyCampus(campusAuthCode: string | null) {
  if (campusAuthCode === null) return null // 用户取消授权
  if (!campusAuthCode.trim()) throw new Error('校园授权码不能为空')
  return request<{ campusStatus: CampusStatus; reason: string | null }>(
    '/me/campus-verifications', { method: 'POST', data: { campusAuthCode } }
  )
}
