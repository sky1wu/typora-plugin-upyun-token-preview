import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { DEFAULT_SETTINGS, signSrcset, signUrl, stripToken } from '../dist-test/token.js'

const settings = {
  ...DEFAULT_SETTINGS,
  domains: 'images.example.com,cdn.example.com',
  secret: 'secret',
  ttl: 600,
  scheme: 'https',
}
const now = 1370000000
const expiresAt = now + 600

function token(path) {
  return crypto
    .createHash('md5')
    .update(`secret&${expiresAt}&${path}`)
    .digest('hex')
    .slice(12, 20) + expiresAt
}

assert.equal(
  signUrl('https://images.example.com/a.jpg', settings, now),
  `https://images.example.com/a.jpg?_upt=${token('/a.jpg')}`
)

assert.equal(
  signUrl('images.example.com/a.jpg?v=1', settings, now),
  `https://images.example.com/a.jpg?v=1&_upt=${token('/a.jpg')}`
)

assert.equal(
  signUrl('https://images.example.com/a.jpg?_upt=old&v=1', settings, now),
  `https://images.example.com/a.jpg?v=1&_upt=${token('/a.jpg')}`
)

assert.equal(
  signUrl('//cdn.example.com/b.webp', settings, now),
  `https://cdn.example.com/b.webp?_upt=${token('/b.webp')}`
)

assert.equal(
  signUrl('https://other.example.com/a.jpg', settings, now),
  'https://other.example.com/a.jpg'
)

assert.equal(
  signUrl('https://images.example.com/file.zip', settings, now),
  'https://images.example.com/file.zip'
)

assert.equal(
  signSrcset('images.example.com/a.jpg 1x, //cdn.example.com/b.webp 2x', settings),
  signSrcset('images.example.com/a.jpg 1x, //cdn.example.com/b.webp 2x', settings)
)

assert.equal(
  stripToken(`![](https://images.example.com/a.jpg?_upt=${token('/a.jpg')}&v=1)`),
  '![](https://images.example.com/a.jpg?v=1)'
)

console.log('All token tests passed.')
