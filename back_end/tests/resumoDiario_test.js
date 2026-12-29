const test = require('node:test')
const assert = require('node:assert/strict')
const { agregarProducoes } = require('../Services/resumoDiarioService')
const { montarPerfisDosResumos } = require('../Services/inteligenciaProdutivaService')
const { calcularPerfisHistoricos } = require('../Services/inteligenciaProdutivaService')
const { agruparReferenciasPorEtapa } = require('../utils/producaoCalculos')

const etapa = { tempo_padrao: 2 }

function lancamento({ dia, email = 'a@x.com', etapaId = 1, opId = 10, quantidade = 10, hora = '08:00', tempo = 60 }) {
  return {
    id_da_producao: Math.random(),
    id_funcionario: email,
    id_da_funcao: etapaId,
    id_da_op: opId,
    quantidade_pecas: quantidade,
    data_inicio: new Date(`${dia}T12:00:00.000Z`),
    hora_registro: hora,
    tempo_produzido: tempo,
    producao_etapa: etapa,
  }
}

test('agrega produção diária por profissional, etapa e OP', () => {
  const producoes = [
    lancamento({ dia: '2026-12-01', hora: '08:00', quantidade: 10 }),
    lancamento({ dia: '2026-12-01', hora: '09:00', quantidade: 5 }),
    lancamento({ dia: '2026-12-02', hora: '08:00', quantidade: 8 }),
    lancamento({ dia: '2026-12-02', email: 'b@x.com', hora: '08:00', quantidade: 4 }),
    lancamento({ dia: '2026-12-02', etapaId: 2, hora: '08:00', quantidade: 3 }),
  ]
  const linhas = agregarProducoes(producoes, new Map())
  assert.equal(linhas.length, 4)

  const dia1 = linhas.find(l => l.dia === '2026-12-01' && l.funcionarioEmail === 'a@x.com' && l.etapaId === 1)
  assert.equal(dia1.producao, 15)
  assert.equal(dia1.registros, 2)
  assert.equal(dia1.producaoPonderada, 30)
  assert.equal(dia1.tempoTrabalhado, 120)
  assert.equal(dia1.minutoInicio, 8 * 60)
  assert.equal(dia1.ultimoMinuto, 9 * 60)

  const b = linhas.find(l => l.funcionarioEmail === 'b@x.com')
  assert.equal(b.producao, 4)
  assert.equal(b.etapaId, 1)
  assert.equal(linhas.find(l => l.etapaId === 2).producao, 3)
})

test('linha sem OP recebe opId 0', () => {
  const linhas = agregarProducoes([
    lancamento({ dia: '2026-12-01', opId: null, quantidade: 4 }),
    lancamento({ dia: '2026-12-01', opId: null, quantidade: 6 }),
    lancamento({ dia: '2026-12-01', opId: 10, quantidade: 5 }),
  ], new Map())
  assert.equal(linhas.length, 2)
  const semOp = linhas.find(l => l.opId === 0)
  assert.equal(semOp.producao, 10)
  assert.equal(linhas.find(l => l.opId === 10).producao, 5)
})

test('perfis montados dos resumos iguais aos perfis do histórico bruto', () => {
  const producoes = [
    lancamento({ dia: '2026-12-01', hora: '08:00', quantidade: 10 }),
    lancamento({ dia: '2026-12-01', hora: '09:00', quantidade: 12, tempo: 60 }),
    lancamento({ dia: '2026-12-02', hora: '08:00', quantidade: 6, tempo: 30 }),
    lancamento({ dia: '2026-12-02', email: 'b@x.com', hora: '08:00', quantidade: 9 }),
  ]
  const referenciasPorEtapa = agruparReferenciasPorEtapa([])
  const brutos = calcularPerfisHistoricos({ producoes, referenciasPorEtapa })
  const resumos = agregarProducoes(producoes, referenciasPorEtapa)
  const agregados = montarPerfisDosResumos(resumos)

  for (const email of ['a@x.com', 'b@x.com']) {
    const bruto = brutos.porFuncionario.get(email).porEtapa.get(1)
    const agregado = agregados.porFuncionario.get(email).porEtapa.get(1)
    for (const campo of ['registros', 'producao', 'eficiencia', 'ritmo', 'tempoTrabalhado', 'variacao', 'confianca', 'dias']) {
      assert.equal(agregado[campo], bruto[campo], `${email}.${campo}`)
    }
    assert.deepEqual([...agregado.diario.keys()], [...bruto.diario.keys()])
  }
  assert.equal(agregados.porEtapa.get(1).eficiencia, brutos.porEtapa.get(1).eficiencia)
})
