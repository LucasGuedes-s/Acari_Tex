/**
 * InteligenciaProdutiva.router.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Rotas do módulo Inteligência Produtiva.
 *
 *   GET  /inteligencia-produtiva/resumo
 *   GET  /inteligencia-produtiva/etapas-prioritarias
 *   GET  /inteligencia-produtiva/profissionais-elegiveis
 *   POST /inteligencia-produtiva/simular-realocacao
 *   POST /inteligencia-produtiva/confirmar-realocacao
 *   GET  /inteligencia-produtiva/historico
 *
 * Todas exigem JWT válido e permissão de supervisão (mesma usada em
 * /Funcionarios e /funcionarios/mover). O estabelecimento vem do token.
 */

const express = require('express')
const router = express.Router()

const jwtMiddleware = require('../middlewares/auth')
const permissao = require('../Services/permissoes.services')
const controller = require('../Controllers/inteligenciaProdutivaController')

const autorizado = [jwtMiddleware, permissao.getProfissionais]

router.get('/inteligencia-produtiva/resumo', autorizado, controller.getResumo)
router.get('/inteligencia-produtiva/etapas-prioritarias', autorizado, controller.getEtapasPrioritarias)
router.get('/inteligencia-produtiva/profissionais-elegiveis', autorizado, controller.getProfissionaisElegiveis)
router.post('/inteligencia-produtiva/simular-realocacao', autorizado, controller.postSimularRealocacao)
router.post('/inteligencia-produtiva/confirmar-realocacao', autorizado, controller.postConfirmarRealocacao)
router.post('/inteligencia-produtiva/reverter-realocacao', autorizado, controller.postReverterRealocacao)
router.get('/inteligencia-produtiva/historico', autorizado, controller.getHistorico)

module.exports = router
