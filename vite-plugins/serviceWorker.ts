import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import type { Plugin } from 'vite'
import { swSource } from '../src/pwa/serviceWorker.ts'

/** Every file under `dir`, as paths relative to it with `/` separators. */
function listFiles(dir: string): string[] {
  const out: string[] = []
  const walk = (d: string): void => {
    for (const name of readdirSync(d)) {
      const full = join(d, name)
      if (statSync(full).isDirectory()) walk(full)
      else out.push(relative(dir, full).split(sep).join('/'))
    }
  }
  walk(dir)
  return out
}

/**
 * Writes `sw.js` next to `index.html` at build time, listing every file of the build (bundle
 * output plus `public/`) for the offline cache. The version is a hash of those files, so a new
 * build makes the phone fetch the new files once and drop the old ones.
 */
export function owletServiceWorker(): Plugin {
  let publicDir = ''
  return {
    name: 'owlet-service-worker',
    apply: 'build',
    configResolved(config) {
      publicDir = config.publicDir
    },
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const hash = createHash('sha256')
        const files: string[] = []
        for (const [name, chunk] of Object.entries(bundle)) {
          files.push(name)
          hash.update(name)
          hash.update(chunk.type === 'chunk' ? chunk.code : chunk.source)
        }
        if (publicDir) {
          for (const name of listFiles(publicDir)) {
            files.push(name)
            hash.update(name)
            hash.update(readFileSync(join(publicDir, name)))
          }
        }
        files.sort()
        const version = hash.digest('hex').slice(0, 12)
        this.emitFile({ type: 'asset', fileName: 'sw.js', source: swSource(version, files) })
      },
    },
  }
}
