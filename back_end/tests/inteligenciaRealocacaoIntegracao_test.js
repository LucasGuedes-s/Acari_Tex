const test = require('node:test')
const assert = require('node:assert/strict')

const prisma = require('../config/prisma')
const service = require('../Services/inteligenciaProdutivaService')

function stubPrisma(overrides) {
  const original = { ...prisma }
  Object.assign(prisma, overrides)
  return () => Object.assign(prisma, original)
}

test('confirmarRealocacao registra status confirmada', async t => {
  const registro = { id: 1, status: 'confirmada', criadoEm: new Date() }
  let rawCalls = 0
  const tx = {
    $queryRaw: async () => (rawCalls++ === 0 ? [{ email: 'a@x.com', nome: 'Ana' }] : []),
    realocacaoInteligente: { create: async ({ data }) => ({ ...registro, ...data }) },
  }
  const restore = stubPrisma({
    etapa: { count: async () => 2 },
    $transaction: async (fn) => fn(tx),
  })
  t.after(restore)

  const res = await service.confirmarRealocacao('cnpj', 'gestor@x.com', {
    funcionarioEmail: 'a@x.com',
    etapaOrigemId: 1,
    etapaDestinoId: 2,
    duracaoMinutos: 60,
  })
  assert.equal(res.id, 1)
  assert.match(res.mensagem, /registrada/)
})

test('reverterRealocacao muda status para revertida', async t => {
  const criado = new Date()
  const restore = stubPrisma({
    realocacaoInteligente: {
      findFirst: async () => ({ id: 5, status: 'confirmada', criadoEm: criado, estabelecimentoCnpj: 'cnpj' }),
      update: async ({ data }) => ({ id: 5, status: data.status }),
    },
  })
  t.after(restore)
  const res = await service.reverterRealocacao('cnpj', 5)
  assert.equal(res.id, 5)
  assert.match(res.mensagem, /revertida/)
})

test('reverterRealocacao rejeita status nao confirmada', async t => {
  const restore = stubPrisma({
    realocacaoInteligente: {
      findFirst: async () => ({ id: 6, status: 'revertida', criadoEm: new Date(), estabelecimentoCnpj: 'cnpj' }),
      update: async () => ({}),
    },
  })
  t.after(restore)
  await assert.rejects(() => service.reverterRealocacao('cnpj', 6), { statusCode: 409 })
})

test('reverterRealocacao rejeita fora da janela de 24h', async t => {
  const antigo = new Date(Date.now() - 25 * 60 * 60 * 1000)
  const restore = stubPrisma({
    realocacaoInteligente: {
      findFirst: async () => ({ id: 7, status: 'confirmada', criadoEm: antigo, estabelecimentoCnpj: 'cnpj' }),
      update: async () => ({}),
    },
  })
  t.after(restore)
  await assert.rejects(() => service.reverterRealocacao('cnpj', 7), { statusCode: 409 })
})

test('reverterRealocacao rejeita id inexistente', async t => {
  const restore = stubPrisma({
    realocacaoInteligente: {
      findFirst: async () => null,
      update: async () => ({}),
    },
  })
  t.after(restore)
  await assert.rejects(() => service.reverterRealocacao('cnpj', 999), { statusCode: 404 })
})
