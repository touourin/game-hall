import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import type { Plugin } from 'vite'

// Publish one immutable, lazy-loaded scene. Vite dev serves the same document
// directly so HTML transforms don't rewrite the game's inline scripts.
export function deepwildScene(): Plugin {
  const moduleId = 'virtual:deepwild-scene'
  const route = '/assets/deepwild-dev.html'
  const { buildPage } = createRequire(import.meta.url)('../../deepwild/build.cjs') as {
    buildPage: (hall: boolean) => string
  }
  let building = false
  return {
    name: 'deepwild-scene',
    configResolved(config) { building = config.command === 'build' },
    resolveId(id) { if (id === moduleId) return '\0' + id },
    load(id) {
      if (id !== '\0' + moduleId) return
      if (!building) return `export default '${route}'`
      const source = buildPage(true)
      const digest = createHash('sha256').update(source).digest('hex').slice(0, 16)
      const fileName = `assets/deepwild-${digest}.html`
      this.emitFile({ type: 'asset', fileName, source })
      return `export default '/${fileName}'`
    },
    configureServer(server) {
      server.middlewares.use(route, (_req, res) => {
        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        res.setHeader('Cache-Control', 'no-store')
        res.end(buildPage(true))
      })
    },
  }
}
