// TESTE: consistência entre as TELAS (dashboard, slides) e os RELATÓRIOS
// Execute com: node tests/consistenciaTelas_test.js
//
// Objetivo: os números exibidos no Dashboard e nos Slides têm de ser os MESMOS
// dos relatórios para o mesmo período e os mesmos lançamentos.
//
// Cenário montado de propósito para expor as divergências que existiam:
//   OP 100 → Costura (etapa 10) → Acabamento (etapa 20) → Revisão Final (30)
//   O "Acabamento" casa com a palavra-chave de etapa final, mas NÃO é a etapa
//   final da OP (a última é a Revisão Final). A heurística antiga do dashboard
//   contava as 50 peças do acabamento como peças entregues (110); o relatório
//   conta 60. Além disso há um lançamento DUPLICADO (id menor, quantidade
//   inflada) que precisa ser descartado.
//
// Verifica:
//   1. /producao/resumo (gráfico "Produção Hoje") = consolidação dos relatórios
//   2. /dashboard/producao-evolucao expõe tempo utilizado e eficiência utilizada
//      com o tempo APLICADO do relatório (antes vinham sempre nulos)
//   3. Slides: módulo por OP com os tempos/eficiências oficiais (antes 0)
//
// Roda sem banco: o Prisma é substituído por um stub em memória.

const path = require('path')

const CNPJ = '12345678000199'
const DIA = new Date(Date.UTC(2026, 9, 29)) // 29/10/2026

function lancamento({ id, email, nome, op, etapa, etapaDesc, tempoPadrao, qtd, tempo, hora }) {
  return {
    id_da_producao: id,
    id_funcionario: email,
    id_da_op: op,
    id_da_funcao: etapa,
    quantidade_pecas: qtd,
    tempo_produzido: tempo,
    data_inicio: DIA,
    dataReferencia: DIA,
    hora_registro: hora,
    horaNumero: parseInt(hora, 10),
    tipoRegistro: 'principal',
    producao_funcionario: { email, nome, foto: null },
    producao_etapa: { id_da_funcao: etapa, descricao: etapaDesc, tempo_padrao: tempoPadrao },
    producao_peca: { id_da_op: op, descricao: 'Camiseta', tempo_padrao: tempoPadrao },
  }
}

const PRODUCOES = [
  // ── Duplicata "stale" (id menor, quantidade inflada): deve ser DESCARTADA ──
  lancamento({
    id: 10, email: 'joao@x.com', nome: 'João', op: 100,
    etapa: 10, etapaDesc: 'Costura', tempoPadrao: 0.8, qtd: 999, tempo: 60, hora: '09:00',
  }),
  // ── Registro válido (id maior, mesma chave): vence o dedupe ──
  lancamento({
    id: 11, email: 'joao@x.com', nome: 'João', op: 100,
    etapa: 10, etapaDesc: 'Costura', tempoPadrao: 0.8, qtd: 100, tempo: 60, hora: '09:00',
  }),
  // ── Etapa INTERMEDIÁRIA que casa com a palavra-chave "acabamento" ──
  lancamento({
    id: 12, email: 'maria@x.com', nome: 'Maria', op: 100,
    etapa: 20, etapaDesc: 'Acabamento', tempoPadrao: 0.5, qtd: 50, tempo: 40, hora: '10:00',
  }),
  // ── Etapa FINAL real da OP (última do fluxo) ──
  lancamento({
    id: 13, email: 'ana@x.com', nome: 'Ana', op: 100,
    etapa: 30, etapaDesc: 'Revisão Final', tempoPadrao: 0.4, qtd: 60, tempo: 30, hora: '09:00',
  }),
]

const REFERENCIAS = [
  // João: Costura na OP 100 → 0,60 (menor que o padrão 0,80)
  { id: 1, id_funcionario: 'joao@x.com', id_da_funcao: 10, tempo_minutos: 0.6, tempo_por_peca: null, criadoEm: DIA, data_medicao: DIA, opId: 100 },
  // Maria: Acabamento em qualquer OP → 0,70 (maior que o padrão 0,50)
  { id: 2, id_funcionario: 'maria@x.com', id_da_funcao: 20, tempo_minutos: 0.7, tempo_por_peca: null, criadoEm: DIA, data_medicao: DIA, opId: null },
]

const ETAPAS_OP = [
  { id_da_funcao: 10, quantidade_meta: 500, status: 'finalizado', etapa: { descricao: 'Costura' } },
  { id_da_funcao: 20, quantidade_meta: 500, status: 'finalizado', etapa: { descricao: 'Acabamento' } },
  { id_da_funcao: 30, quantidade_meta: 500, status: 'finalizado', etapa: { descricao: 'Revisão Final' } },
]

const OPS = [
  {
    id_da_op: 100,
    descricao: 'Camiseta',
    quantidade_pecas: 500,
    tempo_padrao: 0.8,
    pedido_por: 'Cliente A',
    status: 'em_progresso',
    data_do_pedido: DIA,
    data_de_entrega: '2026-11-15',
    etapas: ETAPAS_OP,
  },
]

const prismaStub = {
  estabelecimento: {
    findUnique: async () => ({
      cnpj: CNPJ,
      nome: 'Linha Tex Teste',
      endereco: null,
      telefone: null,
      logo: null,
      peca_final: null,
      tempo_de_producao: 480,
      tipo_de_producao: 'fabrica',
    }),
  },
  producao: { findMany: async () => PRODUCOES },
  tempoReferencia: { findMany: async () => REFERENCIAS },
  metaDia: { findMany: async () => [] },
  metaDiaPeca: { findMany: async () => [] },
  usuarios: {
    // calcularRelatorio (relatórios/dashboard/slides) usa findMany;
    // o resumo antigo usava count.
    findMany: async () => [
      { email: 'joao@x.com', nome: 'João', funcoes: [], permissoes: [] },
      { email: 'maria@x.com', nome: 'Maria', funcoes: [], permissoes: [] },
      { email: 'ana@x.com', nome: 'Ana', funcoes: [], permissoes: [] },
    ],
    count: async () => 3,
  },
  pecasOP: { findMany: async () => OPS },
  pecasEtapas: {
    findMany: async () => OPS.flatMap(op =>
      (op.etapas || []).map(e => ({
        id_da_op: op.id_da_op,
        id_da_funcao: e.id_da_funcao,
        quantidade_meta: e.quantidade_meta,
        status: e.status,
      }))
    ),
  },
  etapa: {
    findMany: async () => [
      { id_da_funcao: 10, descricao: 'Costura', tempo_padrao: 0.8, grupoEtapa: null },
      { id_da_funcao: 20, descricao: 'Acabamento', tempo_padrao: 0.5, grupoEtapa: null },
      { id_da_funcao: 30, descricao: 'Revisão Final', tempo_padrao: 0.4, grupoEtapa: null },
    ],
  },
  intercorrencias: { findMany: async () => [] },
}

const prismaPath = require.resolve('@prisma/client')
require.cache[prismaPath] = {
  id: prismaPath,
  filename: prismaPath,
  loaded: true,
  children: [],
  paths: [],
  exports: {
    PrismaClient: function PrismaClientStub() {
      return prismaStub
    },
  },
}

const relatorioService = require('../Services/relatorioProducaoService')
const dashboardEvolucao = require('../Services/dashboardProducaoService')
const slidesService = require('../Services/slidesProducaoService')
const relatoriosService = require('../Services/Relatorios.services')

let falhas = 0
function verificar(nome, obtido, esperado) {
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado)
  if (!ok) falhas++
  console.log(
    `${ok ? '✔' : '✖'} ${nome}` +
      (ok ? '' : ` | esperado: ${JSON.stringify(esperado)} | obtido: ${JSON.stringify(obtido)}`)
  )
}

function verificarCondicao(nome, condicao, detalhe = '') {
  if (!condicao) falhas++
  console.log(`${condicao ? '✔' : '✖'} ${nome}${condicao ? '' : ` | ${detalhe}`}`)
}

const ehData = valor => valor instanceof Date && !isNaN(valor.getTime())

async function main() {
  // ══════════════════════════════════════════════════════════════════════════
  // REFERÊNCIA: consolidação dos relatórios para o dia 29/10/2026
  // ══════════════════════════════════════════════════════════════════════════
  const periodo = relatorioService.resolverPeriodo({
    tipo: 'personalizado',
    dataInicial: '2026-10-29',
    dataFinal: '2026-10-29',
  })
  const { consolidado } = await relatorioService.calcularRelatorio(CNPJ, periodo)
  const ref = consolidado.resumo
  const refDia = consolidado.porDia.find(d => d.data === '2026-10-29')
  const refOp = consolidado.ops.find(o => o.idOp === 100)

  console.log('═'.repeat(72))
  console.log('REFERÊNCIA (relatório oficial) — 29/10/2026')
  console.log('═'.repeat(72))

  verificar('peças concluídas (só a etapa final da OP)', ref.producaoConcluida, 60)
  verificar('peças registradas (todas as etapas, sem duplicata)', ref.producaoRegistrada, 210)
  verificar('tempo ficha (100×0,8 + 50×0,5 + 60×0,4)', ref.tempoFicha, 129)
  verificar('tempo referência válido (100×0,6 + 50×0,7)', ref.tempoReferenciaPuro, 95)
  verificar('tempo aplicado (menor válido em cada etapa)', ref.tempoReferencia, 109)
  verificar('tempo trabalhado (60 + 40 + 30)', ref.tempoTrabalhado, 130)
  verificar('eficiência padrão', ref.eficienciaTempoPadrao, 99)
  verificar('eficiência referência', ref.eficienciaTempoReferencia, 73)
  verificar('eficiência aplicada / geral', ref.eficienciaGeral, 84)
  verificar('relatório: peças concluídas do dia', refDia.producaoConcluida, 60)
  verificar('relatório: OP 100 eficiência aplicada', refOp.eficienciaTempoAplicado, 84)

  // ══════════════════════════════════════════════════════════════════════════
  // 1. DASHBOARD — /producao/resumo (gráfico "Produção Hoje")
  // ══════════════════════════════════════════════════════════════════════════
  console.log('\n' + '═'.repeat(72))
  console.log('1. DASHBOARD /producao/resumo × RELATÓRIO')
  console.log('═'.repeat(72))

  const resumo = await relatoriosService.relatorioProducaoResumo({
    user: { cnpj: CNPJ },
    query: { dataInicio: '2026-10-29', dataFim: '2026-10-29' },
  })

  verificarCondicao('período devolvido como Date', ehData(resumo.periodo?.inicio) && ehData(resumo.periodo?.fim))

  verificar('peças entregues = relatório', resumo.resumo.producaoTotal, ref.producaoConcluida)
  verificar('peças registradas = relatório', resumo.resumo.producaoRegistrada, ref.producaoRegistrada)
  verificar('eficiência = relatório (84 → "84.00%")', resumo.resumo.eficiencia, '84.00%')
  verificar('eficiência padrão = relatório', resumo.resumo.eficienciaTempoPadrao, '99.00%')
  verificar('eficiência referência = relatório', resumo.resumo.eficienciaTempoReferencia, '73.00%')

  verificar('produção por dia = relatório', resumo.producaoPorDia, { '2026-10-29': 60 })
  verificar(
    'soma dos dias = total concluído do relatório',
    Object.values(resumo.producaoPorDia).reduce((s, v) => s + v, 0),
    ref.producaoConcluida
  )

  // A heurística antiga contava o Acabamento (50 pçs) como final: 110.
  verificarCondicao(
    'acabamento (etapa intermediária) NÃO entra como peça entregue',
    resumo.resumo.producaoTotal === 60,
    `obtido: ${resumo.resumo.producaoTotal}`
  )

  verificar(
    'ranking só com quem finalizou peça',
    resumo.rankingFuncionarios.map(f => [f.nome, f.quantidade]),
    [['Ana', 60]]
  )
  verificar('melhor funcionário = topo do ranking', resumo.melhorFuncionario?.nome, 'Ana')
  verificar('peças por etapa final', resumo.producaoPorEtapa, { 'revisao final': 60 })
  verificar('funcionários ativos', resumo.resumo.funcionariosAtivos, 3)
  verificar('tempo perdido sem intercorrências', resumo.resumo.tempoPerdidoTotal, 0)

  // ══════════════════════════════════════════════════════════════════════════
  // 2. DASHBOARD — /dashboard/producao-evolucao (gráfico de evolução)
  // ══════════════════════════════════════════════════════════════════════════
  console.log('\n' + '═'.repeat(72))
  console.log('2. DASHBOARD /dashboard/producao-evolucao × RELATÓRIO')
  console.log('═'.repeat(72))

  const evolucao = await dashboardEvolucao.obterEvolucaoProducao(CNPJ, {
    dias: 1,
    dataInicio: '2026-10-29',
    dataFim: '2026-10-29',
  })
  const dia = evolucao.evolucao[0]

  verificar('peças concluídas = relatório', dia.quantidadePecas, ref.producaoConcluida)
  verificar('peças apontadas = relatório', dia.pecasApontadas, ref.producaoRegistrada)
  verificar('tempo padrão = relatório', dia.tempoPadrao, ref.tempoFicha)
  verificar('tempo referência = relatório (referência pura)', dia.tempoReferencia, ref.tempoReferenciaPuro)

  // Antes: `tempoUtilizado` não existia na consolidação e vinha sempre null.
  verificar('tempo utilizado = tempo aplicado do relatório', dia.tempoUtilizado, ref.tempoReferencia)
  verificarCondicao(
    'eficiência utilizada deixou de ser nula',
    dia.eficienciaUtilizada !== null && dia.eficienciaUtilizada > 0,
    `obtido: ${dia.eficienciaUtilizada}`
  )
  verificar('resumo: tempo utilizado = relatório', evolucao.resumo.tempoUtilizadoTotal, ref.tempoReferencia)
  verificarCondicao(
    'resumo: eficiência utilizada deixou de ser nula',
    evolucao.resumo.eficienciaUtilizada !== null,
    `obtido: ${evolucao.resumo.eficienciaUtilizada}`
  )

  // ══════════════════════════════════════════════════════════════════════════
  // 3. SLIDES — /slides (módulo por OP)
  // ══════════════════════════════════════════════════════════════════════════
  console.log('\n' + '═'.repeat(72))
  console.log('3. SLIDES × RELATÓRIO')
  console.log('═'.repeat(72))

  const painel = await slidesService.obterPainelProducao(CNPJ, { data: '2026-10-29' })
  const op = painel.porOp.find(o => Number(o.idOp) === 100)

  verificar('resumo: peças concluídas = relatório', painel.resumo.pecasConcluidas, ref.producaoConcluida)
  verificar('resumo: peças apontadas = relatório', painel.resumo.pecasApontadas, ref.producaoRegistrada)
  verificar('resumo: eficiência geral = relatório', painel.resumo.eficienciaGeral, ref.eficienciaGeral)

  verificarCondicao('módulo da OP 100 presente', !!op, `ops: ${painel.porOp.map(o => o.idOp).join(', ')}`)
  verificar('OP: tempo trabalhado = relatório', op?.tempoTrabalhado, refOp.tempoTrabalhado)
  verificar('OP: tempo aplicado = relatório', op?.tempoAplicado, refOp.tempoReferencia)
  verificar('OP: eficiência aplicada = relatório', op?.eficienciaTempoAplicado, refOp.eficienciaTempoAplicado)
  verificar('OP: eficiência padrão = relatório', op?.eficienciaTempoPadrao, refOp.eficienciaTempoPadrao)
  verificar('OP: eficiência referência = relatório', op?.eficienciaTempoReferencia, refOp.eficienciaTempoReferencia)
  verificar('OP: peças concluídas = relatório', op?.producaoConcluida, refOp.producaoConcluida)
  verificar('OP: peças apontadas = relatório', op?.producao, refOp.producaoRegistrada)

  // Antes: `totaisFinaisPorOp` nunca era preenchido → 0 min e 0%.
  verificarCondicao(
    'OP deixou de exibir tempos/eficiência zerados',
    (op?.tempoTrabalhado || 0) > 0 && (op?.eficiencia || 0) > 0,
    `tempo: ${op?.tempoTrabalhado} | eficiência: ${op?.eficiencia}`
  )

  console.log('\n' + '═'.repeat(72))
  if (falhas) {
    console.log(`❌ ${falhas} verificação(ões) falharam`)
    process.exit(1)
  }
  console.log('✅ TODOS OS TESTES PASSARAM')
  process.exit(0)
}

main().catch(err => {
  console.error('Erro inesperado no teste:', err)
  process.exit(1)
})
