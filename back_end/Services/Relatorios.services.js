// Cliente compartilhado: um único pool de conexões (ver config/prisma.js).
// Nota: antes aqui `prisma` era atribuído sem `const` (variável global).
const prisma = require('../config/prisma');

const {
  calcularRelatorio,
  resolverPeriodo,
} = require('./relatorioProducaoService');

const {
  dateToSP,
  isoUTC,
  parseDataUTC,
} = require('../utils/producaoCalculos');

function dateOnlyToUTC(dateStr) {
  // dateStr: YYYY-MM-DD
  return new Date(`${dateStr}T00:00:00.000Z`);
}
function hojeUTC() {
  const hoje = new Date();
  const ano = hoje.getUTCFullYear();
  const mes = hoje.getUTCMonth();
  const dia = hoje.getUTCDate();
  return new Date(Date.UTC(ano, mes, dia, 0, 0, 0));
}

async function relatorioFinanceiro(req) {
  const cnpj = req.user.cnpj;
  const { dataInicio, dataFim } = req.query;

  const inicioUTC = dateOnlyToUTC(dataInicio);
  const fimUTC = dateOnlyToUTC(dataFim);
  const hoje = hojeUTC();

  // ================= ESTABELECIMENTO =================
  const estabelecimento = await prisma.estabelecimento.findUnique({
    where: { cnpj },
    select: { peca_final: true }
  });

  if (!estabelecimento?.peca_final) {
    throw new Error("Etapa final não configurada no estabelecimento");
  }

  const etapaFinal = estabelecimento.peca_final.trim().toLowerCase();

  // ================= PRODUÇÕES DO PERÍODO =================
  const producoes = await prisma.producao.findMany({
    where: {
      id_Estabelecimento: cnpj,
      data_inicio: {
        gte: inicioUTC,
        lte: fimUTC
      }
    },
    include: {
      producao_etapa: { select: { descricao: true } }
    }
  });

  // ================= PRODUÇÕES DE HOJE =================
  const producoesHoje = await prisma.producao.findMany({
    where: {
      id_Estabelecimento: cnpj,
      data_inicio: hoje
    },
    include: {
      producao_etapa: { select: { descricao: true } }
    }
  });

  // ================= AGRUPAR POR OP =================
  const mapaOP = {};
  let quantidadeFinalHoje = 0;

  for (const prod of producoes) {
    const idOp = prod.id_da_op;

    if (!mapaOP[idOp]) {
      mapaOP[idOp] = { quantidadeFinalizada: 0 };
    }

    const etapa = prod.producao_etapa?.descricao?.trim().toLowerCase();
    if (etapa === etapaFinal) {
      mapaOP[idOp].quantidadeFinalizada += prod.quantidade_pecas || 0;
    }
  }

  // ================= PRODUÇÃO FINAL DO DIA =================
  for (const prod of producoesHoje) {
    const etapa = prod.producao_etapa?.descricao?.trim().toLowerCase();
    if (etapa === etapaFinal) {
      quantidadeFinalHoje += prod.quantidade_pecas || 0;
    }
  }

  // ================= OPS =================
  const ops = await prisma.pecasOP.findMany({
    where: {
      id_Estabelecimento: cnpj,
      id_da_op: { in: Object.keys(mapaOP).map(Number) }
    },
    select: {
      id_da_op: true,
      descricao: true,
      quantidade_pecas: true,
      valor_peca: true
    }
  });

  // ================= RELATÓRIO =================
  let receitaHoje = 0;

  const relatorio = ops.map(op => {
    const dados = mapaOP[op.id_da_op] || { quantidadeFinalizada: 0 };

    const pedidas = op.quantidade_pecas || 0;
    const feitas = Math.min(dados.quantidadeFinalizada, pedidas);
    const valor = op.valor_peca || 0;

    const receitaRealizada = feitas * valor;
    const restante = pedidas - feitas;
    const receitaProjetada = restante * valor;

    return {
      id_da_op: op.id_da_op,
      descricao: op.descricao,
      quantidade_pedida: pedidas,
      quantidade_etapa_final: feitas,
      valor_unitario: valor,
      receita_realizada: receitaRealizada,
      receita_projetada: receitaProjetada,
      status: feitas >= pedidas ? "finalizado" : "em andamento"
    };
  });

  // ================= RECEITA DO DIA =================
  receitaHoje = producoesHoje.reduce((acc, p) => {
    const etapa = p.producao_etapa?.descricao?.trim().toLowerCase();
    if (etapa !== etapaFinal) return acc;

    const op = ops.find(o => o.id_da_op === p.id_da_op);
    if (!op) return acc;

    return acc + (p.quantidade_pecas || 0) * (op.valor_peca || 0);
  }, 0);

  // ================= TOTAIS =================
  const totalRealizado = relatorio.reduce(
    (acc, r) => acc + r.receita_realizada,
    0
  );

  const totalProjetado = relatorio.reduce(
    (acc, r) => acc + r.receita_projetada,
    0
  );

  return {
    periodo: { dataInicio, dataFim },
    etapa_final: estabelecimento.peca_final,
    resumo: {
      total_realizado: totalRealizado,
      total_projetado: totalProjetado,
      total_geral: totalRealizado + totalProjetado
    },
    hoje: {
      quantidade_etapa_final: quantidadeFinalHoje,
      receita_produzida: receitaHoje
    },
    ops: relatorio
  };
}

// ══════════════════════════════════════════════════════════════════════════════
// RESUMO DE PRODUÇÃO DO DASHBOARD (GET /producao/resumo)
// ──────────────────────────────────────────────────────────────────────────────
// Antes esta rota tinha regra PRÓPRIA: escolhia "etapa final" por palavra-chave
// (contava Acabamento mesmo quando a OP terminava em Revisão Final), somava
// lançamentos duplicados e estornos, agrupava o dia pelo UTC do `data_inicio` e
// calculava eficiência por capacidade da peça. Para o mesmo período isso dava
// números diferentes do relatório.
//
// Agora TODO número vem da consolidação oficial:
//   relatorioProducaoService.calcularRelatorio → utils/producaoCalculos.js
// (dedupe, etapa final por OP, saldo de estornos, dia em São Paulo, SAM e
// eficiência por totais). O formato da resposta foi preservado.
// ══════════════════════════════════════════════════════════════════════════════

const normalizarNomeEtapa = (texto = '') =>
  String(texto)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ') || 'final';

async function relatorioProducaoResumo(req) {
  const cnpj = req.user.cnpj;
  const { dataInicio, dataFim } = req.query;

  // ── Janela padrão: últimos 30 dias até hoje (fuso de São Paulo) ──
  const hojeISO = dateToSP(new Date());
  const inicioISO = dataInicio
    ? String(dataInicio).slice(0, 10)
    : isoUTC(new Date(parseDataUTC(hojeISO).getTime() - 30 * 86400000));
  const fimISO = dataFim ? String(dataFim).slice(0, 10) : hojeISO;

  const periodo = resolverPeriodo({
    tipo: 'personalizado',
    dataInicial: inicioISO,
    dataFinal: fimISO,
  });

  // ── Consolidação OFICIAL (a mesma dos 15 relatórios) ──
  const { consolidado, funcionariosAtivos } = await calcularRelatorio(cnpj, periodo);
  const { resumo, porDia, funcionarios, porEtapa } = consolidado;

  // Peças CONCLUÍDAS por dia (só a etapa final da OP, com saldo líquido).
  const producaoPorDia = {};
  for (const dia of porDia) {
    if (dia.producaoConcluida > 0) {
      producaoPorDia[dia.data] = dia.producaoConcluida;
    }
  }

  // Ranking por peças concluídas — etapa intermediária nunca vira "produção".
  const rankingFuncionarios = [...funcionarios]
    .filter(f => f.producaoConcluida > 0)
    .sort(
      (a, b) =>
        b.producaoConcluida - a.producaoConcluida ||
        b.producaoRegistrada - a.producaoRegistrada ||
        String(a.nome).localeCompare(String(b.nome))
    )
    .slice(0, 10)
    .map(f => ({
      nome: f.nome,
      foto: f.foto || null,
      quantidade: f.producaoConcluida,
    }));

  // Peças concluídas por etapa final (chave normalizada, como antes).
  const producaoPorEtapa = {};
  for (const etapa of porEtapa) {
    if (!(etapa.producaoConcluida > 0)) continue;
    const chave = normalizarNomeEtapa(etapa.descricao);
    producaoPorEtapa[chave] = (producaoPorEtapa[chave] || 0) + etapa.producaoConcluida;
  }

  // ================= INTERCORRÊNCIAS (tempo perdido) =================
  const intercorrencias = await prisma.intercorrencias.findMany({
    where: {
      estabelecimentoCnpj: cnpj,
      data_ocorrencia: {
        gte: periodo.inicio,
        lte: periodo.fim,
      },
    },
  });

  let tempoPerdidoTotal = 0;
  const tempoPerdidoPorMotivo = {};

  for (const item of intercorrencias) {
    tempoPerdidoTotal += item.tempo_perda || 0;

    const motivo = item.notas || "Outro";
    tempoPerdidoPorMotivo[motivo] =
      (tempoPerdidoPorMotivo[motivo] || 0) + (item.tempo_perda || 0);
  }

  const percentual = valor => `${Number(valor || 0).toFixed(2)}%`;

  // ================= RETORNO =================
  return {
    periodo: { inicio: periodo.inicio, fim: periodo.fim },

    resumo: {
      producaoTotal: resumo.producaoConcluida,
      producaoRegistrada: resumo.producaoRegistrada,
      funcionariosAtivos,
      tempoPerdidoTotal,
      // Eficiência oficial (tempo aplicado ÷ tempo trabalhado), a mesma do PDF.
      eficiencia: percentual(resumo.eficienciaGeral),
      eficienciaTempoPadrao: percentual(resumo.eficienciaTempoPadrao),
      eficienciaTempoReferencia: percentual(resumo.eficienciaTempoReferencia),
      eficienciaTempoAplicado: percentual(resumo.eficienciaTempoAplicado),
    },

    producaoPorDia,
    rankingFuncionarios,
    melhorFuncionario: rankingFuncionarios[0] || null,
    producaoPorEtapa,
    tempoPerdidoPorMotivo,
    origem: 'relatorioProducaoService.calcularRelatorio',
  };
}
module.exports = {
  relatorioFinanceiro,
  relatorioProducaoResumo
};
