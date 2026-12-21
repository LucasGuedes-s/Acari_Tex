const estatisticas = require('../Services/Estatisticas.services');
// Notificações em memória: são exibidas, mas não são gravadas no banco.
const notificacoesStore = require('../Services/notificacoesStore');
async function estatisticasEquipe(req, usuario, res) {
  try {
    const resultado = await estatisticas.analisarProducaoFuncionarioDia(req, usuario);
    const cnpj = req.user.cnpj;
    if (!resultado || !Array.isArray(resultado.desempenho)) {
      console.warn("Nenhum dado de desempenho retornado:", resultado);
      return res?.status(200).json({ mensagem: "Sem dados de desempenho para hoje." });
    }
    for (const etapa of resultado.desempenho) {
      if (etapa.abaixoDaMeta) {
        const titulo = `Atenção: ${resultado.funcionario} abaixo da média`;
        const mensagem = `🚨 Verifique o que está acontecendo! O funcionário(a) ${resultado.funcionario} está abaixo da média na etapa "${etapa.etapa}" com ${etapa.producao} peças/h, às ${etapa.hora} (Eficiência: ${etapa.eficiencia}/h).`;

        req.io.emit(`notificacao_${cnpj}`, {
          tipo: "warning",
          mensagem,
        });

        notificacoesStore.atualizarOuCriar({
          estabelecimentoCnpj: cnpj,
          titulo,
          mensagem,
          etapa: etapa.etapa,
        });
      }
    }

    if (res) res.status(200).json({ resultado });
  } catch (err) {
    console.error(`Erro ao receber estatísticas:`, err.message);
    if (res) res.status(500).json({ erro: "Erro ao gerar estatísticas." });
  }
}

async function estatisticasPecas(req, res, next) {
    try {
        const projecoes = await estatisticas.projetarTodasProducoes(req);
        res.status(200).json({ projecoes });
    } catch (err) {
        console.error(`Erro ao obter projeções`, err.message);
        next(err);
    }
}
async function projetarProducao(req, res, next) {
    try {
        const projecoes = await estatisticas.producaoFinanceira(req);
        res.status(200).json({ projecoes });
    } catch (err) {
        console.error(`Erro ao obter projeções`, err.message);
        next(err);
    }

}
module.exports = {
    estatisticasEquipe,
    estatisticasPecas,
    projetarProducao
};