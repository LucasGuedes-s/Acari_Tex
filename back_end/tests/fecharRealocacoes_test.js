const test = require('node:test')
const assert = require('node:assert/strict')

const prisma = require('../config/prisma')
const service = require('../Services/inteligenciaProdutivaService')

function stubPrisma(overrides) {
  const original = { ...prisma }
  Object.assign(prisma, overrides)
  return () => Object.assign(prisma, original)
}

const HORA = 60 * 60 * 1000
const AGORA = new Date('2026-12-28T12:00:00-03:00')

function realocacao(overrides = {}) {
  return {
    id: 1,
    estabelecimentoCnpj: 'cnpj',
    funcionarioEmail: 'a@x.com',
    etapaDestinoId: 2,
    criadoEm: new Date(AGORA.getTime() - 3 * HORA),
    duracaoMinutos: 60,
    status: 'confirmada',
    eficienciaDestinoDepois: 90,
    eficienciaDestinoRealizada: null,
    diferencaDestinoPp: null,
    erroAbsolutoPp: null,
    ...overrides,
  }
}

function producao(dataInicio, overrides = {}) {
  return {
    id_funcionario: 'a@x.com',
    id_da_funcao: 2,
    id_da_op: 1,
    quantidade_pecas: 60,
    tempo_produzido: 60,
    data_inicio: dataInicio,
    producao_etapa: { id_da_funcao: 2, descricao: 'Costura', tempo_padrao: 1 },
    ...overrides,
  }
}

function montarCenario({ registros, producoes = [] }) {
  const updates = []
  const consultas = { producao: 0 }
  const restore = stubPrisma({
    realocacaoInteligente: {
      findMany: async () => registros,
      update: async ({ where, data }) => {
        updates.push({ where, data })
        return { id: where.id, ...data }
      },
    },
    producao: {
      findMany: async () => {
        consultas.producao += 1
        return producoes
      },
    },
    tempoReferencia: { findMany: async () => [] },
  })
  return { restore, updates, consultas }
}

test('fecharRealocacoes não encerra período vencido sem produção no destino', async t => {
  const cenario = montarCenario({ registros: [realocacao()], producoes: [] })
  t.after(cenario.restore)

  const res = await service.fecharRealocacoes('cnpj', AGORA)
  assert.deepEqual(res, { fechadas: 0, comRealizado: 0, pendentes: 1 })
  assert.equal(cenario.updates.length, 0)
})

test('fecharRealocacoes encerra com produção no período e grava diferença e erro', async t => {
  const registro = realocacao()
  const criadoEm = registro.criadoEm
  // 60 peças × SAM 1 min = 60 min ponderados em 60 min trabalhados → 100%.
  const prod = producao(new Date(criadoEm.getTime() + 10 * 60000))
  const cenario = montarCenario({ registros: [registro], producoes: [prod] })
  t.after(cenario.restore)

  const res = await service.fecharRealocacoes('cnpj', AGORA)
  assert.deepEqual(res, { fechadas: 1, comRealizado: 1, pendentes: 0 })
  assert.equal(cenario.updates.length, 1)
  const { where, data } = cenario.updates[0]
  assert.equal(where.id, 1)
  assert.equal(data.status, 'encerrada')
  assert.equal(data.eficienciaDestinoRealizada, 100)
  assert.equal(data.diferencaDestinoPp, 10)
  assert.equal(data.erroAbsolutoPp, 10)
  assert.equal(data.realizadoEm.getTime(), new Date(criadoEm.getTime() + 60 * 60000).getTime())
})

test('fecharRealocacoes ignora produção fora do período', async t => {
  const registro = realocacao()
  const termino = new Date(registro.criadoEm.getTime() + 60 * 60000)
  const depois = producao(new Date(termino.getTime() + 5 * 60000))
  const cenario = montarCenario({ registros: [registro], producoes: [depois] })
  t.after(cenario.restore)

  const res = await service.fecharRealocacoes('cnpj', AGORA)
  assert.deepEqual(res, { fechadas: 0, comRealizado: 0, pendentes: 1 })
  assert.equal(cenario.updates.length, 0)
})

test('fecharRealocacoes mede produção registrada depois em período recente já encerrado', async t => {
  const registro = realocacao({
    status: 'encerrada',
    realizadoEm: new Date(AGORA.getTime() - 60 * 60000),
  })
  const prod = producao(new Date(registro.criadoEm.getTime() + 20 * 60000))
  const cenario = montarCenario({ registros: [registro], producoes: [prod] })
  t.after(cenario.restore)

  const res = await service.fecharRealocacoes('cnpj', AGORA)
  assert.deepEqual(res, { fechadas: 0, comRealizado: 1, pendentes: 0 })
  assert.equal(cenario.updates.length, 1)
  assert.equal(cenario.updates[0].data.status, 'encerrada')
  assert.equal(cenario.updates[0].data.eficienciaDestinoRealizada, 100)
  assert.equal(cenario.updates[0].data.erroAbsolutoPp, 10)
})

test('fecharRealocacoes não reavalia período encerrado antigo', async t => {
  const antigo = realocacao({
    status: 'encerrada',
    criadoEm: new Date(AGORA.getTime() - 10 * 24 * HORA),
    realizadoEm: new Date(AGORA.getTime() - 10 * 24 * HORA + 60 * 60000),
  })
  const cenario = montarCenario({
    registros: [antigo],
    producoes: [producao(new Date(antigo.criadoEm.getTime() + 60000))],
  })
  t.after(cenario.restore)

  const res = await service.fecharRealocacoes('cnpj', AGORA)
  assert.deepEqual(res, { fechadas: 0, comRealizado: 0, pendentes: 0 })
  assert.equal(cenario.updates.length, 0)
  assert.equal(cenario.consultas.producao, 0)
})

test('fecharRealocacoes não regrava encerrado recente com o mesmo resultado', async t => {
  const registro = realocacao({
    status: 'encerrada',
    eficienciaDestinoRealizada: 100,
    diferencaDestinoPp: 10,
    erroAbsolutoPp: 10,
  })
  const prod = producao(new Date(registro.criadoEm.getTime() + 20 * 60000))
  const cenario = montarCenario({ registros: [registro], producoes: [prod] })
  t.after(cenario.restore)

  const res = await service.fecharRealocacoes('cnpj', AGORA)
  assert.deepEqual(res, { fechadas: 0, comRealizado: 1, pendentes: 0 })
  assert.equal(cenario.updates.length, 0)
})

test('fecharRealocacoes não consulta nem processa realocações antigas', async t => {
  const antiga = realocacao({ criadoEm: new Date(AGORA.getTime() - 45 * 24 * HORA) })
  let consulta = null
  const updates = []
  const restore = stubPrisma({
    realocacaoInteligente: {
      findMany: async args => {
        consulta = args
        return [antiga]
      },
      update: async ({ where, data }) => {
        updates.push({ where, data })
        return { id: where.id, ...data }
      },
    },
    producao: { findMany: async () => [] },
    tempoReferencia: { findMany: async () => [] },
  })
  t.after(restore)

  const res = await service.fecharRealocacoes('cnpj', AGORA)
  assert.deepEqual(res, { fechadas: 0, comRealizado: 0, pendentes: 0 })
  assert.equal(updates.length, 0)
  assert.ok(consulta.take > 0)
  assert.ok(consulta.where.criadoEm.gte instanceof Date)
  assert.equal(consulta.where.criadoEm.gte.getTime(), AGORA.getTime() - 30 * 24 * HORA)
})

test('obterHistorico responde mesmo quando fecharRealocacoes falha', async t => {
  const originalError = console.error
  console.error = () => {}
  const restore = stubPrisma({
    realocacaoInteligente: {
      findMany: async args => {
        if (args?.where?.status?.in) throw new Error('falha no fechamento')
        return []
      },
      update: async () => {
        throw new Error('não deveria atualizar')
      },
    },
    $queryRaw: async () => [],
  })
  t.after(() => {
    restore()
    console.error = originalError
  })

  const res = await service.obterHistorico('cnpj')
  assert.deepEqual(res.registros, [])
  assert.match(res.observacao, /Nenhuma realocação confirmada/)
})

test('obterHistorico só mede produção dentro do período da realocação', async t => {
  const registro = realocacao({
    criadoEm: new Date(AGORA.getTime() - 3 * HORA),
    duracaoMinutos: 60,
  })
  const termino = new Date(registro.criadoEm.getTime() + 60 * 60000)
  const dentro = producao(new Date(registro.criadoEm.getTime() + 10 * 60000))
  const depois = producao(new Date(termino.getTime() + 30 * 60000))
  const restore = stubPrisma({
    realocacaoInteligente: {
      findMany: async args => (args?.where?.status?.in ? [] : [registro]),
      update: async () => {
        throw new Error('não deveria atualizar')
      },
    },
    producao: { findMany: async () => [dentro, depois] },
    tempoReferencia: { findMany: async () => [] },
    etapa: { findMany: async () => [{ id_da_funcao: 2, descricao: 'Costura' }] },
    $queryRaw: async () => [],
  })
  t.after(restore)

  const res = await service.obterHistorico('cnpj')
  const item = res.registros[0]
  // 60 peças × SAM 1 min em 60 min → 100%. A produção após o término fica fora.
  assert.equal(item.realizado.eficienciaDestino, 100)
  assert.equal(item.realizado.registros, 1)
  assert.equal(item.erroAbsolutoPp, 10)
})

test('calcularIncerteza sem eficiência válida retorna null', () => {
  assert.equal(service.calcularIncerteza({}), null)
  assert.equal(service.calcularIncerteza({ eficienciaPrevista: 0, variacao: 0.1 }), null)
  assert.equal(service.calcularIncerteza({ eficienciaPrevista: 'abc' }), null)
})

test('calcularIncerteza combina desvio histórico e erro do modelo em quadratura', () => {
  // desvio = 100 × 0.06 = 6; erro = 8; margem = sqrt(36 + 64) = 10
  const res = service.calcularIncerteza({
    eficienciaPrevista: 100,
    variacao: 0.06,
    erroModeloPp: 8,
  })
  assert.deepEqual(res, {
    previstoPp: 100,
    incertezaPp: 10,
    minimoPp: 90,
    maximoPp: 110,
    variacaoHistorica: 0.06,
    erroModeloPp: 8,
    base: '1 desvio-padrão do histórico + erro do modelo',
  })
})

test('calcularIncerteza usa só o desvio histórico quando não há erro do modelo', () => {
  const res = service.calcularIncerteza({
    eficienciaPrevista: 80,
    variacao: 0.1,
    erroModeloPp: null,
  })
  assert.equal(res.incertezaPp, 8)
  assert.equal(res.minimoPp, 72)
  assert.equal(res.maximoPp, 88)
  assert.equal(res.erroModeloPp, null)
  assert.equal(res.base, '1 desvio-padrão do histórico')
})

test('calcularIncerteza usa erro absoluto e não deixa o mínimo abaixo de zero', () => {
  const res = service.calcularIncerteza({
    eficienciaPrevista: 5,
    variacao: 0,
    erroModeloPp: -12,
  })
  assert.equal(res.incertezaPp, 12)
  assert.equal(res.minimoPp, 0)
  assert.equal(res.maximoPp, 17)
  assert.equal(res.erroModeloPp, 12)
  assert.equal(res.variacaoHistorica, 0)
})
