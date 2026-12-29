import test from 'node:test'
import assert from 'node:assert/strict'
import {networkMode, portError, connection, parseNetwork, previewNetwork, requestNetwork} from '../src/network.ts'

const active = {port: 8788, lan: false, address: '', addresses: ['192.168.1.42','10.0.0.24']}

test('network controls require a local server, mock controls require both preview attributes', () => {
  for (const hostname of ['127.0.0.1','localhost']) {
    const origin = {protocol:'http:', hostname}
    assert.equal(networkMode(origin,false,false,false),'local')
    assert.equal(networkMode(origin,true,false,false),null)
    assert.equal(networkMode(origin,true,true,false),null)
  }
  for (const url of ['http://192.168.1.42:8788','http://localhost.example.com','https://example.org/demo','file:///demo.html']) {
    const origin = new URL(url)
    assert.equal(networkMode(origin,false,false,false),null)
    assert.equal(networkMode(origin,false,false,true),null)
    assert.equal(networkMode(origin,true,true,false),null)
    assert.equal(networkMode(origin,true,true,true),'preview')
  }
})

test('network port only accepts user ports that browsers allow', () => {
  for (const port of ['1024','8788','65535']) assert.equal(portError(port),'')
  for (const port of ['','-1024','1023','65536','0x2260','1e04','08788','8788.9',' 8788','6000','6668','10080']) {
    assert.ok(portError(port))
    assert.equal(connection(port,false,'',[]),null)
  }
})

test('a LAN connection must select an offered, private IPv4 address', () => {
  for (const address of ['172.16.0.1','172.31.254.1',...active.addresses]) {
    assert.deepEqual(connection('8788',true,address,[address]),{port:8788,lan:true,address})
    assert.equal(connection('8788',true,address,[]),null)
  }
  for (const address of ['', '0.0.0.0','::1','127.0.0.1','172.32.0.1','10.300.1.1','10.0.1.02','192.168.1.1@host']) {
    assert.equal(connection('8788',true,address,[address]),null)
    assert.equal(parseNetwork({...active,addresses:[address]}),null)
  }
  assert.deepEqual(connection('8788',false,active.addresses[0],[]),{port:8788,lan:false,address:''})
})

test('invalid network responses are discarded while a disconnected LAN adapter can be turned off', () => {
  assert.deepEqual(parseNetwork(active),active)
  const gone = {...active,lan:true,address:'172.16.0.1',addresses:[]}
  assert.deepEqual(parseNetwork(gone),gone)
  for (const bad of [null,{}, {...active,lan:'false'},{...active,address:'10.0.0.1'},
    {...active,lan:true},{...active,port:'8788'},{...active,port:1234.5},{...active,addresses:'10.0.0.1'}]) {
    assert.equal(parseNetwork(bad),null)
  }
})

test('simulated settings never call the server or persist after the preview session', async t => {
  const fetch = t.mock.method(globalThis,'fetch',()=>{ throw new Error('Unexpected request') })
  const mock = previewNetwork()
  assert.deepEqual(await mock(),active)
  await assert.rejects(mock(connection('8787',false,'',[])),/busy/)
  assert.deepEqual(await mock(),active)
  await mock(connection('9000',true,active.addresses[0],active.addresses))
  assert.equal((await mock()).port,9000)
  assert.deepEqual(await previewNetwork()(),active)
  assert.equal(fetch.mock.callCount(),0)
})

test('network settings use same-origin JSON with the required header and verify acknowledgements', async t => {
  const updated = connection('9999',true,active.addresses[0],active.addresses)
  const fetch = t.mock.method(globalThis,'fetch',async (_,opts)=>Response.json({...active,...JSON.parse(opts.body ?? '{}')}))
  assert.deepEqual(await requestNetwork(),active)
  assert.deepEqual(await requestNetwork(updated),{...active,...updated})
  for (const [i,call] of fetch.mock.calls.entries()) {
    const [url,opts]=call.arguments
    assert.equal(url,'/settings/network')
    assert.equal(opts.method,i?'POST':'GET')
    assert.equal(opts.headers['X-Companion'],'1')
    assert.equal(opts.mode,'same-origin')
    assert.equal(opts.redirect,'error')
    assert.equal(opts.cache,'no-store')
    assert.equal(opts.body,i?JSON.stringify(updated):undefined)
    if (i) assert.equal(opts.headers['Content-Type'],'application/json')
  }
  fetch.mock.mockImplementation(async ()=>Response.json(active))
  await assert.rejects(requestNetwork(updated),/offline/)
  fetch.mock.mockImplementation(async ()=>Response.json({error:'busy'},{status:409}))
  await assert.rejects(requestNetwork(updated),/busy/)
})
