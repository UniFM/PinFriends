const { test, beforeEach, after } = require('node:test')
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { mkdtempSync, rmSync } = require('node:fs')
const path = require('node:path')
const out = mkdtempSync(path.join(require('node:os').tmpdir(), 'pinfriends-test-'))
after(() => rmSync(out, { recursive: true, force: true }))
execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '--outDir', out], {
  cwd: path.resolve(__dirname, '..'), stdio: 'inherit'
})

let session, saved, requests, logins, notices
function reload() {
  const file = path.join(out, 'services/session.js')
  delete require.cache[file]
  session = require(file)
}
function reply(req, status, data = null) {
  req.success({ statusCode: status, data: { data, msg: 'test', code: status === 200 ? 0 : status } })
}
function signed(req, accessToken = 'new') {
  reply(req, 200, { userID: 'U1', accessToken, expiresIn: 604800, campusStatus: 'PENDING', accountStatus: 'ACTIVE' })
}
const tick = () => new Promise(resolve => setImmediate(resolve))
beforeEach(() => {
  saved = { userID: 'U1', accessToken: 'old' }
  requests = []
  logins = notices = 0
  global.wx = {
    getStorageSync: () => saved,
    setStorageSync: (_, value) => { saved = value },
    removeStorageSync: () => { saved = undefined },
    request: req => requests.push(req),
    login: req => { logins++; req.success({ code: 'wx-code' }) },
    showToast: () => { notices++ }
  }
  reload()
})

test('匿名健康检查不触发登录，首次使用需手动登录', async () => {
  saved = undefined
  reload()
  const health = require(path.join(out, 'api/health.js')).checkBackend()
  assert.equal(requests[0].header.Authorization, undefined)
  reply(requests[0], 200, { status: 'UP' })
  assert.equal(await health, true)
  await assert.rejects(session.request('/me/groups'), { code: 401 })
  assert.equal(logins, 0)
  const result = session.login()
  await tick()
  assert.match(requests[1].url, /api\/v1\/sessions\/wechat$/)
  assert.equal(requests[1].method, 'POST')
  assert.deepEqual(requests[1].data, { code: 'wx-code' })
  signed(requests[1])
  assert.equal((await result).campusStatus, 'PENDING')
  reload()
  assert.equal(session.getSession().accessToken, 'new')
})

test('并发和迟到的 401 共用一次登录，仅恢复 GET', async () => {
  const calls = Promise.all([1,2,3].map(() => session.request('/me/groups')))
  reply(requests[0], 401)
  reply(requests[1], 401)
  await tick()
  signed(requests[3])
  await tick()
  reply(requests[2], 401)
  await tick()
  assert.equal(logins, 1)
  assert.equal(requests.length, 7)
  for (const req of requests.slice(4)) {
    assert.equal(req.header.Authorization, 'Bearer new')
    reply(req, 200, 'ok')
  }
  assert.deepEqual(await calls, ['ok','ok','ok'])
})

test('写操作传递幂等标识，401 后不自动重放', async () => {
  const write = session.request('/groups', { method: 'POST', idempotencyKey: 'ID1' })
  assert.equal(requests[0].header['Idempotency-Key'], 'ID1')
  reply(requests[0], 401)
  await tick()
  signed(requests[1])
  await assert.rejects(write, { status: 401 })
  assert.equal(requests.length, 2)
})

test('403、网络错误和业务错误不触发静默登录', async () => {
  for (const code of [403, -1, 409]) {
    const task = session.request('/groups')
    const req = requests.at(-1)
    if (code === -1) req.fail()
    else if (code === 409) req.success({ statusCode: 200, data: { code, msg: 'conflict', data: null } })
    else reply(req, code)
    await assert.rejects(task, { code })
  }
  assert.equal(logins, 0)
})

test('恢复查询再次遇到 401 不循环', async () => {
  const task = session.request('/groups')
  reply(requests[0], 401)
  await tick()
  signed(requests[1])
  await tick()
  reply(requests[2], 401)
  await assert.rejects(task, { status: 401 })
  assert.equal(logins, 1)
  assert.equal(session.getSession(), null)
})

test('静默登录失败后提示手动登录', async () => {
  const task = session.request('/groups')
  reply(requests[0], 401)
  await tick()
  reply(requests[1], 403)
  await assert.rejects(task, { status: 403 })
  await assert.rejects(session.request('/groups'), { code: 401 })
  assert.equal(notices, 1)
  assert.equal(logins, 1)
})

test('退出优先于在途登录，注销超时仍保持本地退出', async () => {
  const changes = []
  session.onSessionChange(value => changes.push(value))
  const task = session.request('/groups')
  reply(requests[0], 401)
  await tick()
  const logout = session.logout()
  assert.equal(requests[2].method, 'DELETE')
  assert.equal(requests[2].header.Authorization, 'Bearer old')
  assert.match(requests[2].url, /sessions\/current$/)
  requests[2].fail()
  await assert.rejects(logout, /注销尚未确认/)
  signed(requests[1])
  await assert.rejects(task, /登录状态已变更/)
  assert.deepEqual(changes, [null])
  assert.equal(saved.loggedOut, true)
  reload()
  await assert.rejects(session.request('/groups'), { code: 401 })
  assert.equal(logins, 1)
  const manual = session.login()
  await tick()
  signed(requests[3])
  await manual
  assert.equal(saved.accessToken, 'new')
  assert.ok(!saved.loggedOut)
})

test('取消校园授权不发请求，授权后仅提交校园码', async () => {
  const { verifyCampus } = require(path.join(out, 'api/campus.js'))
  assert.equal(await verifyCampus(null), null)
  assert.equal(requests.length, 0)
  const task = verifyCampus('campus-code')
  assert.deepEqual(requests[0].data, { campusAuthCode: 'campus-code' })
  assert.match(requests[0].url, /me\/campus-verifications$/)
  assert.equal(requests[0].header.Authorization, 'Bearer old')
  reply(requests[0], 200, { campusStatus: 'REJECTED', reason: '非在校学生' })
  assert.equal((await task).campusStatus, 'REJECTED')
})

test('静默登录时微信账号已改变，不恢复原账号请求', async () => {
  const task = session.request('/me/groups')
  reply(requests[0], 401)
  await tick()
  reply(requests[1], 200, { userID: 'U2', accessToken: 'another' })
  await assert.rejects(task, /手动登录/)
  assert.equal(requests.length, 2)
  assert.equal(session.getSession(), null)
})

test('主动退出成功，重复退出不再发起请求', async () => {
  const task = session.logout()
  assert.equal(session.getSession(), null)
  reply(requests[0], 200, { loggedOut: true })
  assert.deepEqual(await task, { loggedOut: true })
  assert.deepEqual(await session.logout(), { loggedOut: true })
  assert.equal(requests.length, 1)
  assert.equal(saved.loggedOut, true)
})
