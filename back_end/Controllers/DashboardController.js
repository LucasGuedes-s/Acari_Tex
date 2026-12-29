const Empresa = require('../Services/Dashboard.services');
const dashboardProducaoService = require('../Services/dashboardProducaoService');

async function getNotificacoes(req, res, next){
    try {
        const notific = await Empresa.getNotificacoes(req);
        res.status(200).json({notificacoes: notific.notificacoes, resumoProducao: notific.resumoProducao, melhorFuncionario: notific.melhorFuncionario});
    } catch (err) {
        console.error(`Erro ao obter notificações:`, err.message);
        next(err);
    }
}
async function postAlertaProdutividade(req, res, next){
 try {
    const {
        estabelecimento,
        funcionarioId,
        funcionarioEmail,
        funcionarioNome,
        opId,
        etapaId,
        etapaNome,
        eficiencia,
        tempoUtilizado,
        tempoTrabalhado,
        tempoPadrao,
        tempoReferencia,
        quantidadeProduzida,
        tipo,
    } = req.body;

    // ── Validações ──
    if (!estabelecimento) {
      return res.status(400).json({ sucesso: false, mensagem: 'Estabelecimento é obrigatório.' })
    }
    if (!funcionarioId) {
      return res.status(400).json({ sucesso: false, mensagem: 'Funcionário é obrigatório.' })
    }
    if (!etapaId) {
      return res.status(400).json({ sucesso: false, mensagem: 'Etapa é obrigatória.' })
    }
    if (eficiencia == null || Number.isNaN(Number(eficiencia))) {
      return res.status(400).json({ sucesso: false, mensagem: 'Eficiência inválida.' })
    }
    if (!tempoUtilizado || Number(tempoUtilizado) <= 0) {
      return res.status(400).json({ sucesso: false, mensagem: 'Tempo utilizado inválido.' })
    }
    
    const TIPOS_ALERTA_VALIDOS = [
        'baixa_produtividade',
        'alta_produtividade'
    ]

    if (tipo && !TIPOS_ALERTA_VALIDOS.includes(tipo)) {
        return res.status(400).json({
            sucesso: false,
            mensagem: 'Tipo de alerta não suportado.'
        })
    }

    const notificacao = await Empresa.registrarAlertaProdutividade({
      estabelecimentoCnpj: estabelecimento,
      funcionarioId,
      funcionarioEmail,
      funcionarioNome,
      opId,
      etapaNome,
      eficiencia: Number(eficiencia),
                    tempoUtilizado: Number(tempoUtilizado),
      tempoTrabalhado: tempoTrabalhado ? Number(tempoTrabalhado) : null,
      tempoPadrao: tempoPadrao != null ? Number(tempoPadrao) : null,
      tempoReferencia: tempoReferencia != null ? Number(tempoReferencia) : null,
      quantidadeProduzida: Number(quantidadeProduzida || 0),
    })

    return res.status(201).json({ sucesso: true, notificacao })
  } catch (err) {
    console.error('Erro ao registrar alerta de produtividade:', err)
    return res.status(500).json({ sucesso: false, mensagem: 'Erro ao registrar alerta de produtividade.' })
  }
}
async function putNotificacaoLida(req, res, next){
    try {
        const resultado = await Empresa.putNotificacaoLida(req);  
        res.status(200).json({message: resultado});
    } catch (err) {
        console.error(`Erro ao atualizar notificação:`, err.message);
        next(err);
    }
}
async function getEmpresa(req, res, next){
    try {
        const resultado = await Empresa.getEmpresa(req);  
        res.status(200).json({resultado});
    } catch (err) {
        console.error(`Erro ao receber dados`, err.message);
        next(err);
    }
}

async function putEmpresa(req, res, next){
    try {
        const resultado = await Empresa.putEmpresa(req);
        res.status(200).json({ resultado, mensagem: 'Configurações atualizadas com sucesso.' });
    } catch (err) {
        const status = err.statusCode || 500;
        if (status >= 500) console.error('Erro ao atualizar empresa:', err);
        return res.status(status).json({ mensagem: err.message || 'Não foi possível salvar as configurações.' });
    }
}
/**
 * GET /dashboard/producao-evolucao
 * Evolução diária (tempo padrão, tempo de referência e tempo efetivado) para
 * o gráfico do Dashboard. O estabelecimento vem SEMPRE de req.user.cnpj.
 */
async function getProducaoEvolucao(req, res, next) {
    try {
        const cnpj = req.user?.cnpj;

        if (!cnpj) {
            return res.status(400).json({ mensagem: 'Estabelecimento não identificado no token.' });
        }

        const validacao = dashboardProducaoService.validarParametros(req.query);

        if (!validacao.ok) {
            return res.status(validacao.status).json({ mensagem: validacao.message });
        }

        const dados = await dashboardProducaoService.obterEvolucaoProducao(cnpj, validacao.params);

        return res.status(200).json(dados);
    } catch (err) {
        const status = err.statusCode || 500;
        if (status >= 500) console.error('Erro ao obter evolução da produção:', err);
        return res.status(status).json({
            mensagem: err.message || 'Erro ao obter evolução da produção.',
        });
    }
}

module.exports = { 
    postAlertaProdutividade,
    getNotificacoes,
    putNotificacaoLida,
    getEmpresa,
    putEmpresa,
    getProducaoEvolucao
};