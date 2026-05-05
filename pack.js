import fs from 'node:fs'
import archiver from 'archiver'

const manifest = JSON.parse(fs.readFileSync('./src/manifest.json', 'utf8'))
const output = fs.createWriteStream(`./${manifest.id}-${manifest.version}.zip`)
const archive = archiver('zip', { zlib: { level: 9 } })

archive.pipe(output)
archive.file('./dist/main.js', { name: 'main.js' })
archive.file('./src/manifest.json', { name: 'manifest.json' })
archive.file('./README.md', { name: 'README.md' })
archive.file('./LICENSE', { name: 'LICENSE' })
archive.finalize()
