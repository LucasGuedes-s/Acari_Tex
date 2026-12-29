const test = require('node:test')
const assert = require('node:assert/strict')

const prisma = require('../config/prisma')

function stubPrisma(overrides) {
  const original = { ...prisma }
  Object.assign(prisma, overrides)
  return () => Object.assign(prisma, original)
}

function stubResumo() {
  const chamadas = { deletes: [], creates: [], upserts: [] }
  const restore = stubPrisma({
    $transaction: async ops => Promise.all(ops),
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
  })
  return { restore, chamadas }
}

test('Editar.js reagrega o dia depois de editar as quantidades', async t => {
  const { restore, chamadas } = stubResumo()
  const original = prisma.producao
  t.after(() => {
    restore()
    prisma.producao = original
  })
  prisma.producao = {
    findMany: async args => (args.where?.id_da_producao
      ? [{
          id_da_producao: 1,
          id_Estabelecimento: 'cnpj',
          data_inicio: new Date('2026-11-20T15:00:00.000Z'),
        }]
      : []),
    update: async args => ({ id_da_producao: args.where.id_da_producao, ...args.data }),
  }

  const { editarProducaoFuncionarioDia } = require('../Editar')
  const res = await editarProducaoFuncionarioDia({
    id_funcionario: 'a@x.com',
    data: '2026-11-20',
    producoes: [{ id_da_producao: 1, quantidade_pecas: 7 }],
  })

  assert.equal(res.totalRegistros, 1)
  assert.deepEqual(chamadas.deletes[0].where, {
    estabelecimentoCnpj: 'cnpj',
    dia: { in: ['2026-11-20'] },
  })
  assert.deepEqual(
    chamadas.upserts.map(u => u.where.estabelecimentoCnpj_dia),
    [{ estabelecimentoCnpj: 'cnpj', dia: '2026-11-20' }],
  )
})

test('EditarPeça.js reagrega o dia de origem e o de destino', async t => {
  const { restore, chamadas } = stubResumo()
  const original = prisma.producao
  t.after(() => {
    restore()
    prisma.producao = original
  })
  prisma.producao = {
    findMany: async args => (args.where?.data_inicio ? [{ id_da_producao: 1 }] : []),
    updateMany: async () => ({ count: 3 }),
  }

  const { corrigirDataProducaoDia12 } = require('../EditarPeça')
  const res = await corrigirDataProducaoDia12()

  assert.equal(res.totalAtualizado, 3)
  assert.deepEqual(chamadas.deletes[0].where, {
    estabelecimentoCnpj: '12.373.991/0001-37',
    dia: { in: ['2026-01-29', '2026-01-30'] },
  })
  assert.deepEqual(
    chamadas.upserts.map(u => u.where.estabelecimentoCnpj_dia),
    [
      { estabelecimentoCnpj: '12.373.991/0001-37', dia: '2026-01-29' },
      { estabelecimentoCnpj: '12.373.991/0001-37', dia: '2026-01-30' },
    ],
  )
})

test('limpar-etapas-duplicadas.js reagrega o dia dos registros corrigidos', async t => {
  const { restore, chamadas } = stubResumo()
  const original = prisma.producao
  const originalLog = console.log
  const originalTable = console.table
  console.log = () => {}
  console.table = () => {}
  t.after(() => {
    restore()
    prisma.producao = original
    console.log = originalLog
    console.table = originalTable
  })
  const registro = {
    id_da_producao: 5,
    id_funcionario: 'a@x.com',
    id_da_op: 10,
    id_da_funcao: 2,
    id_Estabelecimento: 'cnpj',
    quantidade_pecas: 5,
    data_inicio: new Date('2026-10-07T15:00:00.000Z'),
    dataReferencia: new Date('2026-10-07T00:00:00.000Z'),
    hora_registro: '13:30',
    horaNumero: 13,
    tipoRegistro: 'principal',
  }
  prisma.producao = {
    findMany: async args => (args.where?.data_inicio ? [] : [registro]),
    update: async args => args,
  }

  const { main } = require('../limpar-etapas-duplicadas')
  await main()

  assert.deepEqual(chamadas.deletes[0].where, {
    estabelecimentoCnpj: 'cnpj',
    dia: { in: ['2026-10-07'] },
  })
  assert.deepEqual(
    chamadas.upserts.map(u => u.where.estabelecimentoCnpj_dia),
    [{ estabelecimentoCnpj: 'cnpj', dia: '2026-10-07' }],
  )
})
