// TESTE: regra de cálculo da ANÁLISE INDIVIDUAL (GET /producao/profissional/:id)
// Execute com: node tests/analiseProfissionalRegra_test.js
//
// Cobre os 12 cenários obrigatórios da revisão da rota:
//   1. referência mais rápida que o tempo padrão
//   2. referência mais lenta que o tempo padrão
//   3. profissional sem referência
//   4. referências diferentes por etapa
//   5. produção em várias OPs (referência por OP × referência da etapa)
//   6. registros principais e extras (mesma célula não pode contar 2x)
//   7. produções zeradas e registros inválidos
//   8. ausência de duplicidade na quantidade produzida
//   9. tempo necessário com valores decimais (120 × 1.375 = 165)
//  10. eficiência sem arredondamento intermediário
//  11. profissionais diferentes (cada um usa a própria referência)
//  12. ausência de produção / tempo trabalhado (sem NaN/Infinity)

const { agregarProducoes } = require('../Services/analiseProfissionalService')
const {
  removerProducoesDuplicadas,
  selecionarTempoUtilizado,
  resolverSAMPorProducao,
  calcularEficiencia,
} = require('../utils/producaoCalculos')

let falhas = 0
function verificar(nome, obtido, esperado) {
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado)
  if (!ok) falhas++
  console.log(`${ok ? '✔' : '✖'} ${nome}` + (ok ? '' : ` | esperado: ${JSON.stringify(esperado)} | obtido: ${JSON.stringify(obtido)}`))
}

const dia = (y, m, d) => new Date(Date.UTC(y, m - 1, d))

function prod({ email = 'ana@x.com', op = 1, etapa = 10, qtd = 10, tempo = 60, data = dia(2026, 9, 10), hora = '09:00', id = 1, tipo = 'principal', padrao = 1, descricaoEtapa = 'Costura' }) {
  return {
    id_da_producao: id,
    id_funcionario: email,
    id_da_op: op,
    id_da_funcao: etapa,
    quantidade_pecas: qtd,
    tempo_produzido: tempo,
    data_inicio: data,
    dataReferencia: data,
    hora_registro: hora,
    tipoRegistro: tipo,
    producao_etapa: { id_da_funcao: etapa, descricao: descricaoEtapa, tempo_padrao: padrao },
    producao_peca: { id_da_op: op, descricao: `OP ${op}`, tempo_padrao: padrao },
  }
}

function ref({ email = 'ana@x.com', etapa = 10, opId = null, minutos = 1, medicao = dia(2026, 9, 1), id = 1 }) {
  return {
    id,
    id_funcionario: email,
    id_da_funcao: etapa,
    opId,
    tempo_minutos: minutos,
    tempo_por_peca: null,
    criadoEm: medicao,
    data_medicao: medicao,
  }
}

const ctx = (refs, email = 'ana@x.com') => ({
  referenciasPorEtapa: refs instanceof Map ? refs : new Map(),
  funcionarioEmail: email,
  opsMap: new Map(),
})

// ─────────────────────────────────────────────────────────────
// 0. Fonte única: critério 'maior'
// ─────────────────────────────────────────────────────────────
verificar('selecionar: padrão 2 × ref 1.5 → 2', selecionarTempoUtilizado({ tempoPadrao: 2, tempoReferencia: 1.5, criterio: 'maior' }).tempo, 2)
verificar('selecionar: padrão 1.5 × ref 2 → 2', selecionarTempoUtilizado({ tempoPadrao: 1.5, tempoReferencia: 2, criterio: 'maior' }).tempo, 2)
verificar('selecionar: iguais → mesmo valor', selecionarTempoUtilizado({ tempoPadrao: 2, tempoReferencia: 2, criterio: 'maior' }).tempo, 2)
verificar('selecionar: sem referência → padrão', selecionarTempoUtilizado({ tempoPadrao: 2, tempoReferencia: 0, criterio: 'maior' }).tempo, 2)
verificar('selecionar: sem padrão → referência', selecionarTempoUtilizado({ tempoPadrao: 0, tempoReferencia: 1.5, criterio: 'maior' }).tempo, 1.5)
verificar('selecionar: sem nenhum → 0', selecionarTempoUtilizado({ tempoPadrao: null, tempoReferencia: undefined, criterio: 'maior' }).tempo, 0)
// O critério dos relatórios não muda.
verificar('relatórios continuam no MENOR (1.5)', selecionarTempoUtilizado({ tempoPadrao: 2, tempoReferencia: 1.5 }).tempo, 1.5)

// ─────────────────────────────────────────────────────────────
// 1. Referência MAIS RÁPIDA que o padrão (etapa 10: ref 1,5 × padrão 2) e
// 2. referência MAIS LENTA que o padrão (etapa 20: ref 2,5 × padrão 1,5)
//
// Nos dois casos a referência individual PREVALECE — o padrão só entra
// quando não existe referência válida.
// ─────────────────────────────────────────────────────────────
const refsEtapas = new Map([
  [10, [ref({ etapa: 10, minutos: 1.5, id: 1 })]],
  [20, [ref({ etapa: 20, minutos: 2.5, id: 2 })]],
])
const a1 = agregarProducoes(
  [
    prod({ etapa: 10, padrao: 2, qtd: 10, tempo: 100, id: 1 }), // ref 1.5 prevalece
    prod({ etapa: 20, padrao: 1.5, qtd: 10, tempo: 100, id: 2 }), // ref 2.5 prevalece
  ],
  ctx(refsEtapas)
)
verificar('1: ref 1.5 prevalece sobre padrão 2 → tempo considerado 1.5', a1.porOp.find(o => o.idEtapa === 10).tempoUtilizado, 1.5)
verificar('1: tempo necessário etapa 10 = 10×1.5 = 15', a1.porOp.find(o => o.idEtapa === 10).tempoNecessario, 15)
verificar('1: padrão continua exposto para auditoria (2)', a1.porOp.find(o => o.idEtapa === 10).tempoPadrao, 2)
verificar('2: ref 2.5 vence padrão 1.5 → tempo considerado 2.5', a1.porOp.find(o => o.idEtapa === 20).tempoUtilizado, 2.5)
verificar('2: tempo necessário etapa 20 = 10×2.5 = 25', a1.porOp.find(o => o.idEtapa === 20).tempoNecessario, 25)
verificar('2: referência original preservada (2.5)', a1.porOp.find(o => o.idEtapa === 20).tempoReferenciaOriginalIndividual, 2.5)

// ─────────────────────────────────────────────────────────────
// 3. Profissional sem referência → usa o padrão da etapa
// ─────────────────────────────────────────────────────────────
const a3 = agregarProducoes([prod({ etapa: 30, padrao: 1.375, qtd: 120, tempo: 100, id: 1 })], ctx(new Map()))
const o3 = a3.porOp[0]
verificar('3: sem referência → tempo considerado = padrão 1.375', o3.tempoUtilizado, 1.375)
verificar('3: referência original ausente → null', o3.tempoReferenciaOriginalIndividual, null)
verificar('3: origem = padrão', o3.origemTempoReferencia, 'padrao_ficha')

// ─────────────────────────────────────────────────────────────
// 9. Tempo necessário decimal: 120 × 1.375 = 165 (sem arredondar)
// ─────────────────────────────────────────────────────────────
verificar('9: tempo necessário 120×1.375 = 165 (exato)', o3.tempoNecessario, 165)
verificar('9: só a apresentação arredonda (1.375 → 1.38)', o3.tempoPadrao, 1.38)
verificar('9: resumo preserva o total exato', a3.resumo.tempoNecessario, 165)

// ─────────────────────────────────────────────────────────────
// 4. Referências diferentes por etapa
// ─────────────────────────────────────────────────────────────
const refsPorEtapa = new Map([
  [10, [ref({ etapa: 10, minutos: 0.8, id: 1 })]],
  [20, [ref({ etapa: 20, minutos: 3, id: 2 })]],
])
const a4 = agregarProducoes(
  [
    prod({ etapa: 10, padrao: 0.5, qtd: 100, tempo: 50, id: 1, hora: '08:00' }), // 0.8
    prod({ etapa: 20, padrao: 1, qtd: 20, tempo: 50, id: 2, hora: '09:00' }), // 3
  ],
  ctx(refsPorEtapa)
)
verificar('4: etapa 10 usa a própria ref (0.8)', a4.porOp.find(o => o.idEtapa === 10).tempoUtilizado, 0.8)
verificar('4: etapa 20 usa a própria ref (3)', a4.porOp.find(o => o.idEtapa === 20).tempoUtilizado, 3)
verificar('4: tempo necessário total = 100×0.8 + 20×3 = 140', a4.resumo.tempoNecessario, 140)

// ─────────────────────────────────────────────────────────────
// 5. Várias OPs: referência da OP prevalece sobre a da etapa
// ─────────────────────────────────────────────────────────────
const refsOps = new Map([
  [
    10,
    [
      ref({ etapa: 10, opId: 500, minutos: 0.7, id: 1 }),
      ref({ etapa: 10, opId: null, minutos: 1.2, id: 2 }),
    ],
  ],
])
const a5 = agregarProducoes(
  [
    prod({ op: 500, etapa: 10, padrao: 0.5, qtd: 100, tempo: 60, id: 1, hora: '08:00' }), // ref OP 0.7
    prod({ op: 600, etapa: 10, padrao: 0.5, qtd: 100, tempo: 60, id: 2, hora: '09:00' }), // sem ref OP → 1.2
  ],
  ctx(refsOps)
)
verificar('5: OP 500 usa referência da OP (0.7)', a5.porOp.find(o => o.idOp === 500).tempoUtilizado, 0.7)
verificar('5: OP 600 cai na referência da etapa (1.2)', a5.porOp.find(o => o.idOp === 600).tempoUtilizado, 1.2)
verificar('5: 2 OPs contabilizadas', a5.resumo.opsTrabalhadas, 2)

// ─────────────────────────────────────────────────────────────
// 6/8. Principal + extra na MESMA célula não pode somar 2x
// ─────────────────────────────────────────────────────────────
const duplicados = [
  prod({ etapa: 10, qtd: 45, tempo: 60, id: 100, tipo: 'extra', hora: '08:00', padrao: 0.4 }),
  prod({ etapa: 10, qtd: 45, tempo: 50, id: 101, tipo: 'principal', hora: '08:00', padrao: 0.4 }),
  prod({ etapa: 10, qtd: 30, tempo: 30, id: 102, tipo: 'principal', hora: '09:00', padrao: 0.4 }),
]
const semDuplicidade = removerProducoesDuplicadas(duplicados, { separarPorTipoRegistro: false })
verificar('6: célula principal+extra → 1 lançamento', semDuplicidade.producoes.length, 2)
verificar('6: 1 duplicidade removida', semDuplicidade.removidos, 1)
verificar('6: mantém o registro de maior id', semDuplicidade.producoes.find(p => p.hora_registro === '08:00').id_da_producao, 101)

const a6 = agregarProducoes(semDuplicidade.producoes, ctx(new Map()))
verificar('8: quantidade não duplicada (45+30)', a6.resumo.producaoTotal, 75)
verificar('8: tempo trabalhado não duplicado (50+30)', a6.resumo.tempoTrabalhadoMin, 80)

// Sem a opção, o comportamento histórico dos relatórios é preservado.
const semOpcao = removerProducoesDuplicadas(duplicados)
verificar('6: relatórios mantêm principal e extra separados', semOpcao.producoes.length, 3)

// ─────────────────────────────────────────────────────────────
// 7. Produções zeradas / inválidas
// ─────────────────────────────────────────────────────────────
const a7 = agregarProducoes(
  [
    prod({ qtd: 10, tempo: 50, id: 1 }),
    prod({ qtd: 0, tempo: 60, id: 2, hora: '10:00' }),
    prod({ qtd: -5, tempo: 30, id: 3, hora: '11:00' }),
    prod({ qtd: null, tempo: 60, id: 4, hora: '12:00' }),
  ],
  ctx(new Map())
)
verificar('7: só o lançamento válido entra na produção', a7.resumo.producaoTotal, 10)
verificar('7: tempo trabalhado ignora zerados/inválidos', a7.resumo.tempoTrabalhadoMin, 50)
verificar('7: registros válidos = 1', a7.resumo.registros, 1)
verificar('7: registros ignorados = 3', a7.resumo.registrosIgnorados, 3)

// ─────────────────────────────────────────────────────────────
// 10. Eficiência sem arredondamento intermediário
//     1000 peças × 1.0005 min = 1000.5 min em 100 min → 1000.5%
//     (arredondar o tempo para 1.00 daria 1000%)
// ─────────────────────────────────────────────────────────────
const a10 = agregarProducoes([prod({ padrao: 1.0005, qtd: 1000, tempo: 100, id: 1 })], ctx(new Map()))
verificar('10: tempo necessário exato (1000.5)', a10.resumo.tempoNecessario, 1000.5)
verificar('10: eficiência 1000.5% (sem arredondar o tempo)', a10.resumo.eficienciaReferencia, 1000.5)
verificar('10: arredondar antes daria 1000 (prova do erro)', calcularEficiencia({ producaoPonderada: 1000 * 1, tempoTrabalhado: 100 }), 1000)

// ─────────────────────────────────────────────────────────────
// 11. Profissionais diferentes usam a própria referência
// ─────────────────────────────────────────────────────────────
const refsAnaEBia = new Map([
  [
    10,
    [
      ref({ email: 'ana@x.com', etapa: 10, minutos: 0.6, id: 1 }),
      ref({ email: 'bia@x.com', etapa: 10, minutos: 1.4, id: 2 }),
    ],
  ],
])
const soDaAna = resolverSAMPorProducao({
  refs: refsAnaEBia.get(10),
  funcionarioEmail: 'ana@x.com',
  idOp: 1,
  dataProducao: '2026-09-10',
  tempoPadrao: 0.5,
  usarMaiorTempo: true,
})
const soDaBia = resolverSAMPorProducao({
  refs: refsAnaEBia.get(10),
  funcionarioEmail: 'bia@x.com',
  idOp: 1,
  dataProducao: '2026-09-10',
  tempoPadrao: 0.5,
  usarMaiorTempo: true,
})
verificar('11: Ana usa a referência dela (0.6)', soDaAna.tempo, 0.6)
verificar('11: Bia usa a referência dela (1.4)', soDaBia.tempo, 1.4)
verificar('11: Ana não usa a referência da Bia', soDaBia.tempo === soDaAna.tempo, false)

const ana = agregarProducoes([prod({ email: 'ana@x.com', padrao: 0.5, qtd: 100, tempo: 60, id: 1 })], ctx(refsAnaEBia, 'ana@x.com'))
const bia = agregarProducoes([prod({ email: 'bia@x.com', padrao: 0.5, qtd: 100, tempo: 200, id: 2 })], ctx(refsAnaEBia, 'bia@x.com'))
verificar('11: Ana 100 peças', ana.resumo.producaoTotal, 100)
verificar('11: Bia 100 peças', bia.resumo.producaoTotal, 100)
verificar('11: eficiências diferentes por tempo trabalhado', [ana.resumo.eficienciaReferencia, bia.resumo.eficienciaReferencia], [100, 70])

// ─────────────────────────────────────────────────────────────
// 12. Sem produção / sem tempo trabalhado → zero, sem NaN
// ─────────────────────────────────────────────────────────────
const vazio = agregarProducoes([], ctx(new Map()))
verificar('12: produção 0', vazio.resumo.producaoTotal, 0)
verificar('12: tempo necessário 0', vazio.resumo.tempoNecessario, 0)
verificar('12: eficiência 0', vazio.resumo.eficienciaReferencia, 0)
verificar('12: sem NaN/Infinity', [vazio.resumo.eficienciaReferencia, vazio.resumo.tempoMedioPorPeca, vazio.resumo.tempoReferenciaMedio].every(Number.isFinite), true)
verificar('12: horas trabalhadas 0', vazio.resumo.horasTrabalhadas, 0)

console.log(falhas === 0 ? '\n✅ Todos os testes passaram.' : `\n❌ ${falhas} verificação(ões) falharam.`)
process.exit(falhas === 0 ? 0 : 1)
