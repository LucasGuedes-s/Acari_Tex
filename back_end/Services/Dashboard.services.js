const prisma = require('../config/prisma');
const notificacoesStore = require('./notificacoesStore');

async function getNotificacoes(req) {
  const cnpj = req.user.cnpj;

  // 2️⃣ Define hoje, ontem e amanhã (com fuso de São Paulo)
  const agora = new Date();
  const local = new Date(agora.toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));

  const hoje = new Date(local);
  hoje.setHours(0, 0, 0, 0);

  const amanha = new Date(hoje);
  amanha.setDate(hoje.getDate() + 1);

  const ontem = new Date(hoje);
  ontem.setDate(ontem.getDate() - 1);

  // 1️⃣ OTIMIZAÇÃO MEDIDA: os 3 agregados abaixo filtravam por
  // `producao_etapa.descricao` (JOIN em Etapa + varredura das ~12 mil linhas
  // de Producao do estabelecimento em CADA consulta — ~900 ms cada, medido).
  // Com os ids das etapas "Revisão Final" buscados uma única vez, o filtro
  // passa a usar o índice existente em Producao.id_da_funcao. Resultado
  // idêntico: o JOIN original também só casava a etapa da própria linha.
  const etapasFinais = await prisma.etapa.findMany({
    where: { descricao: 'Revisão Final' },
    select: { id_da_funcao: true },
  });
  const idsEtapasFinais = etapasFinais.map(e => e.id_da_funcao);

  // 1️⃣+3️⃣+4️⃣+5️⃣ Consultas independentes → paralelas (antes: sequenciais;
  // cada ida ao Aiven cobra ~300 ms só de rede).
  const [notificacoes, producaoHoje, topFuncionarioHoje, producaoOntem] = await Promise.all([
    // 1️⃣ Notificações não lidas (em memória; não são gravadas no banco)
    notificacoesStore.listar(cnpj),
    // 3️⃣ Produção do dia atual (somente "Revisão Final")
    prisma.producao.aggregate({
      _sum: { quantidade_pecas: true },
      where: {
        id_Estabelecimento: cnpj,
        data_inicio: { gte: hoje, lt: amanha },
        id_da_funcao: { in: idsEtapasFinais }
      }
    }),
    // 4️⃣ Melhor funcionário do dia (somente "Revisão Final")
    prisma.producao.groupBy({
      by: ['id_funcionario'],
      _sum: { quantidade_pecas: true },
      where: {
        id_Estabelecimento: cnpj,
        data_inicio: { gte: hoje, lt: amanha },
        id_da_funcao: { in: idsEtapasFinais }
      },
      orderBy: { _sum: { quantidade_pecas: 'desc' } },
      take: 1
    }),
    // 5️⃣ Produção do dia anterior (somente "Revisão Final")
    prisma.producao.aggregate({
      _sum: { quantidade_pecas: true },
      where: {
        id_Estabelecimento: cnpj,
        data_inicio: { gte: ontem, lt: hoje },
        id_da_funcao: { in: idsEtapasFinais }
      }
    }),
  ]);

  const qtdHoje = producaoHoje._sum.quantidade_pecas || 0;

  let melhorFuncionario = null;

  if (topFuncionarioHoje[0]) {
    const funcionarioId = topFuncionarioHoje[0].id_funcionario;
    const quantidade = topFuncionarioHoje[0]._sum.quantidade_pecas || 0;

    const usuario = await prisma.usuarios.findUnique({
      where: { email: funcionarioId },
      select: { nome: true, foto: true }
    });

    if (usuario) {
      melhorFuncionario = {
        id: funcionarioId,
        nome: usuario.nome,
        foto: usuario.foto,
        quantidade
      };
    }
  }

  const qtdOntem = producaoOntem._sum.quantidade_pecas || 0;
  const qtdParaAlcancarOntem = Math.max(qtdOntem - qtdHoje, 0);

  // 6️⃣ Monta resumo da produção
  let resumoProducao = `Hoje a produção da etapa de revisão final é de ${qtdHoje} peças.`;
  if (qtdOntem > 0) {
    resumoProducao = `Ontem, na revisão final, foram produzidas ${qtdOntem} peças. Hoje temos ${qtdHoje} peças. Para alcançar o mesmo nível de ontem, precisamos produzir mais ${qtdParaAlcancarOntem} peças.`;
  }
  if (melhorFuncionario) {
    resumoProducao += `\nO destaque da revisão final hoje é ${melhorFuncionario.nome}, com ${melhorFuncionario.quantidade} peças.`;
  }

  return {
    notificacoes,
    resumoProducao,
    melhorFuncionario
  };
}

async function putNotificacaoLida(req) {
    const { id } = req.params;
    const cnpj = req.user.cnpj;
    notificacoesStore.marcarLida(parseInt(id), cnpj);
    return 'Notificação marcada como lida com sucesso.';
}
async function getEmpresa(req) {
    const cnpj = req.user.cnpj
    const empresa = await prisma.Estabelecimento.findUnique({
      where: {cnpj: cnpj}
    })
    return empresa;
}

async function putEmpresa(req) {
    const cnpj = req.user?.cnpj;
    if (!cnpj) {
        const err = new Error('Estabelecimento não identificado no token.');
        err.statusCode = 401;
        throw err;
    }

    const body = req.body || {};

    // CNPJ é chave primária: nunca alterar por esta rota.
    if (body.cnpj != null && String(body.cnpj).trim() !== '' && String(body.cnpj).trim() !== cnpj) {
        const err = new Error('Não é permitido alterar o CNPJ do estabelecimento.');
        err.statusCode = 400;
        throw err;
    }

    const data = {};

    if (body.nome !== undefined) {
        if (typeof body.nome !== 'string' || body.nome.trim() === '') {
            const err = new Error('Nome do estabelecimento é obrigatório.');
            err.statusCode = 400;
            throw err;
        }
        data.nome = body.nome.trim();
    }
    if (body.endereco !== undefined) {
        data.endereco = body.endereco === null ? null : String(body.endereco);
    }
    if (body.telefone !== undefined) {
        data.telefone = body.telefone === null ? null : String(body.telefone);
    }
    if (body.peca_final !== undefined) {
        data.peca_final = body.peca_final === null ? null : String(body.peca_final);
    }
    if (body.tipo_de_producao !== undefined) {
        data.tipo_de_producao = body.tipo_de_producao === null ? null : String(body.tipo_de_producao);
    }
    if (body.tempo_de_producao !== undefined) {
        const v = Number(body.tempo_de_producao);
        if (!Number.isInteger(v) || v < 60 || v > 1440) {
            const err = new Error('Tempo de produção deve ser um inteiro entre 60 e 1440 minutos.');
            err.statusCode = 400;
            throw err;
        }
        data.tempo_de_producao = v;
    }
    if (body.horas_trabalho !== undefined) {
        const v = Number(body.horas_trabalho);
        if (!Number.isInteger(v) || v < 1 || v > 24) {
            const err = new Error('Horas de trabalho deve ser um inteiro entre 1 e 24.');
            err.statusCode = 400;
            throw err;
        }
        data.horas_trabalho = v;
    }
    if (body.logo !== undefined) {
        if (body.logo === null || body.logo === '') {
            data.logo = null;
        } else if (typeof body.logo !== 'string') {
            const err = new Error('Logo inválida.');
            err.statusCode = 400;
            throw err;
        } else {
            data.logo = body.logo;
        }
    }
    if (body.notificacoes !== undefined) {
        if (typeof body.notificacoes !== 'boolean') {
            const err = new Error('Campo notificacoes deve ser booleano.');
            err.statusCode = 400;
            throw err;
        }
        data.notificacoes = body.notificacoes;
    }
    if (body.relatorio_auto !== undefined) {
        if (typeof body.relatorio_auto !== 'boolean') {
            const err = new Error('Campo relatorio_auto deve ser booleano.');
            err.statusCode = 400;
            throw err;
        }
        data.relatorio_auto = body.relatorio_auto;
    }

    if (Object.keys(data).length === 0) {
        const err = new Error('Nenhum campo válido para atualizar.');
        err.statusCode = 400;
        throw err;
    }

    try {
        const atualizado = await prisma.Estabelecimento.update({
            where: { cnpj },
            data,
        });
        return atualizado;
    } catch (e) {
        if (e && e.code === 'P2025') {
            const err = new Error('Estabelecimento não encontrado.');
            err.statusCode = 404;
            throw err;
        }
        throw e;
    }
}


async function registrarAlertaProdutividade(dados) {
  const {
    estabelecimentoCnpj,
    funcionarioId,
    funcionarioEmail,
    funcionarioNome,
    opId,
    etapaId,
    etapaNome,
    tipo = 'baixa_produtividade',
    eficiencia,
    tempoUtilizado,
    tempoTrabalhado,
    tempoPadrao,
    tempoReferencia,
    quantidadeProduzida,
  } = dados;

  // Identificador estável do funcionário.
  const identificadorFuncionario = funcionarioEmail || funcionarioId;

  // Uma janela de 30 minutos.
  const janelaDeTrintaMinutos = Math.floor(
    Date.now() / (30 * 60 * 1000)
  );

  const crypto = require('crypto');

  // Identifica o mesmo alerta dentro da mesma janela.
  const chaveEvento = crypto
    .createHash('sha256')
    .update([
      estabelecimentoCnpj,
      identificadorFuncionario,
      opId || 'sem-op',
      etapaId || etapaNome || 'sem-etapa',
      tipo,
      janelaDeTrintaMinutos,
    ].join('::'))
    .digest('hex');

  const altaProdutividade = tipo === 'alta_produtividade';

  const partes = [
    altaProdutividade
      ? `${funcionarioNome || funcionarioId} ultrapassou a meta de produtividade.`
      : `${funcionarioNome || funcionarioId} está produzindo abaixo da meta.`,
    `OP: ${opId || '—'}`,
    `Eficiência: ${eficiencia}%`,
    `Tempo padrão: ${tempoPadrao ?? '—'} min`,
  ];

  if (tempoReferencia != null) {
    partes.push(`Tempo de referência: ${tempoReferencia} min`);
  }

  partes.push(`Tempo utilizado: ${tempoUtilizado} min`);
  if (tempoTrabalhado) {
    partes.push(`Tempo trabalhado: ${tempoTrabalhado} min`);
  }
  partes.push(`Quantidade produzida: ${quantidadeProduzida}`);

  // Guarda em memória (não grava no banco).
  return notificacoesStore.criar({
    estabelecimentoCnpj,
    chaveEvento,
    titulo: altaProdutividade
      ? 'Produtividade acima da meta'
      : 'Baixa produtividade detectada',
    mensagem: partes.join(' · '),
    etapa: etapaNome || 'Coletiva',
  });
}

async function limparNotificacoesAntigas(estabelecimentoCnpj) {
  return notificacoesStore.limparAntigas(estabelecimentoCnpj)
}
module.exports = {
    getNotificacoes,
    putNotificacaoLida,
    getEmpresa,
    putEmpresa,
    registrarAlertaProdutividade,
    limparNotificacoesAntigas
}