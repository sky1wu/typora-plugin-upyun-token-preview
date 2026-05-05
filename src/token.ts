export interface UpyunTokenSettings {
  domains: string
  secret: string
  ttl: number
  scheme: 'https' | 'http'
}

const IMAGE_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'png',
  'gif',
  'webp',
  'avif',
  'svg',
  'bmp',
  'ico',
])

export const DEFAULT_SETTINGS: UpyunTokenSettings = {
  domains: '',
  secret: '',
  ttl: 600,
  scheme: 'https',
}

export function normalizeDomains(domains: string): string[] {
  return String(domains || '')
    .split(/[,\r\n]+/)
    .map(domain => domain.trim().toLowerCase())
    .map(domain => domain.replace(/^https?:\/\//i, ''))
    .map(domain => domain.replace(/^\/\//, ''))
    .map(domain => domain.replace(/\/.*$/, ''))
    .filter(Boolean)
}

export function signUrl(value: string, settings: UpyunTokenSettings, now = Math.floor(Date.now() / 1000)): string {
  const secret = String(settings.secret || '').trim()
  if (!secret) return value

  const scheme = settings.scheme === 'http' ? 'http' : 'https'
  const domains = normalizeDomains(settings.domains)
  const url = parsePreviewUrl(value, domains, scheme)
  if (!url) return value

  const ttl = Math.max(1, Number.parseInt(String(settings.ttl || 600), 10) || 600)
  const expiresAt = now + ttl
  const signature = md5(`${secret}&${expiresAt}&${url.pathname}`).slice(12, 20)

  url.protocol = `${scheme}:`
  url.searchParams.delete('_upt')
  url.searchParams.append('_upt', `${signature}${expiresAt}`)

  return url.toString()
}

export function stripToken(value: string): string {
  if (!value || !value.includes('_upt=')) return value

  return value.replace(/(https?:)?\/\/[^\s"'<>)]*?_upt=[^\s"'<>)]*/g, raw => {
    try {
      const prefix = raw.startsWith('//') ? 'https:' : ''
      const url = new URL(prefix + raw)
      url.searchParams.delete('_upt')
      const cleaned = url.toString()
      return raw.startsWith('//') ? cleaned.replace(/^https:/, '') : cleaned
    } catch (err) {
      return raw
    }
  })
}

export function signSrcset(value: string, settings: UpyunTokenSettings): string {
  return String(value || '')
    .split(',')
    .map(item => {
      const trimmed = item.trim()
      if (!trimmed) return trimmed
      const [url, ...descriptors] = trimmed.split(/\s+/)
      return [signUrl(url, settings), ...descriptors].join(' ')
    })
    .join(', ')
}

function parsePreviewUrl(value: string, domains: string[], scheme: string): URL | null {
  const rawUrl = String(value || '').trim()
  if (!rawUrl) return null

  let url: URL

  try {
    if (/^https?:\/\//i.test(rawUrl)) {
      url = new URL(rawUrl)
    } else if (rawUrl.startsWith('//')) {
      url = new URL(`${scheme}:${rawUrl}`)
    } else if (rawUrl.includes('/')) {
      url = new URL(`${scheme}://${rawUrl}`)
    } else {
      return null
    }
  } catch (err) {
    return null
  }

  const hostname = url.hostname.toLowerCase()
  if (domains.length > 0 && !domains.includes(hostname)) return null
  if (!isImagePath(url.pathname)) return null

  return url
}

function isImagePath(pathname: string): boolean {
  const match = String(pathname || '').match(/\.([a-z0-9]+)$/i)
  return Boolean(match && IMAGE_EXTENSIONS.has(match[1].toLowerCase()))
}

function md5(input: string): string {
  const bytes = utf8Bytes(input)
  const bitLength = bytes.length * 8
  bytes.push(0x80)
  while (bytes.length % 64 !== 56) bytes.push(0)

  for (let i = 0; i < 8; i++) {
    bytes.push(Math.floor(bitLength / 2 ** (8 * i)) & 0xff)
  }

  let a0 = 0x67452301
  let b0 = 0xefcdab89
  let c0 = 0x98badcfe
  let d0 = 0x10325476

  const s = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
  ]
  const k = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0)

  for (let chunk = 0; chunk < bytes.length; chunk += 64) {
    const m = Array.from({ length: 16 }, (_, i) => {
      const index = chunk + i * 4
      return (bytes[index] | (bytes[index + 1] << 8) | (bytes[index + 2] << 16) | (bytes[index + 3] << 24)) >>> 0
    })

    let a = a0
    let b = b0
    let c = c0
    let d = d0

    for (let i = 0; i < 64; i++) {
      let f: number
      let g: number

      if (i < 16) {
        f = (b & c) | (~b & d)
        g = i
      } else if (i < 32) {
        f = (d & b) | (~d & c)
        g = (5 * i + 1) % 16
      } else if (i < 48) {
        f = b ^ c ^ d
        g = (3 * i + 5) % 16
      } else {
        f = c ^ (b | ~d)
        g = (7 * i) % 16
      }

      const temp = d
      d = c
      c = b
      b = add32(b, rotateLeft(add32(add32(a, f), add32(k[i], m[g])), s[i]))
      a = temp
    }

    a0 = add32(a0, a)
    b0 = add32(b0, b)
    c0 = add32(c0, c)
    d0 = add32(d0, d)
  }

  return [a0, b0, c0, d0].map(toHexLE).join('')
}

function utf8Bytes(input: string): number[] {
  return Array.from(new TextEncoder().encode(input))
}

function add32(a: number, b: number): number {
  return (a + b) >>> 0
}

function rotateLeft(value: number, shift: number): number {
  return ((value << shift) | (value >>> (32 - shift))) >>> 0
}

function toHexLE(value: number): string {
  return [0, 8, 16, 24]
    .map(shift => ((value >>> shift) & 0xff).toString(16).padStart(2, '0'))
    .join('')
}
