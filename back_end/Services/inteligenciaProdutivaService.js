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

const { PrismaClient, Prisma } = require('@prisma/client')
const modeloRitmo = require('./modeloRitmo')
const { obterModelo } = require('./registroModeloRitmo')

const {
  dateToSP,
  diaDaProducao,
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

const prisma = new PrismaClient()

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
  const limite = foraDoExpediente ? jornada : restanteTurno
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

  const converter = mapa => {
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

  const porFuncionarioFinal = new Map()
  for (const [email, dados] of porFuncionario) {
    porFuncionarioFinal.set(email, { porEtapa: converter(dados.porEtapa) })
  }

  return { porFuncionario: porFuncionarioFinal, porEtapa: converter(porEtapa) }
}

// ══════════════════════════════════════════════════════════════════════════════
// ESTADO ATUAL (dia-base)
// ══════════════════════════════════════════════════════════════════════════════

function calcularPecasEquivalentes(minutosPorOp, ordens, etapasMap) {
  const porId = new Map(ordens.map(op => [op.id_da_op, op]))
  let total = 0
  for (const [id, minutos] of minutosPorOp) {
    const op = porId.get(id)
    let tempoPeca = Number(op?.tempo_padrao)
    if (!(tempoPeca > 0)) {
      if (!op?.etapas?.length) return null
      tempoPeca = 0
      for (const etapa of op.etapas) {
        const tempo = etapasMap.get(etapa.id_da_funcao)?.tempoPadrao
        if (!(tempo > 0)) return null
        tempoPeca += tempo
      }
    }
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
 * Consolida a produção do DIA-BASE (hoje, ou o último dia com produção) por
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
      dataProducao: diaBase,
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
  'As etapas com produção registrada não têm demanda pendente em OPs ativas. Sem demanda ' +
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
function classificarEtapa({ etapa, historico = null, demanda = null } = {}) {
  const temProducao = etapa.producao > 0
  const registrosHistorico = Number(historico?.registros) || 0
  const diasHistorico = Number(historico?.dias) || 0
  const historicoSuficiente = registrosHistorico >= 8 && diasHistorico >= 3
  const pendente = Number(demanda?.pendente) || 0

  // Eficiência de referência: a do período quando há produção; senão a do
  // histórico confiável da própria etapa (nunca 0% por ausência de apontamento).
  const eficienciaReferencia = temProducao
    ? etapa.eficienciaExata
    : historicoSuficiente
      ? historico.eficiencia
      : null

  const lacuna = eficienciaReferencia != null ? arredondar1(100 - eficienciaReferencia) : null

  if (!temProducao) {
    return {
      classificacao: 'sem_producao',
      temProducaoNoDia: false,
      dadosSuficientes: historicoSuficiente,
      eficienciaReferencia: eficienciaReferencia != null ? arredondar1(eficienciaReferencia) : null,
      lacunaEficienciaPp: lacuna,
      podeSerPrioridade: false,
      motivo:
        'sem produção registrada no período — ausência de apontamento não é tratada como baixa eficiência',
    }
  }

  if (lacuna == null || etapa.registros === 0) {
    return {
      classificacao: 'dados_insuficientes',
      temProducaoNoDia: true,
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
      temProducaoNoDia: true,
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
      temProducaoNoDia: true,
      dadosSuficientes: true,
      eficienciaReferencia: arredondar1(eficienciaReferencia),
      lacunaEficienciaPp: lacuna,
      podeSerPrioridade: false,
      motivo: 'baixa eficiência, mas sem demanda pendente em OP ativa que justifique intervenção',
    }
  }

  return {
    classificacao: 'baixa_eficiencia',
    temProducaoNoDia: true,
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
    eficienciaAtual: classe.temProducaoNoDia ? etapa.eficiencia : classe.eficienciaReferencia,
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

    const temProducao = etapa.producao > 0
    const historicoSuficiente = (historico?.registros || 0) >= 8 && (historico?.dias || 0) >= 3

    // Só entra na análise o que tem produção no período, demanda pendente ou
    // histórico confiável. Etapa totalmente sem dados não é classificada.
    if (!temProducao && dem.pendente <= 0 && !historicoSuficiente) continue

    const classe = classificarEtapa({ etapa, historico, demanda: dem })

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
        const classe = classificarEtapa({ etapa, historico, demanda: dem })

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
  } else if (!candidatas.some(c => c.temProducaoNoDia)) {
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
 * Lista profissionais presentes no dia-base que podem ir para a etapa destino,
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
        motivo: 'sem produção no dia-base (presença não confirmada)',
      })
      continue
    }

    // Etapa de origem = última etapa apontada no dia-base.
    const origemId = dadosDia.ultimaEtapaId ??
      dadosDia.etapas[dadosDia.etapas.length - 1].etapaId

    if (String(origemId) === String(destinoId)) {
      descartados.push({
        funcionarioEmail: email,
        funcionario: nome,
        motivo: 'já está na etapa de destino',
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
    const tempoDisponivel = Math.max(0, jornadaMinutos - tempoJaTrabalhado)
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

/**
 * Simula a transferência de UM profissional por `duracaoMinutos`.
 *
 * Modelo determinístico (sem ML):
 *   - o profissional leva seu RITMO histórico (ponderada/minuto) para o destino;
 *   - na origem, saem `ritmoOrigem × D` de produção ponderada e `D` de tempo;
 *   - no destino, entram `ritmoDestino × D` e `D` de tempo;
 *   - no total da fábrica, o tempo não muda (a pessoa continua trabalhando),
 *     só a produção ponderada → eficiência geral ponderada por tempo.
 */
function simularRealocacao({
  estado,
  perfis,
  candidato,
  demandaOrigem,
  duracaoMinutos,
  etapaPrioritariaId = null,
} = {}) {
  const D = Math.max(0, Math.round(Number(duracaoMinutos) || 0))
  if (D <= 0 || !candidato?.registrosDestino || !Number.isFinite(candidato.ritmoDestino)) return null

  const origem = etapaDoEstado(estado, candidato.etapaOrigemId)
  const destino = etapaDoEstado(estado, candidato.etapaDestinoId)

  const ritmoOrigem = Number(candidato.ritmoOrigem) || 0
  const ritmoDestino = candidato.ritmoDestino

  const origemAntes = origem ? origem.eficienciaExata : 0
  const destinoAntes = destino ? destino.eficienciaExata : 0

  const origemPonderadaDepois = Math.max(
    0,
    (origem?.producaoPonderada || 0) - ritmoOrigem * D,
  )
  const origemTempoDepois = Math.max(0, (origem?.tempoTrabalhado || 0) - D)
  const destinoPonderadaDepois = (destino?.producaoPonderada || 0) + ritmoDestino * D
  const destinoTempoDepois = (destino?.tempoTrabalhado || 0) + D

  const origemDepois = calcularEficienciaExata({
    producaoPonderada: origemPonderadaDepois,
    tempoTrabalhado: origemTempoDepois,
  })
  const destinoDepois = calcularEficienciaExata({
    producaoPonderada: destinoPonderadaDepois,
    tempoTrabalhado: destinoTempoDepois,
  })

  const geralAntes = estado.eficienciaGeralExata
  const ponderadaGeralDepois = estado.ponderadaTotal + (ritmoDestino - ritmoOrigem) * D
  const geralDepois = calcularEficienciaExata({
    producaoPonderada: Math.max(0, ponderadaGeralDepois),
    tempoTrabalhado: estado.tempoTotal,
  })

  const deltaOrigemPp = origemDepois - origemAntes
  const deltaDestinoPp = destinoDepois - destinoAntes
  const deltaGeralPp = geralDepois - geralAntes

  const samDestino = destino?.samMedio > 0 ? destino.samMedio : Number(destino?.tempoPadrao) || 0
  const pecasAdicionais = samDestino > 0 ? (ritmoDestino * D) / samDestino : 0
  const pecasPerdidasOrigem = () => {
    const samOrigem = origem?.samMedio > 0 ? origem.samMedio : Number(origem?.tempoPadrao) || 0
    return samOrigem > 0 ? (ritmoOrigem * D) / samOrigem : 0
  }

  // Mantém a proporção de produtos e o tempo total nos dois cenários.
  const capacidadeAntes = estado.capacidadeTotal
  const capacidadeDepois = estado.pecasEquivalentes != null && estado.ponderadaTotal > 0
    ? Math.floor(estado.pecasEquivalentes * (Math.max(0, ponderadaGeralDepois) / estado.ponderadaTotal))
    : null

  const avisoOrigem = avaliarOrigem({
    candidato,
    demanda: demandaOrigem,
    profissionais: candidato.profissionaisNaOrigem ?? origem?.profissionais ?? 0,
    deltaOrigemPp,
  })

  const penalidadeOrigem = Math.max(0, -deltaOrigemPp - QUEDA_TOLERADA_ORIGEM_PP) * 0.5
  const score = deltaGeralPp - penalidadeOrigem

  return {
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
    antes: {
      eficienciaGeral: Math.round(geralAntes * 10) / 10,
      eficienciaOrigem: Math.round(origemAntes * 10) / 10,
      eficienciaDestino: Math.round(destinoAntes * 10) / 10,
      capacidade: capacidadeAntes,
    },
    depois: {
      eficienciaGeral: Math.round(geralDepois * 10) / 10,
      eficienciaOrigem: Math.round(origemDepois * 10) / 10,
      eficienciaDestino: Math.round(destinoDepois * 10) / 10,
      capacidade: capacidadeDepois,
    },
    deltaGeralPp: Math.round(deltaGeralPp * 10) / 10,
    deltaOrigemPp: Math.round(deltaOrigemPp * 10) / 10,
    deltaDestinoPp: Math.round(deltaDestinoPp * 10) / 10,
    deltaCapacidade: capacidadeDepois == null ? null : capacidadeDepois - capacidadeAntes,
    pecasAdicionaisDestino: Math.round(pecasAdicionais),
    pecasPerdidasOrigem: Math.round(pecasPerdidasOrigem()),
    ...avisoOrigem,
    impactoEtapaPrioritaria:
      etapaPrioritariaId != null && String(etapaPrioritariaId) === String(candidato.etapaDestinoId)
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
      simulado: `${simulacao.depois.eficienciaOrigem}%`,
      diferencaPp: simulacao.deltaOrigemPp,
    },
    {
      indicador: 'Eficiência do destino',
      atual: `${simulacao.antes.eficienciaDestino}%`,
      simulado: `${simulacao.depois.eficienciaDestino}%`,
      diferencaPp: simulacao.deltaDestinoPp,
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

function gerarRecomendacao({ simulacoes = [], etapaPrioritaria = null, janela = null } = {}) {
  const validas = simulacoes.filter(s => s && !s.semHistoricoDestino && s.deltaGeralPp > GANHO_MINIMO_PP)

  if (!validas.length) {
    return {
      recomendacao: null,
      mensagem:
        'Nenhuma transferência vantajosa foi identificada para o período escolhido. ' +
        'As simulações não apontaram ganho de eficiência geral que compense a saída da etapa de origem.',
    }
  }

  const ordenadas = [...validas].sort((a, b) => b.score - a.score || b.deltaGeralPp - a.deltaGeralPp)
  const melhor = ordenadas[0]

  const destino = etapaPrioritaria && String(etapaPrioritaria.idEtapa) === String(melhor.etapaDestinoId)
    ? etapaPrioritaria
    : null

  const partes = [
    `Recomendamos transferir temporariamente ${melhor.funcionario} da etapa ${melhor.etapaOrigem} ` +
    `para a etapa ${melhor.etapaDestino} durante ${melhor.duracaoLabel} (${melhor.duracaoMinutos} min).`,
  ]

  partes.push(
    `O histórico indica eficiência de ${melhor.eficienciaDestino}% do profissional na etapa de destino ` +
    `contra ${melhor.eficienciaOrigem}% na etapa de origem.`,
  )

  partes.push(
    `A simulação estima ${melhor.deltaGeralPp >= 0 ? '+' : ''}${melhor.deltaGeralPp} p.p. na eficiência geral ` +
    `(${melhor.antes.eficienciaGeral}% → ${melhor.depois.eficienciaGeral}%) ` +
    `e ${melhor.deltaDestinoPp >= 0 ? '+' : ''}${melhor.deltaDestinoPp} p.p. na etapa de destino, ` +
    `com variação de ${melhor.deltaOrigemPp >= 0 ? '+' : ''}${melhor.deltaOrigemPp} p.p. na origem.`,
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
    recomendacao: {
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
    },
    mensagem: 'Recomendação gerada com base nos dados reais do estabelecimento.',
    outrasOportunidades: ordenadas.slice(1, 6),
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

function resolverDiaBase({ producoesHistorico = [], hoje } = {}) {
  const dias = [...new Set(
    producoesHistorico
      .filter(p => Number(p.quantidade_pecas) > 0)
      .map(p => diaDaProducao(p.data_inicio))
      .filter(Boolean),
  )].sort()

  if (!dias.length) return { diaBase: hoje, baseCalculo: 'sem_dados' }
  if (dias.includes(hoje)) return { diaBase: hoje, baseCalculo: 'hoje' }

  return { diaBase: dias[dias.length - 1], baseCalculo: 'ultimo_dia_produtivo' }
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

  const { diaBase, baseCalculo } = resolverDiaBase({ producoesHistorico, hoje })

  const producoesBase = producoesHistorico.filter(
    p => diaDaProducao(p.data_inicio) === diaBase,
  )

  const { producoes: producoesValidas } = removerProducoesDuplicadas(producoesHistorico)

  const referenciasPorEtapa = agruparReferenciasPorEtapa(referencias)

  const perfis = calcularPerfisHistoricos({
    producoes: producoesValidas,
    referenciasPorEtapa,
  })

  const estado = calcularEstadoAtual({
    producoesBase,
    ordens: contexto.ordensPeriodo ?? ops,
    etapas,
    referenciasPorEtapa,
    diaBase,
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
  const expediente = resolverExpedienteReferencia({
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

  const opsAtivas = ops.filter(op => op.status === STATUS_OP_EM_ANDAMENTO)
  const etapasEmAndamento = new Set(
    opsAtivas.flatMap(op => (op.etapas || []).map(etapa => etapa.id_da_funcao)),
  )
  const demanda = calcularDemandaPorEtapa({ opsAtivas, producoesBase })

  const prioridades = identificarEtapaPrioritaria({
    estado: {
      ...estado,
      todasEtapas: estado.todasEtapas.filter(etapa => etapasEmAndamento.has(etapa.idEtapa)),
    },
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
      baseCalculo,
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
        producaoRealizada: false,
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

  if (baseCalculo === 'sem_dados') {
    resultado.mensagem =
      'Não há registros de produção no período analisado. Sem histórico, não é possível estimar realocação.'
    return { resultado }
  }

  if (!prioridades.prioridade) {
    resultado.mensagem = prioridades.mensagem || MENSAGEM_SEM_DADOS_PRIORIDADE
    return { resultado }
  }

  const destinoId = etapaDestinoId != null
    ? etapaDestinoId
    : prioridades.prioridade.idEtapa

  return {
    resultado, contexto, estado, perfis, referenciasPorEtapa, destinoId, janela,
    jornadaMinutos, profissionaisCadastrados, prioridades, opsAtivas, etapasEmAndamento,
  }
}

function explicarSemElegiveis(etapa, descartados, total) {
  const motivos = new Map()
  for (const { motivo } of descartados) motivos.set(motivo, (motivos.get(motivo) || 0) + 1)
  const experiencia = motivos.get('sem produção válida registrada na etapa de destino')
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

function concluirAnalise(analise, producoesAnteriores = []) {
  const {
    resultado, contexto, estado, perfis, referenciasPorEtapa, destinoId, janela,
    jornadaMinutos, profissionaisCadastrados, prioridades, opsAtivas, etapasEmAndamento,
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

  if (!elegiveis.length) {
    resultado.explicacaoLocal = explicarSemElegiveis(resultado.etapaPrioritaria, descartados, resultado.resumo.profissionaisAnalisados)
    resultado.mensagem =
      'Nenhum profissional elegível para a etapa de destino com o período escolhido. ' +
      'Verifique o histórico na etapa de destino e o tempo disponível dos profissionais.'
    return resultado
  }

  // A cobertura na origem depende do saldo total das OPs, inclusive de dias anteriores.
  const saldosOrigem = calcularDemandaPorEtapa({
    opsAtivas,
    producoesBase: contexto.producaoAcumulada ?? contexto.producoesHistorico,
  })
  const simulacoes = elegiveis
    .map(candidato => simularRealocacao({
      estado,
      perfis,
      candidato,
      demandaOrigem: etapasEmAndamento.has(candidato.etapaOrigemId)
        ? saldosOrigem.get(candidato.etapaOrigemId)
        : { meta: 0, pendente: 0 },
      duracaoMinutos: Math.min(candidato.duracaoMinutos, janela.duracaoDisponivelMin),
      etapaPrioritariaId: prioridades.prioridade.idEtapa,
    }))
    .filter(Boolean)

  const { recomendacao, mensagem, outrasOportunidades } = gerarRecomendacao({
    simulacoes,
    etapaPrioritaria: prioridades.prioridade,
    janela,
  })

  resultado.recomendacao = recomendacao
  resultado.mensagem = mensagem
  resultado.outrasOportunidades = outrasOportunidades || []

  if (recomendacao) {
    resultado.resumo.eficienciaGeralEstimada = recomendacao.depois.eficienciaGeral
    resultado.resumo.diferencaPp = recomendacao.deltaGeralPp
    resultado.resumo.duracaoRecomendadaMin = recomendacao.duracaoMinutos
    resultado.comparativo = recomendacao.comparativo
  } else {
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

  const [
    estabelecimento,
    producoes,
    referencias,
    profissionaisCadastrados,
    etapas,
    ordensPeriodo,
    acumulados,
  ] = await Promise.all([
    prisma.estabelecimento.findUnique({
      where: { cnpj },
      select: { cnpj: true, nome: true, tempo_de_producao: true, peca_final: true },
    }),

    prisma.producao.findMany({
      where: { id_Estabelecimento: cnpj, data_inicio: { gte, lt } },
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
          { producao_peca: { some: { data_inicio: { gte, lt } } } },
        ],
      },
      select: {
        id_da_op: true,
        tempo_padrao: true,
        descricao: true,
        quantidade_pecas: true,
        status: true,
        etapas: {
          select: { id_da_funcao: true, quantidade_meta: true, status: true },
        },
      },
    }),
    prisma.producao.groupBy({
      by: ['id_da_op', 'id_da_funcao'],
      where: {
        id_Estabelecimento: cnpj,
        producao_peca: { id_Estabelecimento: cnpj, status: STATUS_OP_EM_ANDAMENTO },
      },
      _sum: { quantidade_pecas: true },
    }),
  ])

  if (!estabelecimento) {
    const err = new Error('Estabelecimento não encontrado.')
    err.statusCode = 404
    throw err
  }

  return {
    cnpj,
    estabelecimento,
    producoesHistorico: producoes,
    inicioConsulta: gte,
    producaoAcumulada: acumulados.map(({ id_da_op, id_da_funcao, _sum }) => ({
      id_da_op, id_da_funcao, quantidade_pecas: _sum.quantidade_pecas,
    })),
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

  const semHistoricoRecente = [...estado.profissionais.keys()].filter(email =>
    !perfis.porFuncionario.get(email)?.porEtapa.has(destinoId),
  )
  const anteriores = semHistoricoRecente.length ? await prisma.producao.findMany({
    where: {
      id_Estabelecimento: cnpj,
      id_da_funcao: destinoId,
      id_funcionario: { in: semHistoricoRecente },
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
  const funcionarioEmail = dados.funcionarioEmail
  const etapaOrigemId = Number(dados.etapaOrigemId)
  const etapaDestinoId = Number(dados.etapaDestinoId)
  const duracaoMinutos = Number(dados.duracaoMinutos)

  if (typeof funcionarioEmail !== 'string' || !funcionarioEmail) {
    const err = new Error('funcionarioEmail é obrigatório.')
    err.statusCode = 400
    throw err
  }
  if (!Number.isFinite(etapaOrigemId) || !Number.isFinite(etapaDestinoId) || etapaOrigemId === etapaDestinoId) {
    const err = new Error('Etapas de origem e destino inválidas.')
    err.statusCode = 400
    throw err
  }
  if (!Number.isInteger(duracaoMinutos) || duracaoMinutos <= 0) {
    const err = new Error('duracaoMinutos deve ser maior que zero.')
    err.statusCode = 400
    throw err
  }

  // Multi-tenancy: funcionário e etapas precisam ser do MESMO estabelecimento.
  const etapas = await prisma.etapa.count({
    where: {
      id_Estabelecimento: cnpj,
      id_da_funcao: { in: [etapaOrigemId, etapaDestinoId] },
    },
  })
  if (etapas !== 2) {
    const err = new Error('As etapas informadas não pertencem a este estabelecimento.')
    err.statusCode = 403
    throw err
  }

  const registro = await prisma.$transaction(async tx => {
    // Serializa confirmações do mesmo profissional, inclusive em abas diferentes.
    const [funcionario] = await tx.$queryRaw`
      SELECT email, nome FROM Usuarios
      WHERE estabelecimentoCnpj = ${cnpj} AND email = ${funcionarioEmail}
      FOR UPDATE
    `
    if (!funcionario) {
      throw Object.assign(new Error('Profissional não pertence a este estabelecimento.'), { statusCode: 403 })
    }
    const criadoEm = new Date()
    const ativas = await realocacoesEmAndamento(tx, cnpj, criadoEm, funcionario.email)
    if (ativas.length) {
      throw Object.assign(new Error('Este profissional já possui uma realocação em andamento.'), {
        statusCode: 409,
      })
    }

    const data = {
      criadoEm,
      estabelecimentoCnpj: cnpj,
      criadoPor: usuarioEmail || null,
      funcionarioEmail: funcionario.email,
      funcionarioNome: funcionario.nome || null,
      etapaOrigemId,
      etapaDestinoId,
      duracaoMinutos,
      modoTempo: dados.modoTempo || MODOS_TEMPO.PERSONALIZADO,
      confianca: dados.confianca || 'baixa',
      eficienciaGeralAntes: numeroOuNulo(dados.eficienciaGeralAntes),
      eficienciaGeralDepois: numeroOuNulo(dados.eficienciaGeralDepois),
      eficienciaOrigemAntes: numeroOuNulo(dados.eficienciaOrigemAntes),
      eficienciaOrigemDepois: numeroOuNulo(dados.eficienciaOrigemDepois),
      eficienciaDestinoAntes: numeroOuNulo(dados.eficienciaDestinoAntes),
      eficienciaDestinoDepois: numeroOuNulo(dados.eficienciaDestinoDepois),
      capacidadeAntes: numeroInteiroOuNulo(dados.capacidadeAntes),
      capacidadeDepois: numeroInteiroOuNulo(dados.capacidadeDepois),
      justificativa: dados.justificativa || null,
      status: 'confirmada',
      simuladoEm: dados.geradoEm ? new Date(dados.geradoEm) : criadoEm,
    }
    return tx.realocacaoInteligente.create({ data })
  })

  return {
    id: registro.id,
    mensagem:
      'Realocação registrada como decisão do gestor. Nenhuma etapa foi alterada e nenhuma ' +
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

/**
 * Histórico de decisões + comparação com a eficiência efetivamente realizada
 * na etapa de destino (quando já existe produção depois da confirmação).
 */
async function obterHistorico(cnpj, { limite = 20, diasHistorico = DIAS_HISTORICO_PADRAO } = {}) {
  const take = Math.min(100, Math.max(1, Number(limite) || 20))

  const agora = new Date()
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
    const diaConfirmacao = dateToSP(registro.criadoEm)

    // Produção do profissional no destino APÓS a confirmação (mesmo dia em diante).
    const doDestino = producoes.filter(prod => {
      if (prod.id_funcionario !== registro.funcionarioEmail) return false
      if (Number(prod.id_da_funcao) !== Number(registro.etapaDestinoId)) return false
      // Só produção a partir do dia da confirmação (inclusive).
      return diaDaProducao(prod.data_inicio) >= diaConfirmacao
    })

    let ponderada = 0
    let tempo = 0
    for (const prod of doDestino) {
      const quantidade = Number(prod.quantidade_pecas) || 0
      if (quantidade <= 0) continue
      const tempoPadrao = Number(prod.producao_etapa?.tempo_padrao) || 0
      const samRes = resolverSAMPorProducao({
        refs: referenciasPorEtapa.get(prod.id_da_funcao) || [],
        funcionarioEmail: prod.id_funcionario,
        idOp: prod.id_da_op,
        dataProducao: diaDaProducao(prod.data_inicio),
        tempoPadrao,
        usarMenorTempo: true,
      })
      const sam = Number(samRes?.tempo) || 0
      if (sam <= 0) continue
      ponderada += quantidade * sam
      tempo += tempoTrabalhadoDoLancamento(prod)
    }

    const eficienciaRealizada = tempo > 0
      ? Math.round(calcularEficienciaExata({ producaoPonderada: ponderada, tempoTrabalhado: tempo }) * 10) / 10
      : null

    return {
      id: registro.id,
      criadoEm: registro.criadoEm,
      terminoPrevisto: new Date(registro.criadoEm.getTime() + registro.duracaoMinutos * 60000),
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
      diferencaDestinoPp:
        eficienciaRealizada != null && registro.eficienciaDestinoDepois != null
          ? Math.round((eficienciaRealizada - registro.eficienciaDestinoDepois) * 10) / 10
          : null,
    }
  })

  return {
    registros: avaliados,
    agora,
    observacao:
      'Previsão é estimativa. A coluna realizada usa somente produção posterior à confirmação na etapa de destino.',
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
  calcularDemandaPorEtapa,
  identificarEtapaPrioritaria,
  identificarProfissionaisElegiveis,
  menorConfianca,

  // Simulação / recomendação
  simularRealocacao,
  compararCenarios,
  gerarRecomendacao,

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
}
