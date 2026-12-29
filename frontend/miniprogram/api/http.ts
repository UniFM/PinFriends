import type { ApiResponse } from '../models/api'

// 开发者工具本机地址。部署时改为已配置的 HTTPS 合法域名。
const baseUrl = 'http://127.0.0.1:8080/api/v1'

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  data?: Record<string, unknown>
  idempotencyKey?: string
  timeout?: number
}

export class ApiError extends Error {
  constructor(public readonly code: number, message: string, public readonly status = 0) {
    super(message)
    this.name = 'ApiError'
  }
}

// 仅供 API 和会话层使用。页面通过 request() 发起受保护的请求。
export function send<T>(path: string, options: RequestOptions = {}, token?: string): Promise<T> {
  return new Promise((resolve, reject) => {
    if (!path.startsWith('/') || path.startsWith('//')) {
      throw new Error('请使用以 / 开头的接口相对路径')
    }
    const header: Record<string, string> = { 'Content-Type': 'application/json' }
    if (token) header.Authorization = 'Bearer ' + token
    const key = options.idempotencyKey
    if (key !== undefined) {
      if (!key.trim() || key.length > 64 || /[\r\n]/.test(key)) throw new Error('无效的幂等标识')
      header['Idempotency-Key'] = key
    }

    wx.request<ApiResponse<T>>({
      url: baseUrl + path,
      method: options.method ?? 'GET',
      header,
      data: options.data,
      timeout: options.timeout ?? 10000,
      success({ statusCode, data }) {
        if (statusCode < 200 || statusCode >= 300) {
          reject(new ApiError(statusCode, data?.msg || '请求失败', statusCode))
        } else if (typeof data?.code !== 'number' || !('data' in data)) {
          reject(new ApiError(-1, '响应格式错误', statusCode))
        } else if (data.code !== 0) {
          reject(new ApiError(data.code, data.msg, statusCode))
        } else {
          resolve(data.data)
        }
      },
      fail: () => reject(new ApiError(-1, '网络请求失败，请检查连接'))
    })
  })
}
