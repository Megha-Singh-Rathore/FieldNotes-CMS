import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const html = readFileSync(new URL('./index.html', import.meta.url))
const fail = (status, message) => { throw Object.assign(new Error(message), {status}) }
const templates = { Hero: 'heading', Paragraph: 'body', Quote: 'quotation', Code: 'source' }

function layout(input) {
  if (!Array.isArray(input?.blocks) || !input.blocks.length || input.blocks.length > 50)
    fail(422, 'Provide 1 to 50 blocks')
  const items = {}
  const main = input.blocks.map((block, i) => {
    const type = block?.type
    if (typeof type !== 'string' || !Object.hasOwn(templates, type) || (i === 0) !== (type === 'Hero'))
      fail(422, 'Start with one Hero followed by Paragraph, Code or Quote blocks')
    const value = block.text
    if (typeof value !== 'string' || !value.trim() || value.length > (i ? 8000 : 150))
      fail(422, 'Check empty or oversized fields')
    const id = 'block-' + i
    items[id] = {template: type, fields: {[templates[type]]: {value}}}
    return {componentName: type, dataSource: id}
  })
  return {placeholders: {main}, items}
}

export function app(file = ':memory:') {
  const db = new DatabaseSync(file)
  db.exec(`CREATE TABLE IF NOT EXISTS revisions(
    slug TEXT, version INTEGER, content TEXT NOT NULL, PRIMARY KEY(slug,version));
    CREATE TABLE IF NOT EXISTS live(slug TEXT PRIMARY KEY, version INTEGER,
    FOREIGN KEY(slug,version) REFERENCES revisions(slug,version));`)
  const latest = db.prepare('SELECT max(version) AS version FROM revisions WHERE slug=?')
  const live = db.prepare('SELECT version FROM live WHERE slug=?')
  const get = db.prepare('SELECT content FROM revisions WHERE slug=? AND version=?')
  const server = createServer(async (req,res) => {
    function json(data, status=200) {
      res.writeHead(status, {'Content-Type':'application/json','Cache-Control':'no-store'})
      res.end(JSON.stringify(data))
    }
    try {
      const host = '127.0.0.1:' + server.address().port
      if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== 'http://' + host))
        fail(403, 'Local access only')
      const path = req.url.split('?')[0]
      if (req.method === 'GET' && path === '/') {
        res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'})
        return res.end(html)
      }
      if (req.method === 'GET' && path === '/api/posts')
        return json(db.prepare('SELECT slug,version FROM live ORDER BY slug').all())
      const route = path.match(/^\/api\/(draft|posts|publish)\/([a-z0-9][a-z0-9-]{0,79})$/)
      if (!route) fail(404,'Unknown route or invalid slug')
      const [,action,slug] = route
      if (req.method === 'GET' && action !== 'publish') {
        const version = action === 'posts' ? live.get(slug)?.version : latest.get(slug).version
        if (!version) fail(404,'No such version')
        return json({slug,version,...JSON.parse(get.get(slug,version).content)})
      }
      if (req.method !== 'POST' || action === 'posts') fail(405,'Unsupported method')
      if (req.headers['content-type'] !== 'application/json') fail(415,'Send JSON')
      let size=0
      const chunks=[]
      for await (const chunk of req) {
        if ((size += chunk.length)>131072) fail(413,'Limit is 128 KiB')
        chunks.push(chunk)
      }
      const data = JSON.parse(Buffer.concat(chunks).toString())
      const current = latest.get(slug).version ?? 0
      if (data?.version !== current) fail(409,'Version conflict. Load the latest draft first.')
      if (action === 'publish') {
        if (!current) fail(404,'Save a draft first')
        db.prepare('INSERT OR REPLACE INTO live VALUES (?,?)').run(slug,current)
        return json({slug,version:current})
      }
      const content = layout(data)
      db.prepare('INSERT INTO revisions VALUES (?,?,?)').run(slug,current+1,JSON.stringify(content))
      json({slug,version:current+1,...content},201)
    } catch (e) {
      if (e instanceof SyntaxError) return json({error:'Malformed JSON'},400)
      json({error:e.status ? e.message : 'Storage error'},e.status || 500)
    }
  })
  server.on('close',()=>db.close())
  return server
}

if (import.meta.main) {
  app(join(homedir(),'.fieldnotes.sqlite')).listen(3100,'127.0.0.1',()=>{
    console.log('http://127.0.0.1:3100')
  })
}
