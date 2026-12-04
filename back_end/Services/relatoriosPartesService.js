/**
 * relatoriosPartesService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Relatórios de produção SEPARADOS, todos construídos no back end (pdfkit).
 *
 * Cada parte é um PDF independente, com a mesma identidade visual do relatório
 * executivo (utils/pdfRelatorioBase.js) e alimentado pela MESMA fonte de
 * cálculo dos demais relatórios (relatorioProducaoService.calcularRelatorio →
 * utils/producaoCalculos.js). Nenhuma fórmula é reimplementada aqui.
 *
 * PARTES (15):
 *   01 Identificação do período e resumo executivo
 *   02 Indicadores gerais e qualidade dos dados
 *   03 Comparação das 3 eficiências
 *   04 Evolução diária da produção
 *   05 Desempenho individual dos profissionais
 *   06 Análise por etapa de produção
 *   07 Análise das ordens de produção
 *   08 Metas e produtividade
 *   09 Diagnóstico gerencial
 *   10 Conclusão executiva
 *   11 Tabela completa por etapa
 *   12 Metodologia e validação dos totais
 *   13 Tabela completa das OPs e seus status
 *   14 Tabela dos funcionários
 *   15 Relatório completo (todas as 14 partes em um único PDF)
 */

const prisma = require('../config/prisma')
const {
  calcularRelatorio,
  resolverPeriodo,
} = require('./relatorioProducaoService')

const {
  FUSO_SP,
  parseDataUTC,
  round2,
  montarEficienciasPorCriterio,
} = require('../utils/producaoCalculos')

const {
  CORES,
  LIMIAR_EFICIENCIA_ALTA,
  LIMIAR_EFICIENCIA_ATENCAO,
  corEficiencia,
  fmtQtd,
  fmtDec,
  fmtPct,
  fmtMinutos,
  fmtHoras,
  fmtData,
  fmtDataCurta,
  rotuloDiaSemana,
  criarRelatorio,
} = require('../utils/pdfRelatorioBase')

// ══════════════════════════════════════════════════════════════════════════════
// STATUS DE OP
// ══════════════════════════════════════════════════════════════════════════════

const STATUS_OP = {
  nao_iniciado: 'Não iniciada',
  em_progresso: 'Em andamento',
  coleta: 'Aguardando coleta',
  finalizado: 'Finalizada',
}

const rotuloStatus = status => STATUS_OP[status] || status || '—'

// ══════════════════════════════════════════════════════════════════════════════
// GANCHO DE IA (estrutura pronta — nenhuma chamada de modelo é feita hoje)
// ══════════════════════════════════════════════════════════════════════════════

const IA = {
  habilitada: false,
  provedor: null,
  modelo: null,
  geradoEm: null,
  resumoExecutivo: null,
  achados: [],
  recomendacoes: [],
}

/**
 * Payload enxuto e estável para alimentar um modelo de linguagem no futuro.
 * Não é impresso cru no PDF; serve de contrato para a integração de IA.
 */
function montarPayloadIA(ctx) {
  const i = ctx.ind

  return {
    periodo: {
      label: ctx.periodo.periodoLabel,
      tipo: ctx.periodo.tipo,
      inicio: ctx.periodo.dataInicio,
      fim: ctx.periodo.dataFim,
    },
    estabelecimento: {
      nome: ctx.estabelecimento.nome || null,
      etapaFinalConfigurada: ctx.estabelecimento.peca_final || null,
    },
    indicadores: {
      producaoConcluida: i.producaoConcluida,
      producaoRegistrada: i.producaoRegistrada,
      metaTotal: i.metaTotal,
      percentualMeta: i.percentualMeta,
      eficienciaTempoPadrao: i.eficienciaPadrao,
      eficienciaTempoReferencia: i.eficienciaReferencia,
      eficienciaTempoAplicado: i.eficienciaAplicada,
      tempoTrabalhado: i.tempoTrabalhado,
      profissionaisComProducao: i.profissionaisComProducao,
      profissionaisAtivos: i.profissionaisAtivos,
      ops: i.opsCount,
      etapas: i.etapasCount,
      diasTrabalhados: i.diasTrabalhados,
      coberturaReferencia: i.coberturaReferencia,
    },
    diagnosticos: ctx.diagnosticos.map(d => ({
      tipo: d.tipo,
      titulo: d.titulo,
      texto: d.texto,
    })),
    destaques: {
      melhorDia: i.melhorDia ? { data: i.melhorDia.data, eficiencia: i.melhorDia.eficienciaTempoAplicado } : null,
      piorDia: i.piorDia ? { data: i.piorDia.data, eficiencia: i.piorDia.eficienciaTempoAplicado } : null,
      topProfissional: ctx.funcionarios[0]
        ? { nome: ctx.funcionarios[0].nome, producao: ctx.funcionarios[0].producaoConcluida }
        : null,
      etapaGargalo: ctx.etapaGargalo
        ? { etapa: ctx.etapaGargalo.descricao, eficiencia: ctx.etapaGargalo.eficienciaTempoAplicado }
        : null,
    },
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// CONTEXTO (uma consulta por relatório, mesma base de cálculo)
// ══════════════════════════════════════════════════════════════════════════════

const round1 = valor => Math.round((Number(valor) || 0) * 10) / 10

function diasCorridosEntre(inicioISO, fimISO) {
  const inicio = parseDataUTC(inicioISO)
  const fim = parseDataUTC(fimISO)
  if (!inicio || !fim) return 0
  return Math.max(1, Math.round((fim.getTime() - inicio.getTime()) / 86400000) + 1)
}

function enriquecerOps(ops, opsMap) {
  return ops
    .map(o => {
      const opDb = opsMap.get(o.idOp)
      const metaOrdem = Number(opDb?.quantidade_pecas || o.metaTotal || 0)
      const percentualConclusao =
        metaOrdem > 0 ? round2((o.producaoConcluida / metaOrdem) * 100) : null

      let situacao = rotuloStatus(opDb?.status)
      if (percentualConclusao !== null) {
        if (percentualConclusao >= 100) situacao = 'Concluída'
        else if (o.producaoRegistrada > 0) situacao = `Em andamento (${Math.round(percentualConclusao)}%)`
        else situacao = 'Iniciada'
      }

      return {
        ...o,
        descricao: opDb?.descricao || o.descricao,
        cliente: opDb?.pedido_por || null,
        dataEntrega: opDb?.data_de_entrega || null,
        dataPedido: opDb?.data_do_pedido || null,
        metaOrdem,
        percentualConclusao,
        statusDb: opDb?.status || null,
        statusLabel: rotuloStatus(opDb?.status),
        situacao,
      }
    })
    .sort((a, b) => b.producaoConcluida - a.producaoConcluida || a.idOp - b.idOp)
}

/**
 * Consolida o período e deriva todos os números usados pelas 14 partes.
 */
async function montarContexto(cnpj, params) {
  const periodo = resolverPeriodo(params)

  const {
    estabelecimento,
    consolidado,
    duplicadosRemovidos,
    funcionariosAtivos,
    listaFuncionariosAtivos,
    opsMap,
  } = await calcularRelatorio(cnpj, periodo, { incluirDetalhes: true })

  const { resumo, porDia, funcionarios, ops, porEtapa, detalhes } = consolidado

  const opsTodas = await prisma.pecasOP.findMany({
    where: { id_Estabelecimento: cnpj },
    select: {
      id_da_op: true,
      descricao: true,
      quantidade_pecas: true,
      status: true,
      pedido_por: true,
      data_do_pedido: true,
      data_de_entrega: true,
      tempo_padrao: true,
    },
    orderBy: { id_da_op: 'asc' },
  })

  const opsEnriquecidas = enriquecerOps(ops, opsMap)
  const diasCorridos = diasCorridosEntre(periodo.dataInicio, periodo.dataFim)
  const diasAtivos = porDia.filter(d => d.producao > 0)
  const diasComMeta = porDia.filter(d => d.meta > 0)
  const diasMetaAtingida = porDia.filter(d => d.meta > 0 && d.producaoConcluida >= d.meta)

  const melhorDia = diasAtivos.reduce(
    (melhor, d) =>
      !melhor || d.eficienciaTempoAplicado > melhor.eficienciaTempoAplicado ? d : melhor,
    null
  )
  const piorDia = diasAtivos.reduce(
    (pior, d) => (!pior || d.eficienciaTempoAplicado < pior.eficienciaTempoAplicado ? d : pior),
    null
  )

  const emailsComApontamento = new Set(funcionarios.map(f => String(f.email).toLowerCase()))
  const profissionaisSemApontamento = (listaFuncionariosAtivos || []).filter(
    u => !emailsComApontamento.has(String(u.email).toLowerCase())
  )

  const etapaGargalo =
    porEtapa
      .filter(e => e.producaoRegistrada > 0)
      .sort((a, b) => a.eficienciaTempoAplicado - b.eficienciaTempoAplicado)[0] || null

  const etapaMaiorVolume =
    porEtapa.slice().sort((a, b) => b.producaoRegistrada - a.producaoRegistrada)[0] || null

  // Eficiências do período com UMA casa decimal: mesmos totais e mesma
  // fórmula da consolidação oficial (só a precisão muda). Sem isso o PDF
  // imprimia "69,0%" a partir de um valor inteiro (68,83% reais), criando
  // uma precisão que o número não tinha.
  const eficiencias = montarEficienciasPorCriterio({
    tempoPadrao: resumo.tempoFicha,
    tempoReferencia: resumo.tempoReferenciaPuro,
    tempoAplicado: resumo.tempoReferencia,
    tempoTrabalhado: resumo.tempoTrabalhado,
    casas: 1,
  })

  // Média simples dos dias COM produção, sobre o percentual exato de cada dia
  // (a média dos percentuais já arredondados distorceria a média do período).
  const mediaEficienciaDias =
    diasAtivos.length > 0
      ? round1(
          diasAtivos.reduce(
            (soma, d) =>
              soma + (d.tempoTrabalhado > 0 ? (d.tempoReferencia / d.tempoTrabalhado) * 100 : 0),
            0
          ) / diasAtivos.length
        )
      : 0

  const ind = {
    producaoConcluida: resumo.producaoConcluida,
    producaoRegistrada: resumo.producaoRegistrada,
    metaTotal: resumo.metaTotal,
    percentualMeta:
      resumo.metaTotal > 0 ? round2((resumo.producaoConcluida / resumo.metaTotal) * 100) : null,
    eficienciaPadrao: eficiencias.eficienciaTempoPadrao,
    eficienciaReferencia: eficiencias.eficienciaTempoReferencia,
    eficienciaAplicada: eficiencias.eficienciaTempoAplicado,
    eficienciaGeral: eficiencias.eficienciaGeral,
    tempoPadrao: resumo.tempoFicha,
    tempoReferenciaPuro: resumo.tempoReferenciaPuro,
    tempoAplicado: resumo.tempoReferencia,
    tempoTrabalhado: resumo.tempoTrabalhado,
    tempoMedioPorPeca: resumo.tempoMedioPorPeca,
    tempoReferenciaMedio: resumo.tempoReferenciaMedio,
    profissionaisComProducao: funcionarios.length,
    profissionaisAtivos: funcionariosAtivos,
    opsCount: ops.length,
    etapasCount: porEtapa.length,
    diasTrabalhados: resumo.diasTrabalhados,
    diasCorridos,
    registros: resumo.registros,
    registrosIgnorados: resumo.registrosIgnorados,
    duplicadosRemovidos,
    // Média diária = produção ÷ dias COM produção (dias úteis apontados), não
    // ÷ dias corridos do calendário: 30.561 peças em 21 dias = 1.455 pçs/dia e
    // não 1.018,7 (que diluía os dias sem apontamento).
    mediaDiariaConcluida: round2(resumo.producaoConcluida / (resumo.diasTrabalhados || 1)),
    mediaDiariaRegistrada: round2(resumo.producaoRegistrada / (resumo.diasTrabalhados || 1)),
    mediaEficiencia: mediaEficienciaDias,
    melhorDia,
    piorDia,
    diasAtivos,
    diasComMeta: diasComMeta.length,
    diasMetaAtingida: diasMetaAtingida.length,
    coberturaReferencia:
      resumo.producaoRegistrada > 0
        ? round2((resumo.quantidadeComReferencia / resumo.producaoRegistrada) * 100)
        : 0,
    profissionaisSemApontamento: profissionaisSemApontamento.length,
    etapasSemTempoPadrao: porEtapa.filter(e => !e.tempoPadrao).length,
    opsConcluidas: opsEnriquecidas.filter(o => o.percentualConclusao !== null && o.percentualConclusao >= 100).length,
    opsEmAndamento: opsEnriquecidas.filter(o => o.percentualConclusao !== null && o.percentualConclusao > 0 && o.percentualConclusao < 100).length,
    opsIniciadas: opsEnriquecidas.filter(o => o.producaoConcluida <= 0 && o.producaoRegistrada > 0).length,
    registrosMediosPorDia: diasAtivos.length > 0 ? round2(resumo.registros / diasAtivos.length) : 0,
    origensTempoUtilizado: resumo.origensTempoUtilizado,
    regraTempoUtilizado: resumo.regraTempoUtilizado,
  }

  const ctx = {
    periodo,
    estabelecimento,
    resumo,
    porDia,
    funcionarios,
    ops: opsEnriquecidas,
    opsTodas,
    porEtapa,
    detalhes,
    listaFuncionariosAtivos,
    profissionaisSemApontamento,
    etapaGargalo,
    etapaMaiorVolume,
    ind,
    emissao: new Date().toLocaleString('pt-BR', { timeZone: FUSO_SP }),
    ia: { ...IA },
  }

  ctx.diagnosticos = montarDiagnosticos(ctx)
  ctx.payloadIA = montarPayloadIA(ctx)

  return ctx
}

// ══════════════════════════════════════════════════════════════════════════════
// DIAGNÓSTICO GERENCIAL (regras determinísticas, sem IA)
// ══════════════════════════════════════════════════════════════════════════════

function montarDiagnosticos(ctx) {
  const i = ctx.ind
  const achados = []
  const push = (tipo, titulo, texto) => achados.push({ tipo, titulo, texto })

  // 1. Eficiência aplicada
  if (i.eficienciaAplicada >= LIMIAR_EFICIENCIA_ALTA) {
    push(
      'positivo',
      'Eficiência acima da referência de 100%',
      `A eficiência geral (tempo aplicado) fechou em ${fmtPct(i.eficienciaAplicada)}, acima do limite de referência. O tempo aplicado das peças é maior que o tempo efetivamente trabalhado.`
    )
  } else if (i.eficienciaAplicada >= LIMIAR_EFICIENCIA_ATENCAO) {
    push(
      'atencao',
      'Eficiência em faixa de atenção',
      `A eficiência geral ficou em ${fmtPct(i.eficienciaAplicada)}, entre 75% e 100%. Há espaço de ganho sem necessidade de mudança estrutural.`
    )
  } else if (i.producaoRegistrada > 0) {
    push(
      'critico',
      'Eficiência abaixo do limite de atenção',
      `A eficiência geral ficou em ${fmtPct(i.eficienciaAplicada)}, abaixo de 75%. O tempo trabalhado está acima do tempo aplicado necessário para o volume produzido.`
    )
  }

  // 2. Gap entre tempo padrão e tempo aplicado
  const gapPadrao = round2(i.eficienciaAplicada - i.eficienciaPadrao)
  if (i.producaoRegistrada > 0 && gapPadrao >= 10) {
    push(
      'atencao',
      'Tempo padrão abaixo do tempo real de referência',
      `A eficiência por tempo padrão (${fmtPct(i.eficienciaPadrao)}) está ${fmtDec(gapPadrao)} p.p. abaixo da eficiência por tempo aplicado (${fmtPct(i.eficienciaAplicada)}). O cadastro de tempo padrão das etapas tende a estar subestimado.`
    )
  } else if (i.producaoRegistrada > 0 && gapPadrao <= -10) {
    push(
      'positivo',
      'Tempo padrão acima do tempo real',
      `A eficiência por tempo padrão (${fmtPct(i.eficienciaPadrao)}) supera a aplicada em ${fmtDec(Math.abs(gapPadrao))} p.p., indicando folga no tempo padrão cadastrado.`
    )
  }

  // 3. Cobertura de tempo de referência
  if (i.coberturaReferencia < 50) {
    push(
      'critico',
      'Cobertura de tempo de referência insuficiente',
      `Apenas ${fmtPct(i.coberturaReferencia)} das peças apontadas possuem tempo de referência válido. A eficiência por referência fica fragilizada e o tempo aplicado recai sobre o tempo padrão.`
    )
  } else if (i.coberturaReferencia < 80) {
    push(
      'atencao',
      'Cobertura parcial de tempo de referência',
      `${fmtPct(i.coberturaReferencia)} das peças apontadas têm tempo de referência válido. Vale ampliar a cronoanálise nas etapas com maior volume.`
    )
  } else if (i.producaoRegistrada > 0) {
    push(
      'positivo',
      'Base de tempo de referência consistente',
      `${fmtPct(i.coberturaReferencia)} das peças apontadas possuem tempo de referência válido, o que sustenta a comparação entre os três critérios de eficiência.`
    )
  }

  // 4. Metas
  if (i.percentualMeta !== null) {
    if (i.percentualMeta >= 100) {
      push(
        'positivo',
        'Meta do período atingida',
        `A produção concluída alcançou ${fmtPct(i.percentualMeta)} da meta (${fmtQtd(i.producaoConcluida)} de ${fmtQtd(i.metaTotal)} peças).`
      )
    } else if (i.percentualMeta >= 80) {
      push(
        'atencao',
        'Meta do período quase atingida',
        `A produção concluída alcançou ${fmtPct(i.percentualMeta)} da meta, faltando ${fmtQtd(Math.max(0, i.metaTotal - i.producaoConcluida))} peças para o previsto.`
      )
    } else {
      push(
        'critico',
        'Meta do período não atingida',
        `A produção concluída alcançou ${fmtPct(i.percentualMeta)} da meta. A diferença é de ${fmtQtd(Math.max(0, i.metaTotal - i.producaoConcluida))} peças.`
      )
    }
  } else {
    push(
      'atencao',
      'Sem meta cadastrada no período',
      'Nenhuma meta diária foi encontrada para as OPs movimentadas. O acompanhamento de produtividade fica sem parâmetro de comparação.'
    )
  }

  // 5. Concentração de produção
  const totalProducao = ctx.funcionarios.reduce((s, f) => s + f.producaoConcluida, 0)
  const top = ctx.funcionarios[0]
  if (top && totalProducao > 0) {
    const participacao = round2((top.producaoConcluida / totalProducao) * 100)
    if (participacao >= 40 && ctx.funcionarios.length > 1) {
      push(
        'atencao',
        'Concentração de produção em um profissional',
        `${top.nome} responde por ${fmtPct(participacao)} da produção concluída do período. A dependência de um único profissional é um risco operacional.`
      )
    }
  }

  // 6. Etapa gargalo
  if (ctx.etapaGargalo && ctx.etapaGargalo.eficienciaTempoAplicado < LIMIAR_EFICIENCIA_ATENCAO) {
    push(
      'atencao',
      'Etapa com eficiência crítica',
      `A etapa "${ctx.etapaGargalo.descricao}" apresentou a menor eficiência do período (${fmtPct(ctx.etapaGargalo.eficienciaTempoAplicado)}) em ${fmtQtd(ctx.etapaGargalo.producaoRegistrada)} peças apontadas.`
    )
  }

  // 7. Profissionais ativos sem apontamento
  if (i.profissionaisSemApontamento > 0) {
    push(
      'atencao',
      'Profissionais ativos sem apontamento',
      `${i.profissionaisSemApontamento} profissional(is) ativo(s) não registraram produção no período. Verifique afastamentos, férias ou falha de apontamento.`
    )
  }

  // 8. Cobertura de dias
  if (i.diasCorridos > 0 && i.diasTrabalhados / i.diasCorridos < 0.6) {
    push(
      'atencao',
      'Baixa cobertura de dias no período',
      `Houve apontamento em ${i.diasTrabalhados} de ${i.diasCorridos} dias corridos do período. Isso reduz a base de comparação diária.`
    )
  }

  // 9. Ordens atrasadas
  const hoje = new Date()
  const opsAtrasadas = ctx.ops.filter(o => {
    if (!o.dataEntrega) return false
    const entrega = new Date(o.dataEntrega)
    if (Number.isNaN(entrega.getTime())) return false
    return entrega < hoje && (o.percentualConclusao === null || o.percentualConclusao < 100)
  })

  if (opsAtrasadas.length) {
    push(
      'critico',
      'Ordens de produção com entrega vencida',
      `${opsAtrasadas.length} OP(s) movimentada(s) no período têm data de entrega anterior a hoje sem conclusão registrada: ${opsAtrasadas
        .slice(0, 6)
        .map(o => `OP ${o.idOp}`)
        .join(', ')}${opsAtrasadas.length > 6 ? '…' : ''}.`
    )
  }

  // 10. Qualidade de dados
  if (i.registrosIgnorados > 0 || i.duplicadosRemovidos > 0) {
    push(
      'atencao',
      'Lançamentos descartados na consolidação',
      `${i.registrosIgnorados} lançamento(s) sem quantidade válida e ${i.duplicadosRemovidos} duplicidade(s) foram desconsiderados. Auditoria recomendada na origem dos apontamentos.`
    )
  }

  return achados
}

// ══════════════════════════════════════════════════════════════════════════════
// HELPERS DE CONTEÚDO
// ══════════════════════════════════════════════════════════════════════════════

function cabecalhoParte(r, ctx, parte, { destaques = null, descricao = null } = {}) {
  r.cabecalhoDocumento({
    // Título da própria parte: no PDF individual coincide com o título do
    // documento; no PDF consolidado identifica cada bloco na faixa verde.
    titulo: `${parte.numero}. ${parte.tituloCurto}`,
    descricao: descricao || parte.descricao,
    linhas: [
      { label: 'Estabelecimento', valor: ctx.estabelecimento.nome || 'Não informado' },
      { label: 'CNPJ', valor: ctx.estabelecimento.cnpj || '—' },
      { label: 'Período analisado', valor: `${ctx.periodo.periodoLabel} (${ctx.periodo.tipoLabel})` },
      { label: 'Emissão', valor: ctx.emissao },
      ...(ctx.responsavel ? [{ label: 'Responsável', valor: ctx.responsavel }] : []),
    ],
    destaques: destaques || [],
  })
}

function diasParaGrafico(porDia, limite = 31) {
  return porDia.slice(-limite)
}

function linhaEficiencia(valor) {
  return { texto: fmtPct(valor), cor: corEficiencia(valor) }
}

function tituloDia(d) {
  return `${fmtDataCurta(d.data)} ${rotuloDiaSemana(d.data)}`
}

function blocoIA(r, ctx, { compacto = false } = {}) {
  if (ctx.ia.resumoExecutivo) {
    r.caixa({
      titulo: 'Análise assistida por IA',
      texto: ctx.ia.resumoExecutivo,
      fundo: CORES.acentoAzulClaro,
      borda: '#BFD3F5',
      cor: CORES.acentoAzul,
    })
    return
  }

  const texto = compacto
    ? 'Esta seção já entrega ao modelo o período, os indicadores, as séries diárias, as etapas, as OPs e os profissionais consolidados. O texto analítico será preenchido quando a integração de IA for habilitada — nenhum número muda, apenas a leitura qualitativa.'
    : 'A estrutura de dados para análise assistida por IA já está pronta: período, identificação do estabelecimento, indicadores gerais, comparação das três eficiências, série diária, desempenho por profissional, por etapa e por OP, qualidade dos dados e diagnósticos automáticos. Quando a integração for habilitada, o modelo receberá exatamente este payload e devolverá o resumo executivo, os achados e as recomendações — os números continuam vindo da mesma fonte de cálculo.'

  r.caixa({
    titulo: `Análise assistida por IA — ${ctx.ia.habilitada ? 'habilitada' : 'estrutura pronta'}`,
    texto,
    fundo: CORES.acentoAzulClaro,
    borda: '#BFD3F5',
    cor: CORES.acentoAzul,
  })
}

function tabelaQualidade(qualidade) {
  return qualidade.map(q => [
    q.indicador,
    { texto: q.valor, negrito: true },
    q.referencia,
    {
      texto: q.situacao,
      cor: q.situacao === 'Bom' ? CORES.alto : q.situacao === 'Atenção' ? CORES.medio : CORES.baixo,
    },
  ])
}

function montarQualidade(ctx) {
  const i = ctx.ind
  const itens = []

  const push = (indicador, valor, referencia, situacao) =>
    itens.push({ indicador, valor, referencia, situacao })

  const pctIgnorados =
    i.registros + i.registrosIgnorados > 0
      ? round2((i.registrosIgnorados / (i.registros + i.registrosIgnorados)) * 100)
      : 0

  push(
    'Lançamentos válidos',
    fmtQtd(i.registros),
    'Base da consolidação',
    i.registros > 0 ? 'Bom' : 'Crítico'
  )
  push(
    'Lançamentos ignorados (quantidade inválida)',
    `${fmtQtd(i.registrosIgnorados)} (${fmtPct(pctIgnorados)})`,
    'Até 5% do total',
    pctIgnorados <= 5 ? 'Bom' : pctIgnorados <= 15 ? 'Atenção' : 'Crítico'
  )
  push(
    'Duplicidades removidas',
    fmtQtd(i.duplicadosRemovidos),
    'Zero',
    i.duplicadosRemovidos === 0 ? 'Bom' : 'Atenção'
  )
  push(
    'Cobertura de tempo de referência',
    fmtPct(i.coberturaReferencia),
    'A partir de 80%',
    i.coberturaReferencia >= 80 ? 'Bom' : i.coberturaReferencia >= 50 ? 'Atenção' : 'Crítico'
  )
  push(
    'Dias com meta cadastrada',
    `${i.diasComMeta} de ${ctx.porDia.length} dia(s) com apontamento`,
    'Todos os dias',
    ctx.porDia.length === 0
      ? 'Atenção'
      : i.diasComMeta === ctx.porDia.length
        ? 'Bom'
        : 'Atenção'
  )
  push(
    'Cobertura de dias do período',
    `${i.diasTrabalhados} de ${i.diasCorridos} dia(s) corridos`,
    'A partir de 60%',
    i.diasCorridos > 0 && i.diasTrabalhados / i.diasCorridos >= 0.6 ? 'Bom' : 'Atenção'
  )
  push(
    'Profissionais ativos com apontamento',
    `${i.profissionaisComProducao} de ${i.profissionaisAtivos}`,
    'Todos os ativos',
    i.profissionaisSemApontamento === 0 ? 'Bom' : 'Atenção'
  )
  push(
    'Etapas sem tempo padrão cadastrado',
    fmtQtd(i.etapasSemTempoPadrao),
    'Zero',
    i.etapasSemTempoPadrao === 0 ? 'Bom' : 'Crítico'
  )
  push(
    'Média de lançamentos por dia ativo',
    fmtDec(i.registrosMediosPorDia, 1),
    'Informativo',
    'Bom'
  )

  return itens
}

// ══════════════════════════════════════════════════════════════════════════════
// PARTE 01 — IDENTIFICAÇÃO DO PERÍODO E RESUMO EXECUTIVO
// ══════════════════════════════════════════════════════════════════════════════

function parte01(r, ctx) {
  const i = ctx.ind

  cabecalhoParte(r, ctx, PARTES[0], {
    destaques: [
      {
        label: 'PRODUÇÃO CONCLUÍDA',
        valor: `${fmtQtd(i.producaoConcluida)} pçs`,
        detalhe: i.metaTotal > 0 ? `${fmtPct(i.percentualMeta)} da meta de ${fmtQtd(i.metaTotal)}` : 'Sem meta no período',
        cor: CORES.primaria,
      },
      {
        label: 'EFICIÊNCIA GERAL (APLICADA)',
        valor: fmtPct(i.eficienciaAplicada),
        detalhe: `Padrão ${fmtPct(i.eficienciaPadrao)} · Ref. ${fmtPct(i.eficienciaReferencia)}`,
        cor: corEficiencia(i.eficienciaAplicada),
      },
      {
        label: 'PROFISSIONAIS',
        valor: `${i.profissionaisComProducao} / ${i.profissionaisAtivos}`,
        detalhe: 'Com apontamento / ativos',
        cor: CORES.texto,
      },
      {
        label: 'ABRANGÊNCIA',
        valor: `${i.opsCount} OPs`,
        detalhe: `${i.etapasCount} etapas · ${i.diasTrabalhados} dia(s)`,
        cor: CORES.texto,
      },
    ],
  })

  r.secao(1, 'Resumo executivo', 'Indicadores-síntese do período, sem detalhamento analítico.')

  r.cards(
    [
      {
        label: 'PRODUÇÃO REGISTRADA NAS ETAPAS',
        valor: `${fmtQtd(i.producaoRegistrada)} pçs`,
        detalhe: 'Soma de todos os apontamentos válidos',
        cor: CORES.texto,
      },
      {
        label: 'META PREVISTA',
        valor: i.metaTotal > 0 ? `${fmtQtd(i.metaTotal)} pçs` : 'Sem meta',
        detalhe: i.percentualMeta !== null ? `${fmtPct(i.percentualMeta)} atingido` : 'Nenhuma meta vinculada',
        cor: i.percentualMeta !== null ? corEficiencia(i.percentualMeta) : CORES.textoSuave,
      },
      {
        label: 'TEMPO TRABALHADO',
        valor: fmtHoras(i.tempoTrabalhado),
        detalhe: `${fmtMinutos(i.tempoTrabalhado)} em ${i.diasTrabalhados} dia(s)`,
        cor: CORES.texto,
      },
      {
        label: 'TEMPO APLICADO (PRODUTIVO)',
        valor: fmtHoras(i.tempoAplicado),
        detalhe: 'Tempo aplicado convertido em produção',
        cor: CORES.primariaEscura,
      },
      {
        label: 'TEMPO PADRÃO GERADO',
        valor: fmtHoras(i.tempoPadrao),
        detalhe: 'Quantidade × tempo padrão da etapa',
        cor: CORES.textoSecundario,
      },
      {
        label: 'TEMPO DE REFERÊNCIA VÁLIDO',
        valor: fmtHoras(i.tempoReferenciaPuro),
        detalhe: `Cobertura de ${fmtPct(i.coberturaReferencia)} das peças`,
        cor: CORES.textoSecundario,
      },
      {
        label: 'MÉDIA DIÁRIA CONCLUÍDA',
        valor: `${fmtDec(i.mediaDiariaConcluida)} pçs`,
        detalhe: `Registradas: ${fmtDec(i.mediaDiariaRegistrada)} pçs/dia`,
        cor: CORES.primaria,
      },
      {
        label: 'EFICIÊNCIA MÉDIA DIÁRIA',
        valor: fmtPct(i.mediaEficiencia),
        detalhe: 'Média simples dos dias com produção',
        cor: corEficiencia(i.mediaEficiencia),
      },
      {
        label: 'ACOMPANHAMENTO DE METAS',
        valor: `${i.diasMetaAtingida} / ${i.diasComMeta}`,
        detalhe: 'Dias com meta atingida',
        cor: i.diasMetaAtingida >= i.diasComMeta && i.diasComMeta > 0 ? CORES.alto : CORES.medio,
      },
    ],
    { colunas: 3, altura: 44 }
  )

  r.espaco(2)

  r.tabela({
    titulo: 'Leitura rápida do período',
    colunas: [
      { header: 'Bloco', width: 120 },
      { header: 'Resultado', width: 150 },
      { header: 'Leitura', width: 380 },
    ],
    linhas: [
      [
        { texto: 'Volume', negrito: true },
        `${fmtQtd(i.producaoConcluida)} peças concluídas`,
        `de ${fmtQtd(i.producaoRegistrada)} peças apontadas em ${i.etapasCount} etapas e ${i.opsCount} OPs.`,
      ],
      [
        { texto: 'Eficiência', negrito: true },
        fmtPct(i.eficienciaAplicada),
        `critério aplicado (menor tempo válido entre padrão e referência), contra ${fmtPct(i.eficienciaPadrao)} no padrão e ${fmtPct(i.eficienciaReferencia)} na referência.`,
      ],
      [
        { texto: 'Meta', negrito: true },
        i.percentualMeta !== null ? fmtPct(i.percentualMeta) : 'Sem meta',
        i.percentualMeta !== null
          ? `${fmtQtd(i.diasMetaAtingida)} de ${fmtQtd(i.diasComMeta)} dias com meta cadastrada bateram o previsto.`
          : 'Nenhuma meta diária vinculada às OPs do período.',
      ],
      [
        { texto: 'Equipe', negrito: true },
        `${i.profissionaisComProducao} profissionais`,
        `${i.profissionaisSemApontamento} ativo(s) sem apontamento no período.`,
      ],
    ],
    alturaLinha: 16,
  })

  r.secao(2, 'Análise assistida por IA', 'Campo preparado para o resumo gerado por modelo de linguagem.')
  blocoIA(r, ctx)

  if (!ctx.ia.habilitada) {
    r.caixa({
      titulo: 'Contrato de dados para a IA',
      texto:
        'payloadIA = { periodo, estabelecimento, indicadores, diagnosticos, destaques }. ' +
        'O objeto é montado junto com o relatório e entregue ao modelo; o retorno esperado é ' +
        '{ resumoExecutivo, achados[], recomendacoes[] }. Nenhum indicador é recalculado pela IA.',
      fundo: CORES.fundoCard,
    })
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// PARTE 02 — INDICADORES GERAIS E QUALIDADE DOS DADOS
// ══════════════════════════════════════════════════════════════════════════════

function parte02(r, ctx) {
  const i = ctx.ind
  const qualidade = montarQualidade(ctx)
  const bons = qualidade.filter(q => q.situacao === 'Bom').length
  const atencao = qualidade.filter(q => q.situacao === 'Atenção').length
  const criticos = qualidade.filter(q => q.situacao === 'Crítico').length

  cabecalhoParte(r, ctx, PARTES[1])

  r.secao(1, 'Indicadores gerais', 'Volume, tempo, equipe e abrangência do período.')

  r.cards(
    [
      { label: 'PRODUÇÃO CONCLUÍDA', valor: `${fmtQtd(i.producaoConcluida)} pçs`, detalhe: 'Etapa final das OPs', cor: CORES.primaria },
      { label: 'PRODUÇÃO REGISTRADA', valor: `${fmtQtd(i.producaoRegistrada)} pçs`, detalhe: 'Todas as etapas', cor: CORES.texto },
      { label: 'META DO PERÍODO', valor: i.metaTotal > 0 ? `${fmtQtd(i.metaTotal)} pçs` : 'Sem meta', detalhe: i.percentualMeta !== null ? `${fmtPct(i.percentualMeta)} atingido` : '—', cor: CORES.texto },
      { label: 'TEMPO TRABALHADO', valor: fmtHoras(i.tempoTrabalhado), detalhe: fmtMinutos(i.tempoTrabalhado), cor: CORES.texto },
      { label: 'TEMPO APLICADO', valor: fmtHoras(i.tempoAplicado), detalhe: 'Base da eficiência geral', cor: CORES.primariaEscura },
      { label: 'EFICIÊNCIA APLICADA', valor: fmtPct(i.eficienciaAplicada), detalhe: 'Menor tempo válido', cor: corEficiencia(i.eficienciaAplicada) },
      { label: 'TEMPO MÉDIO POR PEÇA', valor: `${fmtDec(i.tempoMedioPorPeca, 1)} min`, detalhe: 'Tempo trabalhado ÷ peças', cor: CORES.textoSecundario },
      { label: 'TEMPO DE REFERÊNCIA MÉDIO', valor: `${fmtDec(i.tempoReferenciaMedio, 1)} min`, detalhe: 'Tempo aplicado ÷ peças', cor: CORES.textoSecundario },
      { label: 'DIAS COM APONTAMENTO', valor: `${i.diasTrabalhados} / ${i.diasCorridos}`, detalhe: 'Dias ativos / dias corridos', cor: CORES.texto },
    ],
    { colunas: 3, altura: 44 }
  )

  r.espaco(2)

  r.secao(2, 'Qualidade dos dados', 'Cobertura, consistência e descartes da consolidação.')

  r.cards(
    [
      { label: 'CHECAGENS OK', valor: String(bons), detalhe: 'Indicadores dentro do esperado', cor: CORES.alto, fundo: CORES.altoFundo },
      { label: 'EM ATENÇÃO', valor: String(atencao), detalhe: 'Requer acompanhamento', cor: CORES.medio, fundo: CORES.medioFundo },
      { label: 'CRÍTICOS', valor: String(criticos), detalhe: 'Correção necessária', cor: CORES.baixo, fundo: CORES.baixoFundo },
    ],
    { colunas: 3, altura: 42 }
  )

  r.tabela({
    titulo: 'Checklist de qualidade',
    colunas: [
      { header: 'Indicador', width: 200 },
      { header: 'Valor', width: 150, align: 'right' },
      { header: 'Referência', width: 150 },
      { header: 'Situação', width: 90, align: 'center' },
    ],
    linhas: tabelaQualidade(qualidade),
    alturaLinha: 15,
  })

  r.secao(3, 'Origem do tempo utilizado', 'Distribuição dos lançamentos segundo o critério de tempo aplicado.')

  const origens = i.origensTempoUtilizado || {}
  const rotulosOrigem = {
    referencia_menor: 'Referência menor que o padrão',
    padrao_menor: 'Padrão menor que a referência',
    iguais: 'Padrão e referência iguais',
    somente_referencia: 'Somente referência disponível',
    somente_padrao: 'Somente padrão disponível',
    indisponivel: 'Sem tempo disponível',
  }

  r.tabela({
    colunas: [
      { header: 'Origem do tempo aplicado', width: 260 },
      { header: 'Lançamentos', width: 110, align: 'right' },
      { header: 'Participação', width: 110, align: 'right' },
      { header: 'Leitura', width: 220 },
    ],
    linhas: Object.entries(rotulosOrigem).map(([chave, rotulo]) => {
      const qtd = Number(origens[chave] || 0)
      const perc = i.registros > 0 ? round2((qtd / i.registros) * 100) : 0
      return [
        rotulo,
        { texto: fmtQtd(qtd), align: 'right' },
        { texto: fmtPct(perc), align: 'right', negrito: true },
        chave === 'indisponivel' && qtd > 0 ? 'Etapas sem tempo cadastrado' : '—',
      ]
    }),
    alturaLinha: 15,
    nota: `Regra aplicada no período: ${i.regraTempoUtilizado}. ${fmtQtd(i.registros)} lançamentos considerados, ${fmtQtd(i.registrosIgnorados)} ignorados e ${fmtQtd(i.duplicadosRemovidos)} duplicidade(s) removida(s).`,
  })
}

// ══════════════════════════════════════════════════════════════════════════════
// PARTE 03 — COMPARAÇÃO DAS 3 EFICIÊNCIAS
// ══════════════════════════════════════════════════════════════════════════════

function parte03(r, ctx) {
  const i = ctx.ind
  const gapRef = round2(i.eficienciaAplicada - i.eficienciaReferencia)
  const gapPadrao = round2(i.eficienciaAplicada - i.eficienciaPadrao)

  cabecalhoParte(r, ctx, PARTES[2])

  r.secao(1, 'Os três critérios de eficiência', 'Mesmo volume produzido, bases de tempo diferentes.')

  r.cards(
    [
      {
        label: 'EFICIÊNCIA — TEMPO PADRÃO',
        valor: fmtPct(i.eficienciaPadrao),
        detalhe: `Tempo gerado: ${fmtHoras(i.tempoPadrao)}`,
        cor: corEficiencia(i.eficienciaPadrao),
      },
      {
        label: 'EFICIÊNCIA — TEMPO REFERÊNCIA',
        valor: fmtPct(i.eficienciaReferencia),
        detalhe: `Tempo de referência: ${fmtHoras(i.tempoReferenciaPuro)}`,
        cor: corEficiencia(i.eficienciaReferencia),
      },
      {
        label: 'EFICIÊNCIA GERAL — TEMPO APLICADO',
        valor: fmtPct(i.eficienciaAplicada),
        detalhe: `Tempo aplicado: ${fmtHoras(i.tempoAplicado)}`,
        cor: corEficiencia(i.eficienciaAplicada),
      },
    ],
    { colunas: 3, altura: 50, destaque: true }
  )

  r.espaco(2)

  r.graficoBarras({
    titulo: 'Comparativo das três eficiências (%) no período',
    categorias: [
      { label: 'Tempo padrão', valores: [i.eficienciaPadrao] },
      { label: 'Tempo referência', valores: [i.eficienciaReferencia] },
      { label: 'Tempo aplicado', valores: [i.eficienciaAplicada] },
    ],
    series: [{ label: 'Eficiência', cor: CORES.primaria }],
    altura: 150,
    sufixo: '%',
    casasDecimais: 0,
    mostrarValores: true,
  })

  r.tabela({
    titulo: 'Decomposição do cálculo',
    colunas: [
      { header: 'Critério', width: 150 },
      { header: 'Tempo gerado', width: 110, align: 'right' },
      { header: 'Tempo trabalhado', width: 120, align: 'right' },
      { header: 'Eficiência', width: 90, align: 'right' },
      { header: 'Gap vs. aplicado', width: 110, align: 'right' },
      { header: 'Base do tempo', width: 210 },
    ],
    linhas: [
      [
        { texto: 'Tempo padrão', negrito: true },
        { texto: fmtMinutos(i.tempoPadrao), align: 'right' },
        { texto: fmtMinutos(i.tempoTrabalhado), align: 'right' },
        linhaEficiencia(i.eficienciaPadrao),
        { texto: `${gapPadrao > 0 ? '+' : ''}${fmtDec(gapPadrao)} p.p.`, align: 'right' },
        'Σ quantidade × tempo padrão da etapa',
      ],
      [
        { texto: 'Tempo referência', negrito: true },
        { texto: fmtMinutos(i.tempoReferenciaPuro), align: 'right' },
        { texto: fmtMinutos(i.tempoTrabalhado), align: 'right' },
        linhaEficiencia(i.eficienciaReferencia),
        { texto: `${gapRef > 0 ? '+' : ''}${fmtDec(gapRef)} p.p.`, align: 'right' },
        'Σ quantidade × referência válida (sem fallback)',
      ],
      [
        { texto: 'Tempo aplicado (geral)', negrito: true },
        { texto: fmtMinutos(i.tempoAplicado), align: 'right' },
        { texto: fmtMinutos(i.tempoTrabalhado), align: 'right' },
        linhaEficiencia(i.eficienciaAplicada),
        { texto: 'referência', align: 'right' },
        'Menor tempo válido entre padrão e referência',
      ],
    ],
    totais: [
      { texto: 'Consolidado' },
      { texto: fmtMinutos(i.tempoTrabalhado), align: 'right' },
      { texto: fmtMinutos(i.tempoTrabalhado), align: 'right' },
      linhaEficiencia(i.eficienciaAplicada),
      { texto: fmtPct(i.eficienciaAplicada), align: 'right' },
      'Calculado por totais, nunca pela média de percentuais',
    ],
    alturaLinha: 17,
  })

  r.secao(2, 'Leitura comparativa', 'O que a diferença entre os critérios revela sobre o cadastro de tempos.')

  const leituras = []

  if (gapPadrao >= 10) {
    leituras.push(
      `O tempo padrão está subestimado: a eficiência pelo padrão (${fmtPct(i.eficienciaPadrao)}) é ${fmtDec(gapPadrao)} p.p. menor que a aplicada. Revisar o cadastro das etapas reduz o erro de planejamento.`
    )
  } else if (gapPadrao <= -10) {
    leituras.push(
      `O tempo padrão está folgado: a eficiência pelo padrão (${fmtPct(i.eficienciaPadrao)}) é ${fmtDec(Math.abs(gapPadrao))} p.p. maior que a aplicada, o que infla a capacidade teórica.`
    )
  } else {
    leituras.push(
      `Tempo padrão e tempo aplicado estão próximos (diferença de ${fmtDec(Math.abs(gapPadrao))} p.p.), indicando cadastro coerente com a prática.`
    )
  }

  if (i.coberturaReferencia < 80) {
    leituras.push(
      `A eficiência por referência usa apenas ${fmtPct(i.coberturaReferencia)} das peças com tempo cronometrado válido; nas demais, o tempo aplicado recai sobre o padrão.`
    )
  } else {
    leituras.push(
      `A referência cobre ${fmtPct(i.coberturaReferencia)} das peças apontadas, base sólida para comparação.`
    )
  }

  if (Math.abs(gapRef) >= 5) {
    leituras.push(
      `A diferença entre referência e aplicado é de ${fmtDec(gapRef)} p.p., explicada pelos lançamentos em que o tempo padrão é menor que o cronometrado.`
    )
  }

  r.bullets(leituras)

  r.caixa({
    titulo: 'Fórmula oficial',
    texto:
      'Eficiência (%) = (Σ Peças × Tempo × 100) ÷ (Funcionários × Tempo Trabalhado) — aplicada a cada critério. ' +
      'No critério aplicado, Tempo = MENOR valor válido entre o tempo de referência do profissional (OP/etapa, depois etapa) e o tempo padrão da etapa. ' +
      'A eficiência geral é sempre calculada pelos totais do agrupamento, nunca pela média das percentagens.',
  })
}

// ══════════════════════════════════════════════════════════════════════════════
// PARTE 04 — EVOLUÇÃO DIÁRIA
// ══════════════════════════════════════════════════════════════════════════════

function parte04(r, ctx) {
  const i = ctx.ind
  const dias = diasParaGrafico(ctx.porDia)

  cabecalhoParte(r, ctx, PARTES[3])

  r.secao(1, 'Destaques do período', 'Extremos e médias diárias.')

  r.cards(
    [
      {
        label: 'MELHOR DIA',
        valor: i.melhorDia ? `${fmtDataCurta(i.melhorDia.data)} (${rotuloDiaSemana(i.melhorDia.data)})` : 'Sem dados',
        detalhe: i.melhorDia ? `${fmtQtd(i.melhorDia.producaoConcluida)} pçs · ${fmtPct(i.melhorDia.eficienciaTempoAplicado)}` : '—',
        cor: CORES.alto,
        fundo: CORES.altoFundo,
      },
      {
        label: 'PIOR DIA',
        valor: i.piorDia ? `${fmtDataCurta(i.piorDia.data)} (${rotuloDiaSemana(i.piorDia.data)})` : 'Sem dados',
        detalhe: i.piorDia ? `${fmtQtd(i.piorDia.producaoConcluida)} pçs · ${fmtPct(i.piorDia.eficienciaTempoAplicado)}` : '—',
        cor: CORES.baixo,
        fundo: CORES.baixoFundo,
      },
      {
        label: 'MÉDIAS DIÁRIAS',
        valor: `${fmtDec(i.mediaDiariaConcluida)} pçs/dia`,
        detalhe: `Apontadas ${fmtDec(i.mediaDiariaRegistrada)} · Efic. ${fmtPct(i.mediaEficiencia)}`,
        cor: CORES.primaria,
        fundo: CORES.fundoVerdeCard,
      },
    ],
    { colunas: 3, altura: 46 }
  )

  r.espaco(2)

  r.secao(2, 'Produção diária', 'Peças concluídas na etapa final contra a meta prevista.')

  r.graficoBarras({
    titulo: 'Produção diária — concluídas vs. meta (peças)',
    categorias: dias.map(d => ({ label: fmtDataCurta(d.data), valores: [d.producaoConcluida, d.meta] })),
    series: [
      { label: 'Concluídas', cor: CORES.primaria },
      { label: 'Meta', cor: '#94A3B8' },
    ],
    altura: 160,
    sufixo: '',
    casasDecimais: 0,
  })

  r.secao(3, 'Eficiências na série diária', 'Os três critérios acompanhados dia a dia.')

  r.graficoLinhas({
    titulo: 'Evolução das eficiências (%) por dia',
    categorias: dias.map(d => fmtDataCurta(d.data)),
    series: [
      { label: 'Tempo padrão', cor: CORES.serie[1], valores: dias.map(d => d.eficienciaTempoPadrao) },
      { label: 'Tempo referência', cor: CORES.serie[2], valores: dias.map(d => d.eficienciaTempoReferencia) },
      { label: 'Tempo aplicado', cor: CORES.serie[0], valores: dias.map(d => d.eficienciaTempoAplicado) },
    ],
    altura: 160,
    sufixo: '%',
  })

  r.secao(4, 'Tabela diária', 'Detalhamento numérico da série do período.')

  r.tabela({
    colunas: [
      { header: 'Data', width: 62 },
      { header: 'Dia', width: 34 },
      { header: 'Concluídas', width: 62, align: 'right' },
      { header: 'Meta', width: 52, align: 'right' },
      { header: 'Ating.', width: 48, align: 'right' },
      { header: 'Registradas', width: 64, align: 'right' },
      { header: 'Efic. padrão', width: 62, align: 'right' },
      { header: 'Efic. ref.', width: 58, align: 'right' },
      { header: 'Efic. aplic.', width: 62, align: 'right' },
      { header: 'Trabalhado', width: 64, align: 'right' },
    ],
    linhas: ctx.porDia.map(d => {
      const atingimento = d.meta > 0 ? round2((d.producaoConcluida / d.meta) * 100) : null
      return [
        fmtData(d.data),
        rotuloDiaSemana(d.data),
        { texto: fmtQtd(d.producaoConcluida), align: 'right', negrito: true },
        { texto: d.meta > 0 ? fmtQtd(d.meta) : '—', align: 'right' },
        atingimento !== null
          ? { texto: fmtPct(atingimento), align: 'right', cor: corEficiencia(atingimento) }
          : { texto: '—', align: 'right' },
        { texto: fmtQtd(d.producao), align: 'right' },
        { ...linhaEficiencia(d.eficienciaTempoPadrao), align: 'right' },
        { ...linhaEficiencia(d.eficienciaTempoReferencia), align: 'right' },
        { ...linhaEficiencia(d.eficienciaTempoAplicado), align: 'right' },
        { texto: fmtHoras(d.tempoTrabalhado), align: 'right' },
      ]
    }),
    totais: [
      { texto: 'Total' },
      '',
      { texto: fmtQtd(i.producaoConcluida), align: 'right' },
      { texto: i.metaTotal > 0 ? fmtQtd(i.metaTotal) : '—', align: 'right' },
      { texto: i.percentualMeta !== null ? fmtPct(i.percentualMeta) : '—', align: 'right' },
      { texto: fmtQtd(i.producaoRegistrada), align: 'right' },
      { texto: fmtPct(i.eficienciaPadrao), align: 'right' },
      { texto: fmtPct(i.eficienciaReferencia), align: 'right' },
      { texto: fmtPct(i.eficienciaAplicada), align: 'right' },
      { texto: fmtHoras(i.tempoTrabalhado), align: 'right' },
    ],
    alturaLinha: 13,
    nota: 'Os totais da tabela são calculados pelos valores consolidados do período (eficiência por totais), podendo diferir da média simples das linhas.',
  })
}

// ══════════════════════════════════════════════════════════════════════════════
// PARTE 05 — DESEMPENHO INDIVIDUAL
// ══════════════════════════════════════════════════════════════════════════════

function parte05(r, ctx) {
  const i = ctx.ind
  const funcionarios = ctx.funcionarios
  const top = funcionarios.slice(0, 10)
  const abaixo = funcionarios.filter(f => f.eficienciaTempoAplicado < LIMIAR_EFICIENCIA_ATENCAO)

  cabecalhoParte(r, ctx, PARTES[4])

  r.secao(1, 'Panorama da equipe', 'Cobertura e distribuição da produção entre os profissionais.')

  r.cards(
    [
      { label: 'COM APONTAMENTO', valor: `${i.profissionaisComProducao} / ${i.profissionaisAtivos}`, detalhe: 'Profissionais ativos', cor: CORES.primaria },
      { label: 'SEM APONTAMENTO', valor: fmtQtd(i.profissionaisSemApontamento), detalhe: 'Ativos sem produção no período', cor: i.profissionaisSemApontamento ? CORES.medio : CORES.alto },
      { label: 'ABAIXO DE 75%', valor: fmtQtd(abaixo.length), detalhe: 'Profissionais em faixa crítica', cor: abaixo.length ? CORES.baixo : CORES.alto },
    ],
    { colunas: 3, altura: 42 }
  )

  r.espaco(2)

  r.secao(2, 'Produção por profissional', 'Dez maiores volumes concluídos no período.')

  r.graficoBarras({
    titulo: 'Produção concluída por profissional (peças)',
    categorias: top.map(f => ({
      label: String(f.nome || f.email).split(' ')[0],
      valores: [f.producaoConcluida, f.producaoRegistrada],
    })),
    series: [
      { label: 'Concluídas', cor: CORES.primaria },
      { label: 'Registradas', cor: '#94A3B8' },
    ],
    altura: 160,
    sufixo: '',
    casasDecimais: 0,
  })

  r.secao(3, 'Ranking detalhado', 'Ordenado pela eficiência geral (tempo aplicado).')

  r.tabela({
    colunas: [
      { header: '#', width: 20, align: 'center' },
      { header: 'Profissional', width: 150 },
      { header: 'Dias', width: 34, align: 'right' },
      { header: 'OPs', width: 34, align: 'right' },
      { header: 'Concluídas', width: 62, align: 'right' },
      { header: 'Registradas', width: 62, align: 'right' },
      { header: 'Trabalhado', width: 60, align: 'right' },
      { header: 'Padrão', width: 52, align: 'right' },
      { header: 'Ref.', width: 52, align: 'right' },
      { header: 'Aplicada', width: 54, align: 'right' },
      { header: 'Situação', width: 76 },
    ],
    linhas: funcionarios
      .slice()
      .sort((a, b) => b.eficienciaTempoAplicado - a.eficienciaTempoAplicado || b.producaoConcluida - a.producaoConcluida)
      .map((f, idx) => [
        String(idx + 1),
        String(f.nome || f.email),
        String(f.diasTrabalhados),
        String(f.opsTrabalhadas),
        { texto: fmtQtd(f.producaoConcluida), align: 'right', negrito: true },
        { texto: fmtQtd(f.producaoRegistrada), align: 'right' },
        { texto: fmtHoras(f.tempoTrabalhado), align: 'right' },
        { ...linhaEficiencia(f.eficienciaTempoPadrao), align: 'right' },
        { ...linhaEficiencia(f.eficienciaTempoReferencia), align: 'right' },
        { ...linhaEficiencia(f.eficienciaTempoAplicado), align: 'right' },
        {
          texto:
            f.eficienciaTempoAplicado >= LIMIAR_EFICIENCIA_ALTA
              ? 'Destaque'
              : f.eficienciaTempoAplicado >= LIMIAR_EFICIENCIA_ATENCAO
                ? 'Regular'
                : 'Atenção',
          cor: corEficiencia(f.eficienciaTempoAplicado),
        },
      ]),
    alturaLinha: 14,
  })

  if (funcionarios.length) {
    const media = round2(
      funcionarios.reduce((s, f) => s + f.producaoConcluida, 0) / funcionarios.length
    )
    const acimaMedia = funcionarios.filter(f => f.producaoConcluida > media)

    r.secao(4, 'Leitura da equipe', 'Concentração, destaques e pontos de atenção.')

    r.bullets([
      `Produção média por profissional com apontamento: ${fmtDec(media)} peças concluídas.`,
      `${acimaMedia.length} profissional(is) acima da média do grupo.`,
      top[0]
        ? `Maior volume: ${top[0].nome} com ${fmtQtd(top[0].producaoConcluida)} peças concluídas e eficiência de ${fmtPct(top[0].eficienciaTempoAplicado)}.`
        : 'Sem apontamentos no período.',
      abaixo.length
        ? `Atenção para ${abaixo.length} profissional(is) com eficiência abaixo de 75%: ${abaixo
            .slice(0, 8)
            .map(f => f.nome)
            .join(', ')}${abaixo.length > 8 ? '…' : ''}.`
        : 'Nenhum profissional na faixa crítica de eficiência.',
    ])
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// PARTE 06 — ANÁLISE POR ETAPA
// ══════════════════════════════════════════════════════════════════════════════

function parte06(r, ctx) {
  const etapas = ctx.porEtapa
  const topEtapas = etapas.slice(0, 12)

  cabecalhoParte(r, ctx, PARTES[5])

  r.secao(1, 'Volume por etapa', 'Etapas ordenadas pela produção registrada no período.')

  r.cards(
    [
      { label: 'ETAPAS MOVIMENTADAS', valor: String(etapas.length), detalhe: `${fmtQtd(ctx.ind.producaoRegistrada)} peças registradas`, cor: CORES.primaria },
      {
        label: 'MAIOR VOLUME',
        valor: ctx.etapaMaiorVolume ? ctx.etapaMaiorVolume.descricao : '—',
        detalhe: ctx.etapaMaiorVolume ? `${fmtQtd(ctx.etapaMaiorVolume.producaoRegistrada)} peças` : '—',
        cor: CORES.texto,
      },
      {
        label: 'MENOR EFICIÊNCIA',
        valor: ctx.etapaGargalo ? fmtPct(ctx.etapaGargalo.eficienciaTempoAplicado) : '—',
        detalhe: ctx.etapaGargalo ? ctx.etapaGargalo.descricao : '—',
        cor: ctx.etapaGargalo ? corEficiencia(ctx.etapaGargalo.eficienciaTempoAplicado) : CORES.textoSuave,
      },
    ],
    { colunas: 3, altura: 44 }
  )

  r.espaco(2)

  r.graficoBarras({
    titulo: 'Produção registrada por etapa (peças)',
    categorias: topEtapas.map(e => ({
      label: String(e.descricao).slice(0, 12),
      valores: [e.producaoRegistrada, e.producaoConcluida],
    })),
    series: [
      { label: 'Registradas', cor: CORES.primaria },
      { label: 'Concluídas', cor: CORES.serie[1] },
    ],
    altura: 155,
    sufixo: '',
    casasDecimais: 0,
  })

  r.secao(2, 'Eficiência por etapa', 'Comparação dos três critérios dentro de cada etapa.')

  r.tabela({
    colunas: [
      { header: 'Etapa', width: 170 },
      { header: 'Tempo padrão', width: 66, align: 'right' },
      { header: 'Tempo ref. médio', width: 74, align: 'right' },
      { header: 'Produção', width: 62, align: 'right' },
      { header: 'Profis.', width: 40, align: 'right' },
      { header: 'OPs', width: 34, align: 'right' },
      { header: 'Padrão', width: 52, align: 'right' },
      { header: 'Ref.', width: 50, align: 'right' },
      { header: 'Aplicada', width: 56, align: 'right' },
      { header: 'Registros', width: 48, align: 'right' },
    ],
    linhas: etapas.map(e => [
      String(e.descricao),
      { texto: `${fmtDec(e.tempoPadrao, 2)} min`, align: 'right' },
      { texto: `${fmtDec(e.tempoReferenciaMedio, 2)} min`, align: 'right' },
      { texto: fmtQtd(e.producaoRegistrada), align: 'right', negrito: true },
      { texto: String(e.profissionais), align: 'right' },
      { texto: String(e.ops), align: 'right' },
      { ...linhaEficiencia(e.eficienciaTempoPadrao), align: 'right' },
      { ...linhaEficiencia(e.eficienciaTempoReferencia), align: 'right' },
      { ...linhaEficiencia(e.eficienciaTempoAplicado), align: 'right' },
      { texto: String(e.registros), align: 'right' },
    ]),
    alturaLinha: 14,
    nota: 'Tempo padrão e tempo de referência médio expressos em minutos por peça. Eficiências calculadas pelos totais da etapa.',
  })

  r.secao(3, 'Leitura por etapa', 'Gargalos, variação de tempo e oportunidades.')

  const leituras = []

  if (ctx.etapaGargalo) {
    leituras.push(
      `Gargalo de eficiência: "${ctx.etapaGargalo.descricao}" com ${fmtPct(ctx.etapaGargalo.eficienciaTempoAplicado)} em ${fmtQtd(ctx.etapaGargalo.producaoRegistrada)} peças.`
    )
  }
  if (ctx.etapaMaiorVolume) {
    leituras.push(
      `Maior volume: "${ctx.etapaMaiorVolume.descricao}" com ${fmtQtd(ctx.etapaMaiorVolume.producaoRegistrada)} peças registradas e eficiência de ${fmtPct(ctx.etapaMaiorVolume.eficienciaTempoAplicado)}.`
    )
  }

  const variaveis = etapas.filter(e => e.trVariavel)
  if (variaveis.length) {
    leituras.push(
      `${variaveis.length} etapa(s) usam mais de um tempo de referência no período (${variaveis
        .slice(0, 5)
        .map(e => e.descricao)
        .join(', ')}), o que exige leitura por lançamento.`
    )
  }

  leituras.push(
    `${fmtQtd(ctx.ind.etapasSemTempoPadrao)} etapa(s) sem tempo padrão cadastrado — impacto direto na eficiência por padrão.`
  )

  r.bullets(leituras)
}

// ══════════════════════════════════════════════════════════════════════════════
// PARTE 07 — ANÁLISE DAS ORDENS DE PRODUÇÃO
// ══════════════════════════════════════════════════════════════════════════════

function parte07(r, ctx) {
  const i = ctx.ind
  const ops = ctx.ops
  const top = ops.slice(0, 10)

  cabecalhoParte(r, ctx, PARTES[6])

  r.secao(1, 'Panorama das OPs', 'Ordens movimentadas no período e seu estágio de conclusão.')

  r.cards(
    [
      { label: 'OPs MOVIMENTADAS', valor: String(ops.length), detalhe: `${fmtQtd(i.producaoRegistrada)} peças registradas`, cor: CORES.primaria },
      { label: 'CONCLUÍDAS', valor: String(i.opsConcluidas), detalhe: '100% da quantidade da OP', cor: CORES.alto },
      { label: 'EM ANDAMENTO', valor: String(i.opsEmAndamento), detalhe: 'Com produção final no período', cor: CORES.medio },
      { label: 'INICIADAS SEM CONCLUSÃO', valor: String(i.opsIniciadas), detalhe: 'Apenas etapas intermediárias', cor: CORES.baixo },
    ],
    { colunas: 4, altura: 44 }
  )

  r.espaco(2)

  r.secao(2, 'Volume por OP', 'Dez maiores produções concluídas no período.')

  r.graficoBarras({
    titulo: 'Produção concluída por OP (peças)',
    categorias: top.map(o => ({
      label: `OP ${o.idOp}`,
      valores: [o.producaoConcluida, o.producaoRegistrada],
    })),
    series: [
      { label: 'Concluídas', cor: CORES.primaria },
      { label: 'Registradas', cor: '#94A3B8' },
    ],
    altura: 155,
    sufixo: '',
    casasDecimais: 0,
  })

  r.secao(3, 'Detalhamento por OP', 'Quantidade, conclusão, situação e eficiência de cada ordem.')

  r.tabela({
    colunas: [
      { header: 'OP', width: 36 },
      { header: 'Descrição', width: 150 },
      { header: 'Cliente', width: 90 },
      { header: 'Meta OP', width: 56, align: 'right' },
      { header: 'Concluídas', width: 62, align: 'right' },
      { header: 'Registradas', width: 64, align: 'right' },
      { header: '% OP', width: 48, align: 'right' },
      { header: 'Efic. aplic.', width: 58, align: 'right' },
      { header: 'Situação', width: 96 },
    ],
    linhas: ops.map(o => [
      String(o.idOp),
      String(o.descricao),
      o.cliente || '—',
      { texto: fmtQtd(o.metaOrdem), align: 'right' },
      { texto: fmtQtd(o.producaoConcluida), align: 'right', negrito: true },
      { texto: fmtQtd(o.producaoRegistrada), align: 'right' },
      o.percentualConclusao !== null
        ? { texto: fmtPct(o.percentualConclusao), align: 'right', cor: corEficiencia(o.percentualConclusao) }
        : { texto: '—', align: 'right' },
      { ...linhaEficiencia(o.eficienciaTempoAplicado), align: 'right' },
      String(o.situacao),
    ]),
    alturaLinha: 14,
    nota: 'A coluna "% OP" considera a produção concluída no período dividida pela quantidade total da ordem. OPs iniciadas antes do período podem aparecer com percentual inferior ao real acumulado.',
  })

  r.secao(4, 'Leitura das ordens', 'Prioridades de acompanhamento.')

  const leituras = []

  const piorOp = ops
    .filter(o => o.producaoRegistrada > 0)
    .sort((a, b) => a.eficienciaTempoAplicado - b.eficienciaTempoAplicado)[0]

  if (piorOp) {
    leituras.push(
      `Menor eficiência entre as OPs movimentadas: OP ${piorOp.idOp} (${piorOp.descricao}) com ${fmtPct(piorOp.eficienciaTempoAplicado)} em ${fmtQtd(piorOp.producaoRegistrada)} peças apontadas.`
    )
  }
  if (top[0]) {
    leituras.push(
      `Maior volume: OP ${top[0].idOp} (${top[0].descricao}) com ${fmtQtd(top[0].producaoConcluida)} peças concluídas.`
    )
  }

  const semEntrega = ops.filter(o => !o.dataEntrega)
  if (semEntrega.length) {
    leituras.push(`${semEntrega.length} OP(s) do período sem data de entrega cadastrada, o que impede o controle de prazo.`)
  }

  r.bullets(leituras)
}

// ══════════════════════════════════════════════════════════════════════════════
// PARTE 08 — METAS E PRODUTIVIDADE
// ══════════════════════════════════════════════════════════════════════════════

function parte08(r, ctx) {
  const i = ctx.ind
  const dias = ctx.porDia

  cabecalhoParte(r, ctx, PARTES[7])

  r.secao(1, 'Cumprimento de metas', 'Meta prevista, produção concluída e aderência diária.')

  r.cards(
    [
      { label: 'META DO PERÍODO', valor: i.metaTotal > 0 ? `${fmtQtd(i.metaTotal)} pçs` : 'Sem meta', detalhe: `${i.diasComMeta} dia(s) com meta cadastrada`, cor: CORES.texto },
      { label: 'PRODUÇÃO CONCLUÍDA', valor: `${fmtQtd(i.producaoConcluida)} pçs`, detalhe: 'Etapa final das OPs', cor: CORES.primaria },
      { label: '% DA META', valor: i.percentualMeta !== null ? fmtPct(i.percentualMeta) : '—', detalhe: i.percentualMeta !== null && i.percentualMeta >= 100 ? 'Meta atingida' : 'Abaixo da meta', cor: i.percentualMeta !== null ? corEficiencia(i.percentualMeta) : CORES.textoSuave },
      { label: 'DIAS COM META BATIDA', valor: `${i.diasMetaAtingida} / ${i.diasComMeta}`, detalhe: 'Dias que atingiram o previsto', cor: i.diasMetaAtingida >= i.diasComMeta && i.diasComMeta > 0 ? CORES.alto : CORES.medio },
    ],
    { colunas: 4, altura: 44 }
  )

  r.espaco(2)

  r.secao(2, 'Produtividade diária', 'Meta prevista contra produção concluída em cada dia.')

  r.graficoBarras({
    titulo: 'Meta vs. produção concluída por dia (peças)',
    categorias: dias.map(d => ({ label: fmtDataCurta(d.data), valores: [d.producaoConcluida, d.meta] })),
    series: [
      { label: 'Concluídas', cor: CORES.primaria },
      { label: 'Meta', cor: '#94A3B8' },
    ],
    altura: 165,
    sufixo: '',
    casasDecimais: 0,
  })

  r.secao(3, 'Meta x realizado', 'Aderência diária e produtividade por profissional presente.')

  r.tabela({
    colunas: [
      { header: 'Data', width: 62 },
      { header: 'Dia', width: 34 },
      { header: 'Meta', width: 54, align: 'right' },
      { header: 'Concluídas', width: 64, align: 'right' },
      { header: 'Diferença', width: 60, align: 'right' },
      { header: '% Meta', width: 54, align: 'right' },
      { header: 'Profis.', width: 44, align: 'right' },
      { header: 'Peças/profis.', width: 72, align: 'right' },
      { header: 'Efic. aplic.', width: 62, align: 'right' },
    ],
    linhas: dias.map(d => {
      const atingimento = d.meta > 0 ? round2((d.producaoConcluida / d.meta) * 100) : null
      const diferenca = d.meta > 0 ? d.producaoConcluida - d.meta : null
      return [
        fmtData(d.data),
        rotuloDiaSemana(d.data),
        { texto: d.meta > 0 ? fmtQtd(d.meta) : '—', align: 'right' },
        { texto: fmtQtd(d.producaoConcluida), align: 'right', negrito: true },
        diferenca !== null
          ? {
              texto: `${diferenca >= 0 ? '+' : ''}${fmtQtd(diferenca)}`,
              align: 'right',
              cor: diferenca >= 0 ? CORES.alto : CORES.baixo,
            }
          : { texto: '—', align: 'right' },
        atingimento !== null
          ? { texto: fmtPct(atingimento), align: 'right', cor: corEficiencia(atingimento) }
          : { texto: 'Sem meta', align: 'right', cor: CORES.textoSuave },
        { texto: String(d.funcionarios), align: 'right' },
        {
          texto: d.funcionarios > 0 ? fmtDec(d.producaoConcluida / d.funcionarios) : '—',
          align: 'right',
        },
        { ...linhaEficiencia(d.eficienciaTempoAplicado), align: 'right' },
      ]
    }),
    totais: [
      { texto: 'Total' },
      '',
      { texto: fmtQtd(i.metaTotal), align: 'right' },
      { texto: fmtQtd(i.producaoConcluida), align: 'right' },
      { texto: `${i.producaoConcluida - i.metaTotal >= 0 ? '+' : ''}${fmtQtd(i.producaoConcluida - i.metaTotal)}`, align: 'right' },
      { texto: i.percentualMeta !== null ? fmtPct(i.percentualMeta) : '—', align: 'right' },
      '',
      '',
      { texto: fmtPct(i.eficienciaAplicada), align: 'right' },
    ],
    alturaLinha: 13,
  })

  r.secao(4, 'Leitura de produtividade', 'Aderência, consistência e risco de meta.')

  const leituras = []
  if (i.percentualMeta !== null) {
    leituras.push(
      `A produção concluída representou ${fmtPct(i.percentualMeta)} da meta do período (${fmtQtd(i.producaoConcluida)} de ${fmtQtd(i.metaTotal)} peças).`
    )
    leituras.push(
      `${i.diasMetaAtingida} de ${i.diasComMeta} dias com meta cadastrada atingiram o previsto.`
    )
  } else {
    leituras.push('Nenhuma meta diária vinculada às OPs movimentadas no período.')
  }
  leituras.push(`Média diária concluída de ${fmtDec(i.mediaDiariaConcluida)} peças em ${i.diasTrabalhados} dia(s) com apontamento.`)
  leituras.push(`A produtividade média por profissional presente é de ${fmtDec(
    ctx.porDia.reduce((s, d) => s + (d.funcionarios > 0 ? d.producaoConcluida / d.funcionarios : 0), 0) /
      Math.max(1, ctx.porDia.filter(d => d.funcionarios > 0).length)
  )} peças concluídas por dia.`)

  r.bullets(leituras)
}

// ══════════════════════════════════════════════════════════════════════════════
// PARTE 09 — DIAGNÓSTICO GERENCIAL
// ══════════════════════════════════════════════════════════════════════════════

function parte09(r, ctx) {
  const i = ctx.ind
  const positivos = ctx.diagnosticos.filter(d => d.tipo === 'positivo')
  const atencao = ctx.diagnosticos.filter(d => d.tipo === 'atencao')
  const criticos = ctx.diagnosticos.filter(d => d.tipo === 'critico')

  cabecalhoParte(r, ctx, PARTES[8])

  r.secao(1, 'Síntese do diagnóstico', 'Achados classificados por severidade.')

  r.cards(
    [
      { label: 'PONTOS POSITIVOS', valor: String(positivos.length), detalhe: 'Desempenho acima do esperado', cor: CORES.alto, fundo: CORES.altoFundo },
      { label: 'PONTOS DE ATENÇÃO', valor: String(atencao.length), detalhe: 'Requer acompanhamento', cor: CORES.medio, fundo: CORES.medioFundo },
      { label: 'PONTOS CRÍTICOS', valor: String(criticos.length), detalhe: 'Ação corretiva prioritária', cor: CORES.baixo, fundo: CORES.baixoFundo },
    ],
    { colunas: 3, altura: 42 }
  )

  r.espaco(2)

  r.secao(2, 'Achados', 'Cada achado é gerado por regra objetiva sobre os indicadores do período.')

  const ordem = { critico: 0, atencao: 1, positivo: 2 }
  const rotulos = { critico: 'CRÍTICO', atencao: 'ATENÇÃO', positivo: 'POSITIVO' }

  ctx.diagnosticos
    .slice()
    .sort((a, b) => ordem[a.tipo] - ordem[b.tipo])
    .forEach(d => {
      const cor = d.tipo === 'critico' ? CORES.baixo : d.tipo === 'atencao' ? CORES.medio : CORES.alto
      const fundo = d.tipo === 'critico' ? CORES.baixoFundo : d.tipo === 'atencao' ? CORES.medioFundo : CORES.altoFundo

      r.caixa({
        titulo: `[${rotulos[d.tipo]}] ${d.titulo}`,
        texto: d.texto,
        cor,
        fundo,
        borda: cor,
      })
    })

  const opsAtrasadas = ctx.ops.filter(o => {
    if (!o.dataEntrega) return false
    const entrega = new Date(o.dataEntrega)
    return !Number.isNaN(entrega.getTime()) && entrega < new Date() && (o.percentualConclusao === null || o.percentualConclusao < 100)
  })

  if (opsAtrasadas.length) {
    r.secao(3, 'OPs com entrega vencida', 'Ordens movimentadas no período com prazo estourado.')
    r.tabela({
      colunas: [
        { header: 'OP', width: 40 },
        { header: 'Descrição', width: 210 },
        { header: 'Cliente', width: 130 },
        { header: 'Entrega', width: 80 },
        { header: 'Produzido', width: 70, align: 'right' },
        { header: '% OP', width: 60, align: 'right' },
      ],
      linhas: opsAtrasadas.map(o => [
        String(o.idOp),
        String(o.descricao),
        o.cliente || '—',
        fmtData(String(o.dataEntrega).slice(0, 10)),
        { texto: fmtQtd(o.producaoConcluida), align: 'right' },
        { texto: o.percentualConclusao !== null ? fmtPct(o.percentualConclusao) : '—', align: 'right', cor: CORES.baixo },
      ]),
      alturaLinha: 14,
    })
  }

  r.secao(opsAtrasadas.length ? 4 : 3, 'Indicadores de atenção', 'Referências objetivas para a gestão.')

  r.tabela({
    colunas: [
      { header: 'Indicador', width: 220 },
      { header: 'Resultado', width: 130, align: 'right' },
      { header: 'Referência', width: 120 },
      { header: 'Leitura', width: 180 },
    ],
    linhas: [
      ['Eficiência geral (aplicada)', { texto: fmtPct(i.eficienciaAplicada), align: 'right', cor: corEficiencia(i.eficienciaAplicada) }, '100% ou mais', i.eficienciaAplicada >= 100 ? 'Referência atingida' : i.eficienciaAplicada >= 75 ? 'Faixa de atenção' : 'Abaixo do mínimo'],
      ['Cobertura de tempo de referência', { texto: fmtPct(i.coberturaReferencia), align: 'right' }, '80% ou mais', i.coberturaReferencia >= 80 ? 'Base sólida' : 'Ampliar cronoanálise'],
      ['Cumprimento de meta', { texto: i.percentualMeta !== null ? fmtPct(i.percentualMeta) : '—', align: 'right' }, '100% ou mais', i.percentualMeta !== null && i.percentualMeta >= 100 ? 'Meta atingida' : 'Revisar plano'],
      ['Profissionais sem apontamento', { texto: fmtQtd(i.profissionaisSemApontamento), align: 'right' }, 'Zero', i.profissionaisSemApontamento === 0 ? 'Equipe coberta' : 'Verificar causa'],
      ['Etapas sem tempo padrão', { texto: fmtQtd(i.etapasSemTempoPadrao), align: 'right' }, 'Zero', i.etapasSemTempoPadrao === 0 ? 'Cadastro completo' : 'Completar cadastro'],
      ['Duplicidades removidas', { texto: fmtQtd(i.duplicadosRemovidos), align: 'right' }, 'Zero', i.duplicadosRemovidos === 0 ? 'Consistente' : 'Auditar apontamentos'],
    ],
    alturaLinha: 15,
  })
}

// ══════════════════════════════════════════════════════════════════════════════
// PARTE 10 — CONCLUSÃO EXECUTIVA
// ══════════════════════════════════════════════════════════════════════════════

function parte10(r, ctx) {
  const i = ctx.ind
  const criticos = ctx.diagnosticos.filter(d => d.tipo === 'critico')
  const atencao = ctx.diagnosticos.filter(d => d.tipo === 'atencao')

  cabecalhoParte(r, ctx, PARTES[9])

  r.secao(1, 'Conclusão do período', 'Síntese executiva dos resultados e do que precisa de decisão.')

  const conclusao = []

  conclusao.push(
    `No período de ${ctx.periodo.periodoLabel}, o estabelecimento ${ctx.estabelecimento.nome || ''} concluiu ${fmtQtd(i.producaoConcluida)} peças na etapa final das OPs, com ${fmtQtd(i.producaoRegistrada)} peças apontadas ao longo de ${i.etapasCount} etapas e ${i.opsCount} ordens de produção. A eficiência geral pelo tempo aplicado fechou em ${fmtPct(i.eficienciaAplicada)}.`
  )

  conclusao.push(
    i.metaTotal > 0
      ? `A meta do período era de ${fmtQtd(i.metaTotal)} peças, com cumprimento de ${fmtPct(i.percentualMeta)} e ${i.diasMetaAtingida} de ${i.diasComMeta} dias dentro do previsto.`
      : 'Não havia meta cadastrada para as OPs movimentadas, portanto o período é analisado apenas por volume e eficiência.'
  )

  conclusao.push(
    `A equipe contou com ${i.profissionaisComProducao} profissionais com apontamento entre ${i.profissionaisAtivos} ativos, em ${i.diasTrabalhados} dia(s) com produção registrada. O tempo trabalhado total foi de ${fmtHoras(i.tempoTrabalhado)}.`
  )

  conclusao.forEach(texto => r.paragrafo(texto, { tamanho: 8.6 }))

  r.espaco(4)

  r.cards(
    [
      { label: 'VOLUME CONCLUÍDO', valor: `${fmtQtd(i.producaoConcluida)} pçs`, detalhe: 'Etapa final das OPs', cor: CORES.primaria },
      { label: 'EFICIÊNCIA GERAL', valor: fmtPct(i.eficienciaAplicada), detalhe: 'Tempo aplicado', cor: corEficiencia(i.eficienciaAplicada) },
      { label: 'CUMPRIMENTO DE META', valor: i.percentualMeta !== null ? fmtPct(i.percentualMeta) : '—', detalhe: i.metaTotal > 0 ? `${fmtQtd(i.metaTotal)} peças previstas` : 'Sem meta cadastrada', cor: i.percentualMeta !== null ? corEficiencia(i.percentualMeta) : CORES.textoSuave },
      { label: 'PENDÊNCIAS CRÍTICAS', valor: String(criticos.length), detalhe: `${atencao.length} ponto(s) de atenção`, cor: criticos.length ? CORES.baixo : CORES.alto },
    ],
    { colunas: 4, altura: 44 }
  )

  r.espaco(2)

  r.secao(2, 'Recomendações', 'Ações derivadas dos achados do relatório.')

  const recomendacoes = []

  if (i.eficienciaAplicada < LIMIAR_EFICIENCIA_ATENCAO) {
    recomendacoes.push('Priorizar análise de tempos nas etapas de menor eficiência e revisar a distribuição de carga entre os profissionais.')
  }
  if (i.coberturaReferencia < 80) {
    recomendacoes.push(`Ampliar a cronoanálise: hoje ${fmtPct(i.coberturaReferencia)} das peças têm tempo de referência válido; a meta é 80%.`)
  }
  if (i.percentualMeta === null) {
    recomendacoes.push('Cadastrar metas diárias por OP para permitir acompanhamento de produtividade e aderência.')
  } else if (i.percentualMeta < 100) {
    recomendacoes.push(`Revisar o plano de produção: faltaram ${fmtQtd(Math.max(0, i.metaTotal - i.producaoConcluida))} peças para atingir a meta do período.`)
  }
  if (i.etapasSemTempoPadrao > 0) {
    recomendacoes.push(`Completar o tempo padrão de ${i.etapasSemTempoPadrao} etapa(s) sem cadastro — sem ele, a eficiência por padrão fica subestimada.`)
  }
  if (i.profissionaisSemApontamento > 0) {
    recomendacoes.push(`Verificar ${i.profissionaisSemApontamento} profissional(is) ativo(s) sem apontamento no período (férias, afastamento ou falha de registro).`)
  }
  if (ctx.etapaGargalo && ctx.etapaGargalo.eficienciaTempoAplicado < LIMIAR_EFICIENCIA_ATENCAO) {
    recomendacoes.push(`Tratar o gargalo da etapa "${ctx.etapaGargalo.descricao}" (${fmtPct(ctx.etapaGargalo.eficienciaTempoAplicado)} de eficiência).`)
  }
  if (!recomendacoes.length) {
    recomendacoes.push('Manter o padrão operacional do período: os principais indicadores estão dentro das referências.')
  }

  r.bullets(recomendacoes)

  r.secao(3, 'Resumo dos números', 'Base quantitativa da conclusão.')

  r.tabela({
    colunas: [
      { header: 'Indicador', width: 250 },
      { header: 'Valor', width: 150, align: 'right' },
      { header: 'Observação', width: 260 },
    ],
    linhas: [
      ['Produção concluída', { texto: `${fmtQtd(i.producaoConcluida)} peças`, align: 'right', negrito: true }, 'Somente etapa final das OPs'],
      ['Produção registrada', { texto: `${fmtQtd(i.producaoRegistrada)} peças`, align: 'right' }, 'Todas as etapas'],
      ['Meta do período', { texto: i.metaTotal > 0 ? `${fmtQtd(i.metaTotal)} peças` : 'Sem meta', align: 'right' }, i.percentualMeta !== null ? `${fmtPct(i.percentualMeta)} atingido` : '—'],
      ['Eficiência — tempo padrão', { texto: fmtPct(i.eficienciaPadrao), align: 'right', cor: corEficiencia(i.eficienciaPadrao) }, 'Cadastro de tempo padrão'],
      ['Eficiência — tempo referência', { texto: fmtPct(i.eficienciaReferencia), align: 'right', cor: corEficiencia(i.eficienciaReferencia) }, `Cobertura de ${fmtPct(i.coberturaReferencia)}`],
      ['Eficiência geral — tempo aplicado', { texto: fmtPct(i.eficienciaAplicada), align: 'right', cor: corEficiencia(i.eficienciaAplicada) }, 'Menor tempo válido'],
      ['Tempo trabalhado', { texto: fmtHoras(i.tempoTrabalhado), align: 'right' }, fmtMinutos(i.tempoTrabalhado)],
      ['Profissionais com produção', { texto: `${i.profissionaisComProducao} de ${i.profissionaisAtivos}`, align: 'right' }, 'Ativos no estabelecimento'],
    ],
    alturaLinha: 15,
  })

  blocoIA(r, ctx, { compacto: true })
}

// ══════════════════════════════════════════════════════════════════════════════
// PARTE 11 — TABELA COMPLETA POR ETAPA
// ══════════════════════════════════════════════════════════════════════════════

function parte11(r, ctx) {
  const i = ctx.ind
  const etapas = ctx.porEtapa

  cabecalhoParte(r, ctx, PARTES[10])

  r.secao(1, 'Tabela completa por etapa', 'Todos os campos calculados para cada etapa do período.')

  r.tabela({
    colunas: [
      { header: 'Etapa', width: 150 },
      { header: 'T. padrão', width: 50, align: 'right' },
      { header: 'T. ref. méd.', width: 54, align: 'right' },
      { header: 'Registradas', width: 58, align: 'right' },
      { header: 'Concluídas', width: 58, align: 'right' },
      { header: 'Profis.', width: 38, align: 'right' },
      { header: 'OPs', width: 30, align: 'right' },
      { header: 'Registros', width: 46, align: 'right' },
      { header: 'T. ficha', width: 50, align: 'right' },
      { header: 'T. aplicado', width: 54, align: 'right' },
      { header: 'Trabalhado', width: 54, align: 'right' },
      { header: 'Ef. padrão', width: 48, align: 'right' },
      { header: 'Ef. ref.', width: 44, align: 'right' },
      { header: 'Ef. aplic.', width: 48, align: 'right' },
    ],
    linhas: etapas.map(e => [
      String(e.descricao),
      { texto: fmtDec(e.tempoPadrao, 2), align: 'right' },
      { texto: fmtDec(e.tempoReferenciaMedio, 2), align: 'right' },
      { texto: fmtQtd(e.producaoRegistrada), align: 'right', negrito: true },
      { texto: fmtQtd(e.producaoConcluida), align: 'right' },
      { texto: String(e.profissionais), align: 'right' },
      { texto: String(e.ops), align: 'right' },
      { texto: String(e.registros), align: 'right' },
      { texto: fmtHoras(e.tempoFicha), align: 'right' },
      { texto: fmtHoras(e.tempoReferencia), align: 'right' },
      { texto: fmtHoras(e.tempoTrabalhado), align: 'right' },
      { ...linhaEficiencia(e.eficienciaTempoPadrao), align: 'right' },
      { ...linhaEficiencia(e.eficienciaTempoReferencia), align: 'right' },
      { ...linhaEficiencia(e.eficienciaTempoAplicado), align: 'right' },
    ]),
    totais: [
      { texto: 'TOTAL' },
      '',
      '',
      { texto: fmtQtd(i.producaoRegistrada), align: 'right' },
      { texto: fmtQtd(i.producaoConcluida), align: 'right' },
      { texto: String(i.profissionaisComProducao), align: 'right' },
      { texto: String(i.opsCount), align: 'right' },
      { texto: String(i.registros), align: 'right' },
      { texto: fmtHoras(i.tempoPadrao), align: 'right' },
      { texto: fmtHoras(i.tempoAplicado), align: 'right' },
      { texto: fmtHoras(i.tempoTrabalhado), align: 'right' },
      { texto: fmtPct(i.eficienciaPadrao), align: 'right' },
      { texto: fmtPct(i.eficienciaReferencia), align: 'right' },
      { texto: fmtPct(i.eficienciaAplicada), align: 'right' },
    ],
    alturaLinha: 13,
    nota: 'Tempos em horas (h:mm) e tempos unitários em minutos por peça. A linha TOTAL é consolidada pelo conjunto, não pela soma das percentagens.',
  })

  r.secao(2, 'Etapas com variação de referência', 'Etapas em que mais de um tempo de referência foi aplicado no período.')

  const variaveis = etapas.filter(e => e.trVariavel)

  r.tabela({
    colunas: [
      { header: 'Etapa', width: 220 },
      { header: 'Tempo ref. médio', width: 100, align: 'right' },
      { header: 'Produção', width: 80, align: 'right' },
      { header: 'Eficiência aplicada', width: 100, align: 'right' },
    ],
    linhas: variaveis.map(e => [
      String(e.descricao),
      { texto: `${fmtDec(e.tempoReferenciaMedio, 2)} min`, align: 'right' },
      { texto: fmtQtd(e.producaoRegistrada), align: 'right' },
      { texto: fmtPct(e.eficienciaTempoAplicado), align: 'right', cor: corEficiencia(e.eficienciaTempoAplicado) },
    ]),
    alturaLinha: 14,
    nota: 'Nessas etapas a leitura por etapa esconde diferenças entre profissionais/OPs; confira o detalhamento por lançamento, se necessário.',
  })
}

// ══════════════════════════════════════════════════════════════════════════════
// PARTE 12 — METODOLOGIA E VALIDAÇÃO DOS TOTAIS
// ══════════════════════════════════════════════════════════════════════════════

function parte12(r, ctx) {
  const i = ctx.ind
  const somaDiasConcluida = ctx.porDia.reduce((s, d) => s + d.producaoConcluida, 0)
  const somaDiasRegistrada = ctx.porDia.reduce((s, d) => s + d.producao, 0)
  const somaDiasMeta = ctx.porDia.reduce((s, d) => s + d.meta, 0)
  const somaDiasTrabalhado = round2(ctx.porDia.reduce((s, d) => s + d.tempoTrabalhado, 0))
  const somaDiasAplicado = round2(ctx.porDia.reduce((s, d) => s + d.tempoReferencia, 0))
  const somaOpsConcluida = ctx.ops.reduce((s, o) => s + o.producaoConcluida, 0)
  const somaOpsRegistrada = ctx.ops.reduce((s, o) => s + o.producaoRegistrada, 0)
  const somaEtapasRegistrada = ctx.porEtapa.reduce((s, e) => s + e.producaoRegistrada, 0)
  const somaEtapasConcluida = ctx.porEtapa.reduce((s, e) => s + e.producaoConcluida, 0)
  const somaEtapasTrabalhado = round2(ctx.porEtapa.reduce((s, e) => s + e.tempoTrabalhado, 0))
  const somaEtapasAplicado = round2(ctx.porEtapa.reduce((s, e) => s + e.tempoReferencia, 0))
  const somaFuncConcluida = ctx.funcionarios.reduce((s, f) => s + f.producaoConcluida, 0)
  const somaFuncRegistrada = ctx.funcionarios.reduce((s, f) => s + f.producaoRegistrada, 0)
  const somaFuncTrabalhado = round2(ctx.funcionarios.reduce((s, f) => s + f.tempoTrabalhado, 0))

  const validacoes = [
    { origem: 'Produção concluída — soma dos dias', soma: somaDiasConcluida, total: i.producaoConcluida },
    { origem: 'Produção concluída — soma das OPs', soma: somaOpsConcluida, total: i.producaoConcluida },
    { origem: 'Produção concluída — soma das etapas', soma: somaEtapasConcluida, total: i.producaoConcluida },
    { origem: 'Produção concluída — soma dos profissionais', soma: somaFuncConcluida, total: i.producaoConcluida },
    { origem: 'Produção registrada — soma dos dias', soma: somaDiasRegistrada, total: i.producaoRegistrada },
    { origem: 'Produção registrada — soma das OPs', soma: somaOpsRegistrada, total: i.producaoRegistrada },
    { origem: 'Produção registrada — soma das etapas', soma: somaEtapasRegistrada, total: i.producaoRegistrada },
    { origem: 'Produção registrada — soma dos profissionais', soma: somaFuncRegistrada, total: i.producaoRegistrada },
    { origem: 'Meta do período — soma dos dias', soma: somaDiasMeta, total: i.metaTotal },
    { origem: 'Tempo trabalhado — soma dos dias', soma: somaDiasTrabalhado, total: i.tempoTrabalhado },
    { origem: 'Tempo trabalhado — soma das etapas', soma: somaEtapasTrabalhado, total: i.tempoTrabalhado },
    { origem: 'Tempo trabalhado — soma dos profissionais', soma: somaFuncTrabalhado, total: i.tempoTrabalhado },
    { origem: 'Tempo aplicado — soma dos dias', soma: somaDiasAplicado, total: i.tempoAplicado },
    { origem: 'Tempo aplicado — soma das etapas', soma: somaEtapasAplicado, total: i.tempoAplicado },
  ]

  const divergentes = validacoes.filter(v => round2(v.soma) !== round2(v.total))

  cabecalhoParte(r, ctx, PARTES[11])

  r.secao(1, 'Metodologia', 'Regras oficiais aplicadas na consolidação do período.')

  r.bullets([
    'Eficiência (%) = (Σ Peças × Tempo × 100) ÷ (Funcionários × Tempo Trabalhado), calculada pelos totais do agrupamento — nunca pela média das percentagens.',
    'Tempo padrão: exclusivamente o tempo padrão cadastrado na etapa (quantidade × tempo padrão da etapa).',
    'Tempo referência: exclusivamente o tempo cronometrado válido do profissional (prioridade OP/etapa, depois etapa), sem fallback para o padrão.',
    'Tempo aplicado (eficiência geral): MENOR valor válido entre o tempo de referência e o tempo padrão de cada lançamento.',
    'Produção concluída: somente a etapa final do fluxo de cada OP, considerando o saldo líquido (positivos menos estornos).',
    'Produção registrada: soma de todos os apontamentos válidos, em todas as etapas.',
    'Dia da produção: regra híbrida de fuso — meia-noite UTC usa componentes UTC; instante real usa o fuso de São Paulo.',
    'Duplicidades: para o mesmo profissional, OP, etapa, dia, hora e tipo de registro permanece apenas o lançamento mais recente.',
    'Lançamentos com quantidade menor ou igual a zero são ignorados nos totais e mantidos apenas para auditoria.',
  ])

  r.secao(2, 'Validação dos totais', 'Reconciliação entre agrupamentos independentes e o total oficial.')

  r.cards(
    [
      { label: 'VERIFICAÇÕES', valor: String(validacoes.length), detalhe: 'Cruzamentos executados', cor: CORES.primaria },
      { label: 'DIVERGÊNCIAS', valor: String(divergentes.length), detalhe: divergentes.length ? 'Revisar apontamentos' : 'Totais consistentes', cor: divergentes.length ? CORES.baixo : CORES.alto, fundo: divergentes.length ? CORES.baixoFundo : CORES.altoFundo },
      { label: 'LANÇAMENTOS VÁLIDOS', valor: fmtQtd(i.registros), detalhe: `${fmtQtd(i.registrosIgnorados)} ignorado(s) · ${fmtQtd(i.duplicadosRemovidos)} duplicidade(s)`, cor: CORES.texto },
    ],
    { colunas: 3, altura: 44 }
  )

  r.tabela({
    colunas: [
      { header: 'Verificação', width: 260 },
      { header: 'Soma do agrupamento', width: 120, align: 'right' },
      { header: 'Total oficial', width: 110, align: 'right' },
      { header: 'Diferença', width: 90, align: 'right' },
      { header: 'Situação', width: 90, align: 'center' },
    ],
    linhas: validacoes.map(v => {
      const diferenca = round2(v.soma - v.total)
      const ok = diferenca === 0
      return [
        v.origem,
        { texto: fmtDec(v.soma, 2), align: 'right' },
        { texto: fmtDec(v.total, 2), align: 'right' },
        { texto: fmtDec(diferenca, 2), align: 'right', cor: ok ? CORES.alto : CORES.baixo },
        { texto: ok ? 'OK' : 'Divergente', cor: ok ? CORES.alto : CORES.baixo, negrito: !ok },
      ]
    }),
    alturaLinha: 13,
    nota: 'Os cruzamentos usam os mesmos lançamentos consolidados; diferenças indicam agrupamentos que não consideram algum lançamento (por exemplo, OP sem cadastro na tabela de peças).',
  })

  r.secao(3, 'Parâmetros da consolidação', 'Configuração usada nesta execução.')

  r.tabela({
    colunas: [
      { header: 'Parâmetro', width: 220 },
      { header: 'Valor', width: 380 },
    ],
    linhas: [
      ['Estabelecimento', ctx.estabelecimento.nome || '—'],
      ['CNPJ', ctx.estabelecimento.cnpj || '—'],
      ['Etapa final configurada', ctx.estabelecimento.peca_final || 'Não configurada (usa a regra de etapa final do fluxo)'],
      ['Período', `${ctx.periodo.periodoLabel} (${ctx.periodo.tipoLabel})`],
      ['Regra de tempo aplicado', i.regraTempoUtilizado],
      ['Fonte de cálculo', 'utils/producaoCalculos.js / analisarLancamentos (mesma dos dashboards)'],
      ['Emissão', ctx.emissao],
    ],
    alturaLinha: 14,
  })
}

// ══════════════════════════════════════════════════════════════════════════════
// PARTE 13 — TABELA COMPLETA DAS OPs E SEUS STATUS
// ══════════════════════════════════════════════════════════════════════════════

function parte13(r, ctx) {
  const i = ctx.ind
  const producaoPorOp = new Map(ctx.ops.map(o => [o.idOp, o]))

  const linhas = ctx.opsTodas.map(op => {
    const prod = producaoPorOp.get(op.id_da_op)
    const meta = Number(op.quantidade_pecas || 0)
    const concluida = prod ? prod.producaoConcluida : 0
    const registrada = prod ? prod.producaoRegistrada : 0
    const percentual = meta > 0 ? round2((concluida / meta) * 100) : null

    return { op, prod, meta, concluida, registrada, percentual }
  })

  const porStatus = ctx.opsTodas.reduce((acc, op) => {
    const chave = rotuloStatus(op.status)
    acc[chave] = (acc[chave] || 0) + 1
    return acc
  }, {})

  const movimentadas = linhas.filter(l => l.prod)

  cabecalhoParte(r, ctx, PARTES[12])

  r.secao(1, 'Cadastro de OPs', 'Situação atual de todas as ordens de produção do estabelecimento.')

  r.cards(
    [
      { label: 'OPs CADASTRADAS', valor: String(ctx.opsTodas.length), detalhe: 'Base completa do estabelecimento', cor: CORES.primaria },
      { label: 'MOVIMENTADAS NO PERÍODO', valor: String(movimentadas.length), detalhe: `${fmtQtd(i.producaoRegistrada)} peças registradas`, cor: CORES.texto },
      ...Object.entries(porStatus)
        .slice(0, 2)
        .map(([status, qtd]) => ({
          label: status.toUpperCase(),
          valor: String(qtd),
          detalhe: 'OPs nesta situação',
          cor: CORES.texto,
        })),
    ],
    { colunas: 4, altura: 44 }
  )

  r.espaco(2)

  r.secao(2, 'Tabela completa das OPs', 'Status cadastrado, produção no período e percentual de conclusão.')

  r.tabela({
    colunas: [
      { header: 'OP', width: 34 },
      { header: 'Descrição', width: 150 },
      { header: 'Cliente', width: 86 },
      { header: 'Qtd. OP', width: 54, align: 'right' },
      { header: 'Status cadastrado', width: 80 },
      { header: 'Produzido', width: 58, align: 'right' },
      { header: 'Registrado', width: 58, align: 'right' },
      { header: '% OP', width: 46, align: 'right' },
      { header: 'Pedido', width: 52 },
      { header: 'Entrega', width: 52 },
    ],
    linhas: linhas.map(l => [
      String(l.op.id_da_op),
      String(l.op.descricao || '—'),
      l.op.pedido_por || '—',
      { texto: fmtQtd(l.meta), align: 'right' },
      String(rotuloStatus(l.op.status)),
      { texto: fmtQtd(l.concluida), align: 'right', negrito: l.concluida > 0 },
      { texto: fmtQtd(l.registrada), align: 'right' },
      l.percentual !== null
        ? { texto: fmtPct(l.percentual), align: 'right', cor: corEficiencia(l.percentual) }
        : { texto: '—', align: 'right' },
      l.op.data_do_pedido ? fmtData(String(l.op.data_do_pedido).slice(0, 10)) : '—',
      l.op.data_de_entrega ? fmtData(String(l.op.data_de_entrega).slice(0, 10)) : '—',
    ]),
    totais: [
      { texto: 'TOTAL' },
      '',
      '',
      { texto: fmtQtd(linhas.reduce((s, l) => s + l.meta, 0)), align: 'right' },
      '',
      { texto: fmtQtd(linhas.reduce((s, l) => s + l.concluida, 0)), align: 'right' },
      { texto: fmtQtd(linhas.reduce((s, l) => s + l.registrada, 0)), align: 'right' },
      { texto: '—', align: 'right' },
      '',
      '',
    ],
    alturaLinha: 13,
    nota: 'Produzido e Registrado consideram apenas o período do relatório. O percentual de conclusão é a produção concluída no período dividida pela quantidade total da OP; OPs iniciadas antes do período podem aparecer abaixo do acumulado real.',
  })

  r.secao(3, 'Resumo por status', 'Distribuição do cadastro de OPs.')

  r.tabela({
    colunas: [
      { header: 'Status cadastrado', width: 240 },
      { header: 'Quantidade de OPs', width: 130, align: 'right' },
      { header: 'Movimentadas no período', width: 150, align: 'right' },
      { header: 'Produção concluída', width: 140, align: 'right' },
    ],
    linhas: Object.keys(STATUS_OP)
      .map(chave => {
        const qtd = linhas.filter(l => l.op.status === chave).length
        const mov = linhas.filter(l => l.op.status === chave && l.prod).length
        const producao = linhas
          .filter(l => l.op.status === chave)
          .reduce((s, l) => s + l.concluida, 0)
        return [rotuloStatus(chave), { texto: fmtQtd(qtd), align: 'right' }, { texto: fmtQtd(mov), align: 'right' }, { texto: fmtQtd(producao), align: 'right' }]
      })
      .filter(linha => Number(String(linha[1].texto).replace(/\./g, '')) > 0),
    alturaLinha: 15,
  })
}

// ══════════════════════════════════════════════════════════════════════════════
// PARTE 14 — TABELA DOS FUNCIONÁRIOS
// ══════════════════════════════════════════════════════════════════════════════

function parte14(r, ctx) {
  const i = ctx.ind
  const producaoPorFuncionario = new Map(
    ctx.funcionarios.map(f => [String(f.email).toLowerCase(), f])
  )

  const linhas = (ctx.listaFuncionariosAtivos || []).map(u => {
    const prod = producaoPorFuncionario.get(String(u.email).toLowerCase())
    return { usuario: u, prod }
  })

  // Profissionais com apontamento que não estão na lista de ativos (desligados etc.)
  const emailsAtivos = new Set((ctx.listaFuncionariosAtivos || []).map(u => String(u.email).toLowerCase()))
  ctx.funcionarios
    .filter(f => !emailsAtivos.has(String(f.email).toLowerCase()))
    .forEach(f => {
      linhas.push({
        usuario: { nome: f.nome, email: f.email, funcoes: null, status: 'sem cadastro ativo' },
        prod: f,
      })
    })

  const comProducao = linhas.filter(l => l.prod)

  cabecalhoParte(r, ctx, PARTES[13])

  r.secao(1, 'Quadro de funcionários', 'Situação cadastral e participação na produção do período.')

  r.cards(
    [
      { label: 'FUNCIONÁRIOS LISTADOS', valor: String(linhas.length), detalhe: 'Ativos + com apontamento', cor: CORES.primaria },
      { label: 'COM APONTAMENTO', valor: String(comProducao.length), detalhe: 'Registraram produção', cor: CORES.alto },
      { label: 'SEM APONTAMENTO', valor: String(linhas.length - comProducao.length), detalhe: 'Sem produção no período', cor: linhas.length - comProducao.length ? CORES.medio : CORES.alto },
      { label: 'EFICIÊNCIA GERAL', valor: fmtPct(i.eficienciaAplicada), detalhe: 'Consolidado da equipe', cor: corEficiencia(i.eficienciaAplicada) },
    ],
    { colunas: 4, altura: 44 }
  )

  r.espaco(2)

  r.secao(2, 'Tabela de funcionários', 'Dados cadastrais, volume, tempo e eficiências por profissional.')

  r.tabela({
    colunas: [
      { header: 'Nome', width: 140 },
      { header: 'E-mail', width: 150 },
      { header: 'Funções', width: 95 },
      { header: 'Situação', width: 62 },
      { header: 'Dias', width: 30, align: 'right' },
      { header: 'OPs', width: 28, align: 'right' },
      { header: 'Concluídas', width: 56, align: 'right' },
      { header: 'Registradas', width: 58, align: 'right' },
      { header: 'Trabalhado', width: 54, align: 'right' },
      { header: 'Ef. padrão', width: 46, align: 'right' },
      { header: 'Ef. ref.', width: 42, align: 'right' },
      { header: 'Ef. aplic.', width: 46, align: 'right' },
    ],
    linhas: linhas.map(l => {
      const p = l.prod
      return [
        String(l.usuario.nome || '—'),
        String(l.usuario.email || '—'),
        String(l.usuario.funcoes || '—'),
        String(l.usuario.status || '—'),
        { texto: p ? String(p.diasTrabalhados) : '0', align: 'right' },
        { texto: p ? String(p.opsTrabalhadas) : '0', align: 'right' },
        { texto: p ? fmtQtd(p.producaoConcluida) : '0', align: 'right', negrito: !!p },
        { texto: p ? fmtQtd(p.producaoRegistrada) : '0', align: 'right' },
        { texto: p ? fmtHoras(p.tempoTrabalhado) : '—', align: 'right' },
        p ? { ...linhaEficiencia(p.eficienciaTempoPadrao), align: 'right' } : { texto: '—', align: 'right' },
        p ? { ...linhaEficiencia(p.eficienciaTempoReferencia), align: 'right' } : { texto: '—', align: 'right' },
        p ? { ...linhaEficiencia(p.eficienciaTempoAplicado), align: 'right' } : { texto: '—', align: 'right' },
      ]
    }),
    alturaLinha: 13,
    nota: 'A coluna Situação é o status cadastral do usuário. Profissionais com apontamento e sem cadastro ativo aparecem ao final da lista para não distorcer os totais.',
  })

  r.secao(3, 'Observações da equipe', 'Cobertura e distribuição.')

  const semApontamento = linhas.filter(l => !l.prod)

  const leituras = [
    `${comProducao.length} de ${linhas.length} funcionário(s) listados registraram produção no período.`,
    `Tempo trabalhado consolidado da equipe: ${fmtHoras(i.tempoTrabalhado)}.`,
  ]

  if (semApontamento.length) {
    leituras.push(
      `Sem apontamento: ${semApontamento
        .slice(0, 12)
        .map(l => l.usuario.nome)
        .join(', ')}${semApontamento.length > 12 ? '…' : ''}.`
    )
  }

  const produtivo = comProducao
    .slice()
    .sort((a, b) => b.prod.producaoConcluida - a.prod.producaoConcluida)[0]

  if (produtivo) {
    leituras.push(
      `Maior volume individual: ${produtivo.usuario.nome} com ${fmtQtd(produtivo.prod.producaoConcluida)} peças concluídas.`
    )
  }

  r.bullets(leituras)
}

// ══════════════════════════════════════════════════════════════════════════════
// PARTE 15 — RELATÓRIO COMPLETO (TODAS AS PARTES EM UM ÚNICO PDF)
// ══════════════════════════════════════════════════════════════════════════════

/**
 * Monta o mesmo conteúdo das 14 partes em um único documento, com índice,
 * paginação contínua e cada parte abrindo em página própria.
 * Nenhum cálculo novo: reutiliza os construtores das partes.
 */
function parte15(r, ctx) {
  const i = ctx.ind
  const partes = PARTES.filter(p => p.id !== 'completo')

  r.cabecalhoDocumento({
    titulo: 'Relatório completo de produção',
    descricao:
      'Todas as partes dos relatórios de produção reunidas em um único documento, na ordem do índice e com paginação contínua.',
    linhas: [
      { label: 'Estabelecimento', valor: ctx.estabelecimento.nome || 'Não informado' },
      { label: 'CNPJ', valor: ctx.estabelecimento.cnpj || '—' },
      { label: 'Período analisado', valor: `${ctx.periodo.periodoLabel} (${ctx.periodo.tipoLabel})` },
      { label: 'Emissão', valor: ctx.emissao },
      ...(ctx.responsavel ? [{ label: 'Responsável', valor: ctx.responsavel }] : []),
    ],
    destaques: [
      {
        label: 'PRODUÇÃO CONCLUÍDA',
        valor: `${fmtQtd(i.producaoConcluida)} pçs`,
        detalhe:
          i.metaTotal > 0
            ? `${fmtPct(i.percentualMeta)} da meta de ${fmtQtd(i.metaTotal)}`
            : 'Sem meta no período',
        cor: CORES.primaria,
      },
      {
        label: 'EFICIÊNCIA GERAL (APLICADA)',
        valor: fmtPct(i.eficienciaAplicada),
        detalhe: `Padrão ${fmtPct(i.eficienciaPadrao)} · Ref. ${fmtPct(i.eficienciaReferencia)}`,
        cor: corEficiencia(i.eficienciaAplicada),
      },
      {
        label: 'PROFISSIONAIS',
        valor: `${i.profissionaisComProducao} / ${i.profissionaisAtivos}`,
        detalhe: 'Com apontamento / ativos',
        cor: CORES.texto,
      },
      {
        label: 'CONTEÚDO DO DOCUMENTO',
        valor: `${partes.length} partes`,
        detalhe: `${i.opsCount} OPs · ${i.etapasCount} etapas`,
        cor: CORES.texto,
      },
    ],
  })

  r.secao(1, 'Índice do documento', 'A ordem em que as partes aparecem nas páginas seguintes.')

  r.tabela({
    colunas: [
      { header: 'Nº', width: 24, align: 'center' },
      { header: 'Parte', width: 150 },
      { header: 'Conteúdo', width: 426 },
    ],
    linhas: partes.map(p => [
      { texto: String(p.numero).padStart(2, '0'), align: 'center', negrito: true },
      { texto: p.tituloCurto, negrito: true },
      p.descricao,
    ]),
    alturaLinha: 15,
    nota: 'Cada parte também pode ser gerada isoladamente na página de relatórios. Os números deste documento e dos relatórios individuais vêm da mesma consolidação do período.',
  })

  r.caixa({
    titulo: 'Como ler este documento',
    texto:
      'Cada parte abre em página própria, com a faixa de identificação do seu conteúdo e a numeração interna das seções. ' +
      'A ordem segue o índice acima: do resumo executivo às tabelas completas de etapas, OPs e funcionários. ' +
      'A paginação do rodapé é contínua — a última página de uma parte não reinicia a contagem.',
  })

  // Cada parte em página própria, reaproveitando exatamente o construtor do
  // PDF individual (mesmo conteúdo, mesma base de cálculo).
  partes.forEach(parte => {
    r.novaPagina()
    parte.construir(r, ctx)
  })
}

// ══════════════════════════════════════════════════════════════════════════════
// CATÁLOGO DAS PARTES
// ══════════════════════════════════════════════════════════════════════════════

const PARTES = [
  {
    id: 'periodo-resumo',
    numero: 1,
    titulo: 'Identificação do período e resumo executivo',
    tituloCurto: 'Período e resumo executivo',
    descricao:
      'Identificação do estabelecimento e do período, indicadores-síntese, leitura rápida e bloco preparado para análise assistida por IA.',
    arquivo: 'Identificacao-e-Resumo-Executivo',
    construir: parte01,
  },
  {
    id: 'indicadores-qualidade',
    numero: 2,
    titulo: 'Indicadores gerais e qualidade dos dados',
    tituloCurto: 'Indicadores e qualidade dos dados',
    descricao:
      'Volume, tempos, equipe, abrangência e checklist de qualidade da base (cobertura, descartes e duplicidades).',
    arquivo: 'Indicadores-e-Qualidade',
    construir: parte02,
  },
  {
    id: 'comparacao-eficiencias',
    numero: 3,
    titulo: 'Comparação das 3 eficiências',
    tituloCurto: 'Comparação das 3 eficiências',
    descricao:
      'Tempo padrão, tempo referência e tempo aplicado (eficiência geral): decomposição do cálculo, gap entre critérios e leitura.',
    arquivo: 'Comparacao-das-3-Eficiencias',
    construir: parte03,
  },
  {
    id: 'evolucao-diaria',
    numero: 4,
    titulo: 'Evolução diária da produção',
    tituloCurto: 'Evolução diária da produção',
    descricao:
      'Gráfico de barras da produção diária contra a meta, gráfico de linhas das três eficiências e tabela diária completa.',
    arquivo: 'Evolucao-Diaria',
    construir: parte04,
  },
  {
    id: 'desempenho-profissionais',
    numero: 5,
    titulo: 'Desempenho individual dos profissionais',
    tituloCurto: 'Desempenho dos profissionais',
    descricao:
      'Ranking por eficiência geral, volume concluído e registrado, tempo trabalhado e profissionais em faixa crítica.',
    arquivo: 'Desempenho-dos-Profissionais',
    construir: parte05,
  },
  {
    id: 'analise-etapas',
    numero: 6,
    titulo: 'Análise por etapa de produção',
    tituloCurto: 'Análise por etapa',
    descricao:
      'Volume, tempos e eficiências por etapa, com identificação do gargalo e das etapas com referência variável.',
    arquivo: 'Analise-por-Etapa',
    construir: parte06,
  },
  {
    id: 'analise-ops',
    numero: 7,
    titulo: 'Análise das ordens de produção',
    tituloCurto: 'Análise das OPs',
    descricao:
      'Panorama das OPs movimentadas, percentual de conclusão, situação e eficiência por ordem de produção.',
    arquivo: 'Analise-das-OPs',
    construir: parte07,
  },
  {
    id: 'metas-produtividade',
    numero: 8,
    titulo: 'Metas e produtividade',
    tituloCurto: 'Metas e produtividade',
    descricao:
      'Cumprimento da meta do período, aderência diária, produtividade por profissional presente e leitura de risco.',
    arquivo: 'Metas-e-Produtividade',
    construir: parte08,
  },
  {
    id: 'diagnostico-gerencial',
    numero: 9,
    titulo: 'Diagnóstico gerencial',
    tituloCurto: 'Diagnóstico gerencial',
    descricao:
      'Achados objetivos classificados por severidade, OPs com entrega vencida e indicadores de atenção.',
    arquivo: 'Diagnostico-Gerencial',
    construir: parte09,
  },
  {
    id: 'conclusao-executiva',
    numero: 10,
    titulo: 'Conclusão executiva',
    tituloCurto: 'Conclusão executiva',
    descricao:
      'Síntese narrativa do período, recomendações derivadas dos achados e resumo dos números que sustentam a decisão.',
    arquivo: 'Conclusao-Executiva',
    construir: parte10,
  },
  {
    id: 'tabela-etapas',
    numero: 11,
    titulo: 'Tabela completa por etapa',
    tituloCurto: 'Tabela completa por etapa',
    descricao:
      'Todos os campos calculados por etapa: produção, tempos, profissionais, OPs, registros e as três eficiências.',
    arquivo: 'Tabela-Completa-por-Etapa',
    construir: parte11,
  },
  {
    id: 'metodologia-validacao',
    numero: 12,
    titulo: 'Metodologia e validação dos totais',
    tituloCurto: 'Metodologia e validação',
    descricao:
      'Regras oficiais de cálculo, reconciliação entre agrupamentos (dias, OPs, etapas, profissionais) e parâmetros da execução.',
    arquivo: 'Metodologia-e-Validacao',
    construir: parte12,
  },
  {
    id: 'tabela-ops-status',
    numero: 13,
    titulo: 'Tabela completa das OPs e seus status',
    tituloCurto: 'Tabela das OPs e status',
    descricao:
      'Todas as OPs cadastradas com status, cliente, quantidade, datas, produção do período e percentual de conclusão.',
    arquivo: 'Tabela-de-OPs-e-Status',
    construir: parte13,
  },
  {
    id: 'tabela-funcionarios',
    numero: 14,
    titulo: 'Tabela dos funcionários',
    tituloCurto: 'Tabela dos funcionários',
    descricao:
      'Quadro completo de funcionários com dados cadastrais, volume, tempo trabalhado e eficiências individuais.',
    arquivo: 'Tabela-de-Funcionarios',
    construir: parte14,
  },
  {
    id: 'completo',
    numero: 15,
    titulo: 'Relatório completo — todas as partes',
    tituloCurto: 'Relatório completo',
    descricao:
      'As 14 partes reunidas em um único PDF, com índice, cada parte abrindo em página própria e paginação contínua.',
    arquivo: 'Relatorio-Completo',
    construir: parte15,
  },
]

function listarPartes() {
  return PARTES.map(p => ({
    id: p.id,
    numero: p.numero,
    titulo: p.titulo,
    descricao: p.descricao,
    arquivo: p.arquivo,
  }))
}

// ══════════════════════════════════════════════════════════════════════════════
// ORQUESTRAÇÃO
// ══════════════════════════════════════════════════════════════════════════════

function nomeArquivoParte(ctx, parte) {
  const bruto = ctx.periodo.periodoLabel
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

  return `LinhaTex_${String(parte.numero).padStart(2, '0')}_${parte.arquivo}_${bruto}.pdf`
}

async function gerarParte(cnpj, parteId, params = {}) {
  const parte = PARTES.find(p => p.id === parteId)

  if (!parte) {
    const erro = new Error(`Relatório "${parteId}" não encontrado.`)
    erro.statusCode = 404
    throw erro
  }

  const ctx = await montarContexto(cnpj, params)
  ctx.responsavel = params.responsavelEmissao || null

  const r = criarRelatorio({
    titulo: `${parte.numero}. ${parte.tituloCurto}`,
    numeroParte: parte.numero,
    subtitulo: parte.descricao,
    empresa: ctx.estabelecimento.nome || 'Linha Tex',
    cnpj: ctx.estabelecimento.cnpj || cnpj,
    periodoLabel: ctx.periodo.periodoLabel,
    tipoLabel: ctx.periodo.tipoLabel,
    emissao: `Emitido em ${ctx.emissao}`,
    responsavel: ctx.responsavel,
  })

  parte.construir(r, ctx)

  const pdf = await r.fechar()

  return {
    pdf,
    nomeArquivo: nomeArquivoParte(ctx, parte),
    parte: { id: parte.id, numero: parte.numero, titulo: parte.titulo },
  }
}

module.exports = {
  PARTES,
  listarPartes,
  montarContexto,
  gerarParte,
  montarDiagnosticos,
  montarPayloadIA,
  montarQualidade,
}
