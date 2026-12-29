import type { ApiResponse } from '../models/api'

const baseUrl = 'http://127.0.0.1:8080/api/v1'

export function checkBackend(): Promise<boolean> {
  return new Promise(resolve => {
    wx.request<ApiResponse<{ status: string }>>({
      url: baseUrl + '/health',
      timeout: 5000,
      success: ({ statusCode, data }) => resolve(
        statusCode === 200 && data?.code === 0 && data.data?.status === 'UP'
      ),
      fail: () => resolve(false)
    })
  })
}
