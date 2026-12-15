import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {app} from './server.mjs'

async function fixture(t) {
  const server=app().listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  return (path,data)=>fetch('http://127.0.0.1:'+server.address().port+path,
    data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})
}
const draft=(version,text)=>({version,blocks:[{type:'Hero',text},{type:'Code',text:'const x = 1'}]})

test('published layout stays pinned until explicitly promoted',async t=>{
  const request=await fixture(t)
  assert.equal((await request('/')).status,200)
  assert.equal((await request('/api/draft/demo',draft(0,'First'))).status,201)
  assert.equal((await request('/api/posts/demo')).status,404)
  await request('/api/publish/demo',{version:1})
  await request('/api/draft/demo',draft(1,'Second'))
  const doc=await (await request('/api/posts/demo')).json()
  const hero=doc.placeholders.main[0]
  assert.equal(doc.items[hero.dataSource].fields.heading.value,'First')
  assert.equal((await request('/api/publish/demo',{version:1})).status,409)
  await request('/api/publish/demo',{version:2})
  assert.deepEqual(await (await request('/api/posts')).json(),[{slug:'demo',version:2}])
})
test('only one competing writer succeeds',async t=>{
  const request=await fixture(t)
  const results=await Promise.all(['one','two'].map(s=>request('/api/draft/post',draft(0,s))))
  assert.deepEqual(results.map(r=>r.status).sort(),[201,409])
})
test('invalid fields and unsupported templates are rejected',async t=>{
  const request=await fixture(t)
  for(const blocks of [[],[{type:'Hero',text:' '}],[{type:'Script',text:'x'}],Array(2).fill({type:'Hero',text:'x'})])
    assert.equal((await request('/api/draft/post',{version:0,blocks})).status,422)
})
