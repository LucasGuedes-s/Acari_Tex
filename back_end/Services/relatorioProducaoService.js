/**
 * relatorioProducaoService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Relatórios de Produção (JSON detalhado + PDF Executivo Completo em 8 Seções).
 *
 * FONTES DE REGRA (sem duplicar lógica):
 *   - utils/producaoCalculos.js → fonte ÚNICA das regras de cálculo
 *   - utils/etapaFinal.js       → regra única de "etapa final"
 */

const PDFDocument = require('pdfkit')

const {
  FUSO_SP,
  dateToSP,
  parseDataUTC,
  dataISOValida,
  rangeConsulta,
  rangeConsultaAmpliada,
  noPeriodo,
  diaDaProducao,
  formatarBR,
  round2,
  calcularEficiencia,
  montarEficienciasPorCriterio,
  resolverSAMPorProducao,
  agruparReferenciasPorEtapa,
  removerProducoesDuplicadas,
  montarEtapasFinaisPorOp,
  analisarLancamentos,
} = require('../utils/producaoCalculos')

const prisma = require('../config/prisma')

// ══════════════════════════════════════════════════════════════════════════════
// CONSTANTES VISUAIS E DE DOMÍNIO
// ══════════════════════════════════════════════════════════════════════════════

const CORES = {
  primaria: '#0D6632',
  primariaEscura: '#084D24',
  primariaMedia: '#198754',
  primariaClara: '#E7F8EF',
  primariaSuave: '#CFEAD9',
  acentoAzul: '#1D4ED8',
  acentoAzulClaro: '#EFF6FF',
  texto: '#052E14',
  textoSecundario: '#334155',
  textoSuave: '#64748B',
  linha: '#CBD5E1',
  linhaSuave: '#E2E8F0',
  branco: '#FFFFFF',
  fundoCard: '#F8FAFC',
  fundoVerdeCard: '#F2FBF6',
  alto: '#0C6B34',
  altoFundo: '#DCFCE7',
  medio: '#92400E',
  medioFundo: '#FEF3C7',
  baixo: '#B91C1C',
  baixoFundo: '#FEE2E2',
  estorno: '#7C2D12',
  estornoFundo: '#FFEDD5',
}

const DIAS_SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
const DIAS_SEMANA_CURTO = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
]

const FORMULA_EFICIENCIA =
  'Eficiência (%) = (Σ Peças × Tempo Utilizado × 100) ÷ (Funcionários × Tempo Trabalhado)'

const LIMIAR_EFICIENCIA_ALTA = 100
const LIMIAR_EFICIENCIA_ATENCAO = 75

const DEBUG = process.env.RELATORIO_DEBUG === '1'
const debugLog = (...args) => {
  if (DEBUG) console.log('[relatorioProducao]', ...args)
}

// ══════════════════════════════════════════════════════════════════════════════
// DEFINIÇÃO DO PERÍODO
// ══════════════════════════════════════════════════════════════════════════════

function resolverPeriodo(params) {
  const { tipo, dataInicial, dataFinal, mes, ano, quinzena } = params

  if ((tipo === 'personalizado' || tipo === 'semanal') && dataInicial && dataFinal) {
    const inicio = parseDataUTC(dataInicial)
    const fim = parseDataUTC(dataFinal)

    if (!inicio || !fim) {
      throw new Error(`Data inválida ou inexistente: ${!inicio ? dataInicial : dataFinal}.`)
    }

    return {
      tipo,
      dataInicio: dataInicial,
      dataFim: dataFinal,
      inicio,
      fim,
      tipoLabel: tipo === 'semanal' ? 'Relatório Semanal' : 'Relatório Personalizado',
      periodoLabel: `${formatarBR(dataInicial)} a ${formatarBR(dataFinal)}`,
    }
  }

  if (tipo === 'diario' && dataInicial) {
    const inicio = parseDataUTC(dataInicial)

    if (!inicio) {
      throw new Error(`Data inválida ou inexistente: ${dataInicial}.`)
    }

    return {
      tipo,
      dataInicio: dataInicial,
      dataFim: dataInicial,
      inicio,
      fim: inicio,
      tipoLabel: 'Relatório Diário',
      periodoLabel: formatarBR(dataInicial),
    }
  }

  if ((tipo === 'quinzenal' || tipo === 'mensal') && mes && ano) {
    const mesNum = parseInt(mes, 10)
    const anoNum = parseInt(ano, 10)
    const ultimoDia = new Date(Date.UTC(anoNum, mesNum, 0)).getUTCDate()

    let inicioDia = 1
    let fimDia = ultimoDia

    if (tipo === 'quinzenal') {
      const quinzenaNum = parseInt(quinzena || '1', 10)
      if (quinzenaNum === 1) {
        fimDia = 15
      } else {
        inicioDia = 16
      }
    }

    const dataInicio = `${anoNum}-${String(mesNum).padStart(2, '0')}-${String(inicioDia).padStart(2, '0')}`
    const dataFim = `${anoNum}-${String(mesNum).padStart(2, '0')}-${String(fimDia).padStart(2, '0')}`

    const inicio = parseDataUTC(dataInicio)
    const fim = parseDataUTC(dataFim)

    if (!inicio || !fim) {
      throw new Error(`Período inválido: ${dataInicio} a ${dataFim}.`)
    }

    return {
      tipo,
      dataInicio,
      dataFim,
      inicio,
      fim,
      tipoLabel:
        tipo === 'quinzenal'
          ? `Relatório Quinzenal (${parseInt(quinzena || '1', 10)}ª quinzena)`
          : 'Relatório Mensal',
      periodoLabel:
        tipo === 'quinzenal'
          ? `${formatarBR(dataInicio)} a ${formatarBR(dataFim)}`
          : `${MESES[mesNum - 1]}/${anoNum}`,
    }
  }

  throw new Error('Parâmetros de período inválidos. Envie tipo + datas ou tipo + mês + ano.')
}

function montarNomeArquivo(tipo, params) {
  const { dataInicial, dataFinal, mes, ano, quinzena } = params
  const agora = dateToSP(new Date())

  if ((tipo === 'semanal' || tipo === 'personalizado') && dataInicial && dataFinal) {
    return `relatorio-producao-${tipo}-${dataInicial}-a-${dataFinal}.pdf`
  }
  if (tipo === 'diario' && dataInicial) {
    return `relatorio-producao-diario-${dataInicial}.pdf`
  }
  if (tipo === 'quinzenal' && mes && ano) {
    const q = parseInt(quinzena || '1', 10)
    const inicio = q === 1 ? `${ano}-${String(mes).padStart(2, '0')}-01` : `${ano}-${String(mes).padStart(2, '0')}-16`
    const fimDia = q === 1 ? 15 : new Date(Date.UTC(parseInt(ano), parseInt(mes), 0)).getUTCDate()
    const fim = `${ano}-${String(mes).padStart(2, '0')}-${String(fimDia).padStart(2, '0')}`
    return `relatorio-producao-quinzenal-${inicio}-a-${fim}.pdf`
  }
  if (tipo === 'mensal' && mes && ano) {
    return `relatorio-producao-mensal-${ano}-${String(mes).padStart(2, '0')}.pdf`
  }
  return `relatorio-producao-${agora}.pdf`
}

// ══════════════════════════════════════════════════════════════════════════════
// CONSULTA + CONSOLIDAÇÃO (núcleo compartilhado por JSON e PDF)
// ══════════════════════════════════════════════════════════════════════════════

async function calcularRelatorio(cnpj, periodo, { incluirDetalhes = false } = {}) {
  const { gte, lt } = rangeConsultaAmpliada(periodo.dataInicio, periodo.dataFim)

  // Consultas base em paralelo (cada ida ao Aiven custa ~330 ms).
  // As relações de Producao e metaDia são montadas em memória a partir das
  // tabelas simples, evitando as consultas em série que o include gera.
  const [
    estabelecimento,
    producoesBase,
    todosTempoRef,
    metasBase,
    metasPecas,
    listaFuncionariosAtivos,
    usuariosBase,
    etapasBase,
    opsBase,
  ] = await Promise.all([
    prisma.estabelecimento.findUnique({
      where: { cnpj },
      select: {
        cnpj: true,
        nome: true,
        endereco: true,
        telefone: true,
        logo: true,
        peca_final: true,
        tempo_de_producao: true,
      },
    }),

    prisma.producao.findMany({
      where: {
        id_Estabelecimento: cnpj,
        data_inicio: { gte, lt },
      },
      orderBy: [
        { data_inicio: 'asc' },
        { horaNumero: 'asc' },
        { id_funcionario: 'asc' },
      ],
    }),

    prisma.tempoReferencia.findMany({
      where: { estabelecimentoCnpj: cnpj },
      select: {
        id: true,
        id_funcionario: true,
        id_da_funcao: true,
        tempo_minutos: true,
        tempo_por_peca: true,
        criadoEm: true,
        data_medicao: true,
        opId: true,
      },
      orderBy: { id: 'asc' },
    }),

    prisma.metaDia.findMany({
      where: {
        estabelecimentoCnpj: cnpj,
        data: { gte, lt },
      },
    }),

    prisma.metaDiaPeca.findMany({
      where: {
        metaDia: {
          estabelecimentoCnpj: cnpj,
          data: { gte, lt },
        },
      },
      select: { metaDiaId: true, id_da_op: true, meta: true },
    }),

    prisma.usuarios.findMany({
      where: { estabelecimentoCnpj: cnpj, status: 'ativo' },
      select: { email: true, nome: true, funcoes: true, permissoes: true },
      orderBy: { nome: 'asc' },
    }),

    prisma.usuarios.findMany({
      where: { estabelecimentoCnpj: cnpj },
      select: { email: true, nome: true, foto: true },
    }),

    prisma.etapa.findMany({
      select: { id_da_funcao: true, descricao: true, tempo_padrao: true },
    }),

    prisma.pecasOP.findMany({
      where: { id_Estabelecimento: cnpj },
      select: {
        id_da_op: true,
        descricao: true,
        quantidade_pecas: true,
        tempo_padrao: true,
        pedido_por: true,
        status: true,
        data_do_pedido: true,
        data_de_entrega: true,
      },
    }),
  ])

  if (!estabelecimento) {
    const err = new Error('Estabelecimento não encontrado.')
    err.statusCode = 404
    throw err
  }

  const usuariosPorEmail = new Map(usuariosBase.map(u => [u.email, u]))
  const etapasPorId = new Map(etapasBase.map(e => [e.id_da_funcao, e]))
  const opsPorId = new Map(opsBase.map(o => [o.id_da_op, o]))

  // Mesmo formato das relações que o include devolvia.
  const producoes = producoesBase.map(prod => {
    const usuario = usuariosPorEmail.get(prod.id_funcionario)
    const etapa = etapasPorId.get(prod.id_da_funcao)
    const op = opsPorId.get(prod.id_da_op)
    return {
      ...prod,
      producao_funcionario: prod.producao_funcionario || (usuario
        ? { email: usuario.email, nome: usuario.nome, foto: usuario.foto ?? null }
        : null),
      producao_etapa: prod.producao_etapa || (etapa
        ? { id_da_funcao: etapa.id_da_funcao, descricao: etapa.descricao, tempo_padrao: etapa.tempo_padrao }
        : null),
      producao_peca: prod.producao_peca || (op
        ? { id_da_op: op.id_da_op, descricao: op.descricao, tempo_padrao: op.tempo_padrao }
        : null),
    }
  })

  const pecasPorMeta = new Map()
  for (const peca of metasPecas) {
    let lista = pecasPorMeta.get(peca.metaDiaId)
    if (!lista) { lista = []; pecasPorMeta.set(peca.metaDiaId, lista) }
    lista.push({ id_da_op: peca.id_da_op, meta: peca.meta })
  }
  const metas = metasBase.map(m => ({ ...m, pecas: pecasPorMeta.get(m.id) || [] }))

  const producoesNoPeriodo = producoes.filter(p =>
    noPeriodo(diaDaProducao(p.data_inicio), periodo.dataInicio, periodo.dataFim)
  )

  debugLog(
    `período ${periodo.dataInicio} → ${periodo.dataFim} | lançamentos=${producoes.length} (no período: ${producoesNoPeriodo.length})`
  )

  const etapasReferenciaMap = agruparReferenciasPorEtapa(todosTempoRef)

  const metasPorDia = new Map()
  for (const meta of metas) {
    const diaStr = diaDaProducao(meta.data)
    if (!metasPorDia.has(diaStr)) metasPorDia.set(diaStr, new Map())
    for (const p of meta.pecas || []) {
      metasPorDia.get(diaStr).set(p.id_da_op, p.meta || 0)
    }
  }

  const opIds = [...new Set(producoesNoPeriodo.map(p => p.id_da_op).filter(id => id != null))]

  let opsMap = new Map()
  let etapasFinaisPorOp = new Map()

  if (opIds.length) {
    const linhasEtapas = await prisma.pecasEtapas.findMany({
      where: { id_da_op: { in: opIds } },
      select: {
        id_da_op: true,
        id_da_funcao: true,
        quantidade_meta: true,
        status: true,
      },
      orderBy: { id: 'asc' },
    })

    const etapasPorOp = new Map()
    for (const linha of linhasEtapas) {
      const etapa = etapasPorId.get(linha.id_da_funcao)
      const item = {
        id_da_funcao: linha.id_da_funcao,
        quantidade_meta: linha.quantidade_meta,
        status: linha.status,
        etapa: etapa ? { descricao: etapa.descricao } : null,
      }
      let lista = etapasPorOp.get(linha.id_da_op)
      if (!lista) { lista = []; etapasPorOp.set(linha.id_da_op, lista) }
      lista.push(item)
    }

    const opsComEtapas = opIds.map(id => ({
      id_da_op: id,
      etapas: etapasPorOp.get(id) || [],
    }))

    opsMap = new Map(
      opIds
        .filter(id => opsPorId.has(id))
        .map(id => [id, opsPorId.get(id)])
    )
    etapasFinaisPorOp = montarEtapasFinaisPorOp({
      opsComEtapas,
      pecaFinalConfigurada: estabelecimento.peca_final,
    })
  }

  const { producoes: producoesValidas, removidos: duplicadosRemovidos } =
    removerProducoesDuplicadas(producoesNoPeriodo)

  const consolidado = analisarLancamentos(producoesValidas, {
    etapasReferenciaMap,
    opsMap,
    etapasFinaisPorOp,
    metasPorDia,
    incluirDetalhes,
    usarMenorTempo: true,
  })

  return {
    periodo,
    estabelecimento,
    consolidado,
    duplicadosRemovidos,
    funcionariosAtivos: listaFuncionariosAtivos.length,
    listaFuncionariosAtivos,
    opsMap,
  }
}

/**
 * Perfil detalhado por profissional (produção por dia, OP e etapa) derivado
 * dos detalhes auditáveis — sem consultas extras ao banco.
 */
function montarPerfilPorProfissional(detalhes) {
  const perfil = new Map()

  const novoAcumulador = extra => ({
    ...extra,
    producao: 0,
    producaoConcluida: 0,
    tempoTrabalhado: 0,
    tempoFicha: 0,
    tempoReferenciaPuro: 0,
    tempoReferencia: 0,
  })

  const acumular = (alvo, d) => {
    alvo.producao += d.quantidade
    alvo.producaoConcluida += d.etapaFinal && d.saldoLiquido > 0 ? d.quantidade : 0
    alvo.tempoTrabalhado += d.tempoTrabalhado
    alvo.tempoFicha += d.tempoFicha || 0
    alvo.tempoReferenciaPuro += d.tempoReferenciaPuro || 0
    alvo.tempoReferencia += d.tempoReferencia
  }

  const finalizar = (alvo, extra = {}) => ({
    ...extra,
    producao: alvo.producao,
    producaoConcluida: alvo.producaoConcluida,
    tempoTrabalhado: round2(alvo.tempoTrabalhado),
    tempoFicha: round2(alvo.tempoFicha),
    tempoReferenciaPuro: round2(alvo.tempoReferenciaPuro),
    tempoReferencia: round2(alvo.tempoReferencia),
    eficiencia: calcularEficiencia({
      producaoPonderada: alvo.tempoReferencia,
      tempoTrabalhado: alvo.tempoTrabalhado,
    }),
    ...montarEficienciasPorCriterio({
      tempoPadrao: alvo.tempoFicha,
      tempoReferencia: alvo.tempoReferenciaPuro,
      tempoAplicado: alvo.tempoReferencia,
      tempoTrabalhado: alvo.tempoTrabalhado,
    }),
  })

  for (const d of detalhes || []) {
    if (!d.calculado) continue

    if (!perfil.has(d.funcionarioEmail)) {
      perfil.set(
        d.funcionarioEmail,
        novoAcumulador({
          email: d.funcionarioEmail,
          nome: d.profissional,
          dias: new Map(),
          ops: new Map(),
          porEtapa: new Map(),
          etapas: new Set(),
        })
      )
    }

    const p = perfil.get(d.funcionarioEmail)
    acumular(p, d)
    p.etapas.add(d.etapa)

    if (!p.dias.has(d.data)) p.dias.set(d.data, novoAcumulador({ data: d.data }))
    acumular(p.dias.get(d.data), d)

    if (!p.ops.has(d.op)) p.ops.set(d.op, novoAcumulador({ idOp: d.op }))
    acumular(p.ops.get(d.op), d)

    if (!p.porEtapa.has(d.etapa)) p.porEtapa.set(d.etapa, novoAcumulador({ etapa: d.etapa }))
    acumular(p.porEtapa.get(d.etapa), d)
  }

  return [...perfil.values()]
    .map(p => ({
      ...finalizar(p, { email: p.email, nome: p.nome }),
      etapas: [...p.etapas],
      diasTrabalhados: p.dias.size,
      porDia: [...p.dias.values()]
        .sort((a, b) => a.data.localeCompare(b.data))
        .map(d => finalizar(d, { data: d.data })),
      porOP: [...p.ops.values()]
        .sort((a, b) => b.producao - a.producao)
        .map(o => finalizar(o, { idOp: o.idOp })),
      porEtapa: [...p.porEtapa.values()]
        .sort((a, b) => b.producao - a.producao || String(a.etapa).localeCompare(String(b.etapa)))
        .map(e => finalizar(e, { etapa: e.etapa })),
    }))
    .sort(
      (a, b) =>
        b.eficienciaGeral - a.eficienciaGeral ||
        b.producao - a.producao ||
        String(a.nome).localeCompare(String(b.nome))
    )
}

/**
 * Monta o ranking de profissionais agrupado por OP a partir do perfil detalhado.
 */
function montarRankingPorOP(perfisProfissionais, opsEnriquecidas) {
  const opMetaMap = new Map(opsEnriquecidas.map(o => [o.idOp, o]))
  const mapaOps = new Map()

  for (const prof of perfisProfissionais) {
    for (const opItem of prof.porOP) {
      if (!mapaOps.has(opItem.idOp)) {
        const info = opMetaMap.get(opItem.idOp)
        mapaOps.set(opItem.idOp, {
          idOp: opItem.idOp,
          descricao: info?.descricao || `OP ${opItem.idOp}`,
          cliente: info?.cliente || null,
          profissionais: [],
        })
      }

      mapaOps.get(opItem.idOp).profissionais.push({
        nome: prof.nome,
        email: prof.email,
        producao: opItem.producao,
        producaoConcluida: opItem.producaoConcluida,
        tempoTrabalhado: opItem.tempoTrabalhado,
        tempoFicha: opItem.tempoFicha,
        tempoReferenciaPuro: opItem.tempoReferenciaPuro,
        tempoReferencia: opItem.tempoReferencia,
        eficienciaTempoPadrao: opItem.eficienciaTempoPadrao,
        eficienciaTempoReferencia: opItem.eficienciaTempoReferencia,
        eficienciaTempoAplicado: opItem.eficienciaTempoAplicado,
        eficienciaGeral: opItem.eficienciaGeral,
      })
    }
  }

  return [...mapaOps.values()]
    .map(grupo => ({
      ...grupo,
      profissionais: grupo.profissionais.sort(
        (a, b) =>
          b.eficienciaGeral - a.eficienciaGeral ||
          b.producao - a.producao ||
          String(a.nome).localeCompare(String(b.nome))
      ),
    }))
    .sort((a, b) => a.idOp - b.idOp)
}

/**
 * Relatório completo em JSON (dados detalhados e auditáveis).
 */
async function gerarRelatorioCompleto(cnpj, params) {
  const periodo = resolverPeriodo(params)
  const { estabelecimento, consolidado, duplicadosRemovidos, funcionariosAtivos } =
    await calcularRelatorio(cnpj, periodo, { incluirDetalhes: true })

  const { resumo, porDia, funcionarios, ops, porEtapa, detalhes } = consolidado

  return {
    periodo: {
      tipo: periodo.tipo,
      label: periodo.periodoLabel,
      dataInicio: periodo.dataInicio,
      dataFim: periodo.dataFim,
    },

    estabelecimento: {
      cnpj,
      nome: estabelecimento.nome,
      etapaFinalConfigurada: estabelecimento.peca_final || null,
    },

    resumo: {
      pecas: resumo.producaoConcluida,
      producaoTotal: resumo.producaoConcluida,
      producaoRegistrada: resumo.producaoRegistrada,
      profissionais: resumo.profissionais,
      funcionariosAtivos,
      ops: resumo.ops,
      etapas: resumo.etapas,
      diasTrabalhados: resumo.diasTrabalhados,
      metaTotal: resumo.metaTotal,
      tempoTrabalhado: resumo.tempoTrabalhado,
      tempoFicha: resumo.tempoFicha,
      tempoReferencia: resumo.tempoReferencia,
      tempoReferenciaPuro: resumo.tempoReferenciaPuro,
      tempoFabrica: resumo.tempoReferencia,
      eficiencia: resumo.eficiencia,
      eficienciaFicha: resumo.eficienciaFicha,
      eficienciaTempoPadrao: resumo.eficienciaTempoPadrao,
      eficienciaTempoReferencia: resumo.eficienciaTempoReferencia,
      eficienciaTempoAplicado: resumo.eficienciaTempoAplicado,
      eficienciaGeral: resumo.eficienciaGeral,
      tempoMedioPorPeca: resumo.tempoMedioPorPeca,
      tempoReferenciaMedio: resumo.tempoReferenciaMedio,
      registros: resumo.registros,
      registrosIgnorados: resumo.registrosIgnorados,
      duplicadosRemovidos,
      origensTempoUtilizado: resumo.origensTempoUtilizado,
      regraTempoUtilizado: resumo.regraTempoUtilizado,
      formula: {
        eficiencia: FORMULA_EFICIENCIA,
        eficienciaTempoPadrao:
          'Σ(Quantidade × Tempo Padrão da etapa) × 100 ÷ (Funcionários × Tempo Trabalhado).',
        eficienciaTempoReferencia:
          'Σ(Quantidade × Tempo de Referência válido do profissional) × 100 ÷ (Funcionários × Tempo Trabalhado); lançamentos sem referência válida não são substituídos pelo Tempo Padrão (contribuem com 0).',
        eficienciaTempoAplicado:
          'Σ(Quantidade × Tempo Aplicado) × 100 ÷ (Funcionários × Tempo Trabalhado), com Tempo Aplicado = menor tempo válido entre Padrão e Referência.',
        eficienciaGeral:
          'Consolidado do critério Tempo Aplicado sobre todos os lançamentos do agrupamento — calculado por totais, nunca pela média das percentagens.',
        sam: 'Tempo utilizado = MENOR valor válido entre o Tempo de Referência do profissional (OP/etapa, depois etapa) e o Tempo Padrão da etapa.',
        producaoConcluida:
          'Produção concluída considera somente a etapa final do fluxo de cada OP; etapas intermediárias aparecem em producaoRegistrada e porEtapa.',
      },
    },

    porProfissional: montarPerfilPorProfissional(detalhes),

    rankingFuncionarios: funcionarios.map((f, indice) => ({
      ...f,
      posicao: indice + 1,
    })),

    porOP: ops,
    ops,
    porEtapa: porEtapa.map(e => ({ ...e, etapa: e.descricao })),
    etapas: porEtapa.map(e => ({ descricao: e.descricao, producao: e.producaoRegistrada, eficiencia: e.eficiencia })),
    porDia,
    dias: porDia,

    melhorDia: porDia.filter(d => d.producao > 0)
      .reduce((max, d) => (!max || d.eficiencia > max.eficiencia ? d : max), null),
    piorDia: porDia.filter(d => d.producao > 0)
      .reduce((min, d) => (!min || d.eficiencia < min.eficiencia ? d : min), null),

    detalhes,

    vazio: resumo.registros === 0,
  }
}

/**
 * Relatório em PDF Executivo Completo (8 Seções).
 */
async function gerarRelatorioProducao(cnpj, params) {
  const periodo = resolverPeriodo(params)
  const {
    estabelecimento,
    consolidado,
    duplicadosRemovidos,
    funcionariosAtivos,
    listaFuncionariosAtivos,
    opsMap,
  } = await calcularRelatorio(cnpj, periodo, {
    incluirDetalhes: true,
  })

  const { resumo, porDia, funcionarios, ops, porEtapa, detalhes } = consolidado

  if (resumo.registros === 0 && resumo.producaoRegistrada === 0 && (!detalhes || detalhes.length === 0)) {
    return {
      pdf: null,
      nomeArquivo: null,
      vazio: true,
      mensagem: 'Nenhum registro de produção encontrado para o período informado.',
    }
  }

  // ── Enriquecimento de OPs com cliente, status e % de conclusão ──
  const opsEnriquecidas = ops.map(o => {
    const opDb = opsMap.get(o.idOp)
    const metaOrdem = Number(opDb?.quantidade_pecas || o.metaTotal || 0)
    const percentualConclusao = metaOrdem > 0 ? round2((o.producaoConcluida / metaOrdem) * 100) : null

    let situacao = opDb?.status || 'Em andamento'
    if (percentualConclusao !== null) {
      if (percentualConclusao >= 100) situacao = 'Concluída'
      else if (o.producaoRegistrada > 0) situacao = `Em andamento (${Math.round(percentualConclusao)}%)`
      else situacao = 'Iniciada'
    }

    return {
      idOp: o.idOp,
      descricao: o.descricao,
      cliente: opDb?.pedido_por || null,
      dataEntrega: opDb?.data_de_entrega || null,
      metaOrdem,
      metaPeriodo: o.metaTotal,
      producao: o.producaoConcluida,
      producaoRegistrada: o.producaoRegistrada,
      percentualConclusao,
      situacao,
      eficiencia: o.eficiencia,
      eficienciaTempoPadrao: o.eficienciaTempoPadrao,
      eficienciaTempoReferencia: o.eficienciaTempoReferencia,
      eficienciaTempoAplicado: o.eficienciaTempoAplicado,
      eficienciaGeral: o.eficienciaGeral,
      funcionarios: o.profissionais,
      etapas: o.etapas,
      tempoTrabalhado: o.tempoTrabalhado,
      tempoReferencia: o.tempoReferencia,
    }
  })

  // ── Perfil detalhado e Ranking por OP ──
  const perfisProfissionais = montarPerfilPorProfissional(detalhes)
  const rankingPorOP = montarRankingPorOP(perfisProfissionais, opsEnriquecidas)

  // ── Profissionais ativos sem apontamentos no período ──
  const emailsComApontamento = new Set(funcionarios.map(f => String(f.email).toLowerCase()))
  const profissionaisSemApontamento = (listaFuncionariosAtivos || []).filter(
    u => !emailsComApontamento.has(String(u.email).toLowerCase())
  )

  // ── Dias produtivos, médias e extremos ──
  const diasAtivos = porDia.filter(d => d.producao > 0)
  const totalDiasPeriodo = porDia.length || 1
  const mediaDiariaConcluida = round2(resumo.producaoConcluida / totalDiasPeriodo)
  const mediaDiariaApontada = round2(resumo.producaoRegistrada / totalDiasPeriodo)
  // Média simples dos dias COM produção, sobre o percentual exato de cada dia
  // (média de percentuais já arredondados distorce o valor do período).
  const mediaDiariaEficiencia =
    diasAtivos.length > 0
      ? Math.round(
          (diasAtivos.reduce(
            (acc, d) => acc + (d.tempoTrabalhado > 0 ? (d.tempoReferencia / d.tempoTrabalhado) * 100 : 0),
            0
          ) /
            diasAtivos.length) *
            10
        ) / 10
      : 0

  const melhorDia = diasAtivos.reduce(
    (max, d) => (!max || d.eficienciaTempoAplicado > max.eficienciaTempoAplicado ? d : max),
    null
  )
  const piorDia = diasAtivos.reduce(
    (min, d) => (!min || d.eficienciaTempoAplicado < min.eficienciaTempoAplicado ? d : min),
    null
  )

  const percentualMetaAtingida =
    resumo.metaTotal > 0 ? round2((resumo.producaoConcluida / resumo.metaTotal) * 100) : null

  const dados = {
    meta: {
      estabelecimentoNome: estabelecimento.nome || 'Estabelecimento não informado',
      estabelecimentoCnpj: estabelecimento.cnpj || cnpj,
      estabelecimentoEndereco: estabelecimento.endereco || null,
      periodoLabel: periodo.periodoLabel,
      tipoLabel: periodo.tipoLabel,
      responsavelEmissao: params.responsavelEmissao || null,
      dataHoraEmissao: new Date().toLocaleString('pt-BR', { timeZone: FUSO_SP }),
    },

    // Seção 2: Resumo Executivo
    producaoTotal: resumo.producaoConcluida,
    producaoRegistradaTotal: resumo.producaoRegistrada,
    metaTotal: resumo.metaTotal,
    percentualMetaAtingida,
    eficienciaGeral: resumo.eficiencia,
    eficienciaGeralTempoPadrao: resumo.eficienciaTempoPadrao,
    eficienciaGeralTempoReferencia: resumo.eficienciaTempoReferencia,
    eficienciaGeralTempoAplicado: resumo.eficienciaTempoAplicado,
    // Mesmos totais e mesma fórmula, com a precisão de uma casa decimal
    // usada na impressão (o JSON continua com o arredondamento inteiro).
    eficienciasDecimais: montarEficienciasPorCriterio({
      tempoPadrao: resumo.tempoFicha,
      tempoReferencia: resumo.tempoReferenciaPuro,
      tempoAplicado: resumo.tempoReferencia,
      tempoTrabalhado: resumo.tempoTrabalhado,
      casas: 1,
    }),
    funcionariosAtivos,
    funcionariosComProducao: funcionarios.length,
    opsCount: ops.length,
    etapasCount: porEtapa.length,
    diasTrabalhados: resumo.diasTrabalhados,
    tempoTrabalhadoTotal: resumo.tempoTrabalhado,
    tempoProdutivoTotal: resumo.tempoReferencia,
    tempoFichaTotal: resumo.tempoFicha,
    registrosConsiderados: resumo.registros,
    registrosIgnorados: resumo.registrosIgnorados,
    duplicadosRemovidos,

    // Seção 3: Evolução Diária
    dias: porDia.map(d => ({
      ...d,
      date: parseDataUTC(d.data),
    })),
    melhorDia,
    piorDia,
    mediaDiariaConcluida,
    mediaDiariaApontada,
    mediaDiariaEficiencia,

    // Seção 4: OPs
    ops: opsEnriquecidas,

    // Seção 5: Profissionais
    rankingProfissionais: perfisProfissionais,
    rankingPorOP,

    // Seção 6: Etapas
    etapas: porEtapa.map(e => ({
      idEtapa: e.idEtapa,
      descricao: e.descricao,
      tempoPadraoUnitario: e.tempoPadrao,
      tempoReferenciaMedio: e.tempoReferenciaMedio,
      tempoFichaTotal: e.tempoFicha,
      tempoAplicadoTotal: e.tempoReferencia,
      tempoTrabalhadoTotal: e.tempoTrabalhado,
      producao: e.producaoRegistrada,
      producaoConcluida: e.producaoConcluida,
      profissionais: e.profissionais,
      ops: e.ops,
      eficiencia: e.eficiencia,
      eficienciaTempoPadrao: e.eficienciaTempoPadrao,
      eficienciaTempoReferencia: e.eficienciaTempoReferencia,
      eficienciaTempoAplicado: e.eficienciaTempoAplicado,
      eficienciaGeral: e.eficienciaGeral,
      baixaProdutividade: e.producaoRegistrada > 0 && e.eficienciaTempoAplicado < LIMIAR_EFICIENCIA_ATENCAO,
    })),

    // Seção 7: Detalhamento dos Apontamentos
    detalhes: detalhes || [],

    // Seção 8: Indicadores de Atenção
    profissionaisSemApontamento,
  }

  const pdfBuffer = await gerarPDF(dados, periodo.periodoLabel, periodo.tipoLabel, estabelecimento.nome)
  const nomeArquivo = montarNomeArquivo(periodo.tipo, params)

  return {
    pdf: pdfBuffer,
    nomeArquivo,
    vazio: false,
    dados,
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// GERAÇÃO DO PDF (8 SEÇÕES COMPLETAS)
// ══════════════════════════════════════════════════════════════════════════════

function gerarPDF(dados, periodoLabel, tipoLabel, nomeEstabelecimento) {
  return new Promise((resolve, reject) => {
    const chunks = []

    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 52, bottom: 48, left: 40, right: 40 },
      bufferPages: true,
      info: {
        Title: `${tipoLabel} - ${periodoLabel}`,
        Author: nomeEstabelecimento || 'Linha Tex',
        Subject: 'Relatório Executivo de Produção - Linha Tex',
      },
    })

    doc.on('data', chunk => chunks.push(chunk))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)

    const COR = CORES
    const MARGEM_ESQ = 40
    const MARGEM_TOP = 52
    const MARGEM_BOTTOM = 48
    const LARGURA_UTIL = doc.page.width - MARGEM_ESQ * 2
    let yAtual = MARGEM_TOP

    // ── Formatação ──
    const fmtQtd = v => Number(v || 0).toLocaleString('pt-BR')
    const fmtDec = (v, casas = 1) =>
      Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })
    const fmtPct = v =>
      `${Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
    // Tempos do relatório saem sempre em minutos (nunca em h:mm).
    const fmtMinutos = min => `${fmtQtd(Math.round(Number(min || 0)))} min`
    const fmtHorasCurto = min => fmtMinutos(min)

    function corEficiencia(valor) {
      if (valor >= LIMIAR_EFICIENCIA_ALTA) return COR.alto
      if (valor >= LIMIAR_EFICIENCIA_ATENCAO) return COR.medio
      if (valor > 0) return COR.baixo
      return COR.textoSuave
    }

    function fundoEficiencia(valor) {
      if (valor >= LIMIAR_EFICIENCIA_ALTA) return COR.altoFundo
      if (valor >= LIMIAR_EFICIENCIA_ATENCAO) return COR.medioFundo
      if (valor > 0) return COR.baixoFundo
      return COR.fundoCard
    }

    // ── Controle de Página e Cabeçalho Interno ──
    function desenharCabecalhoInterno() {
      doc.rect(0, 0, doc.page.width, 32).fill(COR.primariaEscura)
      doc.font('Helvetica-Bold').fontSize(8.5).fillColor(COR.branco)
      doc.text('LINHA TEX', MARGEM_ESQ, 11, { width: 120, lineBreak: false })

      doc.font('Helvetica').fontSize(8).fillColor(COR.primariaSuave)
      doc.text(
        `${dados.meta?.estabelecimentoNome || nomeEstabelecimento || ''}  |  ${periodoLabel}`,
        MARGEM_ESQ + 120,
        11.5,
        { width: LARGURA_UTIL - 120, align: 'right', lineBreak: false }
      )
    }

    function novaPagina() {
      doc.addPage()
      desenharCabecalhoInterno()
      yAtual = MARGEM_TOP
    }

    function verificarPagina(alturaNecessaria) {
      if (yAtual + alturaNecessaria > doc.page.height - MARGEM_BOTTOM) {
        novaPagina()
        return true
      }
      return false
    }

    function desenharTituloSecao(numero, titulo, subtitulo = null) {
      verificarPagina(subtitulo ? 38 : 26)

      doc.roundedRect(MARGEM_ESQ, yAtual, 22, 16, 3).fill(COR.primaria)
      doc.font('Helvetica-Bold').fontSize(9).fillColor(COR.branco)
      doc.text(String(numero).padStart(2, '0'), MARGEM_ESQ, yAtual + 4, {
        width: 22,
        align: 'center',
        lineBreak: false,
      })

      doc.font('Helvetica-Bold').fontSize(12).fillColor(COR.texto)
      doc.text(titulo, MARGEM_ESQ + 28, yAtual + 2.5, { width: LARGURA_UTIL - 28, lineBreak: false })

      yAtual += 19
      doc.moveTo(MARGEM_ESQ, yAtual).lineTo(MARGEM_ESQ + LARGURA_UTIL, yAtual).lineWidth(0.8).stroke(COR.primariaSuave)
      yAtual += 5

      if (subtitulo) {
        doc.font('Helvetica').fontSize(7.5).fillColor(COR.textoSuave)
        const hSub = medirAlturaTexto(subtitulo, LARGURA_UTIL, 7.5)
        doc.text(subtitulo, MARGEM_ESQ, yAtual, { width: LARGURA_UTIL })
        yAtual += hSub + 5
      }
    }

    // ── Helpers de Texto e Tabelas ──
    function escalarColunas(colunas) {
      const soma = colunas.reduce((s, c) => s + c.width, 0)
      const fator = LARGURA_UTIL / soma
      return colunas.map(c => ({ ...c, width: c.width * fator }))
    }

    function medirAlturaTexto(texto, largura, tamanho, fonte = 'Helvetica') {
      doc.font(fonte).fontSize(tamanho)
      return doc.heightOfString(String(texto), { width: largura })
    }

    function cortarParaUmaLinha(texto, largura) {
      const str = String(texto ?? '')
      if (doc.widthOfString(str) <= largura) return str
      let cortado = str
      while (cortado.length > 1 && doc.widthOfString(`${cortado}…`) > largura) {
        cortado = cortado.slice(0, -1)
      }
      return `${cortado.trimEnd()}…`
    }

    function desenharCabecalhoTabela(colunas, corFundo, y) {
      doc.rect(MARGEM_ESQ, y, LARGURA_UTIL, 17).fill(corFundo)
      let x = MARGEM_ESQ
      for (const col of colunas) {
        doc.fontSize(7).font('Helvetica-Bold').fillColor(COR.branco)
        doc.text(cortarParaUmaLinha(col.header, col.width - 6), x + 3, y + 5, {
          width: col.width - 6,
          align: col.align,
          lineBreak: false,
        })
        x += col.width
      }
      return y + 17
    }

    function desenharLinhaTabela(colunas, celulas, y, fillColor, alturaLinha = 14) {
      doc.rect(MARGEM_ESQ, y, LARGURA_UTIL, alturaLinha).fill(fillColor)
      doc.moveTo(MARGEM_ESQ, y + alturaLinha)
        .lineTo(MARGEM_ESQ + LARGURA_UTIL, y + alturaLinha)
        .lineWidth(0.25)
        .stroke(COR.linhaSuave)

      let x = MARGEM_ESQ
      for (let i = 0; i < colunas.length; i++) {
        const col = colunas[i]
        const celula = celulas[i]
        doc.fontSize(7).font(celula.negrito ? 'Helvetica-Bold' : 'Helvetica').fillColor(celula.cor || COR.textoSecundario)
        doc.text(cortarParaUmaLinha(celula.texto, col.width - 6), x + 3, y + (alturaLinha - 7) / 2, {
          width: col.width - 6,
          align: col.align,
          lineBreak: false,
        })
        x += col.width
      }
      return y + alturaLinha
    }

    // ── Helper: Logotipo Vetorial Linha Tex ──
    function desenharLogoLinhaTex(x, y) {
      // Emblema estilizado representando trama têxtil e agulha/linha
      doc.roundedRect(x, y, 48, 48, 8).fill(COR.branco)

      // Linhas de trama cruzadas
      doc.save()
      doc.lineWidth(2.4).strokeColor(COR.primaria)
      doc.moveTo(x + 11, y + 16).lineTo(x + 37, y + 16).stroke()
      doc.moveTo(x + 11, y + 24).lineTo(x + 37, y + 24).stroke()
      doc.moveTo(x + 11, y + 32).lineTo(x + 37, y + 32).stroke()

      doc.lineWidth(2.4).strokeColor(COR.primariaMedia)
      doc.moveTo(x + 18, y + 10).lineTo(x + 18, y + 38).stroke()
      doc.moveTo(x + 30, y + 10).lineTo(x + 30, y + 38).stroke()
      doc.restore()

      // Marca textual
      doc.font('Helvetica-Bold').fontSize(24).fillColor(COR.branco)
      doc.text('LINHA TEX', x + 60, y + 6, { lineBreak: false })

      doc.font('Helvetica').fontSize(9.5).fillColor(COR.primariaSuave)
      doc.text('GESTÃO INDUSTRIAL E INTELIGÊNCIA PRODUTIVA', x + 61, y + 33, { lineBreak: false })
    }

    // ══════════════════════════════════════════════════════════════════════════
    // SEÇÃO 1 — CAPA E IDENTIFICAÇÃO
    // ══════════════════════════════════════════════════════════════════════════
    doc.rect(0, 0, doc.page.width, 235).fill(COR.primariaEscura)
    doc.rect(0, 235, doc.page.width, 5).fill(COR.primariaMedia)

    desenharLogoLinhaTex(MARGEM_ESQ, 44)

    doc.font('Helvetica').fontSize(10).fillColor(COR.primariaSuave)
    doc.text(tipoLabel.toUpperCase(), MARGEM_ESQ, 122, { width: LARGURA_UTIL })

    doc.font('Helvetica-Bold').fontSize(26).fillColor(COR.branco)
    doc.text('RELATÓRIO EXECUTIVO\nDE PRODUÇÃO', MARGEM_ESQ, 138, { width: LARGURA_UTIL, lineGap: 2 })

    // Cartão de Identificação Institucional
    yAtual = 262
    const meta = dados.meta || {}
    const infoCapa = [
      { label: 'ESTABELECIMENTO', valor: meta.estabelecimentoNome || nomeEstabelecimento || 'Não informado' },
      { label: 'CNPJ', valor: meta.estabelecimentoCnpj || '—' },
      { label: 'PERÍODO ANALISADO', valor: `${periodoLabel} (${tipoLabel})` },
      { label: 'DATA E HORÁRIO DE EMISSÃO', valor: meta.dataHoraEmissao || new Date().toLocaleString('pt-BR', { timeZone: FUSO_SP }) },
      ...(meta.responsavelEmissao
        ? [{ label: 'RESPONSÁVEL PELA EMISSÃO', valor: meta.responsavelEmissao }]
        : []),
    ]

    const alturaCardCapa = 22 + infoCapa.length * 24
    doc.roundedRect(MARGEM_ESQ, yAtual, LARGURA_UTIL, alturaCardCapa, 6).fill(COR.fundoCard)
    doc.roundedRect(MARGEM_ESQ, yAtual, LARGURA_UTIL, alturaCardCapa, 6).lineWidth(0.7).stroke(COR.linha)

    let yInfo = yAtual + 14
    for (const item of infoCapa) {
      doc.font('Helvetica-Bold').fontSize(7.5).fillColor(COR.textoSuave)
      doc.text(item.label, MARGEM_ESQ + 16, yInfo, { width: 170, lineBreak: false })

      doc.font('Helvetica-Bold').fontSize(10).fillColor(COR.texto)
      doc.text(item.valor, MARGEM_ESQ + 190, yInfo - 1, { width: LARGURA_UTIL - 206, lineBreak: false })

      yInfo += 24
    }

    yAtual += alturaCardCapa + 20

    // Destaques Executivos Rápidos na Capa
    const destaquesCapa = [
      {
        titulo: 'PRODUÇÃO CONCLUÍDA',
        valor: `${fmtQtd(dados.producaoTotal)} pçs`,
        sub: dados.metaTotal > 0 ? `Meta: ${fmtQtd(dados.metaTotal)} pçs (${fmtPct(dados.percentualMetaAtingida)})` : 'Sem meta cadastrada no período',
        cor: COR.primaria,
      },
      {
        titulo: 'EFICIÊNCIA GERAL (APLICADA)',
        valor: fmtPct(dados.eficienciasDecimais.eficienciaGeral),
        sub: `Padrão: ${fmtPct(dados.eficienciasDecimais.eficienciaTempoPadrao)}  |  Ref.: ${fmtPct(dados.eficienciasDecimais.eficienciaTempoReferencia)}`,
        cor: corEficiencia(dados.eficienciaGeral),
      },
      {
        titulo: 'ABRANGÊNCIA OPERACIONAL',
        valor: `${dados.opsCount} OPs  •  ${dados.etapasCount} Etapas`,
        sub: `${dados.funcionariosComProducao} de ${dados.funcionariosAtivos} profissionais ativos atuaram`,
        cor: COR.texto,
      },
    ]

    const largDest = (LARGURA_UTIL - 16) / 3
    destaquesCapa.forEach((d, idx) => {
      const x = MARGEM_ESQ + idx * (largDest + 8)
      doc.roundedRect(x, yAtual, largDest, 64, 5).fill(COR.fundoVerdeCard)
      doc.roundedRect(x, yAtual, largDest, 64, 5).lineWidth(0.6).stroke(COR.primariaSuave)

      doc.font('Helvetica-Bold').fontSize(7).fillColor(COR.textoSuave)
      doc.text(d.titulo, x + 10, yAtual + 9, { width: largDest - 20, lineBreak: false })

      doc.font('Helvetica-Bold').fontSize(14).fillColor(d.cor)
      doc.text(d.valor, x + 10, yAtual + 23, { width: largDest - 20, lineBreak: false })

      doc.font('Helvetica').fontSize(7).fillColor(COR.textoSecundario)
      doc.text(d.sub, x + 10, yAtual + 43, { width: largDest - 20 })
    })

    yAtual += 82

    // Nota Metodológica Oficial no rodapé da Capa
    const larguraCaixaNota = LARGURA_UTIL - 20
    const textoNotaMetodologica =
      `${FORMULA_EFICIENCIA}\n` +
      '• Tempo Padrão: considera exclusivamente o tempo padrão cadastrado na etapa.\n' +
      '• Tempo Referência: considera exclusivamente o tempo cronometrado/referência válido do profissional (sem fallback para padrão).\n' +
      '• Tempo Aplicado (Eficiência Geral): utiliza o menor tempo válido entre Padrão e Referência, calculado pelos totais acumulados.\n' +
      '• Produção Concluída: contabiliza somente as peças finalizadas na última etapa do fluxo de cada OP, descontados os estornos.'

    const hNota = medirAlturaTexto(textoNotaMetodologica, larguraCaixaNota, 7.5) + 18
    doc.roundedRect(MARGEM_ESQ, yAtual, LARGURA_UTIL, hNota, 4).fill(COR.fundoCard)
    doc.roundedRect(MARGEM_ESQ, yAtual, LARGURA_UTIL, hNota, 4).lineWidth(0.5).stroke(COR.linha)

    doc.font('Helvetica-Bold').fontSize(8).fillColor(COR.primariaEscura)
    doc.text('Critérios Técnicos e Metodologia de Cálculo', MARGEM_ESQ + 10, yAtual + 7, { width: larguraCaixaNota })

    doc.font('Helvetica').fontSize(7.2).fillColor(COR.textoSecundario)
    doc.text(textoNotaMetodologica, MARGEM_ESQ + 10, yAtual + 19, { width: larguraCaixaNota, lineGap: 1.5 })

    // Inicia o conteúdo analítico na página 2
    novaPagina()

    // ══════════════════════════════════════════════════════════════════════════
    // SEÇÃO 2 — RESUMO EXECUTIVO
    // ══════════════════════════════════════════════════════════════════════════
    desenharTituloSecao(
      2,
      'Resumo Executivo',
      'Visão consolidada dos indicadores de volume produtivo, cumprimento de metas, tempos e eficiência.'
    )

    const cardsResumo = [
      {
        label: 'PRODUÇÃO TOTAL CONCLUÍDA',
        valor: `${fmtQtd(dados.producaoTotal)} pçs`,
        detalhe: 'Peças finalizadas na etapa conclusiva',
        cor: COR.primaria,
      },
      {
        label: 'PRODUÇÃO REGISTRADA NAS ETAPAS',
        valor: `${fmtQtd(dados.producaoRegistradaTotal)} pçs`,
        detalhe: 'Soma de apontamentos em todas as etapas',
        cor: COR.texto,
      },
      {
        label: 'META PREVISTA E % ATINGIDO',
        valor: dados.metaTotal > 0 ? `${fmtQtd(dados.metaTotal)} pçs` : 'Sem meta',
        detalhe: dados.percentualMetaAtingida !== null ? `${fmtPct(dados.percentualMetaAtingida)} da meta atingida` : 'Nenhuma meta vinculada',
        cor: dados.percentualMetaAtingida !== null ? corEficiencia(dados.percentualMetaAtingida) : COR.textoSuave,
      },
      {
        label: 'EFICIÊNCIA — TEMPO PADRÃO',
        valor: fmtPct(dados.eficienciasDecimais.eficienciaTempoPadrao),
        detalhe: `Tempo padrão gerado: ${fmtHorasCurto(dados.tempoFichaTotal)}`,
        cor: corEficiencia(dados.eficienciaGeralTempoPadrao),
      },
      {
        label: 'EFICIÊNCIA — TEMPO REFERÊNCIA',
        valor: fmtPct(dados.eficienciasDecimais.eficienciaTempoReferencia),
        detalhe: 'Somente lançamentos com referência válida',
        cor: corEficiencia(dados.eficienciaGeralTempoReferencia),
      },
      {
        label: 'EFICIÊNCIA GERAL (TEMPO APLICADO)',
        valor: fmtPct(dados.eficienciasDecimais.eficienciaTempoAplicado),
        detalhe: 'Menor tempo válido (Padrão × Ref.)',
        cor: corEficiencia(dados.eficienciaGeralTempoAplicado),
      },
      {
        label: 'TEMPO TRABALHADO (DISPONÍVEL)',
        valor: fmtMinutos(dados.tempoTrabalhadoTotal),
        detalhe: `${dados.diasTrabalhados} dia(s) com apontamento`,
        cor: COR.texto,
      },
      {
        label: 'TEMPO PRODUTIVO (APLICADO)',
        valor: fmtMinutos(dados.tempoProdutivoTotal),
        detalhe: 'Tempo padrão/ref. convertido em produção',
        cor: COR.primariaEscura,
      },
      {
        label: 'PROFISSIONAIS ENVOLVIDOS',
        valor: `${dados.funcionariosComProducao} / ${dados.funcionariosAtivos}`,
        detalhe: `${dados.funcionariosComProducao} com apontamento de ${dados.funcionariosAtivos} ativos`,
        cor: COR.texto,
      },
      {
        label: 'OPs TRABALHADAS',
        valor: String(dados.opsCount),
        detalhe: 'Ordens de Produção movimentadas',
        cor: COR.texto,
      },
      {
        label: 'ETAPAS MOVIMENTADAS',
        valor: String(dados.etapasCount),
        detalhe: `${dados.registrosConsiderados} apontamento(s) válido(s)`,
        cor: COR.texto,
      },
    ]

    const colsCards = 3
    const gapCard = 7
    const largCard = (LARGURA_UTIL - gapCard * (colsCards - 1)) / colsCards
    const altCard = 46

    for (let i = 0; i < cardsResumo.length; i += colsCards) {
      verificarPagina(altCard + gapCard)
      for (let c = 0; c < colsCards; c++) {
        const card = cardsResumo[i + c]
        if (!card) break
        const x = MARGEM_ESQ + c * (largCard + gapCard)

        doc.roundedRect(x, yAtual, largCard, altCard, 4).fill(COR.fundoCard)
        doc.roundedRect(x, yAtual, largCard, altCard, 4).lineWidth(0.4).stroke(COR.linha)

        doc.font('Helvetica-Bold').fontSize(6.5).fillColor(COR.textoSuave)
        doc.text(card.label, x + 8, yAtual + 6, { width: largCard - 16, lineBreak: false })

        doc.font('Helvetica-Bold').fontSize(12.5).fillColor(card.cor)
        doc.text(card.valor, x + 8, yAtual + 17, { width: largCard - 16, lineBreak: false })

        doc.font('Helvetica').fontSize(6.5).fillColor(COR.textoSecundario)
        doc.text(card.detalhe, x + 8, yAtual + 34, { width: largCard - 16, lineBreak: false })
      }
      yAtual += altCard + gapCard
    }

    yAtual += 6

    // ══════════════════════════════════════════════════════════════════════════
    // SEÇÃO 3 — EVOLUÇÃO DA PRODUÇÃO
    // ══════════════════════════════════════════════════════════════════════════
    desenharTituloSecao(
      3,
      'Evolução da Produção',
      'Comportamento diário de peças concluídas vs. meta prevista, evolução da eficiência e extremos do período.'
    )

    // Cards de Destaques Diários (Melhor Dia, Pior Dia, Médias Diárias)
    const cardsEvolucao = [
      {
        titulo: 'MELHOR DIA DO PERÍODO',
        linha1: dados.melhorDia
          ? `${formatarBR(dados.melhorDia.data)} (${DIAS_SEMANA_CURTO[new Date(dados.melhorDia.data + 'T12:00:00Z').getUTCDay()]})`
          : 'Sem dados',
        linha2: dados.melhorDia
          ? `Concluídas: ${fmtQtd(dados.melhorDia.producaoConcluida)}  |  Efic.: ${fmtPct(dados.melhorDia.eficienciaTempoAplicado)}`
          : '—',
        cor: COR.alto,
      },
      {
        titulo: 'PIOR DIA DO PERÍODO',
        linha1: dados.piorDia
          ? `${formatarBR(dados.piorDia.data)} (${DIAS_SEMANA_CURTO[new Date(dados.piorDia.data + 'T12:00:00Z').getUTCDay()]})`
          : 'Sem dados',
        linha2: dados.piorDia
          ? `Concluídas: ${fmtQtd(dados.piorDia.producaoConcluida)}  |  Efic.: ${fmtPct(dados.piorDia.eficienciaTempoAplicado)}`
          : '—',
        cor: COR.baixo,
      },
      {
        titulo: 'MÉDIA DIÁRIA DO PERÍODO',
        linha1: `${fmtDec(dados.mediaDiariaConcluida)} pçs concluídas/dia`,
        linha2: `Apontadas: ${fmtDec(dados.mediaDiariaApontada)} pçs/dia  |  Efic. média: ${fmtPct(dados.mediaDiariaEficiencia)}`,
        cor: COR.primaria,
      },
    ]

    verificarPagina(48)
    cardsEvolucao.forEach((c, idx) => {
      const x = MARGEM_ESQ + idx * (largCard + gapCard)
      doc.roundedRect(x, yAtual, largCard, 42, 4).fill(COR.fundoVerdeCard)
      doc.roundedRect(x, yAtual, largCard, 42, 4).lineWidth(0.4).stroke(COR.primariaSuave)

      doc.font('Helvetica-Bold').fontSize(6.5).fillColor(COR.textoSuave)
      doc.text(c.titulo, x + 8, yAtual + 6, { width: largCard - 16, lineBreak: false })

      doc.font('Helvetica-Bold').fontSize(9.5).fillColor(c.cor)
      doc.text(c.linha1, x + 8, yAtual + 17, { width: largCard - 16, lineBreak: false })

      doc.font('Helvetica').fontSize(6.8).fillColor(COR.textoSecundario)
      doc.text(c.linha2, x + 8, yAtual + 30, { width: largCard - 16, lineBreak: false })
    })
    yAtual += 50

    // Gráfico Vetorial: Produção Diária vs. Meta & Evolução da Eficiência
    if (dados.dias.length > 0) {
      const alturaGrafico = 135
      verificarPagina(alturaGrafico + 12)

      doc.roundedRect(MARGEM_ESQ, yAtual, LARGURA_UTIL, alturaGrafico, 4).fill(COR.fundoCard)
      doc.roundedRect(MARGEM_ESQ, yAtual, LARGURA_UTIL, alturaGrafico, 4).lineWidth(0.4).stroke(COR.linha)

      // Legenda do Gráfico
      doc.font('Helvetica-Bold').fontSize(7.5).fillColor(COR.texto)
      doc.text('Gráfico de Produção Diária (Concluídas vs. Meta) e Eficiência (%)', MARGEM_ESQ + 10, yAtual + 7)

      const legX = MARGEM_ESQ + LARGURA_UTIL - 225
      doc.rect(legX, yAtual + 8, 7, 7).fill(COR.primaria)
      doc.font('Helvetica').fontSize(6.5).fillColor(COR.textoSecundario).text('Concluídas', legX + 10, yAtual + 8)

      doc.rect(legX + 62, yAtual + 8, 7, 7).fill('#94A3B8')
      doc.text('Meta', legX + 72, yAtual + 8)

      doc.moveTo(legX + 102, yAtual + 11.5).lineTo(legX + 114, yAtual + 11.5).lineWidth(1.5).stroke(COR.acentoAzul)
      doc.circle(legX + 108, yAtual + 11.5, 2).fill(COR.acentoAzul)
      doc.text('Eficiência Aplicada (%)', legX + 117, yAtual + 8)

      // Área de Plotagem
      const plotX = MARGEM_ESQ + 36
      const plotY = yAtual + 24
      const plotW = LARGURA_UTIL - 72
      const plotH = 82

      const diasGrafico = dados.dias.slice(-31) // até 31 dias no eixo X
      const maxPecas = Math.max(
        10,
        ...diasGrafico.map(d => Math.max(d.producaoConcluida || 0, d.meta || 0))
      )
      const maxEfic = Math.max(120, ...diasGrafico.map(d => d.eficienciaTempoAplicado || 0))

      // Linhas de grade horizontais
      for (let g = 0; g <= 4; g++) {
        const gy = plotY + (plotH * g) / 4
        doc.moveTo(plotX, gy).lineTo(plotX + plotW, gy).lineWidth(0.3).stroke(COR.linha)
        const valEsq = Math.round(maxPecas * (1 - g / 4))
        const valDir = Math.round(maxEfic * (1 - g / 4))
        doc.font('Helvetica').fontSize(6).fillColor(COR.textoSuave)
        doc.text(fmtQtd(valEsq), MARGEM_ESQ + 4, gy - 3, { width: 28, align: 'right', lineBreak: false })
        doc.text(`${valDir}%`, plotX + plotW + 4, gy - 3, { width: 28, align: 'left', lineBreak: false })
      }

      const slotW = plotW / diasGrafico.length
      const barW = Math.min(12, Math.max(3, slotW * 0.34))
      const pontosLinha = []

      diasGrafico.forEach((d, idx) => {
        const cx = plotX + idx * slotW + slotW / 2

        // Barra Meta
        if (d.meta > 0) {
          const hMeta = (d.meta / maxPecas) * plotH
          doc.rect(cx + 0.5, plotY + plotH - hMeta, barW, hMeta).fill('#CBD5E1')
        }

        // Barra Concluídas
        if (d.producaoConcluida > 0) {
          const hProd = (d.producaoConcluida / maxPecas) * plotH
          doc.rect(cx - barW - 0.5, plotY + plotH - hProd, barW, hProd).fill(COR.primaria)
        }

        // Ponto da Linha de Eficiência
        const pyEfic = plotY + plotH - ((d.eficienciaTempoAplicado || 0) / maxEfic) * plotH
        pontosLinha.push({ x: cx, y: pyEfic, val: d.eficienciaTempoAplicado })

        // Rótulo Eixo X (DD/MM)
        const [, mm, dd] = d.data.split('-')
        if (diasGrafico.length <= 16 || idx % 2 === 0 || idx === diasGrafico.length - 1) {
          doc.font('Helvetica').fontSize(5.8).fillColor(COR.textoSuave)
          doc.text(`${dd}/${mm}`, cx - 12, plotY + plotH + 4, { width: 24, align: 'center', lineBreak: false })
        }
      })

      // Desenha linha de eficiência sobre as barras
      if (pontosLinha.length > 0) {
        doc.save()
        doc.lineWidth(1.4).strokeColor(COR.acentoAzul)
        pontosLinha.forEach((pt, idx) => {
          if (idx === 0) doc.moveTo(pt.x, pt.y)
          else doc.lineTo(pt.x, pt.y)
        })
        doc.stroke()

        pontosLinha.forEach(pt => {
          doc.circle(pt.x, pt.y, 2).fill(COR.acentoAzul)
        })
        doc.restore()
      }

      yAtual += alturaGrafico + 10
    }

    // Tabela Diária Completa
    const colunasDiario = escalarColunas([
      { header: 'Data', width: 42, align: 'left' },
      { header: 'Dia', width: 32, align: 'left' },
      { header: 'Concluídas', width: 44, align: 'right' },
      { header: 'Meta', width: 38, align: 'right' },
      { header: '% Meta', width: 36, align: 'right' },
      { header: 'Apontadas', width: 44, align: 'right' },
      { header: 'Efic. Padrão', width: 42, align: 'right' },
      { header: 'Efic. Ref.', width: 40, align: 'right' },
      { header: 'Efic. Aplic.', width: 42, align: 'right' },
      { header: 'Prof.', width: 26, align: 'right' },
    ])

    verificarPagina(42)
    yAtual = desenharCabecalhoTabela(colunasDiario, COR.primaria, yAtual)

    for (let i = 0; i < dados.dias.length; i++) {
      const dia = dados.dias[i]
      if (verificarPagina(14)) {
        yAtual = desenharCabecalhoTabela(colunasDiario, COR.primaria, yAtual)
      }

      const [ano, mes, diaNum] = dia.data.split('-').map(Number)
      const nomeDia = DIAS_SEMANA_CURTO[new Date(Date.UTC(ano, mes - 1, diaNum)).getUTCDay()]
      const pctMetaDia = dia.meta > 0 ? round2((dia.producaoConcluida / dia.meta) * 100) : null
      const fillColor = i % 2 === 0 ? COR.fundoCard : COR.branco

      const linha = [
        { texto: `${String(diaNum).padStart(2, '0')}/${String(mes).padStart(2, '0')}`, align: 'left', negrito: true },
        { texto: nomeDia, align: 'left' },
        { texto: fmtQtd(dia.producaoConcluida), align: 'right', negrito: true },
        { texto: dia.meta > 0 ? fmtQtd(dia.meta) : '—', align: 'right' },
        {
          texto: pctMetaDia !== null ? fmtPct(pctMetaDia) : '—',
          align: 'right',
          cor: pctMetaDia !== null ? corEficiencia(pctMetaDia) : COR.textoSuave,
        },
        { texto: fmtQtd(dia.producao), align: 'right', cor: COR.textoSuave },
        {
          texto: dia.producao > 0 ? fmtPct(dia.eficienciaTempoPadrao) : '—',
          align: 'right',
          cor: dia.producao > 0 ? corEficiencia(dia.eficienciaTempoPadrao) : COR.textoSuave,
        },
        {
          texto: dia.producao > 0 ? fmtPct(dia.eficienciaTempoReferencia) : '—',
          align: 'right',
          cor: dia.producao > 0 ? corEficiencia(dia.eficienciaTempoReferencia) : COR.textoSuave,
        },
        {
          texto: dia.producao > 0 ? fmtPct(dia.eficienciaTempoAplicado) : '—',
          align: 'right',
          negrito: true,
          cor: dia.producao > 0 ? corEficiencia(dia.eficienciaTempoAplicado) : COR.textoSuave,
        },
        { texto: String(dia.funcionarios), align: 'right' },
      ]

      yAtual = desenharLinhaTabela(colunasDiario, linha, yAtual, fillColor)
    }

    yAtual += 12

    // ══════════════════════════════════════════════════════════════════════════
    // SEÇÃO 4 — DESEMPENHO POR OP
    // ══════════════════════════════════════════════════════════════════════════
    if (dados.ops.length > 0) {
      desenharTituloSecao(
        4,
        'Desempenho por Ordem de Produção (OP)',
        'Acompanhamento de metas, peças concluídas, percentual de conclusão, eficiências pelos três critérios e situação.'
      )

      const colunasOp = escalarColunas([
        { header: 'OP', width: 30, align: 'center' },
        { header: 'Descrição', width: 78, align: 'left' },
        { header: 'Cliente', width: 54, align: 'left' },
        { header: 'Meta', width: 36, align: 'right' },
        { header: 'Concl.', width: 36, align: 'right' },
        { header: '% Concl.', width: 38, align: 'right' },
        { header: 'Padrão', width: 38, align: 'right' },
        { header: 'Ref.', width: 36, align: 'right' },
        { header: 'Aplic.', width: 38, align: 'right' },
        { header: 'Prof.', width: 24, align: 'right' },
        { header: 'Situação', width: 58, align: 'left' },
      ])

      verificarPagina(42)
      yAtual = desenharCabecalhoTabela(colunasOp, COR.primariaEscura, yAtual)

      for (let i = 0; i < dados.ops.length; i++) {
        const op = dados.ops[i]
        if (verificarPagina(15)) {
          yAtual = desenharCabecalhoTabela(colunasOp, COR.primariaEscura, yAtual)
        }

        const fillColor = i % 2 === 0 ? COR.fundoCard : COR.branco
        const linha = [
          { texto: `#${op.idOp}`, align: 'center', negrito: true },
          { texto: op.descricao || '—', align: 'left', negrito: true },
          { texto: op.cliente || 'Não inf.', align: 'left', cor: op.cliente ? COR.textoSecundario : COR.textoSuave },
          { texto: op.metaOrdem > 0 ? fmtQtd(op.metaOrdem) : '—', align: 'right' },
          { texto: fmtQtd(op.producao), align: 'right', negrito: true },
          {
            texto: op.percentualConclusao !== null ? fmtPct(op.percentualConclusao) : '—',
            align: 'right',
            cor: op.percentualConclusao !== null ? corEficiencia(op.percentualConclusao) : COR.textoSuave,
          },
          {
            texto: op.producaoRegistrada > 0 ? fmtPct(op.eficienciaTempoPadrao) : '—',
            align: 'right',
            cor: op.producaoRegistrada > 0 ? corEficiencia(op.eficienciaTempoPadrao) : COR.textoSuave,
          },
          {
            texto: op.producaoRegistrada > 0 ? fmtPct(op.eficienciaTempoReferencia) : '—',
            align: 'right',
            cor: op.producaoRegistrada > 0 ? corEficiencia(op.eficienciaTempoReferencia) : COR.textoSuave,
          },
          {
            texto: op.producaoRegistrada > 0 ? fmtPct(op.eficienciaTempoAplicado) : '—',
            align: 'right',
            negrito: true,
            cor: op.producaoRegistrada > 0 ? corEficiencia(op.eficienciaTempoAplicado) : COR.textoSuave,
          },
          { texto: String(op.funcionarios), align: 'right' },
          {
            texto: op.situacao,
            align: 'left',
            cor: op.percentualConclusao >= 100 ? COR.alto : COR.textoSecundario,
          },
        ]

        yAtual = desenharLinhaTabela(colunasOp, linha, yAtual, fillColor, 15)
      }

      yAtual += 12
    }

    // ══════════════════════════════════════════════════════════════════════════
    // SEÇÃO 5 — DESEMPENHO DOS PROFISSIONAIS
    // ══════════════════════════════════════════════════════════════════════════
    if (dados.rankingProfissionais.length > 0) {
      desenharTituloSecao(
        5,
        'Desempenho dos Profissionais',
        'Ranking geral por eficiência aplicada, tempos trabalhado/padrão/referência, etapas atuadas e ranking específico por OP.'
      )

      // 5.1 Ranking Geral de Eficiência
      doc.font('Helvetica-Bold').fontSize(9).fillColor(COR.primariaEscura)
      doc.text('5.1 Ranking Geral de Eficiência e Produtividade Individual', MARGEM_ESQ, yAtual)
      yAtual += 14

      const colunasProf = escalarColunas([
        { header: 'Pos.', width: 24, align: 'center' },
        { header: 'Profissional', width: 78, align: 'left' },
        { header: 'Apont.', width: 34, align: 'right' },
        { header: 'Concl.', width: 34, align: 'right' },
        { header: 'T. Trab.', width: 36, align: 'right' },
        { header: 'T. Padrão', width: 38, align: 'right' },
        { header: 'T. Ref.', width: 36, align: 'right' },
        { header: 'Ef. Aplic.', width: 38, align: 'right' },
        { header: 'Etapas Atuadas', width: 92, align: 'left' },
      ])

      verificarPagina(42)
      yAtual = desenharCabecalhoTabela(colunasProf, COR.primaria, yAtual)

      for (let i = 0; i < dados.rankingProfissionais.length; i++) {
        const prof = dados.rankingProfissionais[i]
        if (verificarPagina(15)) {
          yAtual = desenharCabecalhoTabela(colunasProf, COR.primaria, yAtual)
        }

        const fillColor = i % 2 === 0 ? COR.fundoCard : COR.branco
        const etapasTexto = (prof.etapas || []).join(', ') || '—'

        const linha = [
          { texto: `${i + 1}º`, align: 'center', negrito: true },
          { texto: prof.nome || prof.email, align: 'left', negrito: true },
          { texto: fmtQtd(prof.producao), align: 'right' },
          { texto: fmtQtd(prof.producaoConcluida), align: 'right', cor: COR.textoSuave },
          { texto: fmtHorasCurto(prof.tempoTrabalhado), align: 'right' },
          { texto: `${fmtDec(prof.tempoFicha, 0)} min`, align: 'right', cor: COR.textoSuave },
          { texto: `${fmtDec(prof.tempoReferenciaPuro, 0)}m`, align: 'right', cor: COR.textoSuave },
          {
            texto: fmtPct(prof.eficienciaTempoAplicado),
            align: 'right',
            negrito: true,
            cor: corEficiencia(prof.eficienciaTempoAplicado),
          },
          { texto: etapasTexto, align: 'left', cor: COR.textoSecundario },
        ]

        yAtual = desenharLinhaTabela(colunasProf, linha, yAtual, fillColor, 15)
      }

      yAtual += 12

      // 5.2 Ranking por OP
      if (dados.rankingPorOP && dados.rankingPorOP.length > 0) {
        verificarPagina(45)
        doc.font('Helvetica-Bold').fontSize(9).fillColor(COR.primariaEscura)
        doc.text('5.2 Ranking de Profissionais por Ordem de Produção (OP)', MARGEM_ESQ, yAtual)
        yAtual += 14

        const colunasProfOp = escalarColunas([
          { header: 'Pos.', width: 24, align: 'center' },
          { header: 'Profissional', width: 96, align: 'left' },
          { header: 'Peças na OP', width: 44, align: 'right' },
          { header: 'Tempo Trab.', width: 44, align: 'right' },
          { header: 'Efic. Padrão', width: 44, align: 'right' },
          { header: 'Efic. Ref.', width: 44, align: 'right' },
          { header: 'Efic. Aplicada', width: 46, align: 'right' },
        ])

        for (const grupoOp of dados.rankingPorOP) {
          verificarPagina(42)

          // Subcabeçalho da OP
          doc.rect(MARGEM_ESQ, yAtual, LARGURA_UTIL, 16).fill(COR.primariaClara)
          doc.font('Helvetica-Bold').fontSize(7.5).fillColor(COR.primariaEscura)
          const tituloOp = `OP #${grupoOp.idOp} — ${grupoOp.descricao}${grupoOp.cliente ? ` (Cliente: ${grupoOp.cliente})` : ''}`
          doc.text(cortarParaUmaLinha(tituloOp, LARGURA_UTIL - 12), MARGEM_ESQ + 6, yAtual + 4.5, {
            width: LARGURA_UTIL - 12,
            lineBreak: false,
          })
          yAtual += 16

          yAtual = desenharCabecalhoTabela(colunasProfOp, COR.primariaEscura, yAtual)

          grupoOp.profissionais.forEach((p, idx) => {
            if (verificarPagina(14)) {
              yAtual = desenharCabecalhoTabela(colunasProfOp, COR.primariaEscura, yAtual)
            }
            const fillColor = idx % 2 === 0 ? COR.branco : COR.fundoCard
            const linha = [
              { texto: `${idx + 1}º`, align: 'center', negrito: true },
              { texto: p.nome, align: 'left' },
              { texto: fmtQtd(p.producao), align: 'right', negrito: true },
              { texto: fmtHorasCurto(p.tempoTrabalhado), align: 'right' },
              { texto: fmtPct(p.eficienciaTempoPadrao), align: 'right', cor: corEficiencia(p.eficienciaTempoPadrao) },
              { texto: fmtPct(p.eficienciaTempoReferencia), align: 'right', cor: corEficiencia(p.eficienciaTempoReferencia) },
              {
                texto: fmtPct(p.eficienciaTempoAplicado),
                align: 'right',
                negrito: true,
                cor: corEficiencia(p.eficienciaTempoAplicado),
              },
            ]
            yAtual = desenharLinhaTabela(colunasProfOp, linha, yAtual, fillColor, 14)
          })

          yAtual += 6
        }
      }

      yAtual += 6
    }

    // ══════════════════════════════════════════════════════════════════════════
    // SEÇÃO 6 — ANÁLISE POR ETAPA
    // ══════════════════════════════════════════════════════════════════════════
    if (dados.etapas.length > 0) {
      desenharTituloSecao(
        6,
        'Análise por Etapa',
        'Comparativo operacional entre etapas, tempos padrão e aplicado, profissionais envolvidos e identificação de gargalos (< 75%).'
      )

      const colunasEtapa = escalarColunas([
        { header: 'Etapa', width: 92, align: 'left' },
        { header: 'Produção', width: 40, align: 'right' },
        { header: 'T. Padrão', width: 42, align: 'right' },
        { header: 'T. Aplicado', width: 44, align: 'right' },
        { header: 'T. Trab.', width: 38, align: 'right' },
        { header: 'Prof.', width: 26, align: 'right' },
        { header: 'Efic. Padrão', width: 40, align: 'right' },
        { header: 'Efic. Aplic.', width: 40, align: 'right' },
        { header: 'Status Produtividade', width: 58, align: 'center' },
      ])

      verificarPagina(42)
      yAtual = desenharCabecalhoTabela(colunasEtapa, COR.primariaEscura, yAtual)

      for (let i = 0; i < dados.etapas.length; i++) {
        const et = dados.etapas[i]
        if (verificarPagina(15)) {
          yAtual = desenharCabecalhoTabela(colunasEtapa, COR.primariaEscura, yAtual)
        }

        const fillColor = et.baixaProdutividade
          ? COR.baixoFundo
          : i % 2 === 0
            ? COR.fundoCard
            : COR.branco

        const statusEtapa = et.baixaProdutividade
          ? 'BAIXA PRODUTIV.'
          : et.eficienciaTempoAplicado >= LIMIAR_EFICIENCIA_ALTA
            ? 'ALTA EFICIÊNCIA'
            : 'DENTRO DA META'

        const linha = [
          { texto: et.descricao || '—', align: 'left', negrito: true },
          { texto: fmtQtd(et.producao), align: 'right', negrito: true },
          { texto: `${fmtDec(et.tempoFichaTotal, 0)}m`, align: 'right', cor: COR.textoSuave },
          { texto: `${fmtDec(et.tempoAplicadoTotal, 0)} min`, align: 'right', cor: COR.textoSuave },
          { texto: fmtHorasCurto(et.tempoTrabalhadoTotal), align: 'right' },
          { texto: String(et.profissionais), align: 'right' },
          {
            texto: et.producao > 0 ? fmtPct(et.eficienciaTempoPadrao) : '—',
            align: 'right',
            cor: et.producao > 0 ? corEficiencia(et.eficienciaTempoPadrao) : COR.textoSuave,
          },
          {
            texto: et.producao > 0 ? fmtPct(et.eficienciaTempoAplicado) : '—',
            align: 'right',
            negrito: true,
            cor: et.producao > 0 ? corEficiencia(et.eficienciaTempoAplicado) : COR.textoSuave,
          },
          {
            texto: statusEtapa,
            align: 'center',
            negrito: et.baixaProdutividade,
            cor: corEficiencia(et.eficienciaTempoAplicado),
          },
        ]

        yAtual = desenharLinhaTabela(colunasEtapa, linha, yAtual, fillColor, 15)
      }

      yAtual += 8

      // Comparativo Visual de Eficiência entre Etapas (Barras Horizontais)
      const etapasParaGrafico = dados.etapas.slice(0, 15)
      const alturaComparativo = 24 + etapasParaGrafico.length * 14
      verificarPagina(alturaComparativo + 8)

      doc.roundedRect(MARGEM_ESQ, yAtual, LARGURA_UTIL, alturaComparativo, 4).fill(COR.fundoCard)
      doc.roundedRect(MARGEM_ESQ, yAtual, LARGURA_UTIL, alturaComparativo, 4).lineWidth(0.4).stroke(COR.linha)

      doc.font('Helvetica-Bold').fontSize(8).fillColor(COR.primariaEscura)
      doc.text('Comparação Visual de Eficiência Aplicada entre Etapas (Referência: 100%)', MARGEM_ESQ + 10, yAtual + 6)

      const maxEficEtapa = Math.max(120, ...etapasParaGrafico.map(e => e.eficienciaTempoAplicado || 0))
      const barStartX = MARGEM_ESQ + 150
      const barMaxW = LARGURA_UTIL - 205
      const linha100X = barStartX + (100 / maxEficEtapa) * barMaxW

      let yBar = yAtual + 20
      etapasParaGrafico.forEach(et => {
        doc.font('Helvetica').fontSize(6.8).fillColor(COR.textoSecundario)
        doc.text(cortarParaUmaLinha(et.descricao, 134), MARGEM_ESQ + 10, yBar + 1, { width: 134, lineBreak: false })

        // Fundo da barra
        doc.rect(barStartX, yBar + 1, barMaxW, 7).fill('#E2E8F0')

        // Barra preenchida
        const wFill = Math.min(barMaxW, ((et.eficienciaTempoAplicado || 0) / maxEficEtapa) * barMaxW)
        if (wFill > 0) {
          doc.rect(barStartX, yBar + 1, wFill, 7).fill(corEficiencia(et.eficienciaTempoAplicado))
        }

        // Marcador de 100%
        doc.moveTo(linha100X, yBar - 1).lineTo(linha100X, yBar + 10).lineWidth(0.8).stroke(COR.texto)

        doc.font('Helvetica-Bold').fontSize(6.8).fillColor(corEficiencia(et.eficienciaTempoAplicado))
        doc.text(fmtPct(et.eficienciaTempoAplicado), barStartX + barMaxW + 6, yBar + 1, {
          width: 42,
          align: 'right',
          lineBreak: false,
        })

        yBar += 14
      })

      yAtual += alturaComparativo + 12
    }

    // ══════════════════════════════════════════════════════════════════════════
    // SEÇÃO 7 — DETALHAMENTO DOS APONTAMENTOS (AUDITORIA)
    // ══════════════════════════════════════════════════════════════════════════
    if (dados.detalhes && dados.detalhes.length > 0) {
      desenharTituloSecao(
        7,
        'Detalhamento dos Apontamentos',
        `Log auditável de lançamentos (${dados.registrosConsiderados} considerado(s), ${dados.registrosIgnorados} estorno(s)/desconsiderado(s), ${dados.duplicadosRemovidos} duplicidade(s) filtrada(s)).`
      )

      const colunasDet = escalarColunas([
        { header: 'Data/Hora', width: 52, align: 'left' },
        { header: 'Profissional', width: 72, align: 'left' },
        { header: 'OP', width: 28, align: 'center' },
        { header: 'Etapa', width: 68, align: 'left' },
        { header: 'Qtd.', width: 32, align: 'right' },
        { header: 'Padrão', width: 32, align: 'right' },
        { header: 'Ref.', width: 30, align: 'right' },
        { header: 'Aplic.', width: 32, align: 'right' },
        { header: 'Tipo / Status Cálculo', width: 74, align: 'center' },
      ])

      verificarPagina(42)
      yAtual = desenharCabecalhoTabela(colunasDet, COR.primaria, yAtual)

      for (let i = 0; i < dados.detalhes.length; i++) {
        const d = dados.detalhes[i]
        if (verificarPagina(14)) {
          yAtual = desenharCabecalhoTabela(colunasDet, COR.primaria, yAtual)
        }

        const ehEstorno = d.quantidade < 0 || d.origemTempo === 'estorno'
        const desconsiderado = !d.calculado

        let fillColor = i % 2 === 0 ? COR.fundoCard : COR.branco
        if (ehEstorno) fillColor = COR.estornoFundo
        else if (desconsiderado) fillColor = COR.baixoFundo

        let statusTexto = d.etapaFinal ? 'Considerado (Final)' : 'Considerado'
        let statusCor = COR.alto
        if (ehEstorno) {
          statusTexto = 'ESTORNO (Desconsid.)'
          statusCor = COR.estorno
        } else if (desconsiderado) {
          statusTexto = 'Desconsiderado'
          statusCor = COR.baixo
        }

        const dataCurta = d.data ? formatarBR(d.data).slice(0, 5) : '—'
        const dataHoraStr = d.hora ? `${dataCurta} ${d.hora}` : dataCurta

        const linha = [
          { texto: dataHoraStr, align: 'left' },
          { texto: d.profissional || d.funcionarioEmail, align: 'left' },
          { texto: `#${d.op}`, align: 'center' },
          { texto: d.etapa || '—', align: 'left' },
          {
            texto: fmtQtd(d.quantidade),
            align: 'right',
            negrito: true,
            cor: ehEstorno ? COR.estorno : COR.texto,
          },
          {
            texto: d.tempoPadraoUnitario > 0 ? `${fmtDec(d.tempoPadraoUnitario, 2)}m` : '—',
            align: 'right',
            cor: COR.textoSuave,
          },
          {
            texto: d.tempoReferenciaUnitario > 0 ? `${fmtDec(d.tempoReferenciaUnitario, 2)}m` : '—',
            align: 'right',
            cor: COR.textoSuave,
          },
          {
            texto: d.tempoUtilizadoUnitario > 0 ? `${fmtDec(d.tempoUtilizadoUnitario, 2)}m` : '—',
            align: 'right',
            negrito: true,
          },
          {
            texto: statusTexto,
            align: 'center',
            negrito: ehEstorno || desconsiderado,
            cor: statusCor,
          },
        ]

        yAtual = desenharLinhaTabela(colunasDet, linha, yAtual, fillColor, 14)
      }

      yAtual += 12
    }

    // ══════════════════════════════════════════════════════════════════════════
    // SEÇÃO 8 — CONCLUSÃO E INDICADORES DE ATENÇÃO
    // ══════════════════════════════════════════════════════════════════════════
    desenharTituloSecao(
      8,
      'Conclusão e Indicadores de Atenção',
      'Diagnóstico automático de gargalos, ordens com baixa eficiência, apontamentos ausentes e recomendações gerenciais.'
    )

    const opsBaixoDesempenho = dados.ops.filter(
      o => o.producaoRegistrada > 0 && o.eficienciaTempoAplicado < LIMIAR_EFICIENCIA_ATENCAO
    )
    const etapasAtencao = dados.etapas.filter(e => e.baixaProdutividade)
    const semApontamentos = dados.profissionaisSemApontamento || []

    const blocosConclusao = []

    // 1. OPs com Baixo Desempenho
    blocosConclusao.push({
      titulo: `OPs com Baixo Desempenho (Eficiência < ${LIMIAR_EFICIENCIA_ATENCAO}%)`,
      corBorda: opsBaixoDesempenho.length > 0 ? COR.baixo : COR.alto,
      corFundo: opsBaixoDesempenho.length > 0 ? COR.baixoFundo : COR.fundoCard,
      conteudo:
        opsBaixoDesempenho.length > 0
          ? opsBaixoDesempenho
              .map(
                o =>
                  `• OP #${o.idOp} (${o.descricao}): Eficiência Aplicada de ${fmtPct(o.eficienciaTempoAplicado)} | Concluídas: ${fmtQtd(o.producao)} pçs${o.cliente ? ` | Cliente: ${o.cliente}` : ''}.`
              )
              .join('\n')
          : '• Nenhuma Ordem de Produção operou abaixo do limiar crítico de 75% de eficiência no período.',
    })

    // 2. Etapas que Precisam de Atenção
    blocosConclusao.push({
      titulo: `Etapas que Precisam de Atenção (Gargalos < ${LIMIAR_EFICIENCIA_ATENCAO}%)`,
      corBorda: etapasAtencao.length > 0 ? COR.baixo : COR.alto,
      corFundo: etapasAtencao.length > 0 ? COR.baixoFundo : COR.fundoCard,
      conteudo:
        etapasAtencao.length > 0
          ? etapasAtencao
              .map(
                e =>
                  `• ${e.descricao}: Eficiência Aplicada de ${fmtPct(e.eficienciaTempoAplicado)} (${fmtQtd(e.producao)} pçs apontadas por ${e.profissionais} profissional(is) em ${fmtHorasCurto(e.tempoTrabalhadoTotal)}).`
              )
              .join('\n')
          : '• Todas as etapas movimentadas mantiveram produtividade dentro ou acima da faixa esperada (>= 75%).',
    })

    // 3. Profissionais Ativos sem Apontamentos
    blocosConclusao.push({
      titulo: `Profissionais Ativos sem Apontamentos no Período (${semApontamentos.length})`,
      corBorda: semApontamentos.length > 0 ? COR.medio : COR.alto,
      corFundo: semApontamentos.length > 0 ? COR.medioFundo : COR.fundoCard,
      conteudo:
        semApontamentos.length > 0
          ? `• Colaboradores ativos sem registros de produção no período: ${semApontamentos.map(u => u.nome || u.email).join(', ')}.`
          : '• Todos os profissionais ativos do estabelecimento possuíram registros de produção no período.',
    })

    // 4. Observações e Recomendações Gerenciais
    const recomendacoes = []
    if (etapasAtencao.length > 0) {
      recomendacoes.push(
        `• Balanceamento de Linha: Priorizar revisão de método, posto de trabalho ou realocação de operadores nas etapas críticas (${etapasAtencao.map(e => e.descricao).join(', ')}).`
      )
    }
    if (opsBaixoDesempenho.length > 0) {
      recomendacoes.push(
        `• Acompanhamento de Ordens: Auditar paradas, abastecimento de insumos e tempos-padrão das OPs #${opsBaixoDesempenho.map(o => o.idOp).join(', #')}.`
      )
    }
    if (dados.registrosIgnorados > 0) {
      recomendacoes.push(
        `• Governança de Apontamentos: Foram identificados ${dados.registrosIgnorados} estorno(s)/lançamento(s) zerado(s). Validar motivos de retrabalho ou erro de digitação junto à supervisão.`
      )
    }
    if (semApontamentos.length > 0) {
      recomendacoes.push(
        `• Controle de Frequência e Alocação: Verificar se os ${semApontamentos.length} colaborador(es) sem apontamentos estiveram em férias, afastamento, funções administrativas ou sem registro no terminal.`
      )
    }
    if (dados.metaTotal === 0) {
      recomendacoes.push(
        '• Planejamento de Metas: Cadastrar metas diárias por OP no sistema para habilitar o acompanhamento percentual de atingimento e alertas preventivos.'
      )
    }
    if (recomendacoes.length === 0) {
      recomendacoes.push(
        '• Manutenção de Ritmo: Operação equilibrada e dentro dos parâmetros esperados. Recomenda-se manter o monitoramento diário de tempos de referência e metas.'
      )
    }

    blocosConclusao.push({
      titulo: 'Observações e Recomendações Gerenciais',
      corBorda: COR.primariaEscura,
      corFundo: COR.fundoCard,
      conteudo: recomendacoes.join('\n'),
    })

    const larguraTextoBloco = LARGURA_UTIL - 22
    for (const bloco of blocosConclusao) {
      const hTitulo = medirAlturaTexto(bloco.titulo, larguraTextoBloco, 8.5, 'Helvetica-Bold')
      const hConteudo = medirAlturaTexto(bloco.conteudo, larguraTextoBloco, 7.5, 'Helvetica')
      const hBloco = 8 + hTitulo + 4 + hConteudo + 8

      verificarPagina(hBloco + 6)

      doc.roundedRect(MARGEM_ESQ, yAtual, LARGURA_UTIL, hBloco, 4).fill(bloco.corFundo)
      doc.rect(MARGEM_ESQ, yAtual, 3.5, hBloco).fill(bloco.corBorda)
      doc.roundedRect(MARGEM_ESQ, yAtual, LARGURA_UTIL, hBloco, 4).lineWidth(0.4).stroke(COR.linha)

      doc.font('Helvetica-Bold').fontSize(8.5).fillColor(COR.texto)
      doc.text(bloco.titulo, MARGEM_ESQ + 12, yAtual + 7, { width: larguraTextoBloco })

      doc.font('Helvetica').fontSize(7.5).fillColor(COR.textoSecundario)
      doc.text(bloco.conteudo, MARGEM_ESQ + 12, yAtual + 7 + hTitulo + 4, {
        width: larguraTextoBloco,
        lineGap: 1.5,
      })

      yAtual += hBloco + 7
    }

    // ══════════════════════════════════════════════════════════════════════════
    // RODAPÉ EM TODAS AS PÁGINAS (sem gerar páginas em branco)
    // ══════════════════════════════════════════════════════════════════════════
    const totalPages = doc.bufferedPageRange().count
    for (let i = 0; i < totalPages; i++) {
      doc.switchToPage(i)

      const margemInferiorOriginal = doc.page.margins.bottom
      doc.page.margins.bottom = 0

      doc.moveTo(MARGEM_ESQ, doc.page.height - 32)
        .lineTo(doc.page.width - MARGEM_ESQ, doc.page.height - 32)
        .lineWidth(0.4)
        .stroke(COR.linha)

      doc.fontSize(7).font('Helvetica').fillColor(COR.textoSuave)
      doc.text(
        `Linha Tex • ${dados.meta?.estabelecimentoNome || nomeEstabelecimento || ''} • Emitido em ${dados.meta?.dataHoraEmissao || new Date().toLocaleString('pt-BR', { timeZone: FUSO_SP })}`,
        MARGEM_ESQ,
        doc.page.height - 24,
        { width: LARGURA_UTIL * 0.78, lineBreak: false }
      )
      doc.text(
        `Página ${i + 1} de ${totalPages}`,
        MARGEM_ESQ + LARGURA_UTIL * 0.78,
        doc.page.height - 24,
        { width: LARGURA_UTIL * 0.22, align: 'right', lineBreak: false }
      )

      doc.page.margins.bottom = margemInferiorOriginal
    }

    doc.end()
  })
}

// ══════════════════════════════════════════════════════════════════════════════
// EXPORTS
// ══════════════════════════════════════════════════════════════════════════════

module.exports = {
  gerarRelatorioProducao,
  gerarRelatorioCompleto,
  calcularRelatorio,
  resolverPeriodo,
  montarNomeArquivo,
  gerarPDF,
  montarPerfilPorProfissional,
  montarRankingPorOP,

  // Exportados para testes (tests/relatorioProducao_test.js)
  montarEtapasFinaisPorOp,
  removerProducoesDuplicadas,

  // Reaproveitados por outros serviços/testes
  dateToSP,
  parseDataUTC,
  rangeConsulta,
  calcularEficiencia,
  resolverSAM: (funcionarioEmail, idDaFuncao, idDaOp, tempoPadraoEtapa, etapasReferenciaMap) =>
    resolverSAMPorProducao({
      refs: etapasReferenciaMap.get(idDaFuncao) || [],
      funcionarioEmail,
      idOp: idDaOp,
      dataProducao: null,
      tempoPadrao: tempoPadraoEtapa,
      usarMenorTempo: true,
    }).tempo,
}