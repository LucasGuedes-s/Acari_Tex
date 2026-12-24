const { GoogleGenAI } = require('@google/genai')

function indicadoresCenario(r) {
  return {
    minutos: r.duracaoMinutos,
    eficienciaOrigemSemRealocacao: r.antes?.eficienciaOrigem,
    eficienciaDestinoSemRealocacao: r.antes?.eficienciaDestino,
    eficienciaGeralSemRealocacao: r.antes?.eficienciaGeral,
    origemSemEquipe: r.origemSemEquipe,
    pendenteOrigem: r.pendenteOrigem,
    historicoNaOrigem: r.eficienciaOrigem,
    historicoNoDestino: r.eficienciaDestino,
    eficienciaIndividualPrevistaOrigem: r.eficienciaIndividualPrevistaOrigem,
    eficienciaIndividualPrevistaDestino: r.eficienciaIndividualPrevistaDestino,
    eficienciaGeralEstimada: r.depois.eficienciaGeral,
    variacaoGeralPp: r.deltaGeralPp,
    variacaoOrigemPp: r.deltaOrigemPp,
    variacaoDestinoPp: r.deltaDestinoPp,
    riscoGargaloOrigem: r.riscoGargalo,
    confianca: r.confianca,
  }
}

// Os códigos valem apenas para esta requisição. A ordem vem do simulador.
function indicadores(resultado, cenarios) {
  const { resumo, etapaPrioritaria: etapa, recomendacao: r } = resultado
  const motivos = new Map()
  // Os motivos são categorias fixas do serviço. Não enviar as fichas dos profissionais.
  for (const { motivo } of (r ? [] : resultado.profissionaisDescartados || [])) {
    if (motivo === 'sem produção no dia-base (presença não confirmada)') continue
    const descricao = motivo === 'sem produção válida registrada na etapa de destino'
      ? 'sem experiência registrada na etapa de destino'
      : motivo
    motivos.set(descricao, (motivos.get(descricao) || 0) + 1)
  }
  return {
    eficienciaGeralAtualDaFabrica: resultado.previsao?.foraDoExpediente ? undefined : resumo.eficienciaGeralAtual,
    foraDoExpediente: resultado.previsao?.foraDoExpediente,
    situacao: resultado.prioridadeStatus.status,
    motivoSemRecomendacao: r ? undefined : resultado.mensagem,
    equipe: etapa && !r ? {
      elegiveis: resultado.profissionaisElegiveis?.length ?? 0,
      excluidosPorMotivo: Object.fromEntries(motivos),
    } : undefined,
    destino: etapa ? {
      escolhaManual: !!etapa.selecionadaManualmente,
      classificacao: etapa.classificacao,
      eficiencia: etapa.eficienciaAtual,
      pendente: etapa.metaPendente,
    } : null,
    cenarios: Object.fromEntries(cenarios.map((op, i) => [`P${i}`, indicadoresCenario(op)])),
  }
}

async function consultarGemini(dados, apiKey) {
  const ai = new GoogleGenAI({ apiKey, httpOptions: { timeout: 15000 } })
  const codigos = Object.keys(dados.cenarios)
  const resposta = await ai.models.generateContent({
    model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    contents: JSON.stringify(dados),
    config: {
      systemInstruction: codigos.length ? [
        'Escreva uma única frase em português brasileiro, com até 20 palavras, sem Markdown, sobre o impacto da transferência no fluxo.',
        'Compare as projeções com e sem realocação no mesmo intervalo. Se houver saldo na origem e ela ficar sem equipe, destaque a interrupção da produção futura.',
        'Caso contrário, explique o principal benefício ou risco indicado pela simulação. Não comente a confiança, a seleção manual ou a confirmação.',
        'A escolha manual indica apenas a etapa de destino. Nenhuma transferência foi confirmada.',
        'Os nomes, as etapas, a duração e os números serão exibidos separadamente. Omita códigos, nomes e números no texto.',
        'Não invente causas, não garanta resultados e não sugira esperar por outros profissionais.',
      ].join(' ') : [
        'Explique a análise de produção ao supervisor em português brasileiro, em até 90 palavras, sem Markdown.',
        'Use apenas os dados fornecidos. Diga etapa de origem e etapa de destino. Não invente causas, números ou nomes.',
        'Diferencie estimativas de resultados realizados. Pp significa pontos percentuais.',
        'A eficiência geral é da fábrica inteira. Nunca a atribua a uma etapa. Omita indicadores ausentes.',
        'Explique o ganho esperado, a confiança e o risco na origem quando disponíveis.',
        'Sem recomendação, comece pelo motivo informado pelo sistema. Não sugira transferência nem fale em simulação nula ou dados ausentes na origem.',
        'Se ninguém for elegível, explique apenas as contagens informadas. Omita o dia-base e a presença dos profissionais.',
        'Se houver profissionais sem experiência registrada, escreva exatamente "Sobre a equipe, N profissionais não possuem histórico de experiência registrada nessa etapa." Substitua N pela contagem informada. Para uma pessoa, use "Sobre a equipe, 1 profissional não possui histórico de experiência registrada nessa etapa."',
        'Termine com uma ação prática ligada ao motivo informado. Não presuma que há realocações em andamento.',
        'Nunca afirme que uma ação foi executada.',
      ].join(' '),
      temperature: 0.2,
      maxOutputTokens: 2048,
      ...(codigos.length ? {
        responseMimeType: 'application/json',
        responseJsonSchema: {
          type: 'object',
          properties: Object.fromEntries(codigos.map(id => [id, { type: 'string' }])),
          required: codigos,
        },
      } : {}),
    },
  })
  return resposta.text?.trim()
}

const aguardando = new Set()

async function explicar(cnpj, resultado, consultar = consultarGemini) {
  const apiKey = process.env.GEMINI_API_KEY?.trim()
  if (!apiKey) return { aviso: 'A análise por IA ainda não foi configurada no servidor.' }
  if (aguardando.has(cnpj)) return { aviso: 'A análise por IA já está em andamento. Tente novamente em instantes.' }
  aguardando.add(cnpj)
  try {
    const cenarios = resultado.recomendacao ? [resultado.recomendacao] : []
    const texto = await consultar(indicadores(resultado, cenarios), apiKey)
    if (texto && cenarios.length) {
      const motivos = JSON.parse(texto)
      const opcoes = cenarios.map((op, i) => {
        const motivo = motivos[`P${i}`]
        if (typeof motivo !== 'string' || !motivo.trim()) throw Error('Justificativa ausente')
        return {
          funcionario: op.funcionario,
          origem: op.etapaOrigem,
          destino: op.etapaDestino,
          minutos: op.duracaoMinutos,
          ganho: op.deltaGeralPp,
          impactoOrigem: op.deltaOrigemPp,
          impactoDestino: op.deltaDestinoPp,
          confianca: op.confianca,
          riscoGargalo: op.riscoGargalo,
          motivo: motivo.trim(),
        }
      })
      return { opcoes }
    }
    if (texto) return { texto }
  } catch (erro) {
    console.warn('Falha na análise por IA', erro.status || 'indisponível')
  } finally {
    setTimeout(() => aguardando.delete(cnpj), 15000).unref()
  }
  return { aviso: 'A IA não respondeu. Os cálculos da simulação continuam disponíveis.' }
}

module.exports = { explicar }
