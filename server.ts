import fs from 'node:fs'
import path from 'node:path'
import cookieParser from 'cookie-parser'
import express from 'express'
import { router } from './server/routes'

const PORT = Number(process.env.PORT ?? 3000)
const IS_PROD = process.env.NODE_ENV === 'production'
const ROOT = import.meta.dirname
const DIST_DIR = path.join(ROOT, 'dist')

async function start() {
  const app = express()
  app.use(cookieParser())
  app.use(express.json({ limit: '2mb' }))

  app.use(router)

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite')
    const vite = await createViteServer({
      configFile: path.join(ROOT, 'vite.config.ts'),
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    })
    app.use(vite.middlewares)
  } else {
    app.use(express.static(DIST_DIR))
    app.get('/{*splat}', (_req, res) => {
      const indexHtml = path.join(DIST_DIR, 'index.html')
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml)
      } else {
        res.status(503).send('Frontend build not found. Run npm run build.')
      }
    })
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Ustad listening on http://0.0.0.0:${PORT}`)
  })
}

start().catch((err) => {
  console.error('Failed to start Ustad server:', err)
  process.exit(1)
})
