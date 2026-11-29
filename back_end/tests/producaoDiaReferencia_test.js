// TESTE: Eficiência Referência (base Tempo Referência) × Eficiência Ficha
// Execute com: node tests/producaoDiaReferencia_test.js
//
// Regressão do bug em que a "Eficiência Referência Geral" do componente
// ProducaoDia retornava o MESMO número da eficiência pelo Tempo Padrão.
//
// Causa raiz coberta aqui: os indicadores de referência usavam
// `resolverSam` (o MENOR entre ficha e referência — regra exclusiva da
// Eficiência Geral), então toda vez que o Tempo Ficha era menor que o
// Tempo Referência a capacidade de referência virava a da ficha.
//
// Contratos validados:
//   1. Referência < Ficha  → Referência usa a referência; Geral usa o menor.
//   2. Ficha < Referência  → Referência NÃO pode ser igual à Ficha (bug).
//   3. Sem referência      → Referência null (nunca ficha); Ficha intacta.
//   4. Referência parcial  → total de referência indisponível (null).
//   5. Agregação por OP e média ponderada na base correta.
//   6. Escolha do registro de referência pela data da consulta.

const fs = require('fs')
const os = require('os')
const path = require('path')

const SRC = path.resolve(__dirname, '..', '..', 'acari_tex', 'src', 'utils')

let falhas = 0
function verificar(nome, obtido, esperado) {
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado)
  if (!ok) falhas++
  console.log(
    `${ok ? '✔' : '✖'} ${nome}` +
    (ok ? '' : ` | esperado: ${JSON.stringify(esperado)} | obtido: ${JSON.stringify(obtido)}`)
  )
}
function aprox(nome, obtido, esperado, casas = 2) {
  const ok = Math.abs(Number(obtido) - Number(esperado)) < 10 ** -casas / 2
  if (!ok) falhas++
  console.log(`${ok ? '✔' : '✖'} ${nome}` + (ok ? '' : ` | esperado ≈ ${esperado} | obtido: ${obtido}`))
}

// ─────────────────────────────────────────────────────────────────
// Carrega os módulos ESM do frontend como CommonJS (sem copiar código)
// ─────────────────────────────────────────────────────────────────
function carregarModulo(nome, exportacoes) {
  const arquivo = path.join(SRC, `${nome}.js`)
  const fonte = fs
    .readFileSync(arquivo, 'utf8')
    .replace(
      /import\s*\{([\s\S]*?)\}\s*from\s*'@\/utils\/([A-Za-z0-9_]+)'/g,
      (_m, nomes, dep) => `const {${nomes}} = require('./${dep}.cjs')`
    )
    .replace(/\bexport\s+(function|const)\b/g, '$1')

  const destino = path.join(dirTmp, `${nome}.cjs`)
  fs.writeFileSync(destino, `${fonte}\nmodule.exports = { ${exportacoes.join(', ')} }\n`, 'utf8')
  return require(destino)
}

const dirTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'producao-dia-ref-'))

const calculos = carregarModulo('calculosProducao', ['resolverSam', 'calcularEficiencia', 'calcularEficienciaExata'])
carregarModulo('tempoReferencia', ['escolherReferenciaPorData'])
const shared = carregarModulo('producaoCompartilhada', [
  'calcularTotaisFuncionarioDia',
  'calcularEficienciaLinhaReferencia',
  'calcularEficienciaFuncionarioReferencia',
  'calcularEficienciaFuncionarioPadrao',
  'agruparProducaoPorOp',
  'resumoConsolidadoOp',
  'calcularEficienciaMediaPonderadaOps',
  'calcularEficienciaOpReferenciaExata',
])

const DIA = '2026-09-10'

function ref({ etapaId, opId = 100, funcionario = 'ana@x.com', tempo, data = '2026-09-01', id = 1 }) {
  return {
    id,
    id_funcionario: funcionario,
    id_da_funcao: etapaId,
    opId,
    tempo_minutos: tempo,
    data_medicao: `${data}T00:00:00.000Z`,
  }
}

function etapa({ opId = 100, etapaId = 10, tempoPadrao = 2, refs = [] }) {
  return { id_da_op: opId, id_da_funcao: etapaId, tempo_padrao: tempoPadrao, tempo_referencia: refs }
}

function funcionario({ email = 'ana@x.com', nome = 'Ana', linhas = [] } = {}) {
  return { email, nome, linhas }
}

function linha({ opId = 100, etapaId = 10, descricao = 'Costura', tempoPadrao = 2, quantidade = 100, tempoProduzido = 60, hora = '09:00' }) {
  return {
    id: `${opId}-${etapaId}`,
    opId,
    etapaId,
    descricao,
    tempoPadrao,
    registros: { [hora]: { quantidade, tempoProduzido } },
  }
}

function mapaEtapas(lista) {
  const mapa = new Map()
  for (const e of lista) {
    const chave = e.id_da_funcao
    if (!mapa.has(chave)) mapa.set(chave, [])
    mapa.get(chave).push(e)
  }
  return mapa
}

console.log('Eficiência Referência × Eficiência Ficha — ProducaoDia\n')

// ─────────────────────────────────────────────────────────────────
// 1. Referência MENOR que a Ficha
//    100 pç · 60 min · Ficha 2 · Referência 1,5
// ─────────────────────────────────────────────────────────────────
{
  const etapas = mapaEtapas([etapa({ tempoPadrao: 2, refs: [ref({ etapaId: 10, tempo: 1.5 })] })])
  const f = funcionario({ linhas: [linha({ tempoPadrao: 2, quantidade: 100, tempoProduzido: 60 })] })

  const t = shared.calcularTotaisFuncionarioDia(f, etapas, null, DIA)
  verificar('1: Tempo Ficha (100 × 2 = 200)', t.tempoFicha, 200)
  verificar('1: Tempo Referência (100 × 1,5 = 150)', t.tempoReferencia, 150)
  verificar('1: Eficiência Ficha (200/60)', t.eficienciaFicha, 333.3)
  verificar('1: Eficiência Referência (150/60)', t.eficienciaReferencia, 250)
  verificar('1: Geral oficial usa o MENOR (1,5)', calculos.resolverSam({ tempoReferencia: 1.5, tempoPadrao: 2 }), 1.5)
}

// ─────────────────────────────────────────────────────────────────
// 2. Ficha MENOR que a Referência — o bug original
//    100 pç · 60 min · Ficha 2 · Referência 2,5
//    Antes da correção a Referência retornava 333,3 (= Ficha).
// ─────────────────────────────────────────────────────────────────
{
  const etapas = mapaEtapas([etapa({ tempoPadrao: 2, refs: [ref({ etapaId: 10, tempo: 2.5 })] })])
  const f = funcionario({ linhas: [linha({ tempoPadrao: 2, quantidade: 100, tempoProduzido: 60 })] })

  const t = shared.calcularTotaisFuncionarioDia(f, etapas, null, DIA)
  verificar('2: Tempo Referência (100 × 2,5 = 250)', t.tempoReferencia, 250)
  verificar('2: Eficiência Ficha (200/60)', t.eficienciaFicha, 333.3)
  verificar('2: Eficiência Referência (250/60)', t.eficienciaReferencia, 416.7)
  verificar('2: Referência ≠ Ficha', t.eficienciaReferencia !== t.eficienciaFicha, true)
  verificar('2: Referência > Ficha (base de referência aplicada)', t.eficienciaReferencia > t.eficienciaFicha, true)
  verificar(
    '2: Geral oficial continua usando o MENOR (Ficha 2)',
    calculos.resolverSam({ tempoReferencia: 2.5, tempoPadrao: 2 }),
    2
  )
  verificar(
    '2: Eficiência da etapa Referência (250/60)',
    shared.calcularEficienciaLinhaReferencia(f, f.linhas[0], etapas, null, DIA),
    416.7
  )
  verificar(
    '2: funções oficiais Ficha × Referência independentes',
    [
      shared.calcularEficienciaFuncionarioPadrao(f, etapas, null, DIA),
      shared.calcularEficienciaFuncionarioReferencia(f, etapas, null, DIA),
    ],
    [333.3, 416.7]
  )
}

// ─────────────────────────────────────────────────────────────────
// 3. Profissional SEM Tempo Referência
//    Referência = null (exibida como "—"), Ficha continua funcionando.
// ─────────────────────────────────────────────────────────────────
{
  const etapas = mapaEtapas([etapa({ tempoPadrao: 2, refs: [] })])
  const f = funcionario({ linhas: [linha({ tempoPadrao: 2, quantidade: 100, tempoProduzido: 60 })] })

  const t = shared.calcularTotaisFuncionarioDia(f, etapas, null, DIA)
  verificar('3: Tempo Referência indisponível (null, nunca ficha)', t.tempoReferencia, null)
  verificar('3: Eficiência Referência indisponível (null)', t.eficienciaReferencia, null)
  verificar('3: Eficiência Ficha preservada', t.eficienciaFicha, 333.3)
  verificar('3: Eficiência da linha Referência = null', shared.calcularEficienciaLinhaReferencia(f, f.linhas[0], etapas, null, DIA), null)
}

// ─────────────────────────────────────────────────────────────────
// 4. Referência PARCIAL (uma etapa tem, outra não)
//    Total de referência não pode ser completado com a ficha.
// ─────────────────────────────────────────────────────────────────
{
  const etapas = mapaEtapas([
    etapa({ etapaId: 10, tempoPadrao: 2, refs: [ref({ etapaId: 10, tempo: 1.5 })] }),
    etapa({ etapaId: 40, tempoPadrao: 2, refs: [] }),
  ])
  const f = funcionario({
    linhas: [
      linha({ etapaId: 10, descricao: 'Costura', quantidade: 100, tempoProduzido: 60 }),
      linha({ etapaId: 40, descricao: 'Revisão Final', quantidade: 100, tempoProduzido: 60, hora: '10:00' }),
    ],
  })

  const t = shared.calcularTotaisFuncionarioDia(f, etapas, null, DIA)
  verificar('4: Tempo Ficha completo (200 + 200)', t.tempoFicha, 400)
  verificar('4: Tempo Referência indisponível (etapa sem referência)', t.tempoReferencia, null)
  verificar('4: Eficiência Referência indisponível', t.eficienciaReferencia, null)
  verificar('4: Eficiência Ficha preservada (400/120)', t.eficienciaFicha, 333.3)
}

// ─────────────────────────────────────────────────────────────────
// 5. Agregação por OP + média ponderada — bases separadas
//    Ana: 100 pç/60 min · Ficha 2 · Ref 2,5
//    Bia:  50 pç/30 min · Ficha 2 · Ref 1,5
// ─────────────────────────────────────────────────────────────────
{
  const etapas = mapaEtapas([
    etapa({
      tempoPadrao: 2,
      refs: [
        ref({ etapaId: 10, funcionario: 'ana@x.com', tempo: 2.5, id: 1 }),
        ref({ etapaId: 10, funcionario: 'bia@x.com', tempo: 1.5, id: 2 }),
      ],
    }),
  ])
  const ana = funcionario({ email: 'ana@x.com', linhas: [linha({ quantidade: 100, tempoProduzido: 60 })] })
  const bia = funcionario({ email: 'bia@x.com', nome: 'Bia', linhas: [linha({ quantidade: 50, tempoProduzido: 30 })] })

  const grupos = shared.agruparProducaoPorOp([ana, bia], etapas, DIA)
  verificar('5: um grupo de OP', grupos.length, 1)
  verificar('5: produção da OP', grupos[0].producao, 150)
  verificar('5: capacidade Ficha (200 + 100)', grupos[0].tempoProduzidoFicha, 300)
  verificar('5: capacidade Referência (250 + 75)', grupos[0].tempoProduzidoReferencia, 325)
  verificar('5: referência completa', grupos[0].referenciaCompleta, true)

  const resumo = shared.resumoConsolidadoOp(grupos[0])
  verificar('5: eficiência Ficha da OP (300/90)', resumo.eficienciaFicha, 333.3333333333333)
  verificar('5: eficiência Referência da OP (325/90)', resumo.eficienciaReferencia, 361.1111111111111)
  verificar('5: OP Referência ≠ Ficha', resumo.eficienciaReferencia !== resumo.eficienciaFicha, true)

  verificar('5: média ponderada Ficha', shared.calcularEficienciaMediaPonderadaOps(grupos, false), 333.33)
  verificar('5: média ponderada Referência', shared.calcularEficienciaMediaPonderadaOps(grupos, true), 361.11)
}

// ─────────────────────────────────────────────────────────────────
// 6. OP com um profissional sem referência
//    Referência agregada fica indisponível — não vira Ficha.
// ─────────────────────────────────────────────────────────────────
{
  const etapas = mapaEtapas([
    etapa({ tempoPadrao: 2, refs: [ref({ etapaId: 10, funcionario: 'ana@x.com', tempo: 2.5, id: 1 })] }),
  ])
  const ana = funcionario({ email: 'ana@x.com', linhas: [linha({ quantidade: 100, tempoProduzido: 60 })] })
  const caio = funcionario({ email: 'caio@x.com', nome: 'Caio', linhas: [linha({ quantidade: 50, tempoProduzido: 30 })] })

  const grupos = shared.agruparProducaoPorOp([ana, caio], etapas, DIA)
  verificar('6: referência incompleta detectada', grupos[0].referenciaCompleta, false)
  verificar('6: capacidade de referência indisponível', grupos[0].tempoProduzidoReferencia, null)

  const resumo = shared.resumoConsolidadoOp(grupos[0])
  verificar('6: total de referência da OP indisponível', resumo.tempoReferenciaTotal, null)
  verificar('6: eficiência de referência da OP indisponível', resumo.eficienciaReferencia, null)
  verificar('6: eficiência Ficha da OP preservada', resumo.eficienciaFicha, 333.3333333333333)
  verificar('6: média ponderada de referência indisponível', shared.calcularEficienciaMediaPonderadaOps(grupos, true), null)
  verificar('6: média ponderada Ficha preservada', shared.calcularEficienciaMediaPonderadaOps(grupos, false), 333.33)
  verificar('6: exata de referência indisponível', shared.calcularEficienciaOpReferenciaExata(grupos[0]), null)
}

// ─────────────────────────────────────────────────────────────────
// 7. Duas OPs com tempos distintos (múltiplas etapas/profissionais)
//    OP 100 — etapa 10 · Ficha 2 · Ref 2,5 → 100 pç/60 min
//    OP 200 — etapa 20 · Ficha 3 · Ref 2   → 100 pç/60 min
// ─────────────────────────────────────────────────────────────────
{
  const etapas = mapaEtapas([
    etapa({ opId: 100, etapaId: 10, tempoPadrao: 2, refs: [ref({ opId: 100, etapaId: 10, tempo: 2.5, id: 1 })] }),
    etapa({ opId: 200, etapaId: 20, tempoPadrao: 3, refs: [ref({ opId: 200, etapaId: 20, tempo: 2, id: 2 })] }),
  ])
  const f = funcionario({
    linhas: [
      linha({ opId: 100, etapaId: 10, tempoPadrao: 2, quantidade: 100, tempoProduzido: 60 }),
      linha({ opId: 200, etapaId: 20, descricao: 'Revisão Final', tempoPadrao: 3, quantidade: 100, tempoProduzido: 60, hora: '11:00' }),
    ],
  })

  const grupos = shared.agruparProducaoPorOp([f], etapas, DIA)
  verificar('7: duas OPs agregadas', grupos.length, 2)
  verificar('7: capacidade de referência total (250 + 200)', shared.calcularEficienciaMediaPonderadaOps(grupos, true), 375)
  verificar('7: capacidade Ficha total (200 + 300)', shared.calcularEficienciaMediaPonderadaOps(grupos, false), 416.67)
}

// ─────────────────────────────────────────────────────────────────
// 8. Escolha da referência pela DATA da consulta
//    Medições: 01/09 = 3 min e 20/09 = 1,5 min
//    Consulta em 10/09 → vale a anterior mais recente (3 min).
// ─────────────────────────────────────────────────────────────────
{
  const etapas = mapaEtapas([
    etapa({
      tempoPadrao: 2,
      refs: [
        ref({ etapaId: 10, tempo: 3, data: '2026-09-01', id: 1 }),
        ref({ etapaId: 10, tempo: 1.5, data: '2026-09-20', id: 2 }),
      ],
    }),
  ])
  const f = funcionario({ linhas: [linha({ quantidade: 100, tempoProduzido: 60 })] })

  const t = shared.calcularTotaisFuncionarioDia(f, etapas, null, '2026-09-10')
  verificar('8: referência da data (anterior mais recente = 3)', t.tempoReferencia, 300)
  verificar('8: eficiência de referência (300/60)', t.eficienciaReferencia, 500)

  const tDepois = shared.calcularTotaisFuncionarioDia(f, etapas, null, '2026-09-25')
  verificar('8: consulta depois da 2ª medição usa a mais recente (1,5)', tDepois.tempoReferencia, 150)
}

// ─────────────────────────────────────────────────────────────────
// 9. Mesma peça/etapa, profissionais diferentes → referências não vazam
// ─────────────────────────────────────────────────────────────────
{
  const etapas = mapaEtapas([
    etapa({
      tempoPadrao: 2,
      refs: [
        ref({ etapaId: 10, funcionario: 'ana@x.com', tempo: 2.5, id: 1 }),
        ref({ etapaId: 10, funcionario: 'bia@x.com', tempo: 1.2, id: 2 }),
      ],
    }),
  ])
  const ana = funcionario({ email: 'ana@x.com', linhas: [linha({ quantidade: 100, tempoProduzido: 60 })] })
  const bia = funcionario({ email: 'bia@x.com', nome: 'Bia', linhas: [linha({ quantidade: 100, tempoProduzido: 60 })] })

  verificar('9: referência da Ana', shared.calcularTotaisFuncionarioDia(ana, etapas, null, DIA).tempoReferencia, 250)
  verificar('9: referência da Bia', shared.calcularTotaisFuncionarioDia(bia, etapas, null, DIA).tempoReferencia, 120)
  verificar('9: Ficha das duas é a mesma', [
    shared.calcularTotaisFuncionarioDia(ana, etapas, null, DIA).tempoFicha,
    shared.calcularTotaisFuncionarioDia(bia, etapas, null, DIA).tempoFicha,
  ], [200, 200])
}

fs.rmSync(dirTmp, { recursive: true, force: true })

console.log('\n' + (falhas === 0 ? '✅ Todos os testes passaram.' : `❌ ${falhas} verificação(ões) falharam.`))
process.exit(falhas === 0 ? 0 : 1)
