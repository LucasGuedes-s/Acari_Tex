/**
 * inteligenciaProdutivaService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Motor da Inteligência Produtiva do Linha Tex.
 *
 * Responde: "quais profissionais podem ser realocados agora, para qual etapa,
 * por quanto tempo, e qual o impacto estimado na eficiência da fábrica?"
 *
 * REGRAS REUTILIZADAS (não há segunda fórmula de eficiência):
 *   - utils/producaoCalculos.js → `resolverSAMPorProducao` (Tempo de Referência
 *     da OP → do profissional/etapa → Tempo Padrão da etapa) e
 *     `calcularEficienciaExata` / `calcularEficiencia`.
 *   - SAM escolhido com `usarMenorTempo: true`, a MESMA regra dos relatórios
 *     de produção (Services/relatorioProducaoService.js).
 *   - Datas e dia da produção com `diaDaProducao` / `dateToSP` (fuso SP).
 *   - Jornada = Estabelecimento.tempo_de_producao (minutos/dia, 480 se vazio),
 *     a mesma usada por OP.services.js, Relatorios.services.js e
 *     slidesProducaoService.js.
 *
 * O QUE ESTE MÓDULO NÃO FAZ:
 *   - não grava/edita Producao;
 *   - não altera a etapa do funcionário;
 *   - não cria recomendações sem base: sem ganho estimado, retorna
 *     `recomendacao: null`.
 *
 * Eficiência geral NUNCA é média de percentuais: é sempre
 * Σ(produção ponderada) × 100 ÷ Σ(tempo trabalhado), agregada por totais.
 */

const { Prisma } = require('@prisma/client')
const modeloRitmo = require('./modeloRitmo')
const { obterModelo } = require('./registroModeloRitmo')
const { carregarResumos, agregarProducoes } = require('./resumoDiarioService')

const {
  dateToSP,
  diaDaProducao,
  montarEtapasFinaisPorOp,
  analisarLancamentos,
  calcularEficiencia,
  calcularEficienciaExata,
  resolverSAMPorProducao,
  agruparReferenciasPorEtapa,
  calcularCapacidade,
  tempoTrabalhadoDoLancamento,
  removerProducoesDuplicadas,
  round2,
  rangeConsultaAmpliada,
} = require('../utils/producaoCalculos')

const prisma = require('../config/prisma')

// ══════════════════════════════════════════════════════════════════════════════
// CONSTANTES
// ══════════════════════════════════════════════════════════════════════════════

const FUSO_SP = 'America/Sao_Paulo'
const JORNADA_PADRAO_MIN = 480
const DIAS_HISTORICO_PADRAO = 30
const DIAS_HISTORICO_MAX = 120

const MODOS_TEMPO = Object.freeze({
  DIA_INTEIRO: 'dia_inteiro',
  RESTANTE: 'restante',
  PERSONALIZADO: 'personalizado',
})

const DURACOES_SUGERIDAS = [30, 60, 120, 180]

/** Ganho mínimo (pontos percentuais) para considerar a realocação vantajosa. */
const GANHO_MINIMO_PP = 0.05
/** Janela (ms) em que uma realocação confirmada pode ser revertida. */
const JANELA_REVERSAO_MS = 24 * 60 * 60 * 1000
/** Janela (ms) em que períodos já encerrados são reavaliados após o término. */
const JANELA_REAVALIACAO_MS = 7 * 24 * 60 * 60 * 1000
/** Realocações criadas há mais tempo que isto ficam fora do fechamento. */
const JANELA_FECHAMENTO_DIAS = 30
/** Máximo de realocações lidas por fechamento (mais recentes primeiro). */
const LIMITE_FECHAMENTO_REGISTROS = 200
/** Queda tolerada na etapa de origem antes de penalizar a recomendação. */
const QUEDA_TOLERADA_ORIGEM_PP = 10
/** Pesos da priorização de etapas (documentados na resposta da API). */
const PESOS_PRIORIDADE = Object.freeze({
  eficiencia: 0.45,
  risco: 0.30,
  equipe: 0.15,
  cobertura: 0.10,
})

const STATUS_OP_EM_ANDAMENTO = 'em_progresso'

// ══════════════════════════════════════════════════════════════════════════════
// HORAS / JANELA DE TRABALHO
// ══════════════════════════════════════════════════════════════════════════════

/** "HH:MM" | "HH:MM:SS" | número → minutos desde 00:00 (null se inválido). */
function minutosDaHora(valor) {
  if (valor == null || valor === '') return null

  if (typeof valor === 'number' && Number.isFinite(valor)) {
    return Math.max(0, Math.min(24 * 60, Math.round(valor * 60)))
  }

  const texto = String(valor).trim()
  const match = texto.match(/^(\d{1,2}):(\d{2})/)
  if (!match) return null

  const horas = Number(match[1])
  const minutos = Number(match[2])
  if (!Number.isFinite(horas) || !Number.isFinite(minutos)) return null
  if (horas < 0 || horas > 24 || minutos < 0 || minutos > 59) return null

  return horas * 60 + minutos
}

function minutosDaProducao(prod) {
  const pelaHora = minutosDaHora(prod?.hora_registro)
  if (pelaHora != null) return pelaHora
  return minutosDaHora(prod?.horaNumero)
}

/** Minutos desde 00:00 no fuso de São Paulo, agora. */
function agoraEmSaoPaulo(agora = new Date()) {
  const partes = new Intl.DateTimeFormat('en-GB', {
    timeZone: FUSO_SP,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(agora)

  const hora = Number(partes.find(p => p.type === 'hour')?.value || 0)
  const minuto = Number(partes.find(p => p.type === 'minute')?.value || 0)

  return { dia: dateToSP(agora), minutos: hora * 60 + minuto }
}

function formatarHora(minutos) {
  const total = Math.max(0, Math.round(Number(minutos) || 0))
  const h = Math.floor(total / 60) % 24
  const m = total % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

function formatarDuracao(minutos) {
  const total = Math.max(0, Math.round(Number(minutos) || 0))
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h && m) return `${h}h${String(m).padStart(2, '0')}min`
  if (h) return `${h}h`
  return `${m}min`
}

const DIAS_SEMANA = [
  'domingo',
  'segunda-feira',
  'terça-feira',
  'quarta-feira',
  'quinta-feira',
  'sexta-feira',
  'sábado',
]

/** "YYYY-MM-DD" → 0 (domingo) … 6 (sábado). */
function diaDaSemana(diaISO) {
  const [ano, mes, dia] = String(diaISO || '').split('-').map(Number)
  if (!ano || !mes || !dia) return null
  return new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay()
}

/** "YYYY-MM-DD" + N dias → "YYYY-MM-DD". */
function somarDias(diaISO, dias) {
  const [ano, mes, dia] = String(diaISO).split('-').map(Number)
  const data = new Date(Date.UTC(ano, mes - 1, dia))
  data.setUTCDate(data.getUTCDate() + dias)
  return data.toISOString().slice(0, 10)
}

/** "YYYY-MM-DD" → "DD/MM/YYYY". */
function formatarDataCurta(diaISO) {
  if (!diaISO) return ''
  const [ano, mes, dia] = String(diaISO).split('-')
  if (!ano || !mes || !dia) return ''
  return `${dia}/${mes}/${ano}`
}

/**
 * Resolve o EXPEDIENTE DE REFERÊNCIA da fábrica.
 *
 * O schema do estabelecimento não guarda abertura/fechamento (só
 * `tempo_de_producao` = jornada em minutos). Por isso a referência de
 * funcionamento é reconstruída a partir do histórico real de apontamentos:
 *   - abertura típica de cada dia da semana = menor hora apontada naquele dia
 *     da semana dentro do período histórico analisado;
 *   - fechamento = abertura + jornada cadastrada no estabelecimento.
 *
 * Dia da semana SEM apontamento no histórico é tratado como dia SEM
 * expediente: nada é previsto para madrugada, domingo/feriado sem registro.
 *
 * Retorna também o próximo expediente disponível quando a fábrica está
 * fechada. Se não houver nenhum apontamento no histórico, `conhecido` é false
 * e a janela cai no comportamento derivado do dia-base.
 */
function resolverExpedienteReferencia({
  producoesHistorico = [],
  hoje,
  agoraMinutos = 0,
  jornadaMinutos = JORNADA_PADRAO_MIN,
} = {}) {
  const jornada = Number(jornadaMinutos) > 0 ? Number(jornadaMinutos) : JORNADA_PADRAO_MIN

  const aberturas = new Map()
  for (const prod of producoesHistorico || []) {
    if (!(Number(prod.quantidade_pecas) > 0)) continue
    const dia = diaDaProducao(prod.data_inicio)
    if (!dia) continue
    const minuto = minutosDaProducao(prod)
    if (minuto == null) continue
    const semana = diaDaSemana(dia)
    if (semana == null) continue
    const atual = aberturas.get(semana)
    if (atual == null || minuto < atual) aberturas.set(semana, minuto)
  }

  if (!aberturas.size || !hoje) {
    return {
      conhecido: false,
      dentroDoExpediente: null,
      dia: hoje || null,
      aberturaMin: null,
      fechamentoMin: null,
      diasAdiante: null,
      diaSemana: hoje ? diaDaSemana(hoje) : null,
      origem: 'sem_historico',
    }
  }

  const semanaHoje = diaDaSemana(hoje)
  const aberturaHoje = aberturas.has(semanaHoje) ? aberturas.get(semanaHoje) : null
  const fechamentoHoje = aberturaHoje != null ? aberturaHoje + jornada : null

  if (aberturaHoje != null && agoraMinutos >= aberturaHoje && agoraMinutos < fechamentoHoje) {
    return {
      conhecido: true,
      dentroDoExpediente: true,
      dia: hoje,
      aberturaMin: aberturaHoje,
      fechamentoMin: fechamentoHoje,
      diasAdiante: 0,
      diaSemana: semanaHoje,
      origem: 'historico_dia_semana',
    }
  }

  // Fábrica fechada: procura o próximo dia da semana com expediente no
  // histórico (até 7 dias). Não presume trabalho em dia sem registro.
  for (let offset = 0; offset <= 7; offset += 1) {
    const semana = (semanaHoje + offset) % 7
    if (!aberturas.has(semana)) continue
    const abertura = aberturas.get(semana)
    if (offset === 0 && agoraMinutos >= abertura) continue

    return {
      conhecido: true,
      dentroDoExpediente: false,
      dia: somarDias(hoje, offset),
      aberturaMin: abertura,
      fechamentoMin: abertura + jornada,
      diasAdiante: offset,
      diaSemana: semana,
      origem: 'historico_dia_semana',
    }
  }

  return {
    conhecido: true,
    dentroDoExpediente: false,
    dia: hoje,
    aberturaMin: null,
    fechamentoMin: null,
    diasAdiante: null,
    diaSemana: semanaHoje,
    origem: 'historico_dia_semana',
  }
}

/**
 * Resolve a janela de trabalho usada na análise.
 *
 * `expediente` vem de `resolverExpedienteReferencia`:
 *   - DENTRO do expediente → janela de hoje (abertura → fechamento);
 *   - FORA do expediente → a análise NÃO é bloqueada: a janela passa a ser o
 *     PRÓXIMO expediente disponível, e `foraDoExpediente` sinaliza a previsão;
 *   - sem expediente de referência (histórico vazio) → comportamento derivado
 *     do dia-base (1º apontamento / início típico / agora + jornada).
 *
 * `intervaloMinutos` é opcional (não existe campo no banco): é descontado UMA
 * vez da janela disponível, dentro do expediente considerado.
 */
function resolverJanelaTurno({
  modoTempo = MODOS_TEMPO.RESTANTE,
  minutos = null,
  agoraMinutos = 0,
  producoesDoDia = [],
  inicioTipicoMin = null,
  jornadaMinutos = JORNADA_PADRAO_MIN,
  intervaloMinutos = 0,
  expediente = null,
} = {}) {
  const jornada = Number(jornadaMinutos) > 0 ? Number(jornadaMinutos) : JORNADA_PADRAO_MIN
  const intervalo = Math.max(0, Number(intervaloMinutos) || 0)
  const referencia = expediente && expediente.conhecido ? expediente : null

  let inicioTurno
  let fimTurno
  let restanteTurno
  let foraDoExpediente
  let diaConsiderado = expediente?.dia || null
  const diasAdiante = expediente?.diasAdiante ?? null

  if (referencia && referencia.aberturaMin != null && referencia.dentroDoExpediente === false) {
    // Fábrica fechada: previsão para o PRÓXIMO expediente (turno inteiro).
    inicioTurno = referencia.aberturaMin
    fimTurno = referencia.fechamentoMin
    restanteTurno = Math.max(0, fimTurno - inicioTurno)
    foraDoExpediente = true
  } else if (referencia && referencia.aberturaMin != null) {
    // Dentro do expediente: só o que resta do turno é utilizável.
    inicioTurno = referencia.aberturaMin
    fimTurno = referencia.fechamentoMin
    restanteTurno = Math.max(0, fimTurno - agoraMinutos)
    foraDoExpediente = restanteTurno <= 0
  } else {
    const horas = (producoesDoDia || [])
      .map(minutosDaProducao)
      .filter(m => m != null && Number.isFinite(m))

    const inicioDia = horas.length ? Math.min(...horas) : null
    inicioTurno = inicioDia != null
      ? inicioDia
      : inicioTipicoMin != null
        ? inicioTipicoMin
        : agoraMinutos

    fimTurno = inicioTurno + jornada
    restanteTurno = Math.max(0, fimTurno - agoraMinutos)
    foraDoExpediente = restanteTurno <= 0
    diaConsiderado = diaConsiderado || null
  }

  // "Até o fim do expediente" com a fábrica fechada = próximo turno inteiro.
  let solicitada
  if (modoTempo === MODOS_TEMPO.DIA_INTEIRO) {
    solicitada = jornada
  } else if (modoTempo === MODOS_TEMPO.PERSONALIZADO) {
    solicitada = Number(minutos)
  } else {
    solicitada = foraDoExpediente ? jornada : restanteTurno
  }

  if (!Number.isFinite(solicitada) || solicitada <= 0) {
    solicitada = 0
  }

  // Nenhum modo ultrapassa o expediente considerado; o intervalo reduz o que
  // sobra (pausas/refeição não geram produção prevista).
  const limite = foraDoExpediente ? Math.min(jornada, restanteTurno) : restanteTurno
  const disponivelTurno = Math.max(0, Math.min(solicitada, limite) - intervalo)

  return {
    modoTempo,
    inicioTurno,
    fimTurno,
    inicioTurnoLabel: formatarHora(inicioTurno),
    fimTurnoLabel: formatarHora(fimTurno),
    agoraLabel: formatarHora(agoraMinutos),
    restanteTurnoMin: Math.round(restanteTurno),
    intervaloMinutos: intervalo,
    duracaoSolicitadaMin: Math.round(solicitada),
    duracaoDisponivelMin: Math.round(disponivelTurno),
    dentroDoExpediente: !foraDoExpediente && restanteTurno > 0,
    foraDoExpediente,
    expedienteConhecido: !!referencia && referencia.aberturaMin != null,
    diaConsiderado,
    diaConsideradoLabel: formatarDataCurta(diaConsiderado),
    diasAdiante,
    limiteExpedienteMin: Math.round(limite),
    limitadaPeloExpediente: solicitada > limite,
    previsao: {
      foraDoExpediente,
      diaConsiderado,
      diaConsideradoLabel: formatarDataCurta(diaConsiderado),
      diasAdiante,
      abertura: formatarHora(inicioTurno),
      fechamento: formatarHora(fimTurno),
      intervaloMinutos: intervalo,
      aviso: foraDoExpediente
        ? `Fora do horário de expediente. Esta análise é uma previsão para o próximo ` +
          `período de funcionamento (${formatarDataCurta(diaConsiderado)}, ` +
          `${formatarHora(inicioTurno)}–${formatarHora(fimTurno)}` +
          `${intervalo > 0 ? `, descontando ${intervalo} min de intervalo` : ''}).`
        : null,
    },
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// ESTATÍSTICA / CONFIANÇA
// ══════════════════════════════════════════════════════════════════════════════

function media(valores) {
  if (!valores.length) return 0
  return valores.reduce((soma, valor) => soma + valor, 0) / valores.length
}

function desvioPadrao(valores) {
  if (valores.length < 2) return 0
  const m = media(valores)
  const variancia = valores.reduce((soma, valor) => soma + (valor - m) ** 2, 0) / (valores.length - 1)
  return Math.sqrt(variancia)
}

/**
 * Nível de confiança de um perfil histórico.
 *   alta          → muitos registros, vários dias e desempenho estável
 *   intermediaria → histórico razoável
 *   baixa         → poucas observações ou desempenho muito variável
 */
function classificarConfianca({ registros = 0, dias = 0, variacao = 0 } = {}) {
  if (registros >= 20 && dias >= 5 && variacao <= 0.25) return 'alta'
  if (registros >= 8 && dias >= 3) return 'intermediaria'
  return 'baixa'
}

// ══════════════════════════════════════════════════════════════════════════════
// PERFIS HISTÓRICOS (profissional × etapa e etapa)
// ══════════════════════════════════════════════════════════════════════════════

function novoAcumulador() {
  return {
    registros: 0,
    producao: 0,
    ponderada: 0,
    tempo: 0,
    dias: new Map(),
  }
}

function fecharAcumulador(acumulador) {
  const eficienciaExata = calcularEficienciaExata({
    producaoPonderada: acumulador.ponderada,
    tempoTrabalhado: acumulador.tempo,
  })

  const eficienciasDia = [...acumulador.dias.values()].filter(v => Number.isFinite(v) && v > 0)
  const m = media(eficienciasDia)
  const desvio = desvioPadrao(eficienciasDia)
  const variacao = m > 0 ? desvio / m : 0

  return {
    registros: acumulador.registros,
    producao: acumulador.producao,
    tempoTrabalhado: round2(acumulador.tempo),
    producaoPonderada: round2(acumulador.ponderada),
    eficiencia: Math.round(eficienciaExata * 10) / 10,
    // Ritmo = tempo ponderado por minuto trabalhado. É a taxa usada nas
    // simulações; dividir a eficiência por 100 dá exatamente o mesmo número.
    ritmo: acumulador.tempo > 0 ? acumulador.ponderada / acumulador.tempo : 0,
    tempoPorPeca: acumulador.producao > 0 ? acumulador.tempo / acumulador.producao : 0,
    dias: acumulador.dias.size,
    variacao: round2(variacao),
    confianca: classificarConfianca({
      registros: acumulador.registros,
      dias: acumulador.dias.size,
      variacao,
    }),
  }
}

// Converte Map<chave, acumulador> em Map<chave, perfil>.
function converterPerfis(mapa) {
  const saida = new Map()
  for (const [chave, acumulador] of mapa) {
    const dias = new Map()
    for (const [dia, valores] of acumulador.dias) {
      dias.set(dia, calcularEficienciaExata({
        producaoPonderada: valores.ponderada,
        tempoTrabalhado: valores.tempo,
      }))
    }
    const perfil = fecharAcumulador({ ...acumulador, dias })
    perfil.diario = acumulador.dias
    saida.set(chave, perfil)
  }
  return saida
}

/**
 * Calcula o perfil histórico de cada profissional em cada etapa e de cada
 * etapa como um todo.
 *
 * @param {Object} params
 * @param {Array} params.producoes   Lançamentos já deduplicados (com etapa)
 * @param {Map}   params.referenciasPorEtapa Map<id_da_funcao, TempoReferencia[]>
 * @returns {{ porFuncionario: Map, porEtapa: Map }}
 */
function calcularPerfisHistoricos({ producoes = [], referenciasPorEtapa = new Map() } = {}) {
  const porFuncionario = new Map()
  const porEtapa = new Map()

  for (const prod of producoes) {
    const quantidade = Number(prod.quantidade_pecas) || 0
    if (quantidade <= 0) continue

    const email = prod.id_funcionario
    const etapaId = prod.id_da_funcao
    if (!email || etapaId == null) continue

    const tempoPadrao = Number(prod.producao_etapa?.tempo_padrao) || 0
    const dia = diaDaProducao(prod.data_inicio)

    const samRes = resolverSAMPorProducao({
      refs: referenciasPorEtapa.get(etapaId) || [],
      funcionarioEmail: email,
      idOp: prod.id_da_op,
      dataProducao: dia,
      tempoPadrao,
      // Mesma regra dos relatórios: menor tempo válido (padrão × referência).
      usarMenorTempo: true,
    })

    const sam = Number(samRes?.tempo) || 0
    if (sam <= 0) continue

    const tempo = tempoTrabalhadoDoLancamento(prod)
    const ponderada = quantidade * sam

    if (!porFuncionario.has(email)) porFuncionario.set(email, { porEtapa: new Map() })
    const func = porFuncionario.get(email)
    if (!func.porEtapa.has(etapaId)) func.porEtapa.set(etapaId, novoAcumulador())
    const funcEtapa = func.porEtapa.get(etapaId)

    if (!porEtapa.has(etapaId)) porEtapa.set(etapaId, novoAcumulador())
    const etapa = porEtapa.get(etapaId)

    for (const alvo of [funcEtapa, etapa]) {
      alvo.registros += 1
      alvo.producao += quantidade
      alvo.ponderada += ponderada
      alvo.tempo += tempo

      const atual = alvo.dias.get(dia) || { ponderada: 0, tempo: 0 }
      atual.ponderada += ponderada
      atual.tempo += tempo
      alvo.dias.set(dia, atual)
    }
  }

  const converter = converterPerfis

  const porFuncionarioFinal = new Map()
  for (const [email, dados] of porFuncionario) {
    porFuncionarioFinal.set(email, { porEtapa: converter(dados.porEtapa) })
  }

  return { porFuncionario: porFuncionarioFinal, porEtapa: converter(porEtapa) }
}

/**
 * Mesmos perfis de calcularPerfisHistoricos, montados a partir dos resumos
 * diários gravados no banco (produção já ponderada pelo SAM do lançamento).
 */
function montarPerfisDosResumos(resumos = []) {
  const porFuncionario = new Map()
  const porEtapa = new Map()

  const acumular = (alvo, { dia, quantidade, ponderada, tempo, registros }) => {
    alvo.registros += registros
    alvo.producao += quantidade
    alvo.ponderada += ponderada
    alvo.tempo += tempo
    const atual = alvo.dias.get(dia) || { ponderada: 0, tempo: 0 }
    atual.ponderada += ponderada
    atual.tempo += tempo
    alvo.dias.set(dia, atual)
  }

  for (const linha of resumos) {
    const quantidade = Number(linha.producao) || 0
    if (quantidade <= 0) continue
    const email = linha.funcionarioEmail
    const etapaId = linha.etapaId
    if (!email || etapaId == null) continue
    const dados = {
      dia: linha.dia,
      quantidade,
      ponderada: Number(linha.producaoPonderada) || 0,
      tempo: Number(linha.tempoTrabalhado) || 0,
      registros: Number(linha.registros) || 0,
    }
    if (!porFuncionario.has(email)) porFuncionario.set(email, { porEtapa: new Map() })
    const func = porFuncionario.get(email)
    if (!func.porEtapa.has(etapaId)) func.porEtapa.set(etapaId, novoAcumulador())
    acumular(func.porEtapa.get(etapaId), dados)

    if (!porEtapa.has(etapaId)) porEtapa.set(etapaId, novoAcumulador())
    acumular(porEtapa.get(etapaId), dados)
  }

  const converter = converterPerfis

  const porFuncionarioFinal = new Map()
  for (const [email, dados] of porFuncionario) {
    porFuncionarioFinal.set(email, { porEtapa: converter(dados.porEtapa) })
  }

  return { porFuncionario: porFuncionarioFinal, porEtapa: converter(porEtapa) }
}

// ══════════════════════════════════════════════════════════════════════════════
// ESTADO ATUAL (dia-base)
// ══════════════════════════════════════════════════════════════════════════════

// Um tempo cadastrado na OP não pode encurtar a soma das operações necessárias.
function tempoDoRoteiro(op, etapas) {
  const cadastrado = Number(op?.tempo_padrao) || 0
  let soma = 0
  for (const e of op?.etapas || []) {
    const tempo = etapas.get(e.id_da_funcao)?.tempoPadrao
    if (!(tempo > 0)) return cadastrado || null
    soma += tempo
  }
  return Math.max(cadastrado, soma) || null
}

function finaisDasOrdens(ordens, etapas, pecaFinal) {
  const mapa = new Map(etapas.map(e => [e.idEtapa, e]))
  return montarEtapasFinaisPorOp({
    opsComEtapas: ordens.map(op => ({
      ...op,
      etapas: (op.etapas || []).map(e => ({ ...e, etapa: mapa.get(e.id_da_funcao) })),
    })),
    pecaFinalConfigurada: pecaFinal,
  })
}

// A mesma contagem do Dashboard, inclusive estornos e dias úteis sem produção.
// Calculada uma vez por análise, independentemente do número de sugestões.
// Conclusões diárias (peças prontas) calculadas a partir dos resumos diários.
function conclusoesDosResumos(resumos = [], finais) {
  const porDia = new Map()
  for (const linha of resumos) {
    const quantidade = Number(linha.producao) || 0
    if (quantidade <= 0) continue
    const dia = linha.dia
    if (!porDia.has(dia)) {
      porDia.set(dia, { data: dia, producao: 0, producaoConcluida: 0, funcionarios: new Set() })
    }
    const atual = porDia.get(dia)
    atual.funcionarios.add(linha.funcionarioEmail)
    const etapasFinais = finais.get(Number(linha.opId))
    if (etapasFinais?.has(Number(linha.etapaId))) atual.producaoConcluida += quantidade
  }
  return [...porDia.values()].map(d => ({
    data: d.data,
    producao: d.producao,
    producaoConcluida: d.producaoConcluida,
    funcionarios: d.funcionarios.size,
    profissionais: d.funcionarios.size,
  }))
}

function referenciaCapacidade({ dia, hoje, historico, realizadas, finais, porDia: porDiaPronto }) {
  const semana = diaDaSemana(dia)
  if (!semana || semana === 6) return null
  const fim = dia > hoje ? hoje : somarDias(hoje, -1)
  const inicio = somarDias(fim, -29)
  const opcoes = { etapasFinaisPorOp: finais }
  let porDia
  if (Array.isArray(porDiaPronto)) {
    porDia = porDiaPronto.filter(d =>
      d.data >= inicio && d.data <= fim && diaDaSemana(d.data) === semana)
  } else {
    const registros = historico.filter(p => {
      const data = diaDaProducao(p.data_inicio)
      return data >= inicio && data <= fim && diaDaSemana(data) === semana
    })
    porDia = analisarLancamentos(registros, opcoes).porDia
  }
  const total = porDia.reduce((soma, d) => soma + d.producaoConcluida, 0)
  if (!total) return null
  let dias = 0
  for (let i = 0; i < 30; i++) {
    if (diaDaSemana(somarDias(inicio, i)) === semana) dias++
  }
  return {
    dia, inicio, fim, dias, media: total / dias,
    diasComConclusao: porDia.filter(d => d.producaoConcluida > 0).length,
    equipeHabitual: media(porDia.map(d => d.profissionais).filter(n => n > 0)),
    concluidas: analisarLancamentos(realizadas, opcoes).resumo.producaoConcluida,
  }
}

function projetarCapacidade({ referencia, jornada, periodo, equipe, janela, agoraMinutos, paradas = [], semRegistros }) {
  if (!referencia) return null
  const { media: diaria, equipeHabitual, dia } = referencia
  const inicio = janela.dentroDoExpediente ? agoraMinutos : janela.inicioTurno
  const decorrido = janela.dentroDoExpediente && semRegistros && janela.expedienteConhecido
    ? Math.max(0, inicio - janela.inicioTurno) : 0
  // Desconta apenas a interseção com o tempo projetado. Registros sobrepostos
  // não representam duas paradas da fábrica no mesmo minuto.
  const indisponiveis = new Set()
  for (const p of paradas) {
    if (p.etapa !== 'Coletiva' || p.classificacao === 'Pessoal') continue
    const quando = agoraEmSaoPaulo(p.data_ocorrencia)
    if (quando.dia !== dia) continue
    const fim = Math.min(inicio + periodo, quando.minutos + Number(p.tempo_perda))
    for (let m = Math.max(inicio - decorrido, quando.minutos); m < fim; m++) indisponiveis.add(m)
  }
  const antes = [...indisponiveis].filter(m => m < inicio).length
  const tempoFuturo = Math.max(0, periodo - (indisponiveis.size - antes))
  const minutosEquipe = equipe.reduce((s, p) => s + Math.min(p.minutos, tempoFuturo), 0)
  // A média já incorpora a equipe habitual. Não extrapolar em dias com mais pessoas.
  const habitual = equipeHabitual || equipe.length || 1
  const tempo = Math.min(tempoFuturo, minutosEquipe / habitual)
  const passado = Math.min(jornada, decorrido - antes) * Math.min(1, equipe.length / habitual)
  const estimadas = diaria * passado / jornada
  const futuras = diaria * Math.min(jornada - passado, tempo) / jornada
  return { ...referencia, estimadas, futuras, paradaMin: indisponiveis.size }
}

function prepararPrevisaoPecas({
  ordens, ativas, etapas, demanda, historico, realizadas, hoje, pecaFinal, jornada, periodo, equipe,
  finais = finaisDasOrdens(ordens, etapas, pecaFinal), referencia, janela, agoraMinutos, paradas = [],
  conclusoesPorDia = null,
}) {
  const mapa = new Map(etapas.map(e => [e.idEtapa, e]))
  const capacidade = projetarCapacidade({
    referencia, jornada, periodo, equipe, janela, agoraMinutos, paradas, semRegistros: !realizadas.length,
  })
  const finalizada = p => finais.get(p.id_da_op)?.has(p.id_da_funcao)
    ? Math.max(0, Number(p.quantidade_pecas) || 0) : 0
  const porDia = new Map()
  if (Array.isArray(conclusoesPorDia)) {
    for (const d of conclusoesPorDia) {
      if (!d.data || d.data >= hoje || !(d.producaoConcluida > 0)) continue
      porDia.set(d.data, (porDia.get(d.data) || 0) + d.producaoConcluida)
    }
  } else {
    for (const p of historico) {
      const dia = diaDaProducao(p.data_inicio)
      if (!dia || dia >= hoje || !(p.quantidade_pecas > 0)) continue
      porDia.set(dia, (porDia.get(dia) || 0) + finalizada(p))
    }
  }
  const totais = [...porDia.values()]
  const pico = Math.max(0, ...totais)
  const media = pico ? totais.reduce((a, b) => a + b, 0) / totais.length : null
  const prontas = realizadas.reduce((s, p) => s + finalizada(p), 0)

  const saldos = new Map()
  for (const [id, d] of demanda) {
    saldos.set(id, new Map(d.ops.map(op => [op.idOp, op.pendente])))
  }
  let carga = 0
  let unidades = 0
  let temposCompletos = true
  const roteiros = []
  for (const op of ativas) {
    const fluxo = (op.etapas || []).filter(e => e.quantidade_meta > 0).map(e => {
      const id = e.id_da_funcao
      const meta = Number(e.quantidade_meta)
      const saldo = saldos.get(id)?.get(op.id_da_op) ?? meta
      return { id, meta, saldo, tempo: mapa.get(id)?.tempoPadrao }
    })
    if (!fluxo.length) continue
    const tempo = tempoDoRoteiro(op, mapa)
    const restante = Math.max(...fluxo.map(e => e.saldo))
    if (restante && !tempo) temposCompletos = false
    carga += restante * tempo
    unidades += restante
    const indice = fluxo.findIndex(e => finais.get(op.id_da_op)?.has(e.id))
    if (indice < 0) continue
    const caminho = fluxo.slice(0, indice + 1)
    if (caminho.some(e => e.saldo && !(e.tempo > 0))) continue
    roteiros.push({ id: op.id_da_op, caminho, final: fluxo[indice] })
  }
  const minutos = new Map()
  let periodoUtil = 0
  for (const p of equipe) {
    const tempo = Math.min(periodo, p.minutos)
    periodoUtil = Math.max(periodoUtil, tempo)
    minutos.set(p.id, (minutos.get(p.id) || 0) + p.ritmo * tempo)
  }

  const limitePara = tempo => media == null ? null : Math.min(
    Math.floor(media * tempo / jornada), Math.max(0, pico - prontas),
  )
  const limiteHistorico = limitePara(periodoUtil)
  function estimar(movimento, extensao) {
    if (!roteiros.length) return null
    const disponivel = new Map(minutos)
    if (extensao) {
      disponivel.set(extensao.id, (disponivel.get(extensao.id) || 0) + extensao.producao)
    }
    if (movimento) {
      const { origem, destino, perda, ganho } = movimento
      disponivel.set(origem, Math.max(0, (disponivel.get(origem) || 0) - perda))
      disponivel.set(destino, (disponivel.get(destino) || 0) + ganho)
    }
    let novas = 0
    for (const { caminho, final } of roteiros) {
      // Distribui uma etapa compartilhada pelo saldo das OPs. O menor avanço
      // do fluxo limita as entregas, inclusive quando há peças em processo.
      let limite = final.meta
      for (const e of caminho) {
        if (!e.saldo) continue
        const fracao = e.saldo / demanda.get(e.id).pendente
        const producao = (disponivel.get(e.id) || 0) * fracao / e.tempo
        const progresso = (e.meta - e.saldo + producao) / e.meta
        limite = Math.min(limite, progresso * final.meta)
      }
      novas += Math.max(0, Math.floor(limite + 1e-9) - (final.meta - final.saldo))
    }
    // A média limita o ritmo do período e o pico limita a jornada. Sem
    // histórico de conclusões, valem apenas as restrições do fluxo.
    const teto = extensao ? limitePara(periodo) : limiteHistorico
    if (teto != null) novas = Math.min(novas, teto)
    return prontas + novas
  }

  return {
    capacidade,
    tempoMedio: temposCompletos && unidades ? carga / unidades : null,
    antes: estimar(),
    estimar,
    resumo: {
      dias: totais.length, mediaDiaria: media == null ? null : Math.round(media),
      picoDiario: pico || null, realizadas: prontas, limiteHistorico, periodoUtil,
      opsConsideradas: roteiros.length, opsAtivas: ativas.length,
      opsIncluidas: roteiros.map(r => r.id),
    },
  }
}

function calcularPecasEquivalentes(minutosPorOp, ordens, etapasMap) {
  const porId = new Map(ordens.map(op => [op.id_da_op, op]))
  let total = 0
  for (const [id, minutos] of minutosPorOp) {
    const op = porId.get(id)
    const tempoPeca = tempoDoRoteiro(op, etapasMap)
    if (!(tempoPeca > 0)) return null
    total += minutos / tempoPeca
  }
  return total
}

function etapaVazia(etapa, tempoPadrao) {
  return {
    idEtapa: etapa.id_da_funcao,
    descricao: etapa.descricao || `Etapa ${etapa.id_da_funcao}`,
    tempoPadrao: Number(tempoPadrao) || 0,
    producao: 0,
    producaoPonderada: 0,
    tempoTrabalhado: 0,
    eficienciaExata: 0,
    eficiencia: 0,
    ritmo: 0,
    samMedio: 0,
    capacidade: 0,
    profissionais: 0,
    registros: 0,
    profissionaisSet: new Set(),
  }
}

/**
 * Consolida os lançamentos selecionados (dia atual ou OPs em andamento) por
 * etapa e por profissional. Nada é projetado aqui: são apenas os totais
 * observados com a regra oficial de SAM/eficiência.
 */
function calcularEstadoAtual({ producoesBase = [], etapas = [], ordens = [], referenciasPorEtapa = new Map(), diaBase } = {}) {
  const etapasMap = new Map()

  for (const etapa of etapas) {
    etapasMap.set(etapa.id_da_funcao, etapaVazia(etapa, etapa.tempo_padrao))
  }

  const porProfissionalEtapa = new Map()
  const porProfissionalDia = new Map()
  const minutosProdutivosPorOp = new Map()

  for (const prod of producoesBase) {
    const quantidade = Number(prod.quantidade_pecas) || 0
    if (quantidade <= 0) continue

    const etapaId = prod.id_da_funcao
    const email = prod.id_funcionario
    if (etapaId == null || !email) continue

    const tempoPadrao = Number(prod.producao_etapa?.tempo_padrao) || 0
    const samRes = resolverSAMPorProducao({
      refs: referenciasPorEtapa.get(etapaId) || [],
      funcionarioEmail: email,
      idOp: prod.id_da_op,
      dataProducao: diaBase ?? diaDaProducao(prod.data_inicio),
      tempoPadrao,
      usarMenorTempo: true,
    })
    const sam = Number(samRes?.tempo) || 0
    if (sam <= 0) continue

    const tempo = tempoTrabalhadoDoLancamento(prod)
    const ponderada = quantidade * sam
    minutosProdutivosPorOp.set(prod.id_da_op, (minutosProdutivosPorOp.get(prod.id_da_op) || 0) + ponderada)

    if (!etapasMap.has(etapaId)) {
      etapasMap.set(etapaId, etapaVazia(
        { id_da_funcao: etapaId, descricao: prod.producao_etapa?.descricao },
        tempoPadrao,
      ))
    }
    const etapa = etapasMap.get(etapaId)
    etapa.producao += quantidade
    etapa.producaoPonderada += ponderada
    etapa.tempoTrabalhado += tempo
    etapa.registros += 1
    etapa.profissionaisSet.add(email)

    const chave = `${email}|${etapaId}`
    if (!porProfissionalEtapa.has(chave)) {
      porProfissionalEtapa.set(chave, { email, etapaId, ponderada: 0, tempo: 0, producao: 0 })
    }
    const pe = porProfissionalEtapa.get(chave)
    pe.ponderada += ponderada
    pe.tempo += tempo
    pe.producao += quantidade

    const noDia = porProfissionalDia.get(email) || { tempo: 0, ultimaHora: -1, ultimaEtapaId: null, producao: 0 }
    noDia.tempo += tempo
    noDia.producao += quantidade
    const hora = minutosDaProducao(prod)
    if (hora != null && hora >= noDia.ultimaHora) {
      noDia.ultimaHora = hora
      noDia.ultimaEtapaId = etapaId
      noDia.ultimaOpId = prod.id_da_op
      noDia.ultimaOpStatus = prod.producao_peca?.status
    }
    porProfissionalDia.set(email, noDia)
  }

  const etapasConsolidadas = [...etapasMap.values()].map(etapa => {
    const eficienciaExata = calcularEficienciaExata({
      producaoPonderada: etapa.producaoPonderada,
      tempoTrabalhado: etapa.tempoTrabalhado,
    })
    const samMedio = etapa.producao > 0 ? etapa.producaoPonderada / etapa.producao : 0

    return {
      ...etapa,
      profissionais: etapa.profissionaisSet.size,
      eficienciaExata,
      eficiencia: Math.round(eficienciaExata * 10) / 10,
      ritmo: etapa.tempoTrabalhado > 0 ? etapa.producaoPonderada / etapa.tempoTrabalhado : 0,
      samMedio,
      capacidade: etapa.producao > 0
        ? calcularCapacidade({ tempoTrabalhado: etapa.tempoTrabalhado, sam: samMedio })
        : 0,
    }
  })

  const tempoTotal = etapasConsolidadas.reduce((soma, e) => soma + e.tempoTrabalhado, 0)
  const ponderadaTotal = etapasConsolidadas.reduce((soma, e) => soma + e.producaoPonderada, 0)
  const producaoTotal = etapasConsolidadas.reduce((soma, e) => soma + e.producao, 0)
  // Minutos produtivos = tempo trabalhado × eficiência exata (em fração).
  // Cada OP converte esses minutos em peças equivalentes pelo seu próprio roteiro.
  const pecasEquivalentes = calcularPecasEquivalentes(minutosProdutivosPorOp, ordens, etapasMap)
  const capacidadeTotal = pecasEquivalentes == null ? null : Math.floor(pecasEquivalentes)

  const eficienciaGeralExata = calcularEficienciaExata({
    producaoPonderada: ponderadaTotal,
    tempoTrabalhado: tempoTotal,
  })

  const porProfMap = new Map()
  for (const [email, dados] of porProfissionalDia) {
    porProfMap.set(email, {
      ...dados,
      etapas: [...porProfissionalEtapa.values()].filter(p => p.email === email),
    })
  }

  return {
    diaBase,
    etapas: etapasConsolidadas.filter(e => e.producao > 0 || e.registros > 0),
    todasEtapas: etapasConsolidadas,
    profissionais: porProfMap,
    eficienciaGeral: Math.round(eficienciaGeralExata * 10) / 10,
    eficienciaGeralExata,
    tempoTotal,
    ponderadaTotal,
    producaoTotal,
    pecasEquivalentes,
    capacidadeTotal,
    registros: etapasConsolidadas.reduce((soma, e) => soma + e.registros, 0),
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// DEMANDA / RISCO DE ATRASO
// ══════════════════════════════════════════════════════════════════════════════

/**
 * Demanda pendente por etapa a partir das OPs em execução.
 * Calcula o saldo de cada OP antes de somar, sem compensar excedentes entre OPs.
 */
function calcularDemandaPorEtapa({ opsAtivas = [], producoesBase = [] } = {}) {
  const produzido = new Map()
  for (const prod of producoesBase) {
    const chave = `${prod.id_da_op}|${prod.id_da_funcao}`
    produzido.set(chave, (produzido.get(chave) || 0) + (Number(prod.quantidade_pecas) || 0))
  }

  const demanda = new Map()

  for (const op of opsAtivas) {
    for (const pecaEtapa of op.etapas || []) {
      const etapaId = pecaEtapa.id_da_funcao
      const meta = Number(pecaEtapa.quantidade_meta) || 0
      if (meta <= 0) continue

      const jaFeito = Math.max(0, produzido.get(`${op.id_da_op}|${etapaId}`) || 0)
      const pendente = Math.max(0, meta - jaFeito)

      const atual = demanda.get(etapaId) || { meta: 0, produzido: 0, pendente: 0, ops: [] }
      atual.meta += meta
      atual.produzido += Math.min(meta, jaFeito)
      atual.pendente += pendente
      atual.ops.push({
        idOp: op.id_da_op,
        descricao: op.descricao || `OP ${op.id_da_op}`,
        pendente,
      })
      demanda.set(etapaId, atual)
    }
  }

  return demanda
}

function avaliarOrigem({ candidato, demanda, profissionais, deltaOrigemPp }) {
  const { funcionario, etapaOrigem, ultimaOpId, ultimaOpStatus } = candidato
  const finalizada = ['finalizado', 'concluida', 'concluída'].includes(ultimaOpStatus?.toLowerCase())
  const fimOp = finalizada ? `A OP ${ultimaOpId} foi finalizada. ` : ''
  if (demanda?.pendente === 0) {
    const motivo = demanda.meta > 0
      ? `A meta de ${etapaOrigem} foi atingida em todas as OPs em andamento que incluem essa etapa.`
      : `Não há demanda pendente em ${etapaOrigem} nas OPs em andamento.`
    return {
      riscoGargalo: false,
      alertaOrigem: null,
      disponibilidadeOrigem: `${fimOp}${motivo} ${funcionario} pode estar disponível para realocação.`,
    }
  }

  const unicaPessoa = profissionais <= 1
  const riscoGargalo = unicaPessoa || deltaOrigemPp < -QUEDA_TOLERADA_ORIGEM_PP ||
    (finalizada && demanda?.pendente > 0)
  if (!riscoGargalo) return { riscoGargalo, alertaOrigem: null }

  const saldo = demanda?.pendente
  const pendencia = saldo > 0
    ? `${etapaOrigem} ainda tem ${saldo} ${saldo === 1 ? 'peça pendente' : 'peças pendentes'} nas OPs em andamento. `
    : `Não foi possível confirmar o saldo de ${etapaOrigem}. `
  const impacto = unicaPessoa
    ? `${funcionario} é a única pessoa identificada nessa etapa. Sua saída pode interromper a produção.`
    : 'Avalie se a equipe restante consegue atender à demanda antes de confirmar.'
  return { riscoGargalo, alertaOrigem: `${fimOp}${pendencia}${impacto}` }
}

// ══════════════════════════════════════════════════════════════════════════════
// ETAPAS PRIORITÁRIAS
// ══════════════════════════════════════════════════════════════════════════════

const clamp01 = valor => Math.max(0, Math.min(1, valor))

// Mesmas faixas dos indicadores principais de Produção do dia.
const LIMITE_ABAIXO_META = 60
const LIMITE_PROXIMA_META = 75
const LACUNA_MINIMA_PP = 100 - LIMITE_ABAIXO_META

const MENSAGEM_SEM_DADOS_PRIORIDADE =
  'Não foi possível identificar uma etapa prioritária neste momento. Existem etapas sem ' +
  'produção registrada ou dados insuficientes para comparar a eficiência. A análise será ' +
  'apresentada quando houver informações suficientes.'

const MENSAGEM_SEM_NECESSIDADE =
  'Nenhuma etapa apresenta necessidade relevante de realocação neste período.'

const MENSAGEM_SEM_DEMANDA =
  'As etapas com baixa eficiência não têm demanda pendente em OPs em andamento. Sem demanda ' +
  'não há justificativa para realocar profissionais.'

const CRITERIO_PRIORIDADE = Object.freeze({
  formula:
    'score = 0,45×lacuna de eficiência + 0,30×risco de atraso + 0,15×carência de equipe',
  pesos: PESOS_PRIORIDADE,
  exigenciaMinima: {
    lacunaMinimaPp: LACUNA_MINIMA_PP,
    descricao:
      `A prioridade automática exige produção registrada, eficiência de até ${LIMITE_ABAIXO_META}% ` +
      'e demanda pendente em OP ativa.',
  },
  observacao: 'Volume de peças não entra no score.',
})

function arredondar1(valor) {
  return Math.round((Number(valor) || 0) * 10) / 10
}

/**
 * A lacuna em relação a 100% continua compondo o score. A faixa de eficiência
 * determina se a etapa pode ser prioridade automática.
 * `dados_insuficientes` cobre produção sem tempo/SAM suficiente para medir.
 */
function classificarEtapa({ etapa, demanda = null } = {}) {
  const temProducao = etapa.producao > 0
  const temProducaoNoDia = etapa.temProducaoNoDia ?? temProducao
  const pendente = Number(demanda?.pendente) || 0
  const eficienciaReferencia = temProducao ? etapa.eficienciaExata : null

  const lacuna = eficienciaReferencia != null ? arredondar1(100 - eficienciaReferencia) : null

  if (!temProducao) {
    return {
      classificacao: 'sem_producao',
      temProducaoNoDia,
      dadosSuficientes: false,
      eficienciaReferencia: null,
      lacunaEficienciaPp: null,
      podeSerPrioridade: false,
      motivo:
        'sem produção registrada nas OPs em andamento',
    }
  }

  if (lacuna == null || etapa.registros === 0) {
    return {
      classificacao: 'dados_insuficientes',
      temProducaoNoDia,
      dadosSuficientes: false,
      eficienciaReferencia: null,
      lacunaEficienciaPp: null,
      podeSerPrioridade: false,
      motivo: 'dados insuficientes para calcular a eficiência da etapa',
    }
  }

  if (eficienciaReferencia > LIMITE_ABAIXO_META) {
    const dentroDaMeta = eficienciaReferencia > LIMITE_PROXIMA_META
    return {
      classificacao: dentroDaMeta ? 'eficiencia_adequada' : 'eficiencia_proxima',
      temProducaoNoDia,
      dadosSuficientes: true,
      eficienciaReferencia: arredondar1(eficienciaReferencia),
      lacunaEficienciaPp: lacuna,
      podeSerPrioridade: false,
      motivo: dentroDaMeta
        ? `Eficiência acima de ${LIMITE_PROXIMA_META}%`
        : `Acompanhar a etapa. A prioridade automática exige eficiência de até ${LIMITE_ABAIXO_META}%.`,
    }
  }

  if (pendente <= 0) {
    return {
      classificacao: 'baixa_eficiencia',
      temProducaoNoDia,
      dadosSuficientes: true,
      eficienciaReferencia: arredondar1(eficienciaReferencia),
      lacunaEficienciaPp: lacuna,
      podeSerPrioridade: false,
      motivo: 'baixa eficiência, mas sem demanda pendente em OP ativa que justifique intervenção',
    }
  }

  return {
    classificacao: 'baixa_eficiencia',
    temProducaoNoDia,
    dadosSuficientes: true,
    eficienciaReferencia: arredondar1(eficienciaReferencia),
    lacunaEficienciaPp: lacuna,
    podeSerPrioridade: true,
    motivo: null,
  }
}

function montarCandidata({ etapa, dem, classe, restanteTurnoMin }) {
  const gap = classe.lacunaEficienciaPp != null ? clamp01(classe.lacunaEficienciaPp / 100) : 0

  const ritmoEtapa = etapa.ritmo > 0
    ? etapa.ritmo
    : etapa.tempoPadrao > 0
      ? 1 / etapa.tempoPadrao
      : 0
  const capacidadeRestante = ritmoEtapa * Math.max(0, restanteTurnoMin)
  const risco = dem.pendente > 0
    ? clamp01(dem.pendente / Math.max(1, capacidadeRestante))
    : 0
  const equipe = 1 - clamp01((Number(etapa.profissionais) || 0) / 3)

  // Volume de peças não entra no score.
  const score =
    PESOS_PRIORIDADE.eficiencia * gap +
    PESOS_PRIORIDADE.risco * risco +
    PESOS_PRIORIDADE.equipe * equipe

  return {
    idEtapa: etapa.idEtapa,
    descricao: etapa.descricao,
    eficienciaAtual: classe.eficienciaReferencia,
    eficienciaReferencia: classe.eficienciaReferencia,
    lacunaEficienciaPp: classe.lacunaEficienciaPp,
    profissionais: etapa.profissionais,
    producao: etapa.producao,
    registros: etapa.registros,
    tempoTrabalhado: round2(etapa.tempoTrabalhado),
    metaPendente: dem.pendente,
    ops: dem.ops,
    riscoAtraso: Math.round(risco * 100) / 100,
    score: Math.round(score * 1000) / 1000,
    semApontamentoHoje: !classe.temProducaoNoDia,
    temProducaoNoDia: classe.temProducaoNoDia,
    dadosSuficientes: classe.dadosSuficientes,
    classificacao: classe.classificacao,
    podeSerPrioridade: classe.podeSerPrioridade,
    motivoNaoPrioridade: classe.motivo,
    confiancaHistorico: etapa.confiancaHistorico || 'baixa',
    historicoDias: etapa.historicoDias || 0,
    historicoRegistros: etapa.historicoRegistros || 0,
  }
}

/**
 * Ranqueia as etapas por NECESSIDADE DE MELHORIA (nunca por volume) e decide se
 * existe evidência suficiente para eleger uma etapa prioritária.
 *
 * Regra obrigatória: etapa sem produção registrada no período não é eleita —
 * nem quando várias etapas da mesma OP estão sem apontamento. Ausência de
 * apontamento nunca é convertida em baixa eficiência.
 */
function identificarEtapaPrioritaria({
  estado,
  demanda = new Map(),
  restanteTurnoMin = 0,
  etapaDestinoId = null,
  perfis = null,
} = {}) {
  const candidatas = []

  for (const etapa of estado?.todasEtapas || []) {
    const dem = demanda.get(etapa.idEtapa) || { meta: 0, pendente: 0, produzido: 0, ops: [] }
    const historico = perfis?.porEtapa?.get(etapa.idEtapa) || null
    const classe = classificarEtapa({ etapa, demanda: dem })

    candidatas.push(montarCandidata({
      etapa: {
        ...etapa,
        confiancaHistorico: historico?.confianca || 'baixa',
        historicoDias: historico?.dias || 0,
        historicoRegistros: historico?.registros || 0,
      },
      dem,
      classe,
      restanteTurnoMin,
    }))
  }

  candidatas.sort((a, b) => b.score - a.score || a.idEtapa - b.idEtapa)

  // ── Etapa escolhida manualmente pelo gestor ──
  if (etapaDestinoId != null) {
    let prioridade = candidatas.find(c => String(c.idEtapa) === String(etapaDestinoId)) || null

    if (!prioridade) {
      const etapa = (estado?.todasEtapas || []).find(
        e => String(e.idEtapa) === String(etapaDestinoId),
      )

      if (etapa) {
        const dem = demanda.get(etapa.idEtapa) || { meta: 0, pendente: 0, produzido: 0, ops: [] }
        const historico = perfis?.porEtapa?.get(etapa.idEtapa) || null
        const classe = classificarEtapa({ etapa, demanda: dem })

        prioridade = montarCandidata({
          etapa: {
            ...etapa,
            confiancaHistorico: historico?.confianca || 'baixa',
            historicoDias: historico?.dias || 0,
            historicoRegistros: historico?.registros || 0,
          },
          dem,
          classe,
          restanteTurnoMin,
        })
        candidatas.push(prioridade)
      }
    }

    if (prioridade) prioridade.selecionadaManualmente = true

    return {
      etapas: candidatas,
      prioridade,
      status: prioridade ? 'selecionada_manualmente' : 'sem_dados',
      mensagem: prioridade
        ? prioridade.dadosSuficientes
          ? `Etapa ${prioridade.descricao} selecionada manualmente para a análise.`
          : `Etapa ${prioridade.descricao} selecionada manualmente, mas ainda não há dados suficientes ` +
            'para comparar a eficiência. A simulação pode não apontar ganho.'
        : MENSAGEM_SEM_DADOS_PRIORIDADE,
      criterio: CRITERIO_PRIORIDADE,
    }
  }

  // ── Prioridade automática: exige evidência, não ausência ──
  const prioridade = candidatas.find(c => c.podeSerPrioridade) || null

  let status
  let mensagem

  if (!candidatas.length) {
    status = 'sem_dados'
    mensagem = MENSAGEM_SEM_DADOS_PRIORIDADE
  } else if (!candidatas.some(c => c.producao > 0)) {
    // Várias etapas (inclusive da mesma OP) sem apontamento: não escolher
    // arbitrariamente nenhuma delas.
    status = 'sem_dados_suficientes'
    mensagem = MENSAGEM_SEM_DADOS_PRIORIDADE
  } else if (prioridade) {
    status = 'definida'
    mensagem = null
  } else if (candidatas.some(c => c.classificacao === 'baixa_eficiencia')) {
    status = 'sem_demanda_pendente'
    mensagem = MENSAGEM_SEM_DEMANDA
  } else {
    status = 'sem_necessidade_relevante'
    mensagem = MENSAGEM_SEM_NECESSIDADE
  }

  return {
    etapas: candidatas,
    prioridade,
    status,
    mensagem,
    criterio: CRITERIO_PRIORIDADE,
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// PROFISSIONAIS ELEGÍVEIS
// ══════════════════════════════════════════════════════════════════════════════

function profissionalDaEtapa(estado, email) {
  return estado?.profissionais?.get(email) || null
}

/**
 * Lista profissionais que podem ser realocados no turno,
 * com o motivo de cada exclusão (auditável, sem "sumir" gente da análise).
 */
function identificarProfissionaisElegiveis({
  estado,
  perfis,
  modelo,
  diaPrevisto,
  experienciaAnterior,
  destinoId,
  duracaoDisponivelMin,
  jornadaMinutos = JORNADA_PADRAO_MIN,
  profissionaisCadastrados = [],
  desconsiderarTempoJaTrabalhado = false,
} = {}) {
  const elegiveis = []
  const descartados = []
  const equipePorEtapa = new Map()
  for (const [email, dados] of estado.profissionais) {
    const id = dados.ultimaEtapaId ?? dados.etapas.at(-1)?.etapaId
    equipePorEtapa.set(id, (equipePorEtapa.get(id) || 0) + 1)
  }

  const nomes = new Map()
  for (const prof of profissionaisCadastrados) {
    nomes.set(prof.email, prof)
  }

  const emails = new Set([
    ...(estado?.profissionais?.keys() || []),
    ...profissionaisCadastrados.map(p => p.email),
  ])

  for (const email of emails) {
    const cadastro = nomes.get(email) || {}
    const dadosDia = profissionalDaEtapa(estado, email)
    const nome = cadastro.nome || dadosDia?.nome || email

    if (!dadosDia || dadosDia.etapas.length === 0) {
      descartados.push({
        funcionarioEmail: email,
        funcionario: nome,
        motivo: estado.motivos?.get(email) || 'sem histórico recente para estimar a etapa de origem',
      })
      continue
    }

    // A origem estimada usa a última etapa registrada no histórico.
    const origemId = dadosDia.ultimaEtapaId ??
      dadosDia.etapas[dadosDia.etapas.length - 1].etapaId

    if (String(origemId) === String(destinoId)) {
      descartados.push({
        funcionarioEmail: email,
        funcionario: nome,
        motivo: !dadosDia.tempo
          ? 'último registro na etapa de destino'
          : 'já está na etapa de destino',
      })
      continue
    }

    const perfilFunc = perfis.porFuncionario.get(email)
    const perfilOrigem = perfilFunc?.porEtapa.get(origemId) || null
    const perfilDestino = perfilFunc?.porEtapa.get(destinoId) ??
      experienciaAnterior?.porFuncionario.get(email)?.porEtapa.get(destinoId)

    if (!perfilOrigem) {
      descartados.push({
        funcionarioEmail: email,
        funcionario: nome,
        motivo: 'sem histórico suficiente na etapa de origem para estimar o impacto',
      })
      continue
    }

    if (!perfilDestino?.registros) {
      descartados.push({
        funcionarioEmail: email,
        funcionario: nome,
        motivo: 'sem produção válida registrada na etapa de destino',
      })
      continue
    }

    // Fora do expediente a análise é uma PREVISÃO para o próximo turno: a
    // pessoa começa o turno com a jornada inteira disponível, então o tempo já
    // apontado hoje não é descontado.
    const tempoJaTrabalhado = desconsiderarTempoJaTrabalhado ? 0 : dadosDia.tempo || 0
    const tempoDisponivel = Math.max(0, Math.min(dadosDia.limiteMin ?? Infinity, jornadaMinutos - tempoJaTrabalhado))
    const duracao = Math.max(0, Math.min(duracaoDisponivelMin, tempoDisponivel))

    if (duracao <= 0) {
      descartados.push({
        funcionarioEmail: email,
        funcionario: nome,
        motivo: 'sem tempo disponível no expediente',
      })
      continue
    }

    const etapaOrigem = (estado.todasEtapas || []).find(e => e.idEtapa === origemId)
    const etapaDestino = (estado.todasEtapas || []).find(e => e.idEtapa === destinoId)

    const confianca = menorConfianca(perfilOrigem.confianca, perfilDestino.confianca)
    // Comparar a saída e a entrada com o mesmo método. Para históricos
    // curtos ou antigos preservar o cálculo anterior nos dois lados.
    const origemML = modeloRitmo.prever(modelo, perfilOrigem, diaPrevisto)
    const destinoML = modeloRitmo.prever(modelo, perfilFunc.porEtapa.get(destinoId), diaPrevisto)
    const usarModelo = origemML != null && destinoML != null

    elegiveis.push({
      funcionarioEmail: email,
      funcionario: nome,
      foto: cadastro.foto || null,
      etapaOrigemId: origemId,
      ultimaOpId: dadosDia.ultimaOpId,
      ultimaOpStatus: dadosDia.ultimaOpStatus,
      profissionaisNaOrigem: equipePorEtapa.get(origemId),
      etapaOrigem: etapaOrigem?.descricao || 'Etapa de origem',
      etapaDestinoId: destinoId,
      etapaDestino: etapaDestino?.descricao || 'Etapa de destino',
      eficienciaOrigem: perfilOrigem.eficiencia,
      eficienciaDestino: perfilDestino.eficiencia,
      registrosOrigem: perfilOrigem.registros,
      registrosDestino: perfilDestino.registros,
      diasOrigem: perfilOrigem.dias,
      diasDestino: perfilDestino.dias,
      confiancaOrigem: perfilOrigem.confianca,
      confiancaDestino: perfilDestino.confianca,
      variacaoDestino: perfilDestino.variacao || 0,
      metodoPrevisao: usarModelo ? 'ridge' : 'historico',
      ritmoOrigem: usarModelo ? origemML : perfilOrigem.ritmo,
      ritmoDestino: usarModelo ? destinoML : perfilDestino.ritmo,
      tempoDisponivelMin: Math.round(tempoDisponivel),
      duracaoMinutos: Math.round(duracao),
      confianca,
      semHistoricoDestino: false,
    })
  }

  elegiveis.sort(
    (a, b) =>
      b.ritmoDestino - a.ritmoDestino ||
      a.funcionario.localeCompare(b.funcionario),
  )

  return { elegiveis, descartados }
}

function menorConfianca(a, b) {
  const ordem = { alta: 3, intermediaria: 2, baixa: 1 }
  return (ordem[a] || 0) <= (ordem[b] || 0) ? (a || 'baixa') : (b || 'baixa')
}

// ══════════════════════════════════════════════════════════════════════════════
// SIMULAÇÃO
// ══════════════════════════════════════════════════════════════════════════════

function etapaDoEstado(estado, etapaId) {
  return (estado?.todasEtapas || []).find(e => String(e.idEtapa) === String(etapaId)) || null
}

// Inclui também quem permanece na própria etapa por não ser elegível para a transferência.
function prepararEquipeProjecao({ estado, perfis, modelo, diaPrevisto, jornadaMinutos = Infinity, novoTurno = false }) {
  const equipe = []
  for (const [email, dados] of estado.profissionais || []) {
    const id = dados.ultimaEtapaId ?? dados.etapas.at(-1)?.etapaId
    const perfil = perfis?.porFuncionario?.get(email)?.porEtapa.get(id)
    const atual = dados.etapas.find(e => e.etapaId === id)
    const ritmo = modeloRitmo.prever(modelo, perfil, diaPrevisto) ?? perfil?.ritmo ??
      (atual?.tempo > 0 ? atual.ponderada / atual.tempo : 0)
    const minutos = Math.max(0, Math.min(dados.limiteMin ?? Infinity, jornadaMinutos - (novoTurno ? 0 : dados.tempo)))
    if (minutos > 0) equipe.push({ email, id, ritmo, minutos })
  }
  return equipe
}

function samDaEtapa(etapa) {
  return etapa?.samMedio > 0 ? etapa.samMedio : Number(etapa?.tempoPadrao) || 0
}

function projetarDemandaDestino(etapa, equipe, pendente, periodoMinutos) {
  const sam = samDaEtapa(etapa)
  const minutosProdutivos = equipe.reduce((total, pessoa) =>
    pessoa.id === etapa?.idEtapa
      ? total + pessoa.ritmo * Math.min(periodoMinutos, pessoa.minutos)
      : total, 0)
  // Some os ritmos antes de contar peças inteiras concluídas pela equipe.
  const pecasEquipe = sam > 0 ? Math.floor(minutosProdutivos / sam + 1e-9) : 0
  return {
    periodoMinutos, pendente, pecasEquipe,
    necessidadeAdicional: Math.max(0, pendente - pecasEquipe),
  }
}

// Faixa aproximada de 1 desvio-padrão para a eficiência prevista no destino.
// Combina a variação diária do histórico com o erro médio do modelo Ridge.
function calcularIncerteza({ eficienciaPrevista, variacao, erroModeloPp } = {}) {
  const prevista = Number(eficienciaPrevista)
  if (!Number.isFinite(prevista) || prevista <= 0) return null
  const desvioHistorico = prevista * Math.max(0, Number(variacao) || 0)
  const erroModelo = Number.isFinite(Number(erroModeloPp)) ? Math.abs(Number(erroModeloPp)) : 0
  const margem = Math.sqrt(desvioHistorico ** 2 + erroModelo ** 2)
  return {
    previstoPp: arredondar1(prevista),
    incertezaPp: arredondar1(margem),
    minimoPp: arredondar1(Math.max(0, prevista - margem)),
    maximoPp: arredondar1(prevista + margem),
    variacaoHistorica: Number(variacao) || 0,
    erroModeloPp: erroModelo || null,
    base: erroModelo > 0
      ? '1 desvio-padrão do histórico + erro do modelo'
      : '1 desvio-padrão do histórico',
  }
}

// Os dois cenários cobrem o mesmo período, inclusive após o retorno à origem.
function simularRealocacao({
  estado,
  perfis,
  equipe = prepararEquipeProjecao({ estado, perfis }),
  candidato,
  demandaOrigem,
  demandaDestino,
  duracaoMinutos,
  otimizarDuracao = false,
  duracaoFixa = false,
  previsaoPecas,
  etapaPrioritariaId = null,
  erroModeloPp = null,
} = {}) {
  const disponivel = Math.max(0, Math.floor(Number(duracaoMinutos) || 0))
  if (!disponivel || !candidato?.registrosDestino || !Number.isFinite(candidato.ritmoDestino)) return null

  const origem = etapaDoEstado(estado, candidato.etapaOrigemId)
  const destino = etapaDoEstado(estado, candidato.etapaDestinoId)
  const ritmoOrigem = Number(candidato.ritmoOrigem) || 0
  const ritmoDestino = candidato.ritmoDestino

  const samDestino = samDaEtapa(destino)
  const periodo = demandaDestino?.periodoMinutos ?? disponivel
  const limite = demandaDestino?.necessidadeAdicional
  if (demandaDestino && (!(samDestino > 0) || !(ritmoDestino > 0) || (!duracaoFixa && !(limite > 0)))) return null

  let tempoGeral = estado.tempoTotal + disponivel
  let ponderadaComum = estado.ponderadaTotal
  const futuroOrigem = { minutos: 0, ponderada: 0, pessoas: 0 }
  const futuroDestino = { minutos: 0, ponderada: 0, pessoas: 0 }
  for (const pessoa of equipe) {
    if (pessoa.email === candidato.funcionarioEmail) continue
    const minutos = Math.min(periodo, pessoa.minutos)
    const ponderada = pessoa.ritmo * minutos
    tempoGeral += minutos
    ponderadaComum += ponderada
    const etapa = pessoa.id === candidato.etapaOrigemId ? futuroOrigem
      : pessoa.id === candidato.etapaDestinoId ? futuroDestino : null
    if (etapa) {
      etapa.minutos += minutos
      etapa.ponderada += ponderada
      etapa.pessoas++
    }
  }

  // Dois momentos distintos: reforço suficiente até o fim do horizonte e
  // conclusão mais cedo se o profissional permanecer no destino com a equipe.
  const meta = demandaDestino ? demandaDestino.pendente * samDestino : Infinity
  const saldo = Math.max(0, meta - futuroDestino.ponderada)
  const reforcoNecessario = demandaDestino ? Math.ceil(saldo / ritmoDestino - 1e-9) : Infinity
  const limiteTempo = Math.min(disponivel, periodo)
  let conclusao = Infinity
  if (reforcoNecessario <= limiteTempo) {
    const destinoEquipe = equipe.filter(p => p.id === candidato.etapaDestinoId && p.email !== candidato.funcionarioEmail)
    let inicio = reforcoNecessario
    let fim = limiteTempo + 1
    while (inicio < fim) {
      const meio = Math.floor((inicio + fim) / 2)
      const produzido = destinoEquipe.reduce((soma, p) =>
        soma + p.ritmo * Math.min(p.minutos, meio), meio * ritmoDestino)
      if (produzido + 1e-9 >= meta) fim = meio
      else inicio = meio + 1
    }
    if (inicio <= limiteTempo) conclusao = inicio
  }
  const maximo = duracaoFixa ? limiteTempo : Math.min(limiteTempo, otimizarDuracao ? conclusao : reforcoNecessario)
  const samOrigem = samDaEtapa(origem)
  const pecasPerdidas = minutos => samOrigem > 0 ? Math.round(ritmoOrigem * minutos / samOrigem) : 0

  function eficienciaEtapa(etapa, futuro, minutos = 0, producao = 0) {
    const tempoTrabalhado = (etapa?.tempoTrabalhado || 0) + futuro.minutos + minutos
    if (!tempoTrabalhado) return null
    return calcularEficienciaExata({
      tempoTrabalhado,
      producaoPonderada: (etapa?.producaoPonderada || 0) + futuro.ponderada + producao,
    })
  }

  const origemAntes = eficienciaEtapa(origem, futuroOrigem, disponivel, ritmoOrigem * disponivel)
  const destinoAntes = eficienciaEtapa(destino, futuroDestino)
  const ponderadaGeralAntes = ponderadaComum + ritmoOrigem * disponivel
  const geralAntes = calcularEficienciaExata({ producaoPonderada: ponderadaGeralAntes, tempoTrabalhado: tempoGeral })

  // Só o tempo fora da origem varia. O restante da jornada volta à origem.
  // Após cobrir o saldo até o fim do período, prolongar a saída não produz mais peças.
  //
  // A avaliação é analítica (tempo constante): o ganho geral é linear em minutos
  // e a penalidade da origem é uma função racional. O máximo ocorre nos limites
  // dos trechos (1, máximo, saturação do saldo, início da penalidade, mínimo de
  // 1 peça) ou no ponto de derivada zero. Nenhum laço minuto a minuto.
  const basePecasDestino = demandaDestino
    ? Math.floor(futuroDestino.ponderada / samDestino + 1e-9)
    : 0

  function avaliarDuracao(minutos) {
    const retorno = disponivel - minutos
    const adicional = Math.min(ritmoDestino * minutos, saldo)
    const pecas = demandaDestino
      ? Math.floor((futuroDestino.ponderada + adicional) / samDestino + 1e-9) - basePecasDestino
      : samDestino > 0 ? Math.floor(adicional / samDestino + 1e-9) : 0
    if (demandaDestino && pecas < 1 && !duracaoFixa) return null
    const origemDepois = eficienciaEtapa(origem, futuroOrigem, retorno, ritmoOrigem * retorno)
    const deltaOrigemPp = origemDepois == null ? null : origemDepois - origemAntes
    const ponderadaGeralDepois = ponderadaComum + ritmoOrigem * retorno + adicional
    const geralDepois = calcularEficienciaExata({ producaoPonderada: ponderadaGeralDepois, tempoTrabalhado: tempoGeral })
    const deltaGeralPp = geralDepois - geralAntes
    const penalidade = Math.max(0, -(deltaOrigemPp ?? 0) - QUEDA_TOLERADA_ORIGEM_PP) * 0.5
    const score = deltaGeralPp - penalidade
    return {
      ponto: {
        duracaoMinutos: minutos, deltaGeralPp: arredondar1(deltaGeralPp),
        pecasAdicionaisDestino: pecas, pecasPerdidasOrigem: pecasPerdidas(minutos),
        penalidadePp: arredondar1(penalidade), cobreSaldo: minutos >= reforcoNecessario,
        conclusaoAntecipada: minutos === conclusao && minutos < periodo,
      },
      score, adicional, origemDepois, deltaOrigemPp, ponderadaGeralDepois, geralDepois, deltaGeralPp,
    }
  }

  function duracoesCandidatas() {
    if (!otimizarDuracao || duracaoFixa) return [maximo]
    const candidatos = new Set()
    const adicionar = valor => {
      if (!Number.isFinite(valor)) return
      const base = Math.floor(valor)
      for (const delta of [-1, 0, 1, 2]) {
        const m = base + delta
        if (m >= 1 && m <= maximo) candidatos.add(m)
      }
    }
    adicionar(1)
    adicionar(maximo)
    adicionar(reforcoNecessario)
    adicionar(conclusao)
    if (Number.isFinite(saldo) && ritmoDestino > 0) adicionar(saldo / ritmoDestino)
    // Menor duração que fecha ao menos 1 peça no destino.
    if (demandaDestino && samDestino > 0 && ritmoDestino > 0) {
      const necessario = (basePecasDestino + 1 - 1e-9) * samDestino - futuroDestino.ponderada
      adicionar(necessario / ritmoDestino)
    }
    const A = (origem?.producaoPonderada || 0) + futuroOrigem.ponderada
    const B = (origem?.tempoTrabalhado || 0) + futuroOrigem.minutos
    // Limite em que a penalidade da origem começa a valer.
    if (origemAntes != null) {
      const alvo = (origemAntes - QUEDA_TOLERADA_ORIGEM_PP) / 100
      const denominador = alvo - ritmoOrigem
      if (Math.abs(denominador) > 1e-12) {
        adicionar(disponivel - (A - alvo * B) / denominador)
      }
    }
    // Ponto de derivada zero no trecho em que a penalidade está ativa.
    if (origemAntes != null && ritmoDestino > 0) {
      const curvatura = 0.5 * (A - ritmoOrigem * B) * 100
      const saturacao = saldo / ritmoDestino
      const trechos = [
        [ritmoDestino, m => m <= saturacao],
        [0, m => m >= saturacao],
      ]
      for (const [inclinacaoAdicional, noTrecho] of trechos) {
        const linear = (inclinacaoAdicional - ritmoOrigem) * 100 / tempoGeral
        if (Math.abs(linear) < 1e-12) continue
        const u2 = -curvatura / linear
        if (u2 > 0) {
          const m = B + disponivel - Math.sqrt(u2)
          if (noTrecho(m)) adicionar(m)
        }
      }
    }
    return [...candidatos].sort((a, b) => a - b)
  }

  const alternativas = new Map()
  let melhor = null
  for (const minutos of duracoesCandidatas()) {
    const avalia = avaliarDuracao(minutos)
    if (!avalia) continue
    if (otimizarDuracao && !duracaoFixa && (avalia.deltaGeralPp <= GANHO_MINIMO_PP || avalia.score <= 0)) continue
    // Ordem crescente preserva a menor duração quando os benefícios empatam.
    if (!melhor || avalia.score > melhor.score + 1e-9) melhor = avalia
  }
  if (!melhor) return null
  const { ponto, score, adicional, origemDepois, deltaOrigemPp, ponderadaGeralDepois, geralDepois, deltaGeralPp } = melhor
  const D = ponto.duracaoMinutos
  if (otimizarDuracao && !duracaoFixa) {
    const marcos = new Set([30, maximo, reforcoNecessario])
    for (let m = 60; m <= maximo; m += 60) marcos.add(m)
    for (const m of marcos) {
      if (!Number.isInteger(m) || m < 1 || m > maximo) continue
      const avalia = avaliarDuracao(m)
      if (avalia) alternativas.set(m, avalia.ponto)
    }
  }
  alternativas.set(D, ponto)
  const destinoDepois = eficienciaEtapa(destino, futuroDestino, D, adicional)
  const deltaDestinoPp = destinoAntes == null ? null : destinoDepois - destinoAntes
  // Referência para exibição. O cenário sem realocação continua sem eficiência.
  const perfilDestino = perfis?.porEtapa?.get(candidato.etapaDestinoId)
  const referenciaHistoricaDestino = destinoAntes == null && perfilDestino?.tempoTrabalhado > 0 &&
    Number.isFinite(perfilDestino.eficiencia)
    ? {
        eficiencia: perfilDestino.eficiencia,
        diferencaPp: arredondar1(arredondar1(destinoDepois) - perfilDestino.eficiencia),
      }
    : null

  // Converte apenas os minutos futuros pelo roteiro médio das OPs abertas.
  const capacidade = ponderada => {
    const tempo = previsaoPecas ? previsaoPecas.tempoMedio : estado.ponderadaTotal / estado.pecasEquivalentes
    if (estado.pecasEquivalentes == null || !Number.isFinite(tempo) || tempo <= 0) return null
    return Math.floor(estado.pecasEquivalentes + (ponderada - estado.ponderadaTotal) / tempo)
  }

  const avisoOrigem = avaliarOrigem({
    candidato,
    demanda: demandaOrigem,
    profissionais: futuroOrigem.pessoas + 1,
    deltaOrigemPp,
  })

  const avisos = []
  let extensao
  if (duracaoFixa && D > candidato.duracaoMinutos) {
    // Só a pessoa simulada ganha tempo adicional, nos dois cenários.
    const pessoa = equipe.find(p => p.email === candidato.funcionarioEmail)
    extensao = {
      id: candidato.etapaOrigemId,
      producao: ritmoOrigem * D - (pessoa ? pessoa.ritmo * Math.min(periodo, pessoa.minutos) : 0),
    }
    avisos.push(`A projeção considera ${formatarDuracao(D)}, mas ${candidato.funcionario} tem apenas ${formatarDuracao(candidato.duracaoMinutos)} disponíveis.`)
  }
  if (duracaoFixa && (deltaGeralPp <= GANHO_MINIMO_PP || score <= 0 || ponto.pecasAdicionaisDestino < 1)) {
    avisos.push('O ganho previsto não compensa a realocação nesse período.')
  }
  const finalizadasAntes = (extensao ? previsaoPecas?.estimar(null, extensao) : previsaoPecas?.antes) ?? null
  const finalizadasDepois = previsaoPecas?.estimar({
    origem: candidato.etapaOrigemId, destino: candidato.etapaDestinoId,
    perda: ritmoOrigem * D, ganho: adicional,
  }, extensao) ?? null
  const base = previsaoPecas?.capacidade
  let capacidadeAntes, capacidadeDepois, projecaoCapacidade
  if (base && geralAntes > 0) {
    const { concluidas, estimadas, futuras } = base
    const total = concluidas + estimadas + futuras
    // A razão das eficiências gerais já pondera a duração da transferência.
    // Minutos passados sem apontamento não entram na eficiência simulada.
    const ganho = futuras > 0 ? (concluidas + futuras) * (geralDepois / geralAntes - 1) : 0
    const quedaFluxo = finalizadasAntes != null && finalizadasDepois != null && finalizadasDepois < finalizadasAntes
    const interrupcao = futuroOrigem.pessoas === 0 && D === disponivel && demandaOrigem?.pendente > 0
    const limitado = ganho > 0 && (quedaFluxo || interrupcao)
    capacidadeAntes = Math.round(total)
    capacidadeDepois = Math.round(Math.max(concluidas + estimadas, total + (limitado ? 0 : ganho)))
    projecaoCapacidade = {
      ...base, media: arredondar1(base.media), estimadas: Math.round(estimadas),
      futuras: Math.round(futuras), limitado,
    }
  } else {
    capacidadeAntes = capacidade(ponderadaGeralAntes)
    capacidadeDepois = capacidade(ponderadaGeralDepois)
  }
  return {
    projecaoCapacidade,
    avisoSimulacao: avisos.join(' '),
    funcionarioEmail: candidato.funcionarioEmail,
    funcionario: candidato.funcionario,
    etapaOrigemId: candidato.etapaOrigemId,
    etapaOrigem: origem?.descricao || candidato.etapaOrigem,
    etapaDestinoId: candidato.etapaDestinoId,
    etapaDestino: destino?.descricao || candidato.etapaDestino,
    duracaoMinutos: D,
    duracaoLabel: formatarDuracao(D),
    metodoPrevisao: candidato.metodoPrevisao || 'historico',
    confianca: candidato.confianca,
    incerteza: calcularIncerteza({
      eficienciaPrevista: ritmoDestino * 100,
      variacao: candidato.variacaoDestino,
      erroModeloPp,
    }),
    pendenteOrigem: demandaOrigem?.pendente ?? null,
    historicoLimitado: ['Origem', 'Destino']
      .filter(lado => candidato[`confianca${lado}`] === 'baixa')
      .map(lado => ({
        etapa: candidato[`etapa${lado}`],
        registros: candidato[`registros${lado}`],
        dias: candidato[`dias${lado}`],
      })),
    semHistoricoDestino: !!candidato.semHistoricoDestino,
    eficienciaOrigem: candidato.eficienciaOrigem,
    eficienciaDestino: candidato.eficienciaDestino,
    eficienciaIndividualPrevistaOrigem: arredondar1(ritmoOrigem * 100),
    eficienciaIndividualPrevistaDestino: arredondar1(ritmoDestino * 100),
    origemSemEquipe: futuroOrigem.pessoas === 0,
    referenciaHistoricaDestino,
    minutosProjetadosEquipe: tempoGeral - estado.tempoTotal,
    antes: {
      eficienciaGeral: Math.round(geralAntes * 10) / 10,
      eficienciaOrigem: Math.round(origemAntes * 10) / 10,
      eficienciaDestino: destinoAntes == null ? null : arredondar1(destinoAntes),
      capacidade: capacidadeAntes,
      finalizadas: finalizadasAntes,
    },
    depois: {
      eficienciaGeral: Math.round(geralDepois * 10) / 10,
      eficienciaOrigem: origemDepois == null ? null : arredondar1(origemDepois),
      eficienciaDestino: Math.round(destinoDepois * 10) / 10,
      capacidade: capacidadeDepois,
      finalizadas: finalizadasDepois,
    },
    deltaGeralPp: Math.round(deltaGeralPp * 10) / 10,
    deltaOrigemPp: deltaOrigemPp == null ? null : arredondar1(deltaOrigemPp),
    deltaDestinoPp: deltaDestinoPp == null ? null : arredondar1(deltaDestinoPp),
    deltaCapacidade: capacidadeDepois == null ? null : capacidadeDepois - capacidadeAntes,
    pecasAdicionaisDestino: ponto.pecasAdicionaisDestino,
    pecasPerdidasOrigem: ponto.pecasPerdidasOrigem,
    minutosRetornoOrigem: disponivel - D,
    duracoesComparadas: [...alternativas.values()].sort((a, b) => a.duracaoMinutos - b.duracaoMinutos),
    ...avisoOrigem,
    impactoEtapaPrioritaria:
      deltaDestinoPp != null && etapaPrioritariaId != null && String(etapaPrioritariaId) === String(candidato.etapaDestinoId)
        ? Math.round(deltaDestinoPp * 10) / 10
        : null,
    score: Math.round(score * 1000) / 1000,
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// COMPARAÇÃO / RECOMENDAÇÃO
// ══════════════════════════════════════════════════════════════════════════════

function compararCenarios(simulacao) {
  return [
    {
      indicador: 'Eficiência geral',
      atual: `${simulacao.antes.eficienciaGeral}%`,
      simulado: `${simulacao.depois.eficienciaGeral}%`,
      diferencaPp: simulacao.deltaGeralPp,
    },
    {
      indicador: 'Eficiência da origem',
      atual: `${simulacao.antes.eficienciaOrigem}%`,
      simulado: simulacao.depois.eficienciaOrigem == null ? '—' : `${simulacao.depois.eficienciaOrigem}%`,
      diferencaPp: simulacao.deltaOrigemPp,
    },
    {
      indicador: simulacao.referenciaHistoricaDestino ? 'Eficiência do destino (média histórica)' : 'Eficiência do destino',
      atual: simulacao.referenciaHistoricaDestino
        ? `${simulacao.referenciaHistoricaDestino.eficiencia}%`
        : simulacao.antes.eficienciaDestino == null ? '—' : `${simulacao.antes.eficienciaDestino}%`,
      simulado: `${simulacao.depois.eficienciaDestino}%`,
      diferencaPp: simulacao.referenciaHistoricaDestino?.diferencaPp ?? simulacao.deltaDestinoPp,
    },
    {
      indicador: 'Produção final estimada',
      unidade: 'pecas',
      finalizadas: true,
      atual: simulacao.antes.finalizadas,
      simulado: simulacao.depois.finalizadas,
      diferencaPp: null,
      diferenca: simulacao.antes.finalizadas == null ? null : simulacao.depois.finalizadas - simulacao.antes.finalizadas,
    },
    {
      indicador: 'Capacidade estimada',
      unidade: 'pecas',
      atual: simulacao.antes.capacidade,
      simulado: simulacao.depois.capacidade,
      diferencaPp: null,
      diferenca: simulacao.deltaCapacidade,
    },
  ]
}

function gerarRecomendacao({ simulacoes = [], etapaPrioritaria = null, janela = null, duracaoFixa = false } = {}) {
  const validas = simulacoes.filter(s => s && !s.semHistoricoDestino && (duracaoFixa || s.deltaGeralPp > GANHO_MINIMO_PP))

  if (!validas.length) {
    return {
      recomendacao: null,
      mensagem:
        'Nenhuma transferência vantajosa foi identificada para o período escolhido. ' +
        'As simulações não apontaram ganho de eficiência geral que compense a saída da etapa de origem.',
    }
  }

  const ordenadas = [...validas].sort((a, b) =>
    Number(!!a.avisoSimulacao) - Number(!!b.avisoSimulacao) || b.score - a.score || b.deltaGeralPp - a.deltaGeralPp)
  const melhor = ordenadas[0]
  const vistas = new Set()
  const fila = []
  for (const s of ordenadas) {
    const chave = JSON.stringify([s.funcionarioEmail, s.etapaOrigemId, s.etapaDestinoId])
    if (vistas.has(chave) || (s.avisoSimulacao && s !== melhor)) continue
    vistas.add(chave)
    fila.push(detalharRecomendacao(s, etapaPrioritaria, janela))
  }
  return {
    recomendacao: fila[0],
    mensagem: melhor.avisoSimulacao || 'Recomendação gerada com base nos dados reais do estabelecimento.',
    outrasOportunidades: fila.slice(1),
  }
}

function detalharRecomendacao(melhor, etapaPrioritaria, janela) {
  const destino = etapaPrioritaria && String(etapaPrioritaria.idEtapa) === String(melhor.etapaDestinoId)
    ? etapaPrioritaria
    : null

  const partes = [
    `${melhor.avisoSimulacao ? 'Simulação de transferência de' : 'Recomendamos transferir temporariamente'} ${melhor.funcionario} da etapa ${melhor.etapaOrigem} ` +
    `para a etapa ${melhor.etapaDestino} durante ${melhor.duracaoLabel} (${melhor.duracaoMinutos} min).`,
  ]

  partes.push(
    `A eficiência individual prevista é de ${melhor.eficienciaIndividualPrevistaDestino}% no destino ` +
    `e ${melhor.eficienciaIndividualPrevistaOrigem}% na origem.`,
  )

  partes.push(
    `Para o mesmo período, a eficiência geral prevista é de ${melhor.antes.eficienciaGeral}% sem realocação ` +
    `e ${melhor.depois.eficienciaGeral}% com realocação (${melhor.deltaGeralPp > 0 ? '+' : ''}${melhor.deltaGeralPp} p.p.).`,
  )

  if (melhor.riscoGargalo) {
    partes.push(
      'ATENÇÃO: a etapa de origem pode sofrer gargalo com essa saída. Avalie o impacto antes de confirmar.',
    )
  }

  if (destino?.riscoAtraso > 0) {
    partes.push(
      `A etapa prioritária tem ${destino.metaPendente} peça(s) pendente(s) nas OPs em execução ` +
      `(risco de atraso ${Math.round(destino.riscoAtraso * 100)}%).`,
    )
  }

  if (melhor.confianca === 'baixa') {
    partes.push('Confiança BAIXA: histórico curto ou muito variável. Use como apoio, não como certeza.')
  }

  return {
    ...melhor,
    justificativa: partes.join(' '),
    comparativo: compararCenarios(melhor),
    janela: janela
      ? {
          modoTempo: janela.modoTempo,
          inicio: janela.inicioTurnoLabel,
          fim: janela.fimTurnoLabel,
          restanteMin: janela.restanteTurnoMin,
        }
      : null,
    aviso: (melhor.metodoPrevisao === 'ridge'
      ? 'Estimativa com ritmos previstos por regressão Ridge. '
      : 'Estimativa com ritmos médios do histórico. ') +
      'A eficiência realizada pode diferir da previsão.',
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// TROCA ORIGEM ↔ DESTINO E CADEIA DE ATÉ 5 ETAPAS
// ══════════════════════════════════════════════════════════════════════════════

const MAX_ETAPAS_TROCA_REALOCACAO = 5

function demandaDaEtapa(demanda, etapaId) {
  if (!demanda) return null
  if (demanda.has(etapaId)) return demanda.get(etapaId)
  for (const [chave, valor] of demanda) {
    if (String(chave) === String(etapaId)) return valor
  }
  return null
}

/** Ritmo previsto de uma pessoa em uma etapa (modelo Ridge quando ativo). */
function ritmoIndividualNaEtapa({ perfis, modelo, email, etapaId, diaPrevisto }) {
  const porEtapa = perfis?.porFuncionario?.get(email)?.porEtapa
  const perfil = porEtapa?.get(etapaId) || porEtapa?.get(Number(etapaId)) || null
  if (!perfil || !(perfil.registros > 0)) return null
  const previsto = modeloRitmo.prever(modelo, perfil, diaPrevisto)
  const ritmo = Number.isFinite(previsto) && previsto > 0
    ? previsto
    : Number(perfil.ritmo) || 0
  return ritmo > 0 ? ritmo : null
}

/**
 * Simula um ciclo de trocas entre etapas: a pessoa i sai da etapa i e vai para
 * a etapa i+1; a última pessoa volta para a primeira etapa de origem.
 * Retorna a eficiência antes/depois de cada etapa do ciclo e a geral.
 */
function simularTrocaEtapas({
  estado,
  equipe = [],
  demanda = new Map(),
  etapas = [],
  emails = [],
  duracaoMinutos,
  perfis,
  modelo = null,
  diaPrevisto = null,
} = {}) {
  const n = etapas.length
  if (n < 2 || n > MAX_ETAPAS_TROCA_REALOCACAO || emails.length !== n) return null
  if (new Set(etapas.map(String)).size !== n) return null
  if (new Set(emails).size !== n) return null
  const duracao = Math.floor(Number(duracaoMinutos) || 0)
  if (duracao <= 0) return null

  const infoEtapas = etapas.map(id => etapaDoEstado(estado, id))
  if (infoEtapas.some(e => !e)) return null

  const porEmail = new Map()
  const porEtapaEquipe = new Map()
  for (const p of equipe || []) {
    if (!(p.minutos > 0)) continue
    porEmail.set(p.email, p)
    const chave = String(p.id)
    if (!porEtapaEquipe.has(chave)) porEtapaEquipe.set(chave, [])
    porEtapaEquipe.get(chave).push(p)
  }
  for (let i = 0; i < n; i++) {
    const pessoa = porEmail.get(emails[i])
    if (!pessoa || String(pessoa.id) !== String(etapas[i])) return null
  }

  const ritmoNoDestino = emails.map((email, i) =>
    ritmoIndividualNaEtapa({
      perfis, modelo, email, etapaId: etapas[(i + 1) % n], diaPrevisto,
    }))
  if (ritmoNoDestino.some(r => !(r > 0))) return null

  const minutosDisponiveis = pessoa =>
    Math.max(0, Math.min(duracao, Number(pessoa?.minutos) || 0))

  let tempoGeral = Number(estado.tempoTotal) || 0
  let ponderadaGeralAntes = Number(estado.ponderadaTotal) || 0
  let ponderadaGeralDepois = Number(estado.ponderadaTotal) || 0
  const etapasDoCiclo = new Set(etapas.map(String))
  for (const p of porEmail.values()) {
    const minutos = minutosDisponiveis(p)
    const ritmo = Number(p.ritmo) || 0
    tempoGeral += minutos
    ponderadaGeralAntes += ritmo * minutos
    if (!etapasDoCiclo.has(String(p.id))) ponderadaGeralDepois += ritmo * minutos
  }

  const calculos = etapas.map((etapaId, i) => {
    const etapa = infoEtapas[i]
    const pessoas = porEtapaEquipe.get(String(etapaId)) || []
    const saida = porEmail.get(emails[i])
    const baseTempo = Number(etapa.tempoTrabalhado) || 0
    const basePond = Number(etapa.producaoPonderada) || 0
    let antesTempo = 0
    let antesPond = 0
    let depoisTempoSemEntrada = 0
    let depoisPondSemEntrada = 0
    for (const p of pessoas) {
      const minutos = minutosDisponiveis(p)
      const ritmo = Number(p.ritmo) || 0
      antesTempo += minutos
      antesPond += ritmo * minutos
      if (p.email !== saida.email) {
        depoisTempoSemEntrada += minutos
        depoisPondSemEntrada += ritmo * minutos
      }
    }
    const efiAntes = calcularEficienciaExata({
      tempoTrabalhado: baseTempo + antesTempo,
      producaoPonderada: basePond + antesPond,
    })
    return {
      etapaId, etapa, baseTempo, basePond, efiAntes,
      depoisTempoSemEntrada, depoisPondSemEntrada,
    }
  })

  const etapasResultado = []
  let semPrejuizo = true
  for (let i = 0; i < n; i++) {
    const c = calculos[i]
    const indiceEntrada = (i - 1 + n) % n
    const entradaMin = minutosDisponiveis(porEmail.get(emails[indiceEntrada]))
    const dem = demandaDaEtapa(demanda, c.etapaId)
    const pendente = Number(dem?.pendente) || 0
    const sam = samDaEtapa(c.etapa)
    const saldo = pendente > 0 && sam > 0
      ? Math.max(0, pendente * sam - c.depoisPondSemEntrada)
      : 0
    const adicional = Math.min(ritmoNoDestino[indiceEntrada] * entradaMin, saldo)
    const depoisTempo = c.depoisTempoSemEntrada + entradaMin
    const depoisPond = c.depoisPondSemEntrada + adicional
    const efiDepois = calcularEficienciaExata({
      tempoTrabalhado: c.baseTempo + depoisTempo,
      producaoPonderada: c.basePond + depoisPond,
    })
    const delta = efiDepois - c.efiAntes
    if (delta < -1e-9) semPrejuizo = false
    ponderadaGeralDepois += depoisPond
    etapasResultado.push({
      etapaId: c.etapaId,
      etapa: c.etapa.descricao || `Etapa ${c.etapaId}`,
      antes: arredondar1(c.efiAntes),
      depois: arredondar1(efiDepois),
      deltaPp: arredondar1(delta) || 0,
    })
  }

  const geralAntes = calcularEficienciaExata({
    tempoTrabalhado: tempoGeral, producaoPonderada: ponderadaGeralAntes,
  })
  const geralDepois = calcularEficienciaExata({
    tempoTrabalhado: tempoGeral, producaoPonderada: ponderadaGeralDepois,
  })
  const deltaGeral = geralDepois - geralAntes
  return {
    etapas: etapasResultado,
    antes: arredondar1(geralAntes),
    depois: arredondar1(geralDepois),
    deltaGeral,
    deltaGeralPp: arredondar1(deltaGeral) || 0,
    semPrejuizo,
  }
}

/**
 * Para a realocação recomendada (origem → destino), avalia:
 *  1) se um funcionário da etapa de destino pode ir para a origem sem prejuízo;
 *  2) se for mais produtivo movê-lo para outra etapa, monta uma cadeia de até
 *     5 etapas com equipe no turno, sempre fechando da última etapa de destino
 *     para a primeira etapa de origem.
 */
function analisarTrocaRealocacao({
  estado,
  perfis,
  equipe = [],
  demanda = new Map(),
  recomendacao,
  modelo = null,
  diaPrevisto = null,
  profissionaisCadastrados = [],
} = {}) {
  if (!recomendacao?.funcionarioEmail || !(recomendacao.duracaoMinutos > 0)) return null
  const origemId = recomendacao.etapaOrigemId
  const destinoId = recomendacao.etapaDestinoId
  if (origemId == null || destinoId == null || String(origemId) === String(destinoId)) return null

  const nomes = new Map()
  for (const p of profissionaisCadastrados || []) nomes.set(p.email, p.nome)
  nomes.set(recomendacao.funcionarioEmail, recomendacao.funcionario)

  const porEtapa = new Map()
  const porEmail = new Map()
  for (const p of equipe || []) {
    if (!(p.minutos > 0)) continue
    porEmail.set(p.email, p)
    const chave = String(p.id)
    if (!porEtapa.has(chave)) porEtapa.set(chave, [])
    porEtapa.get(chave).push(p)
  }
  // Etapas com equipe no turno: limite para escolher a próxima etapa da cadeia.
  const etapasComEquipe = []
  for (const chave of porEtapa.keys()) {
    const etapa = etapaDoEstado(estado, chave)
    if (etapa) etapasComEquipe.push(etapa.idEtapa)
  }

  const ritmoNaOrigem = email => ritmoIndividualNaEtapa({
    perfis, modelo, email, etapaId: origemId, diaPrevisto,
  })

  const simular = (etapas, emails) => simularTrocaEtapas({
    estado, equipe, demanda, etapas, emails,
    duracaoMinutos: recomendacao.duracaoMinutos,
    perfis, modelo, diaPrevisto,
  })

  const montarCiclo = (sim, etapas, emails) => {
    const eficienciasPorEtapa = new Map(sim.etapas.map(e => [String(e.etapaId), e]))
    return {
      etapas: sim.etapas,
      movimentos: etapas.map((etapaId, i) => {
        const alvoId = etapas[(i + 1) % etapas.length]
        const origem = etapaDoEstado(estado, etapaId)
        const alvo = etapaDoEstado(estado, alvoId)
        const email = emails[i]
        const efiOrigem = eficienciasPorEtapa.get(String(etapaId))
        const efiDestino = eficienciasPorEtapa.get(String(alvoId))
        return {
          funcionarioEmail: email,
          funcionario: nomes.get(email) || email,
          etapaOrigemId: etapaId,
          etapaOrigem: origem?.descricao || `Etapa ${etapaId}`,
          etapaDestinoId: alvoId,
          etapaDestino: alvo?.descricao || `Etapa ${alvoId}`,
          eficienciaIndividualPrevistaOrigem: arredondar1((ritmoNaOrigem(email) || 0) * 100),
          eficienciaIndividualPrevistaDestino: arredondar1(
            (ritmoIndividualNaEtapa({ perfis, modelo, email, etapaId: alvoId, diaPrevisto }) || 0) * 100,
          ),
          eficienciaOrigemAntes: efiOrigem?.antes ?? null,
          eficienciaOrigemDepois: efiOrigem?.depois ?? null,
          eficienciaDestinoAntes: efiDestino?.antes ?? null,
          eficienciaDestinoDepois: efiDestino?.depois ?? null,
        }
      }),
      deltaGeral: sim.deltaGeral,
      deltaGeralPp: sim.deltaGeralPp,
      eficienciaGeralAntes: sim.antes,
      eficienciaGeralDepois: sim.depois,
    }
  }

  const cadeiaEtapas = [origemId, destinoId]
  const cadeiaEmails = [recomendacao.funcionarioEmail]
  const usados = new Set(cadeiaEmails)
  let atual = destinoId
  let melhor = null
  let avaliados = 0

  for (let total = 2; total <= MAX_ETAPAS_TROCA_REALOCACAO; total++) {
    const pessoasAtuais = (porEtapa.get(String(atual)) || [])
      .filter(p => !usados.has(p.email))

    // Fecha o ciclo: o último destino devolve alguém para a primeira origem.
    for (const pessoa of pessoasAtuais) {
      if (!(ritmoNaOrigem(pessoa.email) > 0)) continue
      const emails = [...cadeiaEmails, pessoa.email]
      const sim = simular(cadeiaEtapas, emails)
      if (!sim) continue
      avaliados += 1
      if (!sim.semPrejuizo || sim.deltaGeral < -1e-9) continue
      // Em empate, fica o ciclo mais curto (avaliado primeiro).
      if (!melhor || sim.deltaGeral > melhor.deltaGeral + 1e-9) {
        melhor = montarCiclo(sim, [...cadeiaEtapas], emails)
      }
    }

    if (total === MAX_ETAPAS_TROCA_REALOCACAO) break

    // Extensão: procura outra etapa com equipe no turno e demanda pendente
    // onde a pessoa da etapa atual tenha o maior ganho sobre a etapa de origem.
    let extensao = null
    for (const pessoa of pessoasAtuais) {
      const ritmoOrigem = ritmoNaOrigem(pessoa.email) || 0
      for (const etapaId of etapasComEquipe) {
        if (cadeiaEtapas.some(e => String(e) === String(etapaId))) continue
        const dem = demandaDaEtapa(demanda, etapaId)
        if (!(dem?.pendente > 0)) continue
        const ritmo = ritmoIndividualNaEtapa({
          perfis, modelo, email: pessoa.email, etapaId, diaPrevisto,
        })
        if (!(ritmo > ritmoOrigem + 1e-9)) continue
        const ganho = ritmo - ritmoOrigem
        if (!extensao || ganho > extensao.ganho + 1e-9) {
          extensao = { email: pessoa.email, etapaId, ganho }
        }
      }
    }
    if (!extensao) break
    cadeiaEmails.push(extensao.email)
    usados.add(extensao.email)
    cadeiaEtapas.push(extensao.etapaId)
    atual = extensao.etapaId
  }

  const tipo = !melhor ? 'nenhuma' : melhor.movimentos.length === 2 ? 'troca' : 'cadeia'
  let mensagem
  if (tipo === 'cadeia') {
    mensagem =
      `A troca em cadeia com ${melhor.movimentos.length} etapas não prejudica a eficiência ` +
      `das etapas envolvidas e prevê ${melhor.deltaGeralPp > 0 ? '+' : ''}${melhor.deltaGeralPp} p.p. ` +
      'na eficiência geral. A última etapa de destino devolve um funcionário para a primeira etapa de origem.'
  } else if (tipo === 'troca') {
    const volta = melhor.movimentos[1]
    mensagem =
      `${volta.funcionario} pode passar de ${volta.etapaOrigem} para ${volta.etapaDestino} ` +
      'sem prejudicar a eficiência das etapas envolvidas' +
      (melhor.deltaGeralPp > 0
        ? ` (+${melhor.deltaGeralPp} p.p. na eficiência geral).`
        : ' (a eficiência geral fica estável).')
  } else if (avaliados > 0) {
    mensagem =
      'A troca entre a etapa de destino e a etapa de origem não mantém a eficiência de todas ' +
      'as etapas envolvidas.'
  } else {
    mensagem =
      'Não há funcionário na etapa de destino com histórico suficiente na etapa de origem para avaliar a troca.'
  }

  return {
    tipo,
    possivel: tipo !== 'nenhuma',
    maxEtapas: MAX_ETAPAS_TROCA_REALOCACAO,
    deltaGeralPp: melhor?.deltaGeralPp ?? null,
    eficienciaGeralAntes: melhor?.eficienciaGeralAntes ?? null,
    eficienciaGeralDepois: melhor?.eficienciaGeralDepois ?? null,
    etapas: melhor?.etapas || [],
    movimentos: melhor?.movimentos || [],
    mensagem,
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// NÚCLEO: ANALISAR CONTEXTO (puro, testável)
// ══════════════════════════════════════════════════════════════════════════════

function diaAnterior(diaISO, dias = 1) {
  const [ano, mes, d] = String(diaISO).split('-').map(Number)
  const data = new Date(Date.UTC(ano, mes - 1, d))
  data.setUTCDate(data.getUTCDate() - dias)
  return data.toISOString().slice(0, 10)
}


/**
 * Executa a análise completa a partir de um contexto já carregado.
 *
 * @param {Object} contexto  Saída de carregarContextoInteligencia (ou fixture)
 * @param {Object} parametros { modoTempo, minutos, etapaDestinoId, intervaloMinutos }
 */
function analisarContexto(contexto, parametros = {}) {
  return concluirAnalise(prepararAnalise(contexto, parametros), contexto.producoesAnteriores)
}

// A escala cadastrada tem precedência sobre os horários inferidos da produção.
function proximoTurno(turnos, hoje, agora) {
  for (let offset = 0; offset <= 7; offset++) {
    const dia = somarDias(hoje, offset)
    const minuto = offset ? 0 : agora
    const ativos = turnos.filter(t => t.dias.includes(diaDaSemana(dia)) && t.fim > minuto)
      .sort((a, b) => a.inicio - b.inicio)
    if (!ativos.length) continue
    const aberturaMin = ativos[0].inicio
    const dentroDoExpediente = !offset && aberturaMin <= agora
    const inicio = dentroDoExpediente ? agora : aberturaMin
    const equipe = ativos.filter(t => t.inicio <= inicio)
    return {
      conhecido: true, origem: 'escala', dia, diasAdiante: offset, dentroDoExpediente,
      aberturaMin, fechamentoMin: Math.max(...equipe.map(t => t.fim)), equipe,
    }
  }
}

// Apenas a projeção usa a última etapa conhecida. Os totais realizados ficam intactos.
function projetarPresencas({ contexto, estado, producoes, janela, expediente, agoraMinutos, hoje }) {
  const dia = janela.diaConsiderado || hoje
  const inicio = janela.foraDoExpediente ? janela.inicioTurno : agoraMinutos
  const profissionais = new Map()
  const motivos = new Map()
  const ultimas = new Map()
  for (const p of producoes) {
    const data = diaDaProducao(p.data_inicio)
    if (data > hoje || !(p.quantidade_pecas > 0) || p.id_da_funcao == null) continue
    const anterior = ultimas.get(p.id_funcionario)
    const hora = p.ultimoMinuto ?? minutosDaProducao(p) ?? -1
    if (!anterior || data > anterior.data || (data === anterior.data && hora >= anterior.hora)) {
      ultimas.set(p.id_funcionario, { data, hora, etapa: p.id_da_funcao })
    }
  }
  const reservados = new Set((contexto.reservas || []).map(r => r.funcionarioEmail))
  const faltas = (contexto.faltas || []).filter(f => diaDaProducao(f.data) === dia)
  const equipe = contexto.profissionaisCadastrados ?? [...ultimas.keys()].map(email => ({ email }))
  for (const { email, status } of equipe) {
    if (status && status !== 'ativo') continue
    const registro = estado.profissionais.get(email)
    const atual = !janela.foraDoExpediente && registro &&
      (!expediente.equipe || registro.ultimaHora >= janela.inicioTurno) && registro
    const ultima = ultimas.get(email)
    if (!atual && !ultima) continue
    let fim = janela.fimTurno
    let motivo
    if (expediente.equipe) {
      const turnos = expediente.equipe.filter(t => !t.emails?.length || t.emails.includes(email))
      if (!turnos.length) motivo = 'fora da escala do turno'
      else {
        fim = Math.max(...turnos.map(t => t.fim))
        for (const t of turnos) {
          for (const pausa of t.intervalos || []) {
            const de = minutosDaHora(pausa.inicio)
            if (de != null && minutosDaHora(pausa.fim) > inicio) fim = Math.min(fim, de)
          }
        }
        if (fim <= inicio) motivo = 'em intervalo no turno'
      }
    }
    for (const falta of faltas) {
      if (falta.funcionarioId !== email) continue
      const de = minutosDaHora(falta.horarioInicial)
      const ate = minutosDaHora(falta.horarioFinal)
      if (falta.tipo === 'parcial' && de != null && ate > de) {
        if (ate <= inicio) continue
        fim = Math.min(fim, de)
        if (fim > inicio) continue
      }
      motivo = 'ausência registrada no período'
    }
    if (reservados.has(email) && !janela.foraDoExpediente) motivo = 'realocação em andamento'
    if (motivo) {
      motivos.set(email, motivo)
      continue
    }
    profissionais.set(email, {
      ...(atual || { etapas: [{ etapaId: ultima.etapa }], ultimaEtapaId: ultima.etapa, tempo: 0 }),
      limiteMin: Math.max(0, fim - inicio),
    })
  }
  return { ...estado, profissionais, motivos }
}

function prepararAnalise(contexto, parametros) {
  const {
    estabelecimento,
    etapas = [],
    producoesHistorico = [],
    profissionaisCadastrados = [],
    referencias = [],
    opsAtivas: ops = [],
    agora = new Date(),
  } = contexto

  const modoTempo = Object.values(MODOS_TEMPO).includes(parametros.modoTempo)
    ? parametros.modoTempo
    : MODOS_TEMPO.RESTANTE

  const etapaDestinoId = parametros.etapaDestinoId != null && parametros.etapaDestinoId !== ''
    ? Number(parametros.etapaDestinoId)
    : null

  const jornadaMinutos = Number(estabelecimento?.tempo_de_producao) > 0
    ? Number(estabelecimento.tempo_de_producao)
    : JORNADA_PADRAO_MIN

  const { dia: hoje, minutos: agoraMinutos } = agoraEmSaoPaulo(agora)

  const diaBase = hoje

  const { producoes: producoesValidas } = removerProducoesDuplicadas(producoesHistorico)
  const lancamentosHoje = producoesValidas.filter(p => diaDaProducao(p.data_inicio) === diaBase)
  const producoesBase = lancamentosHoje.filter(p => Number(p.quantidade_pecas) > 0)

  const referenciasPorEtapa = agruparReferenciasPorEtapa(referencias)

  const perfis = contexto.perfis || calcularPerfisHistoricos({
    producoes: producoesValidas,
    referenciasPorEtapa,
  })

  // Início típico: menor hora dos apontamentos do mesmo dia da semana,
  // quando o dia-base não tem apontamento nenhum.
  const diaSemanaBase = new Date(`${diaBase}T00:00:00Z`).getUTCDay()
  const horasTipicas = producoesHistorico
    .filter(p => new Date(`${diaDaProducao(p.data_inicio)}T00:00:00Z`).getUTCDay() === diaSemanaBase)
    .map(minutosDaProducao)
    .filter(m => m != null)

  const inicioTipicoMin = horasTipicas.length ? Math.min(...horasTipicas) : null

  // Expediente de referência reconstruído do histórico + jornada cadastrada.
  const turnos = (Array.isArray(contexto.turnos) ? contexto.turnos : []).map(t => ({
    ...t, inicio: minutosDaHora(t.inicio), fim: minutosDaHora(t.fim),
  })).filter(t => Array.isArray(t.dias) && t.inicio != null && t.fim > t.inicio)
  const expediente = proximoTurno(turnos, hoje, agoraMinutos) || resolverExpedienteReferencia({
    producoesHistorico,
    hoje,
    agoraMinutos,
    jornadaMinutos,
  })

  const janela = resolverJanelaTurno({
    modoTempo,
    minutos: parametros.minutos,
    agoraMinutos,
    producoesDoDia: producoesBase,
    inicioTipicoMin,
    jornadaMinutos,
    intervaloMinutos: parametros.intervaloMinutos,
    expediente,
  })

  // O realizado é informativo fora do expediente. Durante o turno, exclua
  // apontamentos de jornadas anteriores do mesmo dia, inclusive da equipe.
  const lancamentosTurno = janela.dentroDoExpediente && expediente.equipe
    ? lancamentosHoje.filter(p => {
        const hora = minutosDaProducao(p)
        return hora != null && hora >= janela.inicioTurno && hora < janela.fimTurno
      })
    : lancamentosHoje
  const registrosAtuais = lancamentosTurno.filter(p => Number(p.quantidade_pecas) > 0)
  const estado = calcularEstadoAtual({
    producoesBase: registrosAtuais,
    ordens: contexto.ordensPeriodo ?? ops,
    etapas,
    referenciasPorEtapa,
    diaBase,
  })
  // Os dois cenários partem da mesma jornada. O histórico continua disponível
  // para estimar ritmos, mas nunca acrescenta peças ou horas à próxima jornada.
  const baseSimulacao = janela.dentroDoExpediente
    ? estado
    : calcularEstadoAtual({ etapas, diaBase: janela.diaConsiderado })

  const opsAtivas = ops.filter(op => op.status === STATUS_OP_EM_ANDAMENTO)
  const etapasEmAndamento = new Set(
    opsAtivas.flatMap(op => (op.etapas || []).map(etapa => etapa.id_da_funcao)),
  )
  // A janela de histórico limita os perfis, mas não o progresso das OPs abertas.
  const paresAtivos = new Set(opsAtivas.flatMap(op =>
    (op.etapas || []).map(e => `${op.id_da_op}|${e.id_da_funcao}`),
  ))
  const lancamentosAtivos = [...(contexto.producoesAtivasAnteriores || []), ...producoesValidas]
    .filter(p => paresAtivos.has(`${p.id_da_op}|${p.id_da_funcao}`) && diaDaProducao(p.data_inicio) <= hoje)
  const { producoes: producoesAtivas } = removerProducoesDuplicadas(lancamentosAtivos)
  const demanda = calcularDemandaPorEtapa({
    opsAtivas,
    producoesBase: contexto.producaoAcumulada ?? producoesAtivas,
  })
  const acumulado = calcularEstadoAtual({
    producoesBase: producoesAtivas, etapas, ordens: opsAtivas, referenciasPorEtapa,
  })
  const equipeHoje = new Map(estado.etapas.map(e => [e.idEtapa, e.profissionais]))
  const pecasPorEtapa = new Map()
  for (const p of producoesAtivas) {
    const id = p.id_da_funcao
    pecasPorEtapa.set(id, (pecasPorEtapa.get(id) || 0) + Number(p.quantidade_pecas))
  }
  const todasEtapas = acumulado.todasEtapas
    .filter(e => etapasEmAndamento.has(e.idEtapa))
    .map(e => ({
      ...e,
      // Peças sem tempo padrão contam para a meta, mas não comprovam baixa eficiência.
      producao: Math.max(0, pecasPorEtapa.get(e.idEtapa) || 0),
      eficienciaExata: e.registros ? e.eficienciaExata : null,
      profissionais: equipeHoje.get(e.idEtapa) || 0,
      temProducaoNoDia: equipeHoje.has(e.idEtapa),
    }))
    .filter(e => e.producao > 0 || demanda.get(e.idEtapa)?.pendente > 0)

  const prioridades = identificarEtapaPrioritaria({
    estado: { todasEtapas },
    demanda,
    restanteTurnoMin: janela.foraDoExpediente
      ? janela.limiteExpedienteMin
      : janela.restanteTurnoMin,
    etapaDestinoId,
    perfis,
  })

  const resultado = {
    geradoEm: agora.toISOString(),
    estabelecimento: {
      cnpj: estabelecimento?.cnpj || contexto.cnpj || null,
      nome: estabelecimento?.nome || null,
      jornadaMinutos,
    },
    hoje,
    base: {
      diaBase,
      baseCalculo: registrosAtuais.length ? 'hoje' : 'sem_dados',
      minutosRealizadosNaSimulacao: round2(baseSimulacao.tempoTotal),
      producaoTotal: estado.producaoTotal,
      registros: estado.registros,
      profissionaisPresentes: estado.profissionais.size,
    },
    janela,
    expediente: {
      conhecido: !!expediente?.conhecido,
      origem: expediente?.origem || 'sem_historico',
      dentroDoExpediente: janela.dentroDoExpediente,
      foraDoExpediente: janela.foraDoExpediente,
      diaConsiderado: janela.diaConsiderado,
      diaConsideradoLabel: janela.diaConsideradoLabel,
      diasAdiante: janela.diasAdiante,
      abertura: janela.inicioTurnoLabel,
      fechamento: janela.fimTurnoLabel,
      aviso: janela.previsao?.aviso || null,
      observacao:
        'O expediente é reconstruído do histórico de apontamentos por dia da semana + jornada ' +
        'cadastrada (Estabelecimento.tempo_de_producao). Dias sem apontamento no histórico são ' +
        'tratados como dias sem expediente.',
    },
    // Previsão ≠ simulação ≠ produção realizada.
    previsao: janela.previsao,
    parametros: {
      modoTempo,
      minutos: parametros.minutos != null ? Number(parametros.minutos) : null,
      duracaoFixa: modoTempo === MODOS_TEMPO.PERSONALIZADO && parametros.duracaoFixa === true,
      etapaDestinoId,
      intervaloMinutos: Number(parametros.intervaloMinutos) || 0,
      diasHistorico: contexto.diasHistorico || DIAS_HISTORICO_PADRAO,
      duracoesSugeridas: DURACOES_SUGERIDAS,
    },
    resumo: {
      eficienciaGeralAtual: estado.eficienciaGeral,
      eficienciaGeralEstimada: null,
      diferencaPp: null,
      etapaPrioritaria: prioridades.prioridade,
      prioridadeStatus: prioridades.status,
      hierarquiaAnalise: {
        previsao: janela.foraDoExpediente,
        simulacao: true,
        producaoRealizada: baseSimulacao.tempoTotal > 0,
      },
      duracaoRecomendadaMin: null,
      profissionaisAnalisados: estado.profissionais.size,
      profissionaisCadastrados: profissionaisCadastrados.length,
      etapasComProducao: estado.etapas.length,
      tempoTrabalhadoTotal: round2(estado.tempoTotal),
      capacidadeEstimada: estado.capacidadeTotal,
      confiancaBase: estado.registros >= 20 ? 'alta' : estado.registros >= 8 ? 'intermediaria' : 'baixa',
    },
    etapasPrioritarias: prioridades.etapas,
    criterioPrioridade: prioridades.criterio,
    etapaPrioritaria: prioridades.prioridade,
    prioridadeStatus: {
      status: prioridades.status,
      mensagem: prioridades.mensagem,
      exibirSecao: !!prioridades.prioridade,
    },
    comparativo: null,
    recomendacao: null,
    outrasOportunidades: [],
    profissionaisElegiveis: [],
    profissionaisDescartados: [],
    mensagem: null,
  }

  const projecao = projetarPresencas({
    contexto, estado: baseSimulacao, producoes: producoesValidas, janela, expediente, agoraMinutos, hoje,
  })
  resultado.resumo.profissionaisAnalisados = projecao.profissionais.size
  if (expediente.equipe) resultado.expediente.observacao = 'Expediente conforme a escala cadastrada.'
  if (!projecao.profissionais.size) {
    for (const etapa of prioridades.etapas) {
      if (etapa.podeSerPrioridade) etapa.situacaoRealocacao = { status: 'sem_elegiveis', quantidade: 0 }
    }
    resultado.profissionaisDescartados = profissionaisCadastrados.map(p => ({
      funcionarioEmail: p.email, funcionario: p.nome, motivo: projecao.motivos.get(p.email) || 'sem histórico recente',
    }))
    resultado.mensagem = 'Nenhum profissional com histórico recente está disponível para este período. Confira a escala, as ausências e os registros de produção.'
    return { resultado }
  }

  if (!prioridades.prioridade && !(parametros.incluirFila === true && etapaDestinoId != null)) {
    resultado.mensagem = prioridades.mensagem || MENSAGEM_SEM_DADOS_PRIORIDADE
    return { resultado }
  }

  const destinoId = etapaDestinoId != null
    ? etapaDestinoId
    : prioridades.prioridade.idEtapa

  const ordens = contexto.ordensPeriodo ?? ops
  const finais = finaisDasOrdens(ordens, estado.todasEtapas, estabelecimento?.peca_final)
  const realizadas = janela.dentroDoExpediente ? registrosAtuais : []
  const conclusoesPorDia = Array.isArray(contexto.resumosDiarios)
    ? conclusoesDosResumos(contexto.resumosDiarios, finais)
    : null
  const referencia = referenciaCapacidade({
    dia: janela.diaConsiderado || hoje, hoje, finais,
    historico: contexto.historicoCapacidade || producoesValidas,
    porDia: conclusoesPorDia,
    realizadas: janela.dentroDoExpediente ? lancamentosTurno : [],
  })
  return {
    resultado, contexto, estado: projecao, perfis, referenciasPorEtapa, destinoId, janela,
    incluirFila: parametros.incluirFila === true,
    dadosPecas: {
      ordens, ativas: opsAtivas, etapas: estado.todasEtapas, finais,
      historico: producoesValidas, realizadas, referencia, janela, agoraMinutos,
      hoje, jornada: jornadaMinutos, paradas: contexto.paradas,
      conclusoesPorDia,
    },
    jornadaMinutos, profissionaisCadastrados, prioridades, demanda, etapasEmAndamento,
  }
}

function explicarSemElegiveis(etapa, descartados, total) {
  const motivos = new Map()
  for (const { motivo } of descartados) motivos.set(motivo, (motivos.get(motivo) || 0) + 1)
  const experiencia = motivos.get('sem produção válida registrada na etapa de destino')
  const estimados = motivos.get('último registro na etapa de destino')
  const alocados = motivos.get('já está na etapa de destino')
  const tempo = motivos.get('sem tempo disponível no expediente')
  const origem = motivos.get('sem histórico suficiente na etapa de origem para estimar o impacto')
  const motivosEquipe = []
  const restante = experiencia === total - 1 ? 'o outro' : '1'
  if (experiencia) {
    const grupo = total === 1 ? 'o único profissional analisado'
      : experiencia === total ? `os ${total} profissionais analisados`
        : `${experiencia} dos ${total} profissionais analisados`
    motivosEquipe.push(`${grupo} não ${experiencia === 1 ? 'tem' : 'têm'} histórico nessa etapa`)
  }
  if (estimados) motivosEquipe.push(estimados === 1
    ? `${restante} tem o último registro nessa mesma etapa`
    : `${estimados} têm o último registro nessa mesma etapa`)
  if (alocados) motivosEquipe.push(alocados === 1 ? `${restante} já trabalha nela` : `${alocados} já trabalham nela`)
  if (tempo) motivosEquipe.push(tempo === 1 ? `${restante} não está disponível no período` : `${tempo} não estão disponíveis no período`)
  if (origem) motivosEquipe.push(origem === 1 ? `${restante} tem histórico insuficiente na origem` : `${origem} têm histórico insuficiente na origem`)

  const saldo = etapa.metaPendente === 1 ? '1 peça pendente' : `${etapa.metaPendente.toLocaleString('pt-BR')} peças pendentes`
  const eficiencia = etapa.eficienciaAtual?.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
  const metaAtingida = etapa.eficienciaAtual >= 100
  const situacao = eficiencia
    ? `${metaAtingida ? 'já ' : ''}está com ${eficiencia}% de eficiência e ${saldo}`
    : `tem ${saldo}`
  return {
    situacao: metaAtingida
      ? `${situacao}, então uma transferência não deve trazer ganho relevante.`
      : `${situacao}, mas ninguém está elegível para a transferência no período.`,
    equipe: motivosEquipe.length
      ? `${metaAtingida ? 'Além disso' : 'Sobre a equipe'}, ${new Intl.ListFormat('pt-BR').format(motivosEquipe)}.`
      : metaAtingida ? 'Ninguém está elegível para a transferência no período.' : '',
  }
}

function destinosDaFila({ prioridades, incluirFila }) {
  if (!incluirFila) return [prioridades.prioridade]
  return prioridades.etapas.filter(e => e.podeSerPrioridade)
}

function situacaoRealocacao(r) {
  if (r.janela.duracaoDisponivelMin <= 0) return { status: 'sem_tempo', quantidade: 0 }
  if (r.demandaDestino?.necessidadeAdicional === 0) return { status: 'demanda_coberta', quantidade: 0 }
  if (!r.profissionaisElegiveis.length) return { status: 'sem_elegiveis', quantidade: 0 }
  if (!r.recomendacao) return { status: 'sem_ganho', quantidade: 0 }
  if (r.recomendacao.avisoSimulacao) return { status: 'hipotetica', quantidade: 0 }
  return { status: 'disponivel', quantidade: 1 + r.outrasOportunidades.length }
}

function concluirAnalise(analise, producoesAnteriores = []) {
  if (analise.destinoId == null) return analise.resultado
  if (!analise.incluirFila) return analisarDestino(analise, producoesAnteriores)
  const destinos = destinosDaFila(analise)
  const resultados = destinos.map(etapa => analisarDestino({
    ...analise,
    destinoId: etapa.idEtapa,
    prioridades: { ...analise.prioridades, prioridade: etapa },
    resultado: {
      ...analise.resultado,
      etapaPrioritaria: etapa,
      resumo: { ...analise.resultado.resumo, etapaPrioritaria: etapa },
    },
  }, producoesAnteriores.filter(p => p.id_da_funcao === etapa.idEtapa)))

  // A tabela mostra todos os gargalos, mesmo com a fila restrita a um destino.
  for (const r of resultados) {
    r.etapaPrioritaria.situacaoRealocacao = situacaoRealocacao(r)
  }
  if (analise.resultado.parametros.etapaDestinoId != null) {
    const selecionado = resultados.find(r => r.etapaPrioritaria.idEtapa === analise.destinoId)
    if (selecionado) return selecionado
    const etapa = analise.resultado.etapaPrioritaria
    analise.resultado.mensagem = etapa?.metaPendente === 0
      ? etapa.descricao + ' não tem peças pendentes nas OPs em andamento.'
      : 'A etapa selecionada não atende mais aos critérios de realocação.'
    return analise.resultado
  }

  // Cada destino compartilha os mesmos dados de equipe entre suas sugestões.
  const porDestino = new Map()
  const fila = []
  for (const r of resultados) {
    if (!r.recomendacao || r.recomendacao.avisoSimulacao) continue
    porDestino.set(r.etapaPrioritaria.idEtapa, r)
    fila.push(r.recomendacao, ...r.outrasOportunidades)
  }
  if (!fila.length) return resultados.find(r => r.recomendacao) || resultados[0]

  // O score da simulação desconta a perda na origem. Em empate, prioriza o gargalo.
  const prioridade = s => porDestino.get(s.etapaDestinoId).etapaPrioritaria.score
  fila.sort((a, b) => b.score - a.score || prioridade(b) - prioridade(a) || b.deltaGeralPp - a.deltaGeralPp)
  const principal = porDestino.get(fila[0].etapaDestinoId)
  principal.outrasOportunidades = fila.slice(1)
  principal.destinosFila = {}
  for (const [id, r] of porDestino) {
    if (r === principal) continue
    const { etapaPrioritaria, demandaDestino, profissionaisElegiveis, profissionaisDescartados } = r
    principal.destinosFila[id] = {
      etapaPrioritaria,
      demandaDestino,
      profissionaisElegiveis,
      profissionaisDescartados,
    }
  }
  return principal
}

function analisarDestino(analise, producoesAnteriores) {
  const {
    resultado, contexto, estado, perfis, referenciasPorEtapa, destinoId, janela,
    jornadaMinutos, profissionaisCadastrados, prioridades, demanda, etapasEmAndamento,
  } = analise
  if (destinoId == null) return resultado

  // Experiência antiga só complementa o perfil de destino, sem alterar os indicadores atuais.
  const experienciaAnterior = calcularPerfisHistoricos({
    producoes: removerProducoesDuplicadas(producoesAnteriores).producoes,
    referenciasPorEtapa,
  })
  const { elegiveis, descartados } = identificarProfissionaisElegiveis({
    estado,
    perfis,
    modelo: contexto.modeloRitmo,
    diaPrevisto: janela.diaConsiderado || resultado.hoje,
    experienciaAnterior,
    destinoId,
    duracaoDisponivelMin: janela.duracaoDisponivelMin,
    jornadaMinutos,
    profissionaisCadastrados,
    desconsiderarTempoJaTrabalhado: janela.foraDoExpediente,
  })

  resultado.profissionaisElegiveis = elegiveis
  resultado.profissionaisDescartados = descartados

  if (janela.duracaoDisponivelMin <= 0) {
    resultado.mensagem =
      'Não há tempo útil no expediente considerado para simular a realocação. ' +
      'Ajuste o intervalo informado ou escolha outro período.'
    return resultado
  }

  const equipe = prepararEquipeProjecao({
    estado, perfis, jornadaMinutos, modelo: contexto.modeloRitmo,
    diaPrevisto: janela.diaConsiderado || resultado.hoje,
    novoTurno: janela.foraDoExpediente,
  })
  const etapa = resultado.etapaPrioritaria
  const { duracaoFixa, minutos } = resultado.parametros
  // O atalho permite simular além do fim do turno, mas exclui a pausa.
  // No automático, a janela já descontou o intervalo.
  const periodo = duracaoFixa ? minutos - janela.intervaloMinutos : janela.duracaoDisponivelMin
  const demandaDestino = projetarDemandaDestino(
    etapaDoEstado(estado, destinoId), equipe, etapa.metaPendente, periodo,
  )
  resultado.demandaDestino = demandaDestino
  if (demandaDestino.necessidadeAdicional === 0 && (!duracaoFixa || analise.incluirFila)) {
    const pecas = n => n === 1 ? '1 peça' : n.toLocaleString('pt-BR') + ' peças'
    resultado.mensagem = etapa.metaPendente === 0
      ? etapa.descricao + ' não tem peças pendentes nas OPs em andamento.'
      : 'Em ' + etapa.descricao + ', a equipe prevista' +
        ' pode produzir ' + pecas(demandaDestino.pecasEquipe) +
        ' em ' + formatarDuracao(demandaDestino.periodoMinutos) + '. A previsão cobre o saldo de ' +
        pecas(etapa.metaPendente) + ' sem realocação.'
    return resultado
  }

  if (!elegiveis.length) {
    resultado.explicacaoLocal = explicarSemElegiveis(resultado.etapaPrioritaria, descartados, resultado.resumo.profissionaisAnalisados)
    resultado.mensagem =
      'Nenhum profissional elegível para a etapa de destino com o período escolhido. ' +
      'Verifique o histórico na etapa de destino e o tempo disponível dos profissionais.'
    return resultado
  }

  const previsaoPecas = prepararPrevisaoPecas({
    ...analise.dadosPecas, demanda, periodo, equipe,
  })
  resultado.previsaoPecas = previsaoPecas.resumo
  const simulacoes = elegiveis
    .map(candidato => simularRealocacao({
      estado,
      perfis,
      equipe,
      candidato,
      demandaDestino,
      demandaOrigem: etapasEmAndamento.has(candidato.etapaOrigemId)
        ? demanda.get(candidato.etapaOrigemId)
        : { meta: 0, pendente: 0 },
      otimizarDuracao: !duracaoFixa,
      duracaoFixa,
      previsaoPecas,
      duracaoMinutos: duracaoFixa ? periodo : candidato.duracaoMinutos,
      etapaPrioritariaId: prioridades.prioridade.idEtapa,
      erroModeloPp: contexto.modeloRitmo?.ativo ? contexto.modeloRitmo.erroModeloPp : null,
    }))
    .filter(Boolean)

  const { recomendacao, mensagem, outrasOportunidades } = gerarRecomendacao({
    simulacoes,
    duracaoFixa,
    etapaPrioritaria: prioridades.prioridade,
    janela,
  })

  resultado.recomendacao = recomendacao
  resultado.mensagem = mensagem
  resultado.outrasOportunidades = outrasOportunidades || []

  if (recomendacao) {
    // Cada sugestão da fila pode ter sua própria troca/cadeia confirmável.
    for (const sugestao of [recomendacao, ...(resultado.outrasOportunidades || [])]) {
      sugestao.trocaRealocacao = analisarTrocaRealocacao({
        estado, perfis, equipe, demanda, recomendacao: sugestao,
        modelo: contexto.modeloRitmo,
        diaPrevisto: janela.diaConsiderado || resultado.hoje,
        profissionaisCadastrados,
      })
    }
    resultado.trocaRealocacao = recomendacao.trocaRealocacao

    resultado.resumo.eficienciaGeralEstimada = recomendacao.depois.eficienciaGeral
    resultado.resumo.diferencaPp = recomendacao.deltaGeralPp
    resultado.resumo.duracaoRecomendadaMin = recomendacao.duracaoMinutos
    resultado.comparativo = recomendacao.comparativo
  } else if (estado.tempoTotal > 0) {
    resultado.resumo.eficienciaGeralEstimada = resultado.resumo.eficienciaGeralAtual
    resultado.resumo.diferencaPp = 0
    resultado.comparativo = [
      {
        indicador: 'Eficiência geral',
        atual: `${estado.eficienciaGeral}%`,
        simulado: `${estado.eficienciaGeral}%`,
        diferencaPp: 0,
      },
    ]
  }

  return resultado
}

// ══════════════════════════════════════════════════════════════════════════════
// CARREGAMENTO DE DADOS (Prisma, sem N+1)
// ══════════════════════════════════════════════════════════════════════════════

// Uma decisão reserva o profissional desde a confirmação até o fim previsto (exclusivo).
async function realocacoesEmAndamento(db, cnpj, agora, email) {
  return db.$queryRaw`
    SELECT id, funcionarioEmail
    FROM RealocacaoInteligente
    WHERE estabelecimentoCnpj = ${cnpj}
      AND status = 'confirmada'
      AND criadoEm <= ${agora}
      AND TIMESTAMPADD(MINUTE, duracaoMinutos, criadoEm) > ${agora}
      ${email ? Prisma.sql`AND funcionarioEmail = ${email}` : Prisma.empty}
  `
}

async function carregarContextoInteligencia(cnpj, { diasHistorico = DIAS_HISTORICO_PADRAO } = {}) {
  if (!cnpj) {
    const err = new Error('Estabelecimento não identificado.')
    err.statusCode = 400
    throw err
  }

  const dias = Math.min(
    DIAS_HISTORICO_MAX,
    Math.max(1, Number(diasHistorico) || DIAS_HISTORICO_PADRAO),
  )

  const hoje = dateToSP(new Date())
  const dataInicio = diaAnterior(hoje, dias - 1)
  const { gte, lt } = rangeConsultaAmpliada(dataInicio, hoje)
  const inicioLeitura = rangeConsultaAmpliada(diaAnterior(hoje, Math.max(30, dias - 1)), hoje).gte
  const faixaHoje = rangeConsultaAmpliada(hoje, hoje)
  const diasResumo = Math.max(30, dias)

  const [
    estabelecimento,
    producoes,
    referencias,
    profissionaisCadastrados,
    etapas,
    ordensPeriodo,
    producoesAtivasAnteriores,
    faltas, reservas, escala, paradas,
  ] = await Promise.all([
    prisma.estabelecimento.findUnique({
      where: { cnpj },
      select: { cnpj: true, nome: true, tempo_de_producao: true, peca_final: true },
    }),

    // Somente os lançamentos de hoje: o histórico vem dos resumos diários.
    prisma.producao.findMany({
      where: { id_Estabelecimento: cnpj, data_inicio: { gte: faixaHoje.gte, lt: faixaHoje.lt } },
      include: {
        producao_funcionario: { select: { email: true, nome: true, foto: true } },
        producao_peca: { select: { status: true } },
        producao_etapa: {
          select: { id_da_funcao: true, descricao: true, tempo_padrao: true },
        },
      },
      orderBy: [{ data_inicio: 'asc' }, { horaNumero: 'asc' }],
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

    prisma.usuarios.findMany({
      where: { estabelecimentoCnpj: cnpj, status: 'ativo' },
      select: { email: true, nome: true, foto: true, funcoes: true, status: true },
    }),

    prisma.etapa.findMany({
      where: { id_Estabelecimento: cnpj },
      select: {
        id_da_funcao: true,
        descricao: true,
        tempo_padrao: true,
        grupoEtapaId: true,
      },
    }),

    prisma.pecasOP.findMany({
      where: {
        id_Estabelecimento: cnpj,
        OR: [
          { status: STATUS_OP_EM_ANDAMENTO },
          { producao_peca: { some: { data_inicio: { gte: inicioLeitura, lt } } } },
        ],
      },
      select: {
        id_da_op: true,
        tempo_padrao: true,
        descricao: true,
        quantidade_pecas: true,
        status: true,
        etapas: {
          orderBy: { id: 'asc' },
          select: { id_da_funcao: true, quantidade_meta: true, status: true },
        },
      },
    }),
    prisma.producao.findMany({
      where: {
        id_Estabelecimento: cnpj,
        data_inicio: { lt: gte },
        producao_peca: { id_Estabelecimento: cnpj, status: STATUS_OP_EM_ANDAMENTO },
      },
      select: {
        id_da_producao: true, dataReferencia: true, hora_registro: true, tipoRegistro: true,
        id_da_op: true, id_da_funcao: true, id_funcionario: true, data_inicio: true,
        quantidade_pecas: true, tempo_produzido: true,
        producao_etapa: { select: { tempo_padrao: true } },
      },
    }),
    prisma.faltas.findMany({
      where: { estabelecimento: cnpj, data: { gte: new Date(hoje), lt: new Date(somarDias(hoje, 8)) } },
      select: { data: true, funcionarioId: true, tipo: true, horarioInicial: true, horarioFinal: true },
    }),
    realocacoesEmAndamento(prisma, cnpj, new Date()),
    // A coluna de monitoramento existe apenas nas instalações com o módulo de turnos.
    prisma.$queryRaw`SELECT monitoramento FROM Estabelecimento WHERE cnpj = ${cnpj}`
      .catch(err => {
        if (err.code === 'P2010' && String(err.meta?.code) === '1054') return []
        throw err
      }),
    prisma.intercorrencias.findMany({
      where: { estabelecimentoCnpj: cnpj, data_ocorrencia: { gte: new Date(hoje), lt: new Date(somarDias(hoje, 9)) } },
      select: { data_ocorrencia: true, etapa: true, classificacao: true, tempo_perda: true },
    }),
  ])

  if (!estabelecimento) {
    const err = new Error('Estabelecimento não encontrado.')
    err.statusCode = 404
    throw err
  }

  const resumos = await carregarResumos(cnpj, { dias: diasResumo, hoje })
  const resumosPerfil = resumos.filter(r => r.dia >= dataInicio)
  const tempoPadraoPorEtapa = new Map(
    etapas.map(e => [e.id_da_funcao, Number(e.tempo_padrao) || 0]),
  )
  // Linhas diárias viram lançamentos sintéticos só para presenças, expediente
  // e progresso das OPs; ritmos e conclusões vêm direto dos resumos.
  const producoesResumo = resumosPerfil
    .filter(r => r.dia < hoje && Number(r.producao) > 0)
    .map((r, indice) => ({
      id_da_producao: -(indice + 1),
      id_Estabelecimento: cnpj,
      id_funcionario: r.funcionarioEmail,
      id_da_funcao: r.etapaId,
      id_da_op: r.opId || null,
      quantidade_pecas: Number(r.producao) || 0,
      data_inicio: new Date(`${r.dia}T12:00:00.000Z`),
      hora_registro: r.minutoInicio == null ? null : formatarHora(r.minutoInicio),
      horaNumero: r.minutoInicio == null ? null : Math.floor(r.minutoInicio / 60),
      ultimoMinuto: r.ultimoMinuto ?? r.minutoInicio ?? null,
      producao_etapa: {
        id_da_funcao: r.etapaId,
        tempo_padrao: tempoPadraoPorEtapa.get(r.etapaId) || 0,
      },
    }))

  return {
    cnpj,
    estabelecimento,
    producoesHistorico: [...producoesResumo, ...producoes],
    resumosDiarios: resumos,
    perfis: montarPerfisDosResumos(resumosPerfil),
    faltas, reservas, paradas,
    turnos: escala[0]?.monitoramento?.ativo ? escala[0].monitoramento.turnos : [],
    inicioConsulta: gte,
    producoesAtivasAnteriores,
    referencias,
    profissionaisCadastrados,
    etapas,
    ordensPeriodo,
    opsAtivas: ordensPeriodo.filter(op => op.status === STATUS_OP_EM_ANDAMENTO),
    diasHistorico: dias,
    agora: new Date(),
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// API DE ALTO NÍVEL
// ══════════════════════════════════════════════════════════════════════════════

async function analisar(cnpj, parametros = {}) {
  const contexto = await carregarContextoInteligencia(cnpj, {
    diasHistorico: parametros.diasHistorico,
  })
  const analise = prepararAnalise(contexto, parametros)
  const { destinoId, estado, perfis } = analise
  if (contexto.diasHistorico === DIAS_HISTORICO_PADRAO && process.env.MODELO_RITMO !== 'off') {
    contexto.modeloRitmo = await obterModelo(cnpj, perfis, analise.resultado.hoje)
    const { pesos, ...metricas } = contexto.modeloRitmo
    analise.resultado.modeloRitmo = metricas
  }
  if (destinoId == null) return analise.resultado

  const semHistoricoRecente = destinosDaFila(analise).map(({ idEtapa }) => ({
    id_da_funcao: idEtapa,
    id_funcionario: { in: [...estado.profissionais.keys()].filter(email =>
      !perfis.porFuncionario.get(email)?.porEtapa.has(idEtapa),
    ) },
  })).filter(filtro => filtro.id_funcionario.in.length)
  const anteriores = semHistoricoRecente.length ? await prisma.producao.findMany({
    where: {
      id_Estabelecimento: cnpj,
      OR: semHistoricoRecente,
      data_inicio: { lt: contexto.inicioConsulta },
      quantidade_pecas: { gt: 0 },
    },
    include: { producao_etapa: { select: { tempo_padrao: true } } },
    orderBy: [{ data_inicio: 'asc' }, { horaNumero: 'asc' }],
  }) : []
  return concluirAnalise(analise, anteriores)
}

async function obterResumo(cnpj, parametros = {}) {
  const resultado = await analisar(cnpj, parametros)

  return {
    geradoEm: resultado.geradoEm,
    estabelecimento: resultado.estabelecimento,
    hoje: resultado.hoje,
    base: resultado.base,
    janela: resultado.janela,
    expediente: resultado.expediente,
    previsao: resultado.previsao,
    resumo: resultado.resumo,
    etapaPrioritaria: resultado.etapaPrioritaria,
    prioridadeStatus: resultado.prioridadeStatus,
    etapasPrioritarias: resultado.etapasPrioritarias.slice(0, 5),
    criterioPrioridade: resultado.criterioPrioridade,
    parametros: resultado.parametros,
    mensagem: resultado.mensagem,
  }
}

async function obterEtapasPrioritarias(cnpj, parametros = {}) {
  const resultado = await analisar(cnpj, parametros)
  return {
    geradoEm: resultado.geradoEm,
    base: resultado.base,
    janela: resultado.janela,
    expediente: resultado.expediente,
    previsao: resultado.previsao,
    etapaPrioritaria: resultado.etapaPrioritaria,
    prioridadeStatus: resultado.prioridadeStatus,
    etapasPrioritarias: resultado.etapasPrioritarias,
    criterioPrioridade: resultado.criterioPrioridade,
    mensagem: resultado.mensagem,
  }
}

async function obterProfissionaisElegiveis(cnpj, parametros = {}) {
  const resultado = await analisar(cnpj, parametros)
  return {
    geradoEm: resultado.geradoEm,
    base: resultado.base,
    janela: resultado.janela,
    etapaPrioritaria: resultado.etapaPrioritaria,
    profissionaisElegiveis: resultado.profissionaisElegiveis,
    profissionaisDescartados: resultado.profissionaisDescartados,
    mensagem: resultado.mensagem,
  }
}

/**
 * Persiste a decisão do gestor. NÃO altera etapa do funcionário e NÃO grava
 * produção — apenas registra a decisão para histórico/comparação posterior.
 */
async function confirmarRealocacao(cnpj, usuarioEmail, dados = {}) {
  const duracaoMinutos = Number(dados.duracaoMinutos)
  if (!Number.isInteger(duracaoMinutos) || duracaoMinutos <= 0) {
    const err = new Error('duracaoMinutos deve ser maior que zero.')
    err.statusCode = 400
    throw err
  }

  // Aceita uma realocação simples ou uma troca/cadeia com até 5 movimentos.
  const lista = Array.isArray(dados.movimentos) && dados.movimentos.length
    ? dados.movimentos
    : [{ ...dados }]
  if (lista.length > MAX_ETAPAS_TROCA_REALOCACAO) {
    const err = new Error(`A troca pode ter no máximo ${MAX_ETAPAS_TROCA_REALOCACAO} etapas.`)
    err.statusCode = 400
    throw err
  }
  const movimentos = lista.map(movimento => {
    const funcionarioEmail = movimento?.funcionarioEmail
    const etapaOrigemId = Number(movimento?.etapaOrigemId)
    const etapaDestinoId = Number(movimento?.etapaDestinoId)
    if (typeof funcionarioEmail !== 'string' || !funcionarioEmail) {
      throw Object.assign(new Error('funcionarioEmail é obrigatório.'), { statusCode: 400 })
    }
    if (!Number.isFinite(etapaOrigemId) || !Number.isFinite(etapaDestinoId) || etapaOrigemId === etapaDestinoId) {
      throw Object.assign(new Error('Etapas de origem e destino inválidas.'), { statusCode: 400 })
    }
    return { funcionarioEmail, etapaOrigemId, etapaDestinoId, dados: movimento }
  })
  const emails = [...new Set(movimentos.map(m => m.funcionarioEmail))]
  if (emails.length !== movimentos.length) {
    const err = new Error('Cada funcionário pode aparecer uma vez na troca.')
    err.statusCode = 400
    throw err
  }

  // Numa troca/cadeia, os movimentos devem fechar um único ciclo com etapas distintas.
  if (movimentos.length > 1) {
    const origens = movimentos.map(m => String(m.etapaOrigemId))
    const destinos = movimentos.map(m => String(m.etapaDestinoId))
    const etapasRepetidas = new Set(origens).size !== movimentos.length ||
      new Set(destinos).size !== movimentos.length
    if (etapasRepetidas) {
      const err = new Error('Cada etapa deve aparecer uma única vez como origem e como destino na troca.')
      err.statusCode = 400
      throw err
    }
    const porOrigem = new Map(movimentos.map(m => [String(m.etapaOrigemId), String(m.etapaDestinoId)]))
    const inicio = origens[0]
    const visitadas = new Set()
    let atual = inicio
    while (!visitadas.has(atual) && porOrigem.has(atual)) {
      visitadas.add(atual)
      atual = porOrigem.get(atual)
    }
    if (visitadas.size !== movimentos.length || atual !== inicio) {
      const err = new Error('Os movimentos da troca precisam formar um ciclo fechado entre as etapas.')
      err.statusCode = 400
      throw err
    }
  }

  // Multi-tenancy: funcionários e etapas precisam ser do MESMO estabelecimento.
  const etapasIds = [...new Set(movimentos.flatMap(m => [m.etapaOrigemId, m.etapaDestinoId]))]
  const etapas = await prisma.etapa.count({
    where: {
      id_Estabelecimento: cnpj,
      id_da_funcao: { in: etapasIds },
    },
  })
  if (etapas !== etapasIds.length) {
    const err = new Error('As etapas informadas não pertencem a este estabelecimento.')
    err.statusCode = 403
    throw err
  }

  const registros = await prisma.$transaction(async tx => {
    // Serializa confirmações dos profissionais envolvidos, inclusive em abas diferentes.
    const funcionarios = await tx.$queryRaw`
      SELECT email, nome FROM Usuarios
      WHERE estabelecimentoCnpj = ${cnpj} AND email IN (${Prisma.join(emails)})
      ORDER BY email
      FOR UPDATE
    `
    if (funcionarios.length !== emails.length) {
      throw Object.assign(new Error('Profissional não pertence a este estabelecimento.'), { statusCode: 403 })
    }
    const nomes = new Map(funcionarios.map(f => [f.email, f.nome]))
    const criadoEm = new Date()
    for (const email of emails) {
      const ativas = await realocacoesEmAndamento(tx, cnpj, criadoEm, email)
      if (ativas.length) {
        throw Object.assign(new Error('Este profissional já possui uma realocação em andamento.'), {
          statusCode: 409,
        })
      }
    }

    const criados = []
    for (const mov of movimentos) {
      const base = mov.dados
      const pick = campo => base[campo] ?? dados[campo]
      const data = {
        criadoEm,
        estabelecimentoCnpj: cnpj,
        criadoPor: usuarioEmail || null,
        funcionarioEmail: mov.funcionarioEmail,
        funcionarioNome: nomes.get(mov.funcionarioEmail) || null,
        etapaOrigemId: mov.etapaOrigemId,
        etapaDestinoId: mov.etapaDestinoId,
        duracaoMinutos,
        modoTempo: pick('modoTempo') || MODOS_TEMPO.PERSONALIZADO,
        confianca: pick('confianca') || 'baixa',
        eficienciaGeralAntes: numeroOuNulo(pick('eficienciaGeralAntes')),
        eficienciaGeralDepois: numeroOuNulo(pick('eficienciaGeralDepois')),
        eficienciaOrigemAntes: numeroOuNulo(pick('eficienciaOrigemAntes')),
        eficienciaOrigemDepois: numeroOuNulo(pick('eficienciaOrigemDepois')),
        eficienciaDestinoAntes: numeroOuNulo(pick('eficienciaDestinoAntes')),
        eficienciaDestinoDepois: numeroOuNulo(pick('eficienciaDestinoDepois')),
        capacidadeAntes: numeroInteiroOuNulo(pick('capacidadeAntes')),
        capacidadeDepois: numeroInteiroOuNulo(pick('capacidadeDepois')),
        justificativa: pick('justificativa') || null,
        status: 'confirmada',
        simuladoEm: pick('geradoEm') ? new Date(pick('geradoEm')) : criadoEm,
      }
      criados.push(await tx.realocacaoInteligente.create({ data }))
    }
    return criados
  })

  const registro = registros[0]
  return {
    id: registro.id,
    ids: registros.map(r => r.id),
    registros,
    mensagem: registros.length > 1
      ? `Troca registrada como decisão do gestor com ${registros.length} movimentos. Nenhuma etapa ` +
        'foi alterada e nenhuma produção foi lançada automaticamente.'
      : 'Realocação registrada como decisão do gestor. Nenhuma etapa foi alterada e nenhuma ' +
        'produção foi lançada automaticamente.',
    registro,
  }
}

function numeroOuNulo(valor) {
  const n = Number(valor)
  return Number.isFinite(n) ? n : null
}

function numeroInteiroOuNulo(valor) {
  if (valor == null) return null
  const n = Number(valor)
  return Number.isFinite(n) ? Math.round(n) : null
}

// Eficiência da produção informada, com a mesma regra de SAM dos resumos.
function eficienciaDeProducoes(producoes = [], referenciasPorEtapa = new Map()) {
  let ponderada = 0
  let tempo = 0
  for (const linha of agregarProducoes(producoes, referenciasPorEtapa)) {
    ponderada += linha.producaoPonderada
    tempo += linha.tempoTrabalhado
  }
  return {
    eficiencia: tempo > 0
      ? Math.round(calcularEficienciaExata({ producaoPonderada: ponderada, tempoTrabalhado: tempo }) * 10) / 10
      : null,
    tempoTrabalhado: round2(tempo),
  }
}

/**
 * Fecha as realocações confirmadas cujo período já terminou.
 * Grava a eficiência real na etapa de destino durante o período e compara
 * com o previsto (diferença e erro absoluto).
 *
 * - Período vencido sem produção no destino NÃO é encerrado: continua
 *   'confirmada' e é reavaliado nas próximas chamadas, para medir uma
 *   produção registrada depois com data dentro do período.
 * - Período já encerrado sem resultado é reavaliado enquanto o término estiver
 *   dentro de JANELA_REAVALIACAO_MS; se a produção chegar, o resultado é gravado.
 * Idempotente: não atualiza registros cujo resultado já está gravado igual.
 */
async function fecharRealocacoes(cnpj, agora = new Date()) {
  const limiteCriacao = new Date(agora.getTime() - JANELA_FECHAMENTO_DIAS * 24 * 60 * 60 * 1000)
  const candidatas = await prisma.realocacaoInteligente.findMany({
    where: {
      estabelecimentoCnpj: cnpj,
      status: { in: ['confirmada', 'encerrada'] },
      criadoEm: { gte: limiteCriacao },
    },
    orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
    take: LIMITE_FECHAMENTO_REGISTROS,
  })
  const limiteReavaliacao = agora.getTime() - JANELA_REAVALIACAO_MS
  const vencidas = candidatas
    .map(registro => {
      const criadoEm = new Date(registro.criadoEm)
      return {
        registro,
        criadoEm,
        termino: new Date(criadoEm.getTime() + registro.duracaoMinutos * 60000),
      }
    })
    .filter(({ registro, criadoEm, termino }) =>
      criadoEm >= limiteCriacao &&
      termino <= agora &&
      (registro.status === 'confirmada' || termino.getTime() >= limiteReavaliacao))
  if (!vencidas.length) return { fechadas: 0, comRealizado: 0, pendentes: 0 }

  const emails = [...new Set(vencidas.map(({ registro }) => registro.funcionarioEmail))]
  const etapasIds = [...new Set(vencidas.map(({ registro }) => Number(registro.etapaDestinoId)))]
  const inicio = new Date(Math.min(...vencidas.map(({ registro }) => new Date(registro.criadoEm).getTime())))
  const [producoes, referencias] = await Promise.all([
    prisma.producao.findMany({
      where: {
        id_Estabelecimento: cnpj,
        id_funcionario: { in: emails },
        id_da_funcao: { in: etapasIds },
        data_inicio: { gte: inicio, lte: agora },
      },
      include: {
        producao_etapa: { select: { id_da_funcao: true, descricao: true, tempo_padrao: true } },
      },
    }),
    prisma.tempoReferencia.findMany({
      where: { estabelecimentoCnpj: cnpj, id_da_funcao: { in: etapasIds } },
      select: {
        id: true, id_funcionario: true, id_da_funcao: true, tempo_minutos: true,
        tempo_por_peca: true, criadoEm: true, data_medicao: true, opId: true,
      },
    }),
  ])
  const referenciasPorEtapa = agruparReferenciasPorEtapa(referencias)

  let fechadas = 0
  let comRealizado = 0
  let pendentes = 0
  await Promise.all(vencidas.map(async ({ registro, criadoEm, termino }) => {
    const doDestino = producoes.filter(prod =>
      prod.id_funcionario === registro.funcionarioEmail &&
      Number(prod.id_da_funcao) === Number(registro.etapaDestinoId) &&
      prod.data_inicio >= criadoEm && prod.data_inicio <= termino
    )
    const { eficiencia } = eficienciaDeProducoes(doDestino, referenciasPorEtapa)

    if (eficiencia == null) {
      // Sem produção no período: não encerra só por vencer o tempo.
      // Continua aberta para medir uma produção lançada depois com data no período.
      if (registro.status === 'confirmada') pendentes += 1
      return
    }

    const previsto = registro.eficienciaDestinoDepois
    const diferenca = previsto != null ? arredondar1(eficiencia - previsto) : null
    const erroAbsoluto = diferenca == null ? null : arredondar1(Math.abs(diferenca))
    const jaGravado = registro.status === 'encerrada' &&
      registro.eficienciaDestinoRealizada === eficiencia &&
      (registro.diferencaDestinoPp ?? null) === diferenca &&
      (registro.erroAbsolutoPp ?? null) === erroAbsoluto

    if (registro.status !== 'encerrada') fechadas += 1
    comRealizado += 1
    if (jaGravado) return

    await prisma.realocacaoInteligente.update({
      where: { id: registro.id },
      data: {
        status: 'encerrada',
        realizadoEm: termino,
        eficienciaDestinoRealizada: eficiencia,
        diferencaDestinoPp: diferenca,
        erroAbsolutoPp: erroAbsoluto,
      },
    })
  }))
  return { fechadas, comRealizado, pendentes }
}

/**
 * Histórico de decisões + comparação com a eficiência efetivamente realizada
 * na etapa de destino (quando já existe produção depois da confirmação).
 */
async function obterHistorico(cnpj, { limite = 20, diasHistorico = DIAS_HISTORICO_PADRAO } = {}) {
  const take = Math.min(100, Math.max(1, Number(limite) || 20))

  const agora = new Date()
  // Ao consultar o histórico, encerra períodos vencidos e grava o realizado.
  // Falha no fechamento não pode derrubar a consulta do histórico.
  try {
    await fecharRealocacoes(cnpj, agora)
  } catch (erro) {
    console.error('[fecharRealocacoes] falha ao fechar realocações:', erro?.message || erro)
  }
  const [recentes, ativas] = await Promise.all([
    prisma.realocacaoInteligente.findMany({
      where: { estabelecimentoCnpj: cnpj },
      orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
      take,
    }),
    realocacoesEmAndamento(prisma, cnpj, agora),
  ])
  // Mantém visíveis as decisões ainda vigentes mesmo depois de outras confirmações.
  const idsRecentes = new Set(recentes.map(r => r.id))
  const extras = ativas.map(r => r.id).filter(id => !idsRecentes.has(id))
  const registros = recentes
  if (extras.length) {
    const anteriores = await prisma.realocacaoInteligente.findMany({
      where: { estabelecimentoCnpj: cnpj, id: { in: extras } },
      orderBy: { criadoEm: 'desc' },
    })
    registros.push(...anteriores)
  }

  if (!registros.length) return { registros: [], observacao: 'Nenhuma realocação confirmada.' }

  const emails = [...new Set(registros.map(r => r.funcionarioEmail))]
  const etapasIds = [...new Set(registros.map(r => r.etapaDestinoId))]

  const hoje = dateToSP(new Date())
  const dataInicio = diaAnterior(hoje, Math.max(1, Number(diasHistorico) || DIAS_HISTORICO_PADRAO) - 1)
  const { gte, lt } = rangeConsultaAmpliada(dataInicio, hoje)

  const [producoes, referencias, etapas] = await Promise.all([
    prisma.producao.findMany({
      where: {
        id_Estabelecimento: cnpj,
        id_funcionario: { in: emails },
        id_da_funcao: { in: etapasIds },
        data_inicio: { gte, lt },
      },
      include: {
        producao_etapa: { select: { id_da_funcao: true, descricao: true, tempo_padrao: true } },
      },
    }),
    prisma.tempoReferencia.findMany({
      where: { estabelecimentoCnpj: cnpj, id_da_funcao: { in: etapasIds } },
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
    }),
    prisma.etapa.findMany({
      where: {
        id_Estabelecimento: cnpj,
        id_da_funcao: { in: [...new Set(registros.flatMap(r => [r.etapaOrigemId, r.etapaDestinoId]))] },
      },
      select: { id_da_funcao: true, descricao: true },
    }),
  ])

  const nomesEtapas = new Map(etapas.map(e => [e.id_da_funcao, e.descricao]))
  const referenciasPorEtapa = agruparReferenciasPorEtapa(referencias)

  const avaliados = registros.map(registro => {
    const criadoEm = new Date(registro.criadoEm)
    const termino = new Date(criadoEm.getTime() + registro.duracaoMinutos * 60000)
    // Mesma janela do fechamento: da confirmação até o término (ou agora,
    // se o período ainda está em andamento). Produção fora dela não conta.
    const fimPeriodo = termino < agora ? termino : agora
    const doDestino = producoes.filter(prod =>
      prod.id_funcionario === registro.funcionarioEmail &&
      Number(prod.id_da_funcao) === Number(registro.etapaDestinoId) &&
      prod.data_inicio >= criadoEm && prod.data_inicio <= fimPeriodo
    )

    const calculado = eficienciaDeProducoes(doDestino, referenciasPorEtapa)
    const encerrada = registro.status === 'encerrada'
    const eficienciaRealizada = encerrada
      ? (registro.eficienciaDestinoRealizada ?? null)
      : calculado.eficiencia
    const tempo = calculado.tempoTrabalhado
    const diferencaDestinoPp = encerrada
      ? (registro.diferencaDestinoPp ?? null)
      : eficienciaRealizada != null && registro.eficienciaDestinoDepois != null
        ? arredondar1(eficienciaRealizada - registro.eficienciaDestinoDepois)
        : null

    return {
      id: registro.id,
      criadoEm: registro.criadoEm,
      terminoPrevisto: termino,
      etapaOrigem: nomesEtapas.get(registro.etapaOrigemId),
      etapaDestino: nomesEtapas.get(registro.etapaDestinoId),
      funcionario: registro.funcionarioNome || registro.funcionarioEmail,
      funcionarioEmail: registro.funcionarioEmail,
      etapaOrigemId: registro.etapaOrigemId,
      etapaDestinoId: registro.etapaDestinoId,
      duracaoMinutos: registro.duracaoMinutos,
      modoTempo: registro.modoTempo,
      confianca: registro.confianca,
      status: registro.status,
      realizadoEm: registro.realizadoEm || null,
      previsao: {
        eficienciaGeralAntes: registro.eficienciaGeralAntes,
        eficienciaGeralDepois: registro.eficienciaGeralDepois,
        eficienciaDestinoDepois: registro.eficienciaDestinoDepois,
      },
      realizado: {
        eficienciaDestino: eficienciaRealizada,
        tempoTrabalhado: round2(tempo),
        registros: doDestino.length,
      },
      diferencaDestinoPp,
      erroAbsolutoPp: diferencaDestinoPp == null ? null : arredondar1(Math.abs(diferencaDestinoPp)),
    }
  })

  for (const item of avaliados) {
    const criado = item.criadoEm ? new Date(item.criadoEm).getTime() : 0
    item.reversivel = (item.status === 'confirmada' || item.status === 'encerrada') &&
      (agora.getTime() - criado) <= JANELA_REVERSAO_MS
  }

  const encerradas = avaliados.filter(item =>
    item.status === 'encerrada' &&
    item.realizado.eficienciaDestino != null &&
    item.previsao.eficienciaDestinoDepois != null
  )
  const diferencas = encerradas.map(item =>
    item.realizado.eficienciaDestino - item.previsao.eficienciaDestinoDepois
  )
  const calibracao = {
    encerradas: avaliados.filter(item => item.status === 'encerrada').length,
    comRealizado: encerradas.length,
    erroMedioAbsolutoPp: diferencas.length
      ? arredondar1(diferencas.reduce((soma, valor) => soma + Math.abs(valor), 0) / diferencas.length)
      : null,
    viesMedioPp: diferencas.length
      ? arredondar1(diferencas.reduce((soma, valor) => soma + valor, 0) / diferencas.length)
      : null,
  }

  return {
    registros: avaliados,
    agora,
    calibracao,
    observacao:
      'Previsão é estimativa. A coluna realizada usa a produção do profissional na etapa de destino durante o período da realocação.',
  }
}

async function reverterRealocacao(cnpj, id) {
  const registroId = Number(id)
  if (!Number.isInteger(registroId) || registroId <= 0) {
    const err = new Error('id da realocação inválido.')
    err.statusCode = 400
    throw err
  }

  const registro = await prisma.realocacaoInteligente.findFirst({
    where: { id: registroId, estabelecimentoCnpj: cnpj },
  })
  if (!registro) {
    const err = new Error('Realocação não encontrada.')
    err.statusCode = 404
    throw err
  }
  if (registro.status !== 'confirmada' && registro.status !== 'encerrada') {
    const err = new Error('Esta realocação não pode ser revertida (status: ' + registro.status + ').')
    err.statusCode = 409
    throw err
  }

  const agora = new Date()
  if (agora.getTime() - registro.criadoEm.getTime() > JANELA_REVERSAO_MS) {
    const err = new Error('Janela de reversão expirada (24 horas após a confirmação).')
    err.statusCode = 409
    throw err
  }

  await prisma.realocacaoInteligente.update({
    where: { id: registro.id },
    data: { status: 'revertida' },
  })

  return {
    id: registro.id,
    mensagem: 'Realocação revertida. O histórico foi atualizado.',
  }
}

module.exports = {
  // Constantes
  MODOS_TEMPO,
  DURACOES_SUGERIDAS,
  JORNADA_PADRAO_MIN,
  PESOS_PRIORIDADE,
  GANHO_MINIMO_PP,

  // Utilidades de hora/janela
  minutosDaHora,
  minutosDaProducao,
  agoraEmSaoPaulo,
  formatarHora,
  formatarDuracao,
  formatarDataCurta,
  diaDaSemana,
  somarDias,
  resolverExpedienteReferencia,
  resolverJanelaTurno,

  // Classificação de etapas (evidência × ausência de produção)
  LACUNA_MINIMA_PP,
  classificarEtapa,
  MENSAGEM_SEM_DADOS_PRIORIDADE,
  MENSAGEM_SEM_NECESSIDADE,
  MENSAGEM_SEM_DEMANDA,

  // Estatística/confiança
  classificarConfianca,
  calcularPerfisHistoricos,

  // Estado / prioridade / elegibilidade
  calcularEstadoAtual,
  referenciaCapacidade,
  projetarCapacidade,
  prepararPrevisaoPecas,
  calcularDemandaPorEtapa,
  identificarEtapaPrioritaria,
  identificarProfissionaisElegiveis,
  menorConfianca,

  // Simulação / recomendação
  simularRealocacao,
  compararCenarios,
  gerarRecomendacao,
  MAX_ETAPAS_TROCA_REALOCACAO,
  simularTrocaEtapas,
  analisarTrocaRealocacao,

  // Núcleo + carregamento
  analisarContexto,
  carregarContextoInteligencia,

  // API de alto nível
  analisar,
  obterResumo,
  obterEtapasPrioritarias,
  obterProfissionaisElegiveis,
  confirmarRealocacao,
  obterHistorico,
  reverterRealocacao,
  fecharRealocacoes,
  calcularIncerteza,
  eficienciaDeProducoes,
  montarPerfisDosResumos,
}
