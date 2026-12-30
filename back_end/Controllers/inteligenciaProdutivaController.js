/**
 * inteligenciaProdutivaController.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Controller do módulo Inteligência Produtiva.
 *
 * Responsabilidade: validar entrada → chamar service → responder.
 * Nenhuma fórmula aqui.
 *
 * SEGURANÇA / MULTI-TENANCY:
 *   - cnpj SEMPRE de req.user.cnpj (JWT). Nenhum cnpj é aceito do frontend.
 *   - rotas protegidas por jwtMiddleware (+ permissão de supervisão).
 */

const service = require('../Services/inteligenciaProdutivaService')
const { explicar } = require('../Services/explicacaoProdutiva')

const MODOS_VALIDOS = Object.values(service.MODOS_TEMPO)

function responderErro(error, res, acao) {
  const status = error.statusCode || 500
  if (status >= 500) console.error(`Erro ao ${acao}:`, error)

  return res.status(status).json({
    message: error.message || `Erro interno ao ${acao}.`,
  })
}

function inteiro(valor) {
  if (valor === undefined || valor === null || valor === '') return null
  const n = Number(valor)
  return Number.isInteger(n) ? n : NaN
}

/**
 * Valida os parâmetros de análise (query ou body).
 * Aceita as três janelas: dia_inteiro | restante | personalizado.
 */
function validarParametrosAnalise(entrada = {}) {
  const modoTempo = entrada.modoTempo || service.MODOS_TEMPO.RESTANTE

  if (!MODOS_VALIDOS.includes(modoTempo)) {
    return {
      ok: false,
      status: 400,
      message: `modoTempo inválido. Valores aceitos: ${MODOS_VALIDOS.join(', ')}.`,
    }
  }

  let minutos = null

  if (modoTempo === service.MODOS_TEMPO.PERSONALIZADO) {
    minutos = inteiro(entrada.minutos)
    if (!Number.isInteger(minutos) || minutos <= 0) {
      return {
        ok: false,
        status: 400,
        message:
          'Para modoTempo "personalizado", envie minutos (inteiro > 0). ' +
          'Ex.: 30, 60, 120, 180.',
      }
    }
    if (minutos > 24 * 60) {
      return { ok: false, status: 400, message: 'minutos deve ser menor que 1440 (24h).' }
    }
  }

  const etapaDestinoId = inteiro(entrada.etapaDestinoId)
  if (Number.isNaN(etapaDestinoId)) {
    return { ok: false, status: 400, message: 'etapaDestinoId deve ser um número inteiro.' }
  }

  const intervaloMinutos = inteiro(entrada.intervaloMinutos)
  if (Number.isNaN(intervaloMinutos) || (intervaloMinutos != null && intervaloMinutos < 0)) {
    return {
      ok: false,
      status: 400,
      message: 'intervaloMinutos deve ser um inteiro >= 0.',
    }
  }

  const diasHistorico = inteiro(entrada.diasHistorico)
  if (Number.isNaN(diasHistorico) || (diasHistorico != null && (diasHistorico < 1 || diasHistorico > 120))) {
    return {
      ok: false,
      status: 400,
      message: 'diasHistorico deve ser um inteiro entre 1 e 120.',
    }
  }

  return {
    ok: true,
    params: {
      modoTempo,
      minutos,
      duracaoFixa: entrada.duracaoFixa === true && modoTempo === service.MODOS_TEMPO.PERSONALIZADO,
      etapaDestinoId: etapaDestinoId ?? null,
      intervaloMinutos: intervaloMinutos ?? 0,
      diasHistorico: diasHistorico ?? undefined,
    },
  }
}

function cnpjDaRequisicao(req, res) {
  const cnpj = req.user?.cnpj
  if (!cnpj) {
    res.status(400).json({ message: 'Estabelecimento não identificado no token.' })
    return null
  }
  return cnpj
}

/** GET /inteligencia-produtiva/resumo */
async function getResumo(req, res) {
  try {
    const cnpj = cnpjDaRequisicao(req, res)
    if (!cnpj) return

    const validacao = validarParametrosAnalise(req.query)
    if (!validacao.ok) {
      return res.status(validacao.status).json({ message: validacao.message })
    }

    const resultado = await service.obterResumo(cnpj, validacao.params)
    return res.status(200).json(resultado)
  } catch (error) {
    return responderErro(error, res, 'obter resumo da inteligência produtiva')
  }
}

/** GET /inteligencia-produtiva/etapas-prioritarias */
async function getEtapasPrioritarias(req, res) {
  try {
    const cnpj = cnpjDaRequisicao(req, res)
    if (!cnpj) return

    const validacao = validarParametrosAnalise(req.query)
    if (!validacao.ok) {
      return res.status(validacao.status).json({ message: validacao.message })
    }

    const resultado = await service.obterEtapasPrioritarias(cnpj, validacao.params)
    return res.status(200).json(resultado)
  } catch (error) {
    return responderErro(error, res, 'listar etapas prioritárias')
  }
}

/** GET /inteligencia-produtiva/profissionais-elegiveis */
async function getProfissionaisElegiveis(req, res) {
  try {
    const cnpj = cnpjDaRequisicao(req, res)
    if (!cnpj) return

    const validacao = validarParametrosAnalise(req.query)
    if (!validacao.ok) {
      return res.status(validacao.status).json({ message: validacao.message })
    }

    // Sem etapa explícita, o service usa a prioridade identificada
    // automaticamente (maior necessidade de intervenção).
    const resultado = await service.obterProfissionaisElegiveis(cnpj, validacao.params)
    return res.status(200).json(resultado)
  } catch (error) {
    return responderErro(error, res, 'listar profissionais elegíveis')
  }
}

/** POST /inteligencia-produtiva/simular-realocacao */
async function postSimularRealocacao(req, res) {
  try {
    const cnpj = cnpjDaRequisicao(req, res)
    if (!cnpj) return

    const validacao = validarParametrosAnalise(req.body)
    if (!validacao.ok) {
      return res.status(validacao.status).json({ message: validacao.message })
    }

    const resultado = await service.analisar(cnpj, {
      ...validacao.params,
      incluirFila: req.body.incluirFila === true,
    })
    if (req.body.explicarComIA === true && !resultado.explicacaoLocal && !resultado.recomendacao?.avisoSimulacao) {
      resultado.explicacaoIA = await explicar(cnpj, resultado)
    }
    return res.status(200).json(resultado)
  } catch (error) {
    return responderErro(error, res, 'simular realocação')
  }
}

/** POST /inteligencia-produtiva/confirmar-realocacao */
async function postConfirmarRealocacao(req, res) {
  try {
    const cnpj = cnpjDaRequisicao(req, res)
    if (!cnpj) return

    const body = req.body || {}
    const emTroca = Array.isArray(body.movimentos) && body.movimentos.length > 0
    const obrigatorios = emTroca
      ? ['duracaoMinutos']
      : ['funcionarioEmail', 'etapaOrigemId', 'etapaDestinoId', 'duracaoMinutos']
    const faltando = obrigatorios.filter(campo => body[campo] == null || body[campo] === '')

    if (faltando.length) {
      return res.status(400).json({
        message: `Campos obrigatórios: ${faltando.join(', ')}.`,
      })
    }

    const resultado = await service.confirmarRealocacao(cnpj, req.user?.email, body)
    return res.status(201).json(resultado)
  } catch (error) {
    return responderErro(error, res, 'confirmar realocação')
  }
}

/** POST /inteligencia-produtiva/reverter-realocacao */
async function postReverterRealocacao(req, res) {
  try {
    const cnpj = cnpjDaRequisicao(req, res)
    if (!cnpj) return
    const id = req.body?.id ?? req.params?.id
    const resultado = await service.reverterRealocacao(cnpj, id)
    return res.status(200).json(resultado)
  } catch (error) {
    return responderErro(error, res, 'reverter realocação')
  }
}

/** GET /inteligencia-produtiva/historico */
async function getHistorico(req, res) {
  try {
    const cnpj = cnpjDaRequisicao(req, res)
    if (!cnpj) return

    const limite = inteiro(req.query.limite)
    if (Number.isNaN(limite)) {
      return res.status(400).json({ message: 'limite deve ser um número inteiro.' })
    }

    const diasHistorico = inteiro(req.query.diasHistorico)
    if (Number.isNaN(diasHistorico)) {
      return res.status(400).json({ message: 'diasHistorico deve ser um número inteiro.' })
    }

    const resultado = await service.obterHistorico(cnpj, {
      limite: limite ?? 20,
      diasHistorico: diasHistorico ?? undefined,
    })

    return res.status(200).json(resultado)
  } catch (error) {
    return responderErro(error, res, 'obter histórico de realocações')
  }
}

module.exports = {
  getResumo,
  getEtapasPrioritarias,
  getProfissionaisElegiveis,
  postSimularRealocacao,
  postConfirmarRealocacao,
  postReverterRealocacao,
  getHistorico,
  // Exportado para testes
  validarParametrosAnalise,
}
