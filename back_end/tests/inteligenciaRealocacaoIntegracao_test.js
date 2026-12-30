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

test('confirmarRealocacao registra todos os movimentos da troca em cadeia', async t => {
  const criados = []
  const tx = {
    $queryRaw: async () =>
      (criados.length === 0
        ? [{ email: 'a@x.com', nome: 'Ana' }, { email: 'b@x.com', nome: 'Bia' }, { email: 'c@x.com', nome: 'Caio' }]
        : []),
    realocacaoInteligente: {
      create: async ({ data }) => {
        const registro = { id: criados.length + 1, ...data }
        criados.push(registro)
        return registro
      },
    },
  }
  // O primeiro $queryRaw busca os funcionários; os seguintes checam realocações ativas.
  let chamadasRaw = 0
  tx.$queryRaw = async () => {
    chamadasRaw += 1
    if (chamadasRaw === 1) {
      return [{ email: 'a@x.com', nome: 'Ana' }, { email: 'b@x.com', nome: 'Bia' }, { email: 'c@x.com', nome: 'Caio' }]
    }
    return []
  }
  const restore = stubPrisma({
    etapa: { count: async () => 3 },
    $transaction: async (fn) => fn(tx),
  })
  t.after(restore)

  const res = await service.confirmarRealocacao('cnpj', 'gestor@x.com', {
    duracaoMinutos: 60,
    movimentos: [
      { funcionarioEmail: 'a@x.com', etapaOrigemId: 1, etapaDestinoId: 2,
        eficienciaOrigemAntes: 50, eficienciaOrigemDepois: 60, eficienciaDestinoAntes: 40, eficienciaDestinoDepois: 50 },
      { funcionarioEmail: 'b@x.com', etapaOrigemId: 2, etapaDestinoId: 3 },
      { funcionarioEmail: 'c@x.com', etapaOrigemId: 3, etapaDestinoId: 1 },
    ],
  })
  assert.equal(criados.length, 3)
  assert.deepEqual(res.ids, [1, 2, 3])
  assert.deepEqual(criados.map(r => [r.funcionarioEmail, r.etapaOrigemId, r.etapaDestinoId]), [
    ['a@x.com', 1, 2],
    ['b@x.com', 2, 3],
    ['c@x.com', 3, 1],
  ])
  assert.equal(criados[0].eficienciaDestinoDepois, 50)
  assert.match(res.mensagem, /3 movimentos/)
})

test('confirmarRealocacao rejeita troca com mais de 5 etapas', async () => {
  const movimentos = Array.from({ length: 6 }, (_, i) => ({
    funcionarioEmail: `p${i}@x.com`, etapaOrigemId: i + 1, etapaDestinoId: ((i + 1) % 6) + 1,
  }))
  await assert.rejects(
    () => service.confirmarRealocacao('cnpj', 'gestor@x.com', { duracaoMinutos: 60, movimentos }),
    err => err.statusCode === 400 && /máximo 5/.test(err.message),
  )
})

test('confirmarRealocacao rejeita funcionário repetido na troca', async () => {
  await assert.rejects(
    () => service.confirmarRealocacao('cnpj', 'gestor@x.com', {
      duracaoMinutos: 60,
      movimentos: [
        { funcionarioEmail: 'a@x.com', etapaOrigemId: 1, etapaDestinoId: 2 },
        { funcionarioEmail: 'a@x.com', etapaOrigemId: 2, etapaDestinoId: 1 },
      ],
    }),
    err => err.statusCode === 400,
  )
})

test('confirmarRealocacao rejeita troca que não forma ciclo fechado', async () => {
  await assert.rejects(
    () => service.confirmarRealocacao('cnpj', 'gestor@x.com', {
      duracaoMinutos: 60,
      movimentos: [
        { funcionarioEmail: 'a@x.com', etapaOrigemId: 1, etapaDestinoId: 2 },
        { funcionarioEmail: 'b@x.com', etapaOrigemId: 2, etapaDestinoId: 3 },
      ],
    }),
    err => err.statusCode === 400 && /ciclo fechado/.test(err.message),
  )
})

test('confirmarRealocacao rejeita troca com etapa repetida', async () => {
  await assert.rejects(
    () => service.confirmarRealocacao('cnpj', 'gestor@x.com', {
      duracaoMinutos: 60,
      movimentos: [
        { funcionarioEmail: 'a@x.com', etapaOrigemId: 1, etapaDestinoId: 2 },
        { funcionarioEmail: 'b@x.com', etapaOrigemId: 2, etapaDestinoId: 3 },
        { funcionarioEmail: 'c@x.com', etapaOrigemId: 3, etapaDestinoId: 2 },
      ],
    }),
    err => err.statusCode === 400 && /única vez/.test(err.message),
  )
})

test('confirmarRealocacao aceita ciclo fechado com movimentos em outra ordem', async t => {
  const origens = []
  let chamadasRaw = 0
  const tx = {
    $queryRaw: async () => (++chamadasRaw === 1
      ? [{ email: 'a@x.com', nome: 'Ana' }, { email: 'b@x.com', nome: 'Bia' }, { email: 'c@x.com', nome: 'Caio' }]
      : []),
    realocacaoInteligente: {
      create: async ({ data }) => {
        origens.push(data.etapaOrigemId)
        return { id: origens.length, ...data }
      },
    },
  }
  const restore = stubPrisma({
    etapa: { count: async () => 3 },
    $transaction: async (fn) => fn(tx),
  })
  t.after(restore)
  const res = await service.confirmarRealocacao('cnpj', 'gestor@x.com', {
    duracaoMinutos: 60,
    movimentos: [
      { funcionarioEmail: 'b@x.com', etapaOrigemId: 2, etapaDestinoId: 3 },
      { funcionarioEmail: 'c@x.com', etapaOrigemId: 3, etapaDestinoId: 1 },
      { funcionarioEmail: 'a@x.com', etapaOrigemId: 1, etapaDestinoId: 2 },
    ],
  })
  assert.deepEqual(res.ids, [1, 2, 3])
})

test('confirmarRealocacao não grava nada quando um profissional já está em realocação', async t => {
  let criados = 0
  let chamadasRaw = 0
  const tx = {
    $queryRaw: async () => {
      chamadasRaw += 1
      if (chamadasRaw === 1) {
        return [{ email: 'a@x.com', nome: 'Ana' }, { email: 'b@x.com', nome: 'Bia' }]
      }
      // Primeira checagem (Ana) livre; segunda (Bia) já tem realocação ativa.
      return chamadasRaw === 2 ? [] : [{ id: 9, funcionarioEmail: 'b@x.com' }]
    },
    realocacaoInteligente: {
      create: async () => {
        criados += 1
        return { id: 1 }
      },
    },
  }
  const restore = stubPrisma({
    etapa: { count: async () => 2 },
    $transaction: async (fn) => fn(tx),
  })
  t.after(restore)

  await assert.rejects(
    () => service.confirmarRealocacao('cnpj', 'gestor@x.com', {
      duracaoMinutos: 60,
      movimentos: [
        { funcionarioEmail: 'a@x.com', etapaOrigemId: 1, etapaDestinoId: 2 },
        { funcionarioEmail: 'b@x.com', etapaOrigemId: 2, etapaDestinoId: 1 },
      ],
    }),
    err => err.statusCode === 409,
  )
  assert.equal(criados, 0)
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
