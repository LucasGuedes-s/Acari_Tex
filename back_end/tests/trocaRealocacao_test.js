const test = require('node:test')
const assert = require('node:assert/strict')

const service = require('../Services/inteligenciaProdutivaService')

function perfil(ritmos) {
  return {
    porEtapa: new Map(Object.entries(ritmos).map(([etapaId, ritmo]) => [
      Number(etapaId),
      { registros: 2, dias: 2, ritmo, eficiencia: ritmo * 100, confianca: 'alta' },
    ])),
  }
}

function cenario({ equipe, perfis, etapas, demanda }) {
  const todasEtapas = etapas.map(id => ({
    idEtapa: id,
    descricao: `Etapa ${id}`,
    tempoPadrao: 1,
    samMedio: 1,
    tempoTrabalhado: 100,
    producaoPonderada: id === 20 ? 20 : 50,
    producao: 20,
    registros: 2,
  }))
  return {
    estado: {
      todasEtapas,
      tempoTotal: todasEtapas.reduce((s, e) => s + e.tempoTrabalhado, 0),
      ponderadaTotal: todasEtapas.reduce((s, e) => s + e.producaoPonderada, 0),
    },
    perfis: {
      porFuncionario: new Map(Object.entries(perfis).map(([email, ritmos]) => [email, perfil(ritmos)])),
    },
    equipe: equipe.map(([email, id, ritmo]) => ({ email, id, ritmo, minutos: 60 })),
    demanda: new Map(etapas.map(id => [id, { pendente: 1000, meta: 1000, produzido: 0 }])),
    recomendacao: {
      funcionarioEmail: 'x@x.com',
      funcionario: 'Xavier',
      etapaOrigemId: 10,
      etapaOrigem: 'Etapa 10',
      etapaDestinoId: 20,
      etapaDestino: 'Etapa 20',
      duracaoMinutos: 60,
    },
    profissionaisCadastrados: [
      { email: 'x@x.com', nome: 'Xavier' },
      { email: 'y@x.com', nome: 'Yara' },
      { email: 'z@x.com', nome: 'Zeca' },
    ],
  }
}

function analisar(base) {
  return service.analisarTrocaRealocacao({
    estado: base.estado,
    perfis: base.perfis,
    equipe: base.equipe,
    demanda: base.demanda,
    recomendacao: base.recomendacao,
    profissionaisCadastrados: base.profissionaisCadastrados,
  })
}

test('recomenda a troca quando o funcionário do destino pode ir para a origem sem prejuízo', () => {
  const base = cenario({
    etapas: [10, 20],
    equipe: [
      ['x@x.com', 10, 0.5],
      ['y@x.com', 20, 0.4],
    ],
    perfis: {
      'x@x.com': { 10: 0.5, 20: 0.8 },
      'y@x.com': { 20: 0.4, 10: 0.8 },
    },
  })
  const r = analisar(base)
  assert.equal(r.tipo, 'troca')
  assert.equal(r.possivel, true)
  assert.equal(r.movimentos.length, 2)
  assert.deepEqual(
    r.movimentos.map(m => [m.funcionario, m.etapaOrigemId, m.etapaDestinoId]),
    [['Xavier', 10, 20], ['Yara', 20, 10]],
  )
  assert.ok(r.etapas.every(e => e.deltaPp >= 0), JSON.stringify(r.etapas))
  assert.ok(r.deltaGeralPp > 0)
  // Cada movimento leva os números da etapa para o registro da confirmação.
  assert.equal(r.movimentos[0].eficienciaOrigemAntes, r.etapas[0].antes)
  assert.equal(r.movimentos[0].eficienciaDestinoDepois, r.etapas[1].depois)
  assert.equal(r.movimentos[1].eficienciaDestinoDepois, r.etapas[0].depois)
  assert.equal(typeof r.eficienciaGeralAntes, 'number')
  assert.equal(typeof r.eficienciaGeralDepois, 'number')
})

test('não recomenda troca quando o funcionário do destino não tem histórico na origem', () => {
  const base = cenario({
    etapas: [10, 20],
    equipe: [
      ['x@x.com', 10, 0.5],
      ['y@x.com', 20, 0.4],
    ],
    perfis: {
      'x@x.com': { 10: 0.5, 20: 0.8 },
      'y@x.com': { 20: 0.4 },
    },
  })
  const r = analisar(base)
  assert.equal(r.tipo, 'nenhuma')
  assert.equal(r.possivel, false)
  assert.equal(r.movimentos.length, 0)
  assert.match(r.mensagem, /histórico suficiente/i)
})

test('não aceita troca que piora a eficiência de alguma etapa', () => {
  const base = cenario({
    etapas: [10, 20],
    equipe: [
      ['x@x.com', 10, 0.9],
      ['y@x.com', 20, 0.4],
    ],
    perfis: {
      'x@x.com': { 10: 0.9, 20: 0.9 },
      'y@x.com': { 20: 0.4, 10: 0.1 },
    },
  })
  const r = analisar(base)
  assert.equal(r.tipo, 'nenhuma')
  assert.equal(r.possivel, false)
  assert.match(r.mensagem, /não mantém a eficiência/i)
})

test('monta cadeia quando mover o funcionário do destino para outra etapa é mais produtivo', () => {
  const base = cenario({
    etapas: [10, 20, 30],
    equipe: [
      ['x@x.com', 10, 0.5],
      ['y@x.com', 20, 0.4],
      ['z@x.com', 30, 0.3],
    ],
    perfis: {
      'x@x.com': { 10: 0.5, 20: 0.8 },
      'y@x.com': { 20: 0.4, 10: 0.6, 30: 0.9 },
      'z@x.com': { 30: 0.3, 10: 0.8 },
    },
  })
  const r = analisar(base)
  assert.equal(r.tipo, 'cadeia')
  assert.equal(r.possivel, true)
  assert.equal(r.movimentos.length, 3)
  assert.deepEqual(
    r.movimentos.map(m => [m.funcionario, m.etapaOrigemId, m.etapaDestinoId]),
    [['Xavier', 10, 20], ['Yara', 20, 30], ['Zeca', 30, 10]],
  )
  assert.ok(r.etapas.every(e => e.deltaPp >= 0), JSON.stringify(r.etapas))
  assert.ok(r.deltaGeralPp > 0)
})

test('limita a cadeia a 5 etapas por recomendação', () => {
  const etapas = [10, 20, 30, 40, 50, 60]
  const equipe = [
    ['x@x.com', 10, 0.1],
    ['p20@x.com', 20, 0.1],
    ['p30@x.com', 30, 0.1],
    ['p40@x.com', 40, 0.1],
    ['p50@x.com', 50, 0.1],
    ['p60@x.com', 60, 0.1],
  ]
  const perfis = {
    'x@x.com': { 10: 0.1, 20: 0.9 },
    'p20@x.com': { 20: 0.1, 10: 0.2, 30: 0.9 },
    'p30@x.com': { 30: 0.1, 10: 0.2, 40: 0.9 },
    'p40@x.com': { 40: 0.1, 10: 0.2, 50: 0.9 },
    'p50@x.com': { 50: 0.1, 10: 0.8, 60: 0.95 },
    'p60@x.com': { 60: 0.1, 10: 0.8 },
  }
  const base = cenario({ etapas, equipe, perfis })
  base.profissionaisCadastrados.push(
    { email: 'p20@x.com', nome: 'P20' },
    { email: 'p30@x.com', nome: 'P30' },
    { email: 'p40@x.com', nome: 'P40' },
    { email: 'p50@x.com', nome: 'P50' },
    { email: 'p60@x.com', nome: 'P60' },
  )
  const r = analisar(base)
  assert.equal(r.tipo, 'cadeia')
  assert.equal(r.movimentos.length, 5)
  assert.ok(r.movimentos.length <= service.MAX_ETAPAS_TROCA_REALOCACAO)
  const ultimo = r.movimentos[r.movimentos.length - 1]
  assert.equal(ultimo.etapaDestinoId, 10)
})
