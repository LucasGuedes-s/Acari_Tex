const express = require('express');
const router = express.Router();
const ControllerOp = require('../Controllers/PecasOpController')
const PdfImportController = require('../Controllers/PdfImportController')
const jwtMiddleware = require('../middlewares/auth')
const cacheResposta = require('../utils/cacheResposta')
//const permissao = require('../Services/permissoes.services.js')

router.post('/adicionar/peca', [jwtMiddleware], ControllerOp.postOP);
// Importar OP por PDF: apenas ANALISA o documento e devolve os dados
// extraídos para conferência. A OP só é criada em /adicionar/peca.
router.post('/pecas/importar/pdf', [jwtMiddleware, PdfImportController.receberPdf], PdfImportController.postImportarPdf);
router.post('/duplicar/op/:id', [jwtMiddleware], ControllerOp.duplicarOPController);
router.get('/pecas', [jwtMiddleware, cacheResposta.middleware], ControllerOp.getOPs);
router.get('/producao', [jwtMiddleware], ControllerOp.getProducao);
router.get('/producao/equipe', [jwtMiddleware, cacheResposta.middleware],  ControllerOp.getProducaoEquipe);
// Painel (TV) da fábrica: produção do dia com a consolidação oficial dos relatórios.
router.get('/producao/painel', [jwtMiddleware, cacheResposta.middleware],  ControllerOp.getPainelProducao);
router.get('/producao/pecas', [jwtMiddleware],  ControllerOp.getProducaoPorPeca);
router.post('/producao/lote', [jwtMiddleware],  ControllerOp.postProducaoPecaLote);
router.get('/producao/estabelecimento', [jwtMiddleware, cacheResposta.middleware],  ControllerOp.getProducaoEstabelecimento);
router.get('/producao/meta', [jwtMiddleware],  ControllerOp.getMetaProducao);

router.post('/adicionar/etapa/grupo', [jwtMiddleware], ControllerOp.postGrupoEtapa);
router.get('/grupos/etapas', [jwtMiddleware], ControllerOp.getGruposEtapas);
router.get('/estatisticas/:id', [jwtMiddleware], ControllerOp.getEstatisticasPeca);
router.get('/etapas', [jwtMiddleware], ControllerOp.getEtapas)
router.put('/etapa/:id_da_funcao', [jwtMiddleware], ControllerOp.updateEtapa)
router.delete('/etapa/:id', [jwtMiddleware], ControllerOp.deletarEtapa)

router.get('/etapas/estabelecimento', [jwtMiddleware], ControllerOp.getEtapasEstabelecimento)

router.get('/eficiencia', [jwtMiddleware], ControllerOp.getEficiencia)

router.post('/adicionar/etapa', [jwtMiddleware], ControllerOp.postEtapa)
router.post('/nova/etapa', [jwtMiddleware], ControllerOp.postEtapaPeca)

router.post('/registrar/producao', [jwtMiddleware], ControllerOp.postProducaoPeca);
router.post('/update/status', [jwtMiddleware], ControllerOp.updatePecaStatus);
router.post('/deletar/peca/:id', [jwtMiddleware], ControllerOp.deletarPeca);

router.post('/voltar/peca', [jwtMiddleware], ControllerOp.voltarPeca);
router.post('/definir/metadiaria', [jwtMiddleware], ControllerOp.definirMetaDiaria);
router.post('/cronoanalise', [jwtMiddleware], ControllerOp.cronoanalise);

router.get('/meta-diaria', [jwtMiddleware], ControllerOp.getMetaDiaria);
module.exports = router;