import { checkBackend } from '../../api/health'

Page({
  data: { loading: false, message: '尚未检测' },
  async check() {
    if (this.data.loading) return
    this.setData({ loading: true, message: '正在连接…' })
    const online = await checkBackend()
    this.setData({ loading: false, message: online ? '后端连接正常' : '未连接，请检查本机 8080 端口' })
  }
})
