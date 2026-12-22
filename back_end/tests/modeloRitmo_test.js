const test = require('node:test')
const assert = require('node:assert/strict')
const { treinar, prever } = require('../Services/modeloRitmo')

function historico(ritmo, pessoas = 10, dias = 25) {
  const porFuncionario = new Map()
  for (let i = 0; i < pessoas; i++) {
    const diario = new Map()
    for (let d = 1; d <= dias; d++) {
      const dia = '2026-11-' + String(d).padStart(2, '0')
      diario.set(dia, { ponderada: 60 * ritmo(d, i), tempo: 60 })
    }
    porFuncionario.set(i, { porEtapa: new Map([[1, { diario }]]) })
  }
  return { porFuncionario }
}

const hoje = '2026-11-26'
const alternado = d => d % 2 ? 0.5 : 1

test('aprende variação previsível e não extrapola o histórico individual', () => {
  const perfis = historico(alternado)
  const modelo = treinar(perfis, hoje)
  assert.equal(modelo.ativo, true)
  assert.ok(modelo.erroModeloPp < modelo.erroHistoricoPp)
  const perfil = perfis.porFuncionario.get(0).porEtapa.get(1)
  const ritmo = prever(modelo, perfil, hoje)
  assert.ok(ritmo > 0.9 && ritmo <= 1)
  assert.equal(prever(modelo, perfil, '2026-11-01'), null)
  assert.equal(prever(modelo, perfil, '2027-01-01'), null)
  assert.equal(prever(modelo, undefined, hoje), null)
})

test('treino exclui dias de teste e a avaliação exclui o dia em andamento', () => {
  const modelo = treinar(historico(alternado), hoje)
  const comHoje = treinar(historico(d => d >= 26 ? 100 : alternado(d), 10, 28), hoje)
  assert.deepEqual(comHoje, modelo)
  const testeDiferente = treinar(historico(d => d >= 20 ? 0.7 : alternado(d)), hoje)
  assert.deepEqual(testeDiferente.pesos, modelo.pesos)
  assert.notEqual(testeDiferente.erroModeloPp, modelo.erroModeloPp)
})

test('empate e dados escassos preservam a média histórica', () => {
  const empate = treinar(historico(() => 1), hoje)
  assert.equal(empate.ativo, false)
  assert.equal(empate.motivo, 'sem_melhoria')
  assert.equal(empate.erroHistoricoPp, 0)
  assert.equal(treinar(historico(alternado, 1), hoje).motivo, 'historico_insuficiente')
  assert.equal(treinar(historico(alternado, 10, 2), hoje).ativo, false)
})
