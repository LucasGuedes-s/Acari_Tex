const test = require('node:test')
const assert = require('node:assert/strict')

const prisma = require('../config/prisma')
const resumos = require('../Services/resumoDiarioService')

function stubPrisma(overrides) {
  const original = { ...prisma }
  Object.assign(prisma, overrides)
  return () => Object.assign(prisma, original)
}

function producaoNoDia(dia, overrides = {}) {
  return {
    id_da_producao: 1,
    id_funcionario: 'a@x.com',
    id_da_funcao: 2,
    id_da_op: 10,
    quantidade_pecas: 10,
    data_inicio: new Date(`${dia}T15:00:00.000Z`),
    hora_registro: '08:00',
    tempo_produzido: 60,
    producao_etapa: { tempo_padrao: 2 },
    ...overrides,
  }
}

function stubResumo(cenario) {
  const chamadas = { deletes: [], creates: [], upserts: [], consultas: [] }
  const restore = stubPrisma({
    $transaction: async ops => Promise.all(ops),
    producao: {
      findMany: async args => {
        chamadas.consultas.push(args)
        if (cenario.erroProducao) throw new Error('falha no banco')
        return typeof cenario.producoes === 'function'
          ? cenario.producoes(args)
          : cenario.producoes || []
      },
    },
    tempoReferencia: { findMany: async () => [] },
    resumoDiarioProducao: {
      deleteMany: async args => {
        chamadas.deletes.push(args)
        return { count: 1 }
      },
      createMany: async args => {
        chamadas.creates.push(args)
        return { count: args.data.length }
      },
    },
    resumoDiarioSync: {
      upsert: async args => {
        chamadas.upserts.push(args)
        return { id: 1 }
      },
    },
    ...(cenario.extra || {}),
  })
  return { restore, chamadas }
}

test('sincronizarDias reagrega só o dia antigo informado', async t => {
  const { restore, chamadas } = stubResumo({
    producoes: [producaoNoDia('2026-11-20'), producaoNoDia('2026-11-21')],
  })
  t.after(restore)

  const res = await resumos.sincronizarDias('cnpj', [new Date('2026-11-20T15:00:00.000Z'), '2026-11-20'])
  assert.deepEqual(res, { pendentes: 1, linhas: 1 })
  assert.deepEqual(chamadas.deletes[0].where, { estabelecimentoCnpj: 'cnpj', dia: { in: ['2026-11-20'] } })
  assert.equal(chamadas.creates[0].data.length, 1)
  assert.equal(chamadas.creates[0].data[0].dia, '2026-11-20')
  assert.equal(chamadas.creates[0].data[0].estabelecimentoCnpj, 'cnpj')
  assert.deepEqual(chamadas.upserts.map(u => u.where.estabelecimentoCnpj_dia.dia), ['2026-11-20'])
})

test('sincronizarDias ignora dias sem produção válida', async t => {
  const { restore, chamadas } = stubResumo({ producoes: [] })
  t.after(restore)

  const res = await resumos.sincronizarDias('cnpj', ['2026-11-20', 'texto-invalido'])
  assert.deepEqual(res, { pendentes: 1, linhas: 0 })
  assert.equal(chamadas.creates.length, 0)
  assert.deepEqual(chamadas.deletes[0].where.dia, { in: ['2026-11-20'] })
})

test('atualizarResumosDosDias não propaga erro do banco', async t => {
  const originalError = console.error
  console.error = () => {}
  const { restore } = stubResumo({ erroProducao: true })
  t.after(() => {
    restore()
    console.error = originalError
  })

  const res = await resumos.atualizarResumosDosDias('cnpj', ['2026-11-20'])
  assert.deepEqual(res, { pendentes: 0, linhas: 0 })
})

test('salvarProducao em dia antigo reagrega o resumo daquele dia', async t => {
  const { salvarProducao } = require('../Services/producao.socket.services')
  const { restore, chamadas } = stubResumo({
    producoes: [producaoNoDia('2026-11-20')],
  })
  t.after(restore)
  Object.assign(prisma, {
    producao: {
      upsert: async ({ create }) => ({ ...create, id_da_producao: 5 }),
      findMany: async args => {
        chamadas.consultas.push(args)
        return [producaoNoDia('2026-11-20')]
      },
    },
  })

  await salvarProducao({
    funcionarioId: 'a@x.com',
    etapaId: 2,
    opId: 10,
    quantidade: 12,
    hora: '08:00',
    data: '2026-11-20',
    estabelecimento: 'cnpj',
    tipoRegistro: 'principal',
    tempoProduzido: 60,
  })

  assert.deepEqual(chamadas.deletes[0].where, { estabelecimentoCnpj: 'cnpj', dia: { in: ['2026-11-20'] } })
  assert.equal(chamadas.creates[0].data[0].dia, '2026-11-20')
  assert.deepEqual(chamadas.upserts.map(u => u.where.estabelecimentoCnpj_dia.dia), ['2026-11-20'])
})

test('salvarProducao com quantidade 0 exclui e reagrega o dia', async t => {
  const { salvarProducao } = require('../Services/producao.socket.services')
  const { restore, chamadas } = stubResumo({ producoes: [] })
  t.after(restore)
  const original = prisma.producao
  t.after(() => { prisma.producao = original })
  prisma.producao = {
    delete: async () => ({ id_da_producao: 5 }),
    findMany: async () => [],
  }

  await salvarProducao({
    funcionarioId: 'a@x.com',
    etapaId: 2,
    opId: 10,
    quantidade: 0,
    hora: '08:00',
    data: '2026-11-20',
    estabelecimento: 'cnpj',
    tipoRegistro: 'principal',
  })

  assert.deepEqual(chamadas.deletes[0].where, { estabelecimentoCnpj: 'cnpj', dia: { in: ['2026-11-20'] } })
  assert.deepEqual(chamadas.upserts.map(u => u.where.estabelecimentoCnpj_dia.dia), ['2026-11-20'])
})

test('sincronizarDias simultâneos no mesmo CNPJ rodam em fila', async t => {
  let liberarPrimeira
  const portao = new Promise(resolve => { liberarPrimeira = resolve })
  let consultasIniciadas = 0
  const ordem = []
  const { restore, chamadas } = stubResumo({
    producoes: async () => {
      consultasIniciadas += 1
      if (consultasIniciadas === 1) await portao
      ordem.push('leitura')
      return [producaoNoDia('2026-11-20')]
    },
    extra: {
      $transaction: async ops => {
        ordem.push('gravacao')
        return Promise.all(ops)
      },
    },
  })
  t.after(restore)

  const p1 = resumos.sincronizarDias('cnpj', ['2026-11-20'])
  const p2 = resumos.sincronizarDias('cnpj', ['2026-11-20'])
  await new Promise(resolve => setTimeout(resolve, 10))
  assert.equal(consultasIniciadas, 1)
  liberarPrimeira()
  await Promise.all([p1, p2])

  assert.equal(consultasIniciadas, 2)
  assert.deepEqual(ordem, ['leitura', 'gravacao', 'leitura', 'gravacao'])
  assert.equal(chamadas.deletes.length, 2)
  assert.equal(chamadas.creates.length, 2)
})

test('gravarResumos tenta de novo em caso de chave duplicada e cria operações novas', async t => {
  let tentativas = 0
  const transacoes = []
  const { restore } = stubResumo({
    producoes: [producaoNoDia('2026-11-20')],
    extra: {
      $transaction: async ops => {
        tentativas += 1
        transacoes.push(ops)
        if (tentativas === 1) {
          const erro = new Error('Unique constraint failed')
          erro.code = 'P2002'
          throw erro
        }
        return Promise.all(ops)
      },
    },
  })
  t.after(restore)

  const res = await resumos.sincronizarDias('cnpj', ['2026-11-20'])
  assert.deepEqual(res, { pendentes: 1, linhas: 1 })
  assert.equal(tentativas, 2)
  assert.notEqual(transacoes[0], transacoes[1])
  assert.notEqual(transacoes[0][0], transacoes[1][0])
})

test('gravarResumos não tenta de novo em lock wait timeout (1205)', async t => {
  const casos = [
    { code: 'P2010', meta: { code: '1205' }, message: 'Raw query failed' },
    { code: 'P2034', meta: { code: '1205' }, message: 'Transaction failed' },
    { code: 'P2034', message: 'Lock wait timeout exceeded; try restarting transaction' },
  ]
  for (const erro of casos) {
    let tentativas = 0
    const { restore } = stubResumo({
      producoes: [producaoNoDia('2026-11-20')],
      extra: {
        $transaction: async () => {
          tentativas += 1
          const e = new Error(erro.message)
          e.code = erro.code
          if (erro.meta) e.meta = erro.meta
          throw e
        },
      },
    })
    t.after(restore)

    await assert.rejects(() => resumos.sincronizarDias('cnpj', ['2026-11-20']))
    assert.equal(tentativas, 1)
    restore()
  }
})

test('gravarResumos propaga erro que não é de corrida', async t => {
  const { restore } = stubResumo({
    producoes: [producaoNoDia('2026-11-20')],
    extra: {
      $transaction: async () => { throw new Error('tabela ausente') },
    },
  })
  t.after(restore)

  await assert.rejects(
    () => resumos.sincronizarDias('cnpj', ['2026-11-20']),
    /tabela ausente/,
  )
})

test('deletarPeca reagrega todos os dias das produções apagadas', async t => {
  const { deletarPeca } = require('../Services/OP.services')
  const { restore, chamadas } = stubResumo({
    producoes: args => (args.where?.data_inicio ? [] : [
      { id_Estabelecimento: 'cnpj', data_inicio: new Date('2026-10-01T15:00:00.000Z') },
      { id_Estabelecimento: 'cnpj', data_inicio: new Date('2026-10-02T15:00:00.000Z') },
      { id_Estabelecimento: 'cnpj', data_inicio: new Date('2026-10-01T18:00:00.000Z') },
    ]),
    extra: {
      pecasEtapas: { deleteMany: async () => ({ count: 1 }) },
      PecasOP: { delete: async () => ({ id_da_op: 7 }) },
    },
  })
  t.after(restore)
  const original = prisma.producao
  t.after(() => { prisma.producao = original })
  prisma.producao = {
    findMany: async args => {
      chamadas.consultas.push(args)
      return args.where?.data_inicio
        ? []
        : [
            { id_Estabelecimento: 'cnpj', data_inicio: new Date('2026-10-01T15:00:00.000Z') },
            { id_Estabelecimento: 'cnpj', data_inicio: new Date('2026-10-02T15:00:00.000Z') },
            { id_Estabelecimento: 'cnpj', data_inicio: new Date('2026-10-01T18:00:00.000Z') },
          ]
    },
    deleteMany: async () => ({ count: 3 }),
  }

  await deletarPeca(7)
  assert.deepEqual(
    chamadas.deletes.map(d => d.where),
    [{ estabelecimentoCnpj: 'cnpj', dia: { in: ['2026-10-01', '2026-10-02'] } }],
  )
  assert.deepEqual(
    chamadas.upserts.map(u => u.where.estabelecimentoCnpj_dia.dia),
    ['2026-10-01', '2026-10-02'],
  )
})
