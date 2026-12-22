const express = require('express');
const router = express.Router();
const relatoriosController = require('../Controllers/RelatoriosController')
const jwtMiddleware = require('../middlewares/auth')
const cacheResposta = require('../utils/cacheResposta')

router.get('/financeiro', jwtMiddleware, relatoriosController.financeiro);
router.get('/producao/resumo', jwtMiddleware, cacheResposta.middleware, relatoriosController.producaoResumo);

module.exports = router;