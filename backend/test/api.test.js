// Run with: npm test   (needs no database - it checks validation and error handling)
const test = require('node:test')
const assert = require('node:assert')
const app = require('../index')

let server, base
test.before(async () => {
    server = app.listen(0)
    base = `http://127.0.0.1:${server.address().port}`
})
test.after(() => server.close())

const post = (body) =>
    fetch(`${base}/attendance`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

test('GET /health answers', async () => {
    const res = await fetch(`${base}/health`)
    assert.strictEqual(res.status, 200)
    assert.strictEqual((await res.json()).ok, true)
})

test('empty body is rejected with 400', async () => {
    assert.strictEqual((await post([])).status, 400)
    assert.strictEqual((await post({ name: 'x' })).status, 400)
})

test('invalid record is rejected with 400 (bad status)', async () => {
    const res = await post([{ name: 'Asha', attended_time: 25, status: 'Maybe' }])
    assert.strictEqual(res.status, 400)
})

test('negative time is rejected with 400', async () => {
    const res = await post([{ name: 'Asha', attended_time: -3, status: 'Present' }])
    assert.strictEqual(res.status, 400)
})

test('valid record while the database is down gives 503, not a fake success', async () => {
    const res = await post([{ name: 'Asha', attended_time: 25.3, status: 'Present' }])
    assert.strictEqual(res.status, 503)
})
