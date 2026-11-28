// TESTE: cálculos da análise individual (agregação pura, sem banco)
// Execute com: node tests/analiseProfissionalCalculos_test.js
//
// Cobre os cenários obrigatórios:
//   T1. Referência MAIOR que o padrão ........ 100 × 2 (menor)   = 200
//   T2. Somente tempo padrão ................. 100 × 3           = 300
//   T3. Tempo MISTO .......................... 200 + 300         = 500
//   T4. Quantidades diferentes ............... 240 + 240 + 180   = 660
//   T5. Tempo trabalhado independe de etapas . 180 → 120 minutos
//   T6. Precisão decimal ..................... 120 × 1,375       = 165
//   E. Várias OPs (mesma etapa) .............. 50 + 75           = 125
//   F. Referência menor que o padrão ......... 120 × 1,375       = 165
//   G. Tempo trabalhado contado uma vez ...... dedupe não duplica minutos
//
// REGRA DESTA ROTA (a mesma de todas as telas):
//
//   tempo considerado da etapa = MENOR tempo válido entre
//     · tempo padrão da etapa
//     · tempo de referência individual do profissional (quando existir)
//
// É `selecionarTempoUtilizado` com criterio 'menor' — a mesma função que
// `resolverSam` do frontend e o relatório de produção usam
// (`usarMenorTempo: true`). A referência NUNCA aumenta o tempo necessário
// acima do padrão, e sempre aparece em `tempoReferenciaOriginalIndividual`
// para auditoria.
//
// Ver `tests/calculosProducaoParity_test.js` para a comparação com a
// implementação de referência do frontend.

const {
  agregarProducoes,
} = require('../Services/analiseProfissionalService')
const {
  removerProducoesDuplicadas,
} = require('../utils/producaoCalculos')

let falhas = 0
function verificar(nome, obtido, esperado) {
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado)
  if (!ok) falhas++
  console.log(
    `${ok ? '✔' : '✖'} ${nome}` +
    (ok ? '' : ` | esperado: ${JSON.stringify(esperado)} | obtido: ${JSON.stringify(obtido)}`)
  )
}

const dia = (y, m, d, hora = 0) => new Date(Date.UTC(y, m - 1, d, hora))
const FUNC = 'prof@empresa.com'

function prod({ op, etapa, qtd, tempo, padrao, data, hora = '09:00', id = 1, tipo = 'principal', descricao = 'Etapa' }) {
  return {
    id_da_producao: id,
    id_funcionario: FUNC,
    id_da_op: op,
    id_da_funcao: etapa,
    quantidade_pecas: qtd,
    tempo_produzido: tempo,
    data_inicio: data,
    dataReferencia: data,
    hora_registro: hora,
    tipoRegistro: tipo,
    producao_funcionario: { nome: 'Prof', foto: null },
    producao_etapa: { id_da_funcao: etapa, descricao, tempo_padrao: padrao },
    producao_peca: { id_da_op: op, descricao: `OP ${op}`, tempo_padrao: padrao },
  }
}

function ref({ id, etapa, op, tempo, data }) {
  return {
    id,
    id_funcionario: FUNC,
    id_da_funcao: etapa,
    opId: op,
    tempo_minutos: tempo,
    tempo_por_peca: null,
    criadoEm: data,
    data_medicao: data,
  }
}

/** Agrega aplicando a MESMA preparação da rota (dedupe por célula). */
function agregar(producoes, refsPorEtapa = new Map()) {
  const dedupe = removerProducoesDuplicadas(producoes, { separarPorTipoRegistro: false })
  const agregado = agregarProducoes(dedupe.producoes, {
    referenciasPorEtapa: refsPorEtapa,
    funcionarioEmail: FUNC,
    opsMap: new Map(),
  })
  return { ...agregado, removidos: dedupe.removidos }
}

const D1 = dia(2026, 9, 10)

// ═══════════════════════════════════════════════════════════════════
// T1 — Referência MAIOR que o padrão não infla o tempo necessário
//   100 peças · padrão 2 · referência 2,5 → MENOR = 2 → 200 min
//   A referência continua exposta (2,5) para auditoria.
// ═══════════════════════════════════════════════════════════════════
{
  const refs = new Map([[12, [ref({ id: 1, etapa: 12, op: 2, tempo: 2.5, data: D1 })]]])
  const b = agregar(
    [prod({ op: 2, etapa: 12, qtd: 100, tempo: 100, padrao: 2, data: D1 })],
    refs
  )
  const linha = b.porOp[0]

  verificar('T1: referência original preservada (2,5)', linha.tempoReferenciaOriginalIndividual, 2.5)
  verificar('T1: tempo padrão da etapa', linha.tempoPadrao, 2)
  verificar('T1: tempo considerado = MENOR (2)', linha.tempoConsiderado, 2)
  verificar('T1: critério = padrão (menor venceu)', linha.criterioTempo, 'padrao')
  verificar('T1: tempo necessário', linha.tempoNecessario, 200)
  verificar('T1: NÃO usa a referência 2,5 (que daria 250)', b.resumo.tempoNecessario, 200)
  verificar('T1: eficiência (200/100 = 200%)', b.resumo.eficienciaReferencia, 200)
}

// ═══════════════════════════════════════════════════════════════════
// T2 — Somente padrão
//   100 peças · padrão 3 · sem referência → 300 min
// ═══════════════════════════════════════════════════════════════════
{
  const a = agregar([prod({ op: 1, etapa: 11, qtd: 100, tempo: 60, padrao: 3, data: D1 })])
  const linha = a.porOp[0]

  verificar('T2: produção', a.resumo.producaoTotal, 100)
  verificar('T2: tempo padrão da etapa', linha.tempoPadrao, 3)
  verificar('T2: sem referência individual', linha.tempoReferenciaOriginalIndividual, null)
  verificar('T2: tempo considerado = padrão', linha.tempoConsiderado, 3)
  verificar('T2: critério = padrão', linha.criterioTempo, 'padrao')
  verificar('T2: tempo necessário', linha.tempoNecessario, 300)
  verificar('T2: tempo necessário total', a.resumo.tempoNecessario, 300)
  verificar('T2: peças únicas (OP com 1 etapa)', a.resumo.pecasUnicas, 100)
}

// ═══════════════════════════════════════════════════════════════════
// T3 — TEMPO MISTO
//
//   Costura: 100 peças · padrão 2 · referência 2,5 → menor 2 → 200
//   Revisão: 100 peças · padrão 3 · sem referência → 3       → 300
//   Total: 500 min. As 200 "peças" são 200 passagens, não 200 únicas.
// ═══════════════════════════════════════════════════════════════════
{
  const refs = new Map([
    [21, [ref({ id: 1, etapa: 21, op: 500, tempo: 2.5, data: D1 })]],
  ])

  const c = agregar(
    [
      prod({ op: 500, etapa: 21, qtd: 100, tempo: 60, padrao: 2, data: D1, id: 1, descricao: 'Costura' }),
      prod({ op: 500, etapa: 22, qtd: 100, tempo: 60, padrao: 3, data: D1, id: 2, hora: '10:00', descricao: 'Revisão' }),
    ],
    refs
  )

  const etapaA = c.porOp.find(l => l.idEtapa === 21)
  const etapaB = c.porOp.find(l => l.idEtapa === 22)

  verificar('T3: etapa A — tempo considerado (menor 2 × 2,5)', etapaA.tempoConsiderado, 2)
  verificar('T3: etapa A — critério', etapaA.criterioTempo, 'padrao')
  verificar('T3: etapa A — tempo necessário', etapaA.tempoNecessario, 200)

  verificar('T3: etapa B — tempo considerado', etapaB.tempoConsiderado, 3)
  verificar('T3: etapa B — critério', etapaB.criterioTempo, 'padrao')
  verificar('T3: etapa B — tempo necessário', etapaB.tempoNecessario, 300)

  verificar('T3: tempo necessário total', c.resumo.tempoNecessario, 500)
  verificar('T3: etapa com referência NÃO usa 2,5', etapaA.tempoNecessario === 250, false)
  verificar('T3: NÃO aplica um único SAM às 200 peças', c.resumo.tempoNecessario !== 400, true)

  verificar('T3: peças processadas por etapa', c.resumo.pecasProcessadas, 200)
  verificar('T3: apontamentos', c.resumo.apontamentos, 2)
  verificar('T3: peças únicas indeterminadas (OP com 2 etapas)', c.resumo.pecasUnicas, null)
  verificar('T3: pecasUnicasPorOp marca indeterminado', c.resumo.pecasUnicasPorOp[0].pecasUnicas, null)
  verificar('T3: pecasUnicasPorOp etapas com produção', c.resumo.pecasUnicasPorOp[0].etapasComProducao, 2)

  verificar('T3: tempo trabalhado (60+60)', c.resumo.tempoTrabalhadoMin, 120)
  verificar('T3: eficiência 500/120', c.resumo.eficienciaReferencia, 416.7)
  verificar('T3: eficiência exata preservada', Math.round(c.resumo.eficienciaReferenciaExata * 100) / 100, 416.67)
}

// ═══════════════════════════════════════════════════════════════════
// T4 — Misto com três etapas, quantidades diferentes
//   120 × 2   (padrão 2 × ref 2,5)  = 240
//    80 × 3   (padrão, sem ref)     = 240
//   100 × 1,8 (padrão 2 × ref 1,8)  = 180
//   Total: 660 min
// ═══════════════════════════════════════════════════════════════════
{
  const refs = new Map([
    [31, [ref({ id: 1, etapa: 31, op: 600, tempo: 2.5, data: D1 })]],
    [34, [ref({ id: 2, etapa: 34, op: 600, tempo: 1.8, data: D1 })]],
  ])

  const d = agregar(
    [
      prod({ op: 600, etapa: 31, qtd: 120, tempo: 60, padrao: 2, data: D1, id: 1 }),
      prod({ op: 600, etapa: 33, qtd: 80, tempo: 60, padrao: 3, data: D1, id: 2, hora: '10:00' }),
      prod({ op: 600, etapa: 34, qtd: 100, tempo: 60, padrao: 2, data: D1, id: 3, hora: '11:00' }),
    ],
    refs
  )

  const etapa31 = d.porOp.find(l => l.idEtapa === 31)
  const etapa33 = d.porOp.find(l => l.idEtapa === 33)
  const etapa34 = d.porOp.find(l => l.idEtapa === 34)

  verificar('T4: 120 pcs × 2 (menor entre padrão 2 e ref 2,5)', etapa31.tempoNecessario, 240)
  verificar('T4: 80 pcs × 3 (padrão, sem referência)', etapa33.tempoNecessario, 240)
  verificar('T4: 100 pcs × 1,8 (referência menor que o padrão)', etapa34.tempoNecessario, 180)
  verificar('T4: tempo necessário total', d.resumo.tempoNecessario, 660)
  verificar('T4: peças processadas', d.resumo.pecasProcessadas, 300)
  verificar('T4: critérios por etapa', [etapa31.criterioTempo, etapa33.criterioTempo, etapa34.criterioTempo], ['padrao', 'padrao', 'referencia'])
  verificar('T4: eficiência 660/180', d.resumo.eficienciaReferencia, 366.7)
}

// ═══════════════════════════════════════════════════════════════════
// E — Várias OPs com a MESMA etapa: cada OP usa a SUA referência
//   OP 700: ref 0,5 (padrão 2) → 100 × 0,5 = 50
//   OP 800: ref 1,5 (padrão 2) →  50 × 1,5 = 75
// ═══════════════════════════════════════════════════════════════════
{
  const refs = new Map([
    [40, [
      ref({ id: 1, etapa: 40, op: 700, tempo: 0.5, data: D1 }),
      ref({ id: 2, etapa: 40, op: 800, tempo: 1.5, data: D1 }),
    ]],
  ])

  const e = agregar(
    [
      prod({ op: 700, etapa: 40, qtd: 100, tempo: 60, padrao: 2, data: D1, id: 1 }),
      prod({ op: 800, etapa: 40, qtd: 50, tempo: 60, padrao: 2, data: D1, id: 2, hora: '10:00' }),
    ],
    refs
  )

  const op700 = e.porOp.find(l => l.idOp === 700)
  const op800 = e.porOp.find(l => l.idOp === 800)

  verificar('E: OP 700 usa a referência da OP 700', op700.tempoConsiderado, 0.5)
  verificar('E: OP 800 usa a referência da OP 800', op800.tempoConsiderado, 1.5)
  verificar('E: OP 700 tempo necessário', op700.tempoNecessario, 50)
  verificar('E: OP 800 tempo necessário', op800.tempoNecessario, 75)
  verificar('E: total (sem misturar tempos)', e.resumo.tempoNecessario, 125)
  verificar('E: nenhuma quantidade duplicada', e.resumo.producaoTotal, 150)
}

// ═══════════════════════════════════════════════════════════════════
// F / T6 — Precisão decimal: 120 × 1,375 = 165 (sem arredondar 1,375)
// ═══════════════════════════════════════════════════════════════════
{
  const refs = new Map([[50, [ref({ id: 1, etapa: 50, op: 900, tempo: 1.375, data: D1 })]]])

  const f = agregar(
    [prod({ op: 900, etapa: 50, qtd: 120, tempo: 100, padrao: 1.5, data: D1 })],
    refs
  )

  verificar('F: tempo considerado preserva 1,375', f.porOp[0].tempoConsiderado, 1.375)
  verificar('F: tempo necessário = 165', f.resumo.tempoNecessario, 165)
  verificar('F: nada de 1,38 no cálculo', f.resumo.tempoNecessario === 165.6, false)
}

// ═══════════════════════════════════════════════════════════════════
// G — Tempo trabalhado contado UMA vez
//   Célula 09:00 gravada como principal + extra (10 peças, 60 min cada)
//   Célula 10:00 normal (10 peças, 60 min)
//   → 1 apontamento da célula duplicada (não 2) e 120 min no total.
// ═══════════════════════════════════════════════════════════════════
{
  const g = agregar([
    prod({ op: 1000, etapa: 60, qtd: 10, tempo: 60, padrao: 2, data: D1, id: 1, hora: '09:00', tipo: 'principal' }),
    prod({ op: 1000, etapa: 60, qtd: 10, tempo: 60, padrao: 2, data: D1, id: 2, hora: '09:00', tipo: 'extra' }),
    prod({ op: 1000, etapa: 60, qtd: 10, tempo: 60, padrao: 2, data: D1, id: 3, hora: '10:00', tipo: 'principal' }),
  ])

  verificar('G: célula duplicada removida', g.removidos, 1)
  verificar('G: apontamentos', g.resumo.apontamentos, 2)
  verificar('G: produção não duplicada', g.resumo.producaoTotal, 20)
  verificar('G: tempo trabalhado = 120 (não 180)', g.resumo.tempoTrabalhadoMin, 120)
  verificar('G: horas trabalhadas', g.resumo.horasTrabalhadas, 2)
  verificar('G: tempo necessário = 2 por peça', g.resumo.tempoNecessario, 40)
}

// ═══════════════════════════════════════════════════════════════════
// T5 — Tempo trabalhado NÃO depende do número de etapas
//   Duas etapas na mesma hora, 60 min cada => a hora vale 60, não 120.
// ═══════════════════════════════════════════════════════════════════
{
  const h = agregar([
    prod({ op: 3000, etapa: 71, qtd: 100, tempo: 60, padrao: 1, data: D1, id: 1, hora: '09:00' }),
    prod({ op: 3000, etapa: 72, qtd: 100, tempo: 60, padrao: 1, data: D1, id: 2, hora: '09:00' }),
    prod({ op: 3000, etapa: 71, qtd: 100, tempo: 60, padrao: 1, data: D1, id: 3, hora: '10:00' }),
  ])

  verificar('T5: soma crua dos apontamentos', h.resumo.tempoTrabalhadoBruto, 180)
  verificar('T5: tempo trabalhado (09:00 + 10:00 = 120)', h.resumo.tempoTrabalhadoMin, 120)
  verificar('T5: excedente da hora exposto', h.resumo.minutosAjustadosHora, 60)
  verificar('T5: quantidade não é afetada', h.resumo.pecasProcessadas, 300)
  verificar('T5: tempo necessário não é afetado', h.resumo.tempoNecessario, 300)
  verificar('T5: eficiência 300/120', h.resumo.eficienciaReferencia, 250)
  verificar('T5: soma dos minutos por etapa = tempo da hora', h.porOp.reduce((s, l) => s + l.tempoTrabalhadoMin, 0), 120)
}

console.log('\n' + (falhas === 0 ? '✅ Todos os testes passaram.' : `❌ ${falhas} verificação(ões) falharam.`))
process.exit(falhas === 0 ? 0 : 1)
