// TESTE DE PARIDADE: backend × `src/utils/calculosProducao.js` (fonte da verdade)
// Execute com: node tests/calculosProducaoParity_test.js
//
// Carrega o ARQUIVO REAL do frontend (sem copiar código), transformando os
// `export` em CommonJS num arquivo temporário, e compara com a implementação
// do backend:
//
//   1. calcularEficienciaExata  → idêntica
//   2. calcularEficienciaDecimal → idêntica a calcularEficiencia (1 casa)
//   3. MATRIZ de (padrão × referência): com criterio 'menor' o backend
//      devolve exatamente o mesmo SAM que `resolverSam` do frontend.
//   4. Com criterio 'maior' devolve exatamente Math.max.
//   5. Agregação com tempo misto nos três critérios ('referencia' = padrão
//      da rota, 'menor' = telas de apontamento/relatório, 'maior').
//
// IMPORTANTE: `calculosProducao.js` usa Math.min (SAM = MENOR) nas telas de
// apontamento/relatório. A rota de análise individual usa a resolução
// histórica da fonte única (`resolverSAMPorProducao` sem critério de
// comparação): a referência individual prevalece e o padrão é fallback.
// Este teste garante que a fórmula/agregação é a MESMA e que o critério é
// um parâmetro explícito — não uma segunda interpretação.

const fs = require('fs')
const os = require('os')
const path = require('path')

const FRONT = path.resolve(__dirname, '..', '..', 'acari_tex', 'src', 'utils', 'calculosProducao.js')

let falhas = 0
function verificar(nome, obtido, esperado) {
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado)
  if (!ok) falhas++
  console.log(
    `${ok ? '✔' : '✖'} ${nome}` +
    (ok ? '' : ` | esperado: ${JSON.stringify(esperado)} | obtido: ${JSON.stringify(obtido)}`)
  )
}

// ─────────────────────────────────────────────────────────────────
// Carrega o módulo ESM do frontend como CommonJS
// ─────────────────────────────────────────────────────────────────
function carregarFrontend() {
  const fonte = fs.readFileSync(FRONT, 'utf8').replace(/\bexport\s+(function|const)\b/g, '$1')

  const exportacoes = [
    'calcularEficienciaExata',
    'calcularEficiencia',
    'calcularEficienciaSimples',
    'calcularCapacidadeExata',
    'calcularCapacidade',
    'calcularTempoDisponivelTotal',
    'resolverSam',
    'tempoUtilizadoDe',
    'FORMULA_EFICIENCIA_TEXTO',
  ]

  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'paridade-')), 'calculosProducao.cjs')
  fs.writeFileSync(tmp, `${fonte}\nmodule.exports = { ${exportacoes.join(', ')} }\n`, 'utf8')

  const mod = require(tmp)
  fs.rmSync(path.dirname(tmp), { recursive: true, force: true })
  return mod
}

const front = carregarFrontend()

const {
  calcularEficiencia,
  calcularEficienciaExata,
  calcularEficienciaDecimal,
  selecionarTempoUtilizado,
  resolverSAMPorProducao,
} = require('../utils/producaoCalculos')
const { agregarProducoes } = require('../Services/analiseProfissionalService')
const { removerProducoesDuplicadas } = require('../utils/producaoCalculos')

console.log(`Fonte da verdade: ${FRONT}\n`)

// ─────────────────────────────────────────────────────────────────
// 1 + 2. Fórmulas
// ─────────────────────────────────────────────────────────────────
const casosEficiencia = [
  { producaoPonderada: 0, funcionarios: 1, tempoTrabalhado: 0 },
  { producaoPonderada: 550, funcionarios: 1, tempoTrabalhado: 120 },
  { producaoPonderada: 208.72, funcionarios: 1, tempoTrabalhado: 480 },
  { producaoPonderada: 165, funcionarios: 1, tempoTrabalhado: 100 },
  { producaoPonderada: 250, funcionarios: 1, tempoTrabalhado: 100 },
  { producaoPonderada: 1000.5, funcionarios: 1, tempoTrabalhado: 100 },
  { producaoPonderada: 400, funcionarios: 2, tempoTrabalhado: 300 },
]

for (const caso of casosEficiencia) {
  const rotulo = `f=${caso.funcionarios} t=${caso.tempoTrabalhado} p=${caso.producaoPonderada}`
  verificar(`exata idêntica (${rotulo})`, calcularEficienciaExata(caso), front.calcularEficienciaExata(caso))
  verificar(`1 casa idêntica (${rotulo})`, calcularEficienciaDecimal(caso), front.calcularEficiencia(caso))
}

// ─────────────────────────────────────────────────────────────────
// 3 + 4. Matriz padrão × referência
// ─────────────────────────────────────────────────────────────────
const tempos = [0, 0.4, 0.44, 1, 1.2, 1.375, 2, 2.5, 3, 5]
let comparacoes = 0
let divergenciasMaior = 0
let paresComTemposDiferentes = 0

for (const padrao of tempos) {
  for (const referencia of tempos) {
    const doFront = front.resolverSam({ tempoPadrao: padrao, tempoReferencia: referencia })

    const menor = selecionarTempoUtilizado({ tempoPadrao: padrao, tempoReferencia: referencia, criterio: 'menor' }).tempo
    const maior = selecionarTempoUtilizado({ tempoPadrao: padrao, tempoReferencia: referencia, criterio: 'maior' }).tempo

    if (menor !== doFront) {
      falhas++
      console.log(`✖ criterio 'menor' diverge do frontend (padrão ${padrao} × ref ${referencia}): ${menor} ≠ ${doFront}`)
    }

    const esperadoMaior = Math.max(padrao, referencia)
    if (maior !== esperadoMaior) {
      falhas++
      console.log(`✖ criterio 'maior' não é Math.max (padrão ${padrao} × ref ${referencia}): ${maior} ≠ ${esperadoMaior}`)
    }

    if (padrao > 0 && referencia > 0 && padrao !== referencia) paresComTemposDiferentes++
    if (menor !== maior) divergenciasMaior++
    comparacoes++
  }
}

verificar(`matriz ${comparacoes} pares — 'menor' = resolverSam do frontend`, falhas, 0)
verificar("matriz — 'maior' = Math.max em todos os pares", divergenciasMaior > 0, true)
verificar(
  'matriz — maior difere de menor exatamente quando padrão ≠ referência',
  divergenciasMaior,
  paresComTemposDiferentes
)

// ─────────────────────────────────────────────────────────────────
// 5. Agregação com tempo misto (Teste C) nos dois critérios
// ─────────────────────────────────────────────────────────────────
const dia = new Date(Date.UTC(2026, 8, 10))
const FUNC = 'prof@empresa.com'

function prod({ op, etapa, qtd, tempo, padrao, id, hora }) {
  return {
    id_da_producao: id,
    id_funcionario: FUNC,
    id_da_op: op,
    id_da_funcao: etapa,
    quantidade_pecas: qtd,
    tempo_produzido: tempo,
    data_inicio: dia,
    dataReferencia: dia,
    hora_registro: hora,
    tipoRegistro: 'principal',
    producao_funcionario: { nome: 'Prof', foto: null },
    producao_etapa: { id_da_funcao: etapa, descricao: `Etapa ${etapa}`, tempo_padrao: padrao },
    producao_peca: { id_da_op: op, descricao: `OP ${op}`, tempo_padrao: padrao },
  }
}

const producoes = [
  prod({ op: 500, etapa: 21, qtd: 100, tempo: 60, padrao: 2, id: 1, hora: '09:00' }),
  prod({ op: 500, etapa: 22, qtd: 100, tempo: 60, padrao: 3, id: 2, hora: '10:00' }),
]

const refs = new Map([
  [21, [{ id: 1, id_funcionario: FUNC, id_da_funcao: 21, opId: 500, tempo_minutos: 2.5, criadoEm: dia, data_medicao: dia }]],
  [22, [{ id: 2, id_funcionario: FUNC, id_da_funcao: 22, opId: 500, tempo_minutos: 2, criadoEm: dia, data_medicao: dia }]],
])

const ctx = { referenciasPorEtapa: refs, funcionarioEmail: FUNC, opsMap: new Map() }
const validas = removerProducoesDuplicadas(producoes, { separarPorTipoRegistro: false }).producoes

// Cálculo "à mão" seguindo calculosProducao.js: SAM por etapa = resolverSam
const samA = front.resolverSam({ tempoPadrao: 2, tempoReferencia: 2.5 })
const samB = front.resolverSam({ tempoPadrao: 3, tempoReferencia: 2 })
const esperadoMenor = 100 * samA + 100 * samB

const menor = agregarProducoes(validas, { ...ctx, criterioTempo: 'menor' })
const maior = agregarProducoes(validas, { ...ctx, criterioTempo: 'maior' })

verificar('SAM da etapa A pelo frontend', samA, 2)
verificar('SAM da etapa B pelo frontend', samB, 2)
verificar('agregação criterio menor = soma com resolverSam', menor.resumo.tempoNecessario, esperadoMenor)
verificar('agregação criterio menor = 400', menor.resumo.tempoNecessario, 400)
verificar(
  'eficiência criterio menor = fórmula do frontend',
  menor.resumo.eficienciaReferencia,
  front.calcularEficiencia({ producaoPonderada: 400, funcionarios: 1, tempoTrabalhado: 120 })
)
verificar('agregação criterio maior = 550', maior.resumo.tempoNecessario, 550)
verificar(
  'eficiência criterio maior = fórmula do frontend',
  maior.resumo.eficienciaReferencia,
  front.calcularEficiencia({ producaoPonderada: 550, funcionarios: 1, tempoTrabalhado: 120 })
)
verificar('mesma quantidade nos dois critérios', menor.resumo.producaoTotal, maior.resumo.producaoTotal)
verificar('mesmo tempo trabalhado nos dois critérios', menor.resumo.tempoTrabalhadoMin, maior.resumo.tempoTrabalhadoMin)

// Garante que o backend e o frontend concordam no arredondamento final
verificar(
  'backend 1 casa = frontend 1 casa (550/120)',
  maior.resumo.eficienciaReferencia,
  front.calcularEficiencia({ producaoPonderada: 550, funcionarios: 1, tempoTrabalhado: 120 })
)

// ─────────────────────────────────────────────────────────────────
// 6. Critério PADRÃO da rota (referência prevalece)
//
// É a resolução histórica de `resolverSAMPorProducao` sem critério de
// comparação — a mesma função usada pelos relatórios. Aqui a etapa A tem
// referência 2,5 (vence o padrão 2) e a etapa B referência 2 (vence o
// padrão 3).
// ─────────────────────────────────────────────────────────────────
const padraoRota = agregarProducoes(validas, ctx)

const samPadrao = (etapa, padrao, ref) =>
  resolverSAMPorProducao({
    refs: new Map([[etapa, [{ id: 1, id_funcionario: FUNC, id_da_funcao: etapa, opId: 500, tempo_minutos: ref, criadoEm: dia, data_medicao: dia }]]]).get(etapa),
    funcionarioEmail: FUNC,
    idOp: 500,
    dataProducao: '2026-09-10',
    tempoPadrao: padrao,
  })

const samPadraoA = samPadrao(21, 2, 2.5)
const samPadraoB = samPadrao(22, 3, 2)

verificar('SAM padrão da rota — etapa A (referência 2,5)', samPadraoA.tempo, 2.5)
verificar('SAM padrão da rota — etapa B (referência 2 vence padrão 3)', samPadraoB.tempo, 2)
verificar('critério auditável — etapa A', samPadraoA.criterioTempo, 'referencia')
verificar('critério auditável — etapa B', samPadraoB.criterioTempo, 'referencia')
verificar(
  'agregação com o critério padrão da rota = Σ(qtd × SAM da fonte única)',
  padraoRota.resumo.tempoNecessario,
  100 * samPadraoA.tempo + 100 * samPadraoB.tempo
)
verificar('agregação padrão da rota (450)', padraoRota.resumo.tempoNecessario, 450)
verificar(
  'a rota NÃO aplica um SAM único às 200 passagens',
  padraoRota.resumo.tempoNecessario !== 100 * samPadraoB.tempo + 100 * samPadraoB.tempo,
  true
)
verificar(
  'eficiência com o critério padrão da rota',
  padraoRota.resumo.eficienciaReferencia,
  front.calcularEficiencia({ producaoPonderada: 450, funcionarios: 1, tempoTrabalhado: 120 })
)

console.log('\n' + (falhas === 0 ? '✅ Todos os testes passaram.' : `❌ ${falhas} verificação(ões) falharam.`))
process.exit(falhas === 0 ? 0 : 1)
