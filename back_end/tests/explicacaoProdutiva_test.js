const test = require('node:test')
const assert = require('node:assert/strict')
const { explicar } = require('../Services/explicacaoProdutiva')

const resultado = {
  resumo: { eficienciaGeralAtual: 72 },
  prioridadeStatus: { status: 'definida' },
  etapaPrioritaria: { descricao: 'privado', eficienciaAtual: 40, metaPendente: 150 },
  recomendacao: {
    funcionario: 'privado', funcionarioEmail: 'privado', justificativa: 'privado',
    duracaoMinutos: 60, depois: { eficienciaGeral: 75 }, deltaGeralPp: 3,
  },
}

test('explicação opcional e isolada por estabelecimento', async t => {
  const original = process.env.GEMINI_API_KEY
  t.after(() => {
    if (original == null) delete process.env.GEMINI_API_KEY
    else process.env.GEMINI_API_KEY = original
  })
  process.env.GEMINI_API_KEY = ''
  assert.match((await explicar('a', resultado)).aviso, /configurada/)
  process.env.GEMINI_API_KEY = 'teste'
  let enviado
  const resposta = await explicar('a', {
    ...resultado,
    outrasOportunidades: [{
      ...resultado.recomendacao, funcionario: 'privado 2', etapaOrigem: 'privado 3',
      etapaDestino: 'privado 4', deltaGeralPp: 1, riscoGargalo: true,
    }],
  }, async dados => {
    enviado = dados
    return JSON.stringify({ P0: 'Melhor ganho ajustado.' })
  })
  assert.doesNotMatch(JSON.stringify(enviado), /privado/)
  assert.equal(enviado.cenarios.P0.variacaoGeralPp, 3)
  assert.deepEqual(Object.keys(enviado.cenarios), ['P0'])
  assert.equal(resposta.opcoes.length, 1)
  assert.equal(resposta.opcoes[0].funcionario, 'privado')
  assert.equal(resposta.opcoes[0].motivo, 'Melhor ganho ajustado.')
  assert.equal(resposta.opcoes[0].minutos, 60)
  const invalida = await explicar('e', resultado, async () => '{"P1":"outro"}')
  assert.match(invalida.aviso, /disponíveis/)
  const repetida = await explicar('a', resultado, async () => assert.fail('Consulta duplicada'))
  assert.equal(repetida, null)
  const semRecomendacao = { ...resultado, recomendacao: null, etapaPrioritaria: null }
  const vazio = await explicar('b', semRecomendacao, async dados => { enviado = dados })
  assert.deepEqual(enviado.cenarios, {})
  assert.equal(enviado.destino, null)
  assert.match(vazio.aviso, /disponíveis/)
  await explicar('d', {
    ...resultado,
    recomendacao: null,
    mensagem: 'Nenhum profissional elegível.',
    profissionaisElegiveis: [],
    profissionaisDescartados: [
      ...Array(9).fill({ funcionario: 'privado', motivo: 'sem produção válida registrada na etapa de destino' }),
      { funcionarioEmail: 'privado', motivo: 'já está na etapa de destino' },
      ...Array(3).fill({ motivo: 'sem produção no dia-base (presença não confirmada)' }),
    ],
  }, async dados => { enviado = dados })
  assert.equal(enviado.motivoSemRecomendacao, 'Nenhum profissional elegível.')
  assert.equal(enviado.equipe.elegiveis, 0)
  assert.deepEqual(enviado.equipe.excluidosPorMotivo, {
    'sem experiência registrada na etapa de destino': 9,
    'já está na etapa de destino': 1,
  })
  assert.doesNotMatch(JSON.stringify(enviado), /privado|dia-base|produção válida/)
  const falha = await explicar('c', resultado, async () => { throw Error('privado') })
  assert.doesNotMatch(falha.aviso, /privado/)
})
