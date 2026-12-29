# 小程序请求与会话

在 frontend 目录执行 `npm ci`、`npm run typecheck` 和 `npm test`。测试通过模拟 wx 接口验证请求和会话逻辑，无需启动后端。当前首页仅提供匿名健康检查。

## 页面接入

- 从 `miniprogram/services/session.ts` 引入 login、logout、request、getSession 和 onSessionChange。用户点击登录时调用 `await login()`，登录凭证由 wx.login 获取。首次启动无本地会话时等待用户操作。
- 页面调用 `await request<GroupPage>('/me/groups', { data: { pageSize: 20 } })`，成功返回响应体中的 data。GroupPage 由调用方定义。HTTP 错误读取 ApiError.status，业务错误读取 ApiError.code 和 message。无网络响应时 status 为 0。
- 需防重的写入通过 options.idempotencyKey 传原请求标识。聊天消息在 data 中携带 clientMessageID。会话恢复后仅自动重试 GET 一次。写入结果未知时先核实原请求，不自动重放。
- 从 `miniprogram/api/campus.ts` 引入 verifyCampus。将模拟授权结果传入 `verifyCampus(campusAuthCode)`，取消时传 null。校园认证状态以接口返回为准。
- 主动退出调用 `await logout()`。即使服务端未确认注销，本地也保持退出。调用方需展示失败提示。仅在后续手动登录成功后恢复登录。
- 实时通信模块可用 getSession() 读取初始会话，并用 onSessionChange(listener) 监听变化，收到 null 时断开连接，令牌更新时重新鉴权。返回值用于取消监听。勿在日志中输出令牌或临时授权码。

## 联调

`miniprogram/api/http.ts` 的 baseUrl 沿用开发者工具本机地址。真机联调应改用已配置的 HTTPS 合法域名，保留 /api/v1 前缀。七天滑动有效期由服务端维护。真实登录和退出联调依赖后端会话接口、微信 AppID 和相应环境配置。
