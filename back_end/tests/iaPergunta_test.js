const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')

const base = path.resolve(__dirname, '..')
const opPath = require.resolve(path.join(base, 'Services/OP.services.js'))
const idxPath = require.resolve(path.join(base, 'Services/index.js'))
const routerPath = require.resolve(path.join(base, 'Routes/ia.router.js'))

function stubModulo(caminho, exports) {
  return { id: caminho, filename: caminho, loaded: true, exports }
}

const salvoOp = require.cache[opPath]
const salvoIdx = require.cache[idxPath]

function restaurar() {
  if (salvoOp) require.cache[opPath] = salvoOp
  else delete require.cache[opPath]
  if (salvoIdx) require.cache[idxPath] = salvoIdx
  else delete require.cache[idxPath]
  delete require.cache[routerPath]
}

function montarRouter(t, { producaoPorCnpj = {} } = {}) {
  const chamadas = []
  const perguntas = []
  require.cache[opPath] = stubModulo(opPath, {
    getProducaoEquipe: async (cnpj, filtro) => {
      chamadas.push({ cnpj, filtro })
      return producaoPorCnpj[cnpj] ?? [{ etapa: 'Costura' }]
    },
  })
  require.cache[idxPath] = stubModulo(idxPath, {
    gerarAnaliseProducao: async () => '',
    gerarAnaliseAlocacaoEtapas: async () => '',
    perguntarIA: async (pergunta, usuario, resultado) => {
      perguntas.push({ pergunta, usuario, resultado })
      return `ok:${pergunta}:${usuario.estabelecimentoCnpj}:${resultado.length}`
    },
  })
  delete require.cache[routerPath]
  t.after(restaurar)
  return { router: require(routerPath), chamadas, perguntas }
}

function resMock() {
  const res = {
    statusCode: 200,
    body: null,
    status(codigo) { res.statusCode = codigo; return res },
    send(dados) { res.body = dados; return res },
    json(dados) { res.body = dados; return res },
  }
  return res
}

test('POST /pergunta rejeita requisição sem token', async t => {
  const { router, chamadas, perguntas } = montarRouter(t)
  const camada = router.stack.find(l => l.route?.path === '/pergunta')
  assert.ok(camada, 'rota /pergunta registrada')
  assert.equal(camada.route.stack.length, 2, 'rota tem middleware de autenticação')

  const [autenticacao] = camada.route.stack.map(s => s.handle)
  const res = resMock()
  await autenticacao({ headers: {}, body: { pergunta: 'Qual a eficiência?' } }, res, () => {
    assert.fail('sem token não deve avançar para o handler')
  })

  assert.equal(res.statusCode, 422)
  assert.equal(chamadas.length, 0, 'não consulta a produção sem token')
  assert.equal(perguntas.length, 0, 'não chama a IA sem token')
})

test('POST /pergunta usa o CNPJ do token e ignora o CNPJ do corpo', async t => {
  const { router, chamadas, perguntas } = montarRouter(t, {
    producaoPorCnpj: { '12345678000199': [{ etapa: 'Costura' }, { etapa: 'Acabamento' }] },
  })
  const camada = router.stack.find(l => l.route?.path === '/pergunta')
  const handler = camada.route.stack.at(-1).handle
  const { dateToSP } = require(path.join(base, 'utils/producaoCalculos.js'))

  const res = resMock()
  await handler({
    body: {
      pergunta: 'Qual a eficiência?',
      usuario: { estabelecimentoCnpj: 'CNPJ-DO-CORPO' },
      cnpj: 'CNPJ-DO-CORPO',
      estabelecimentoCnpj: 'CNPJ-DO-CORPO',
    },
    user: { cnpj: '12345678000199', email: 'gestor@x.com', nome: 'Gestor' },
  }, res)

  assert.equal(res.statusCode, 200)
  assert.equal(chamadas.length, 1)
  assert.equal(chamadas[0].cnpj, '12345678000199')
  assert.match(chamadas[0].filtro, /^\d{4}-\d{2}-\d{2}$/)
  assert.equal(chamadas[0].filtro, dateToSP(new Date()))
  assert.equal(perguntas[0].usuario.estabelecimentoCnpj, '12345678000199')
  assert.deepEqual(res.body, { resposta: 'ok:Qual a eficiência?:12345678000199:2' })
})

test('POST /pergunta não cria nem usa variável global resultado', async t => {
  const { router, perguntas } = montarRouter(t, {
    producaoPorCnpj: {
      'CNPJ-A': [{ etapa: 'A1' }],
      'CNPJ-B': [{ etapa: 'B1' }, { etapa: 'B2' }, { etapa: 'B3' }],
    },
  })
  const camada = router.stack.find(l => l.route?.path === '/pergunta')
  const handler = camada.route.stack.at(-1).handle

  const tinhaGlobal = Object.prototype.hasOwnProperty.call(globalThis, 'resultado')
  const valorAnterior = globalThis.resultado
  delete globalThis.resultado
  t.after(() => {
    if (tinhaGlobal) globalThis.resultado = valorAnterior
    else delete globalThis.resultado
  })

  const resA = resMock()
  await handler({
    body: { pergunta: 'Pergunta A' },
    user: { cnpj: 'CNPJ-A', email: 'a@x.com', nome: 'A' },
  }, resA)
  assert.equal(Object.prototype.hasOwnProperty.call(globalThis, 'resultado'), false,
    'a rota não deve definir globalThis.resultado')

  const resB = resMock()
  await handler({
    body: { pergunta: 'Pergunta B' },
    user: { cnpj: 'CNPJ-B', email: 'b@x.com', nome: 'B' },
  }, resB)
  assert.equal(Object.prototype.hasOwnProperty.call(globalThis, 'resultado'), false,
    'a rota não deve definir globalThis.resultado após outra chamada')

  // Cada chamada usa o próprio resultado local, sem compartilhar estado.
  assert.equal(perguntas.length, 2)
  assert.equal(perguntas[0].resultado.length, 1)
  assert.equal(perguntas[1].resultado.length, 3)
  assert.deepEqual(resA.body, { resposta: 'ok:Pergunta A:CNPJ-A:1' })
  assert.deepEqual(resB.body, { resposta: 'ok:Pergunta B:CNPJ-B:3' })
})
