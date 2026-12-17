// Generates the PWA PNG icons (no image tools needed): dark tile, green ring, white dot.
import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'

function crc32(buf) {
  let c,
    crc = 0xffffffff
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    crc = (crc >>> 8) ^ c
  }
  return (crc ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}
function png(size) {
  const raw = Buffer.alloc(size * (size * 4 + 1))
  const c = size / 2,
    R = size * 0.27,
    w = size * 0.075,
    dot = size * 0.095
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x + 0.5 - c, y + 0.5 - c)
      let px = [11, 15, 20, 255]
      const ring = Math.max(0, 1 - Math.max(0, Math.abs(d - R) - w / 2))
      if (ring > 0) px = px.map((v, i) => (i === 3 ? 255 : Math.round(v + ([61, 220, 151][i] - v) * Math.min(1, ring))))
      const dd = Math.max(0, Math.min(1, dot - d + 0.5))
      if (dd > 0) px = px.map((v, i) => (i === 3 ? 255 : Math.round(v + ([233, 238, 243][i] - v) * dd)))
      raw.set(px, y * (size * 4 + 1) + 1 + x * 4)
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ])
}
for (const s of [192, 512]) writeFileSync(`public/icon-${s}.png`, png(s))
console.log('icons written')
