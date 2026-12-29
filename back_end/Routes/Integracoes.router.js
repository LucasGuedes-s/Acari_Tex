const express = require('express');
const router = express.Router();
const {
  agruparReferenciasPorEtapa,
  escolherReferenciaPorData,
  tempoDaReferencia,
  calcularEficienciaExata,
  round2,
  selecionarTempoUtilizado,
} = require('../utils/producaoCalculos');
const { isEtapaFinal } = require('../utils/etapaFinal');

const prisma = require('../config/prisma');

const {
  obterEvolucaoProducao,
} = require('../Services/dashboardProducaoService');
const relatorioService = require('../Services/relatorioProducaoService');
const relatoriosPartesService = require('../Services/relatoriosPartesService');

// Autenticação exclusiva das integrações externas
function validarChaveIntegracao(req, res, next) {
    const chaveRecebida = req.headers['x-api-key'];
    const chaveConfigurada = process.env.INTEGRACAO_WHATSAPP_API_KEY;

    if (!chaveConfigurada) {
        console.error('INTEGRACAO_WHATSAPP_API_KEY não configurada.');

        return res.status(500).json({
            erro: 'Autenticação da integração não configurada.'
        });
    }

    if (!chaveRecebida || chaveRecebida !== chaveConfigurada) {
        return res.status(401).json({
            erro: 'Acesso não autorizado.'
        });
    }

    next();
}

router.get(
    '/whatsapp/validar-integracao',
    validarChaveIntegracao,
    (req, res) => {
        return res.json({
            sucesso: true,
            mensagem: 'Integração WhatsApp autenticada.'
        });
    }
);

const FUSO_SP = 'America/Sao_Paulo';

function horaParaMinutos(hora) {
  if (!hora || typeof hora !== 'string') return 0;
  var cleaned = String(hora).trim().replace(/[^\d:]/g, '');
  var parts = cleaned.split(':').map(Number);
  return (parts[0] || 0) * 60 + (parts[1] || 0);
}

function minutosDisponiveisDia(date) {
  var d = date instanceof Date ? new Date(date) : new Date();
  d.setHours(0, 0, 0, 0);
  var diaSemana = d.getDay();
  if (diaSemana >= 1 && diaSemana <= 4) return 540;
  if (diaSemana === 5) return 480;
  return 0;
}

function calcularEficiencia(obj) {
  var producaoPonderada = obj.producaoPonderada || 0;
  var funcionarios = obj.funcionarios || 1;
  var tempoTrabalhado = obj.tempoTrabalhado || 0;
  var divisor = (funcionarios || 0) * (tempoTrabalhado || 0);
  if (!divisor) return 0;
  return Math.round((producaoPonderada * 100) / divisor);
}

function resolverReferencia(producao, referenciasPorEtapa, data, limitarOp = false) {
  const refs = referenciasPorEtapa.get(producao.id_da_funcao) || [];
  const referenciasDoFuncionario = refs.filter(ref =>
    ref.id_funcionario === producao.id_funcionario &&
    (!limitarOp || ref.opId == null || ref.opId === producao.id_da_op)
  );
  return escolherReferenciaPorData(referenciasDoFuncionario, data);
}

function calcularEficienciaGeralTurma(linhasPorOp, totaisPorFuncionario, referenciasPorEtapa, data, isFabrica) {
  const acumulados = new Map();

  // A Geral considera todas as etapas com produção de cada profissional.
  for (const linhas of linhasPorOp.values()) {
    for (const { producao, quantidade, registros } of linhas.values()) {
      const funcionario = producao.id_funcionario;
      if (!quantidade || !(totaisPorFuncionario.get(funcionario) > 0)) continue;

      if (!acumulados.has(funcionario)) {
        acumulados.set(funcionario, { capacidade: 0, minutos: 0, temTempoAplicado: true });
      }
      const total = acumulados.get(funcionario);
      const referencia = isFabrica ? resolverReferencia(producao, referenciasPorEtapa, data, true) : null;
      const { tempo } = selecionarTempoUtilizado({
        tempoPadrao: producao.producao_etapa?.tempo_padrao,
        tempoReferencia: tempoDaReferencia(referencia),
      });
      if (!tempo) total.temTempoAplicado = false;
      total.capacidade += quantidade * tempo;
      for (const registro of registros.values()) {
        if (registro.quantidade && registro.minutos) total.minutos += registro.minutos;
      }
    }
  }

  let producaoPonderada = 0;
  let tempoTrabalhado = 0;
  for (const { capacidade, minutos, temTempoAplicado } of acumulados.values()) {
    if (!temTempoAplicado) continue;
    producaoPonderada += round2(capacidade);
    tempoTrabalhado += round2(minutos);
  }

  return tempoTrabalhado > 0
    ? round2(calcularEficienciaExata({ producaoPonderada, tempoTrabalhado }))
    : null;
}

function resumirTurma(producoes, referenciasPorEtapa, data, isFabrica) {
  const totaisPorFuncionario = new Map();
  const linhasPorOp = new Map();

  for (const producao of producoes) {
    const { id_funcionario, id_da_op, id_da_funcao, hora_registro } = producao;
    const quantidade = producao.quantidade_pecas || 0;
    totaisPorFuncionario.set(id_funcionario, (totaisPorFuncionario.get(id_funcionario) || 0) + quantidade);
    if (!linhasPorOp.has(id_da_op)) linhasPorOp.set(id_da_op, new Map());

    const linhas = linhasPorOp.get(id_da_op);
    const chave = JSON.stringify([id_funcionario, id_da_funcao]);
    if (!linhas.has(chave)) linhas.set(chave, { producao, quantidade: 0, registros: new Map() });
    const linha = linhas.get(chave);
    const registro = linha.registros.get(hora_registro) || { quantidade: 0, minutos: 0 };
    registro.quantidade += quantidade;
    registro.minutos += producao.tempo_produzido || 60;
    linha.registros.set(hora_registro, registro);
    linha.quantidade += quantidade;
  }

  let capacidadeFicha = 0;
  let capacidadeReferencia = 0;
  let tempoTrabalhado = 0;
  let referenciaCompleta = true;
  for (const linhas of linhasPorOp.values()) {
    const participantes = [...linhas.values()].filter(linha => linha.quantidade !== 0);
    const finais = participantes.filter(linha => isEtapaFinal(linha.producao.producao_etapa?.descricao));
    let selecionados = finais;
    // Se a OP ainda não chegou à etapa final, usa a etapa com maior produção.
    if (!finais.length && participantes.length) {
      const totaisPorEtapa = new Map();
      for (const { producao, quantidade } of participantes) {
        const id = producao.id_da_funcao;
        totaisPorEtapa.set(id, (totaisPorEtapa.get(id) || 0) + quantidade);
      }
      const [etapa] = [...totaisPorEtapa].reduce((maior, atual) => atual[1] > maior[1] ? atual : maior);
      selecionados = participantes.filter(linha => linha.producao.id_da_funcao === etapa);
    }
    if (selecionados.reduce((soma, linha) => soma + linha.quantidade, 0) <= 0) continue;

    for (const { producao, registros } of selecionados) {
      const ficha = producao.producao_etapa?.tempo_padrao || 0;
      const referencia = resolverReferencia(producao, referenciasPorEtapa, data);
      for (const { quantidade, minutos } of registros.values()) {
        if (!quantidade || !minutos) continue;
        capacidadeFicha += quantidade * ficha;
        if (referencia == null) referenciaCompleta = false;
        else capacidadeReferencia += quantidade * tempoDaReferencia(referencia);
        tempoTrabalhado += minutos;
      }
    }
  }

  return {
    quantidadePessoas: [...totaisPorFuncionario.values()].filter(quantidade => quantidade > 0).length,
    tempoTrabalhadoTurma: round2(tempoTrabalhado),
    eficienciaGeralTurma: calcularEficienciaGeralTurma(linhasPorOp, totaisPorFuncionario, referenciasPorEtapa, data, isFabrica),
    eficienciaFichaTurma: round2(calcularEficienciaExata({ producaoPonderada: capacidadeFicha, tempoTrabalhado })),
    eficienciaReferenciaTurma: tempoTrabalhado > 0 && referenciaCompleta
      ? round2(calcularEficienciaExata({ producaoPonderada: capacidadeReferencia, tempoTrabalhado }))
      : null,
  };
}

// ═══════════════════════════════════════════════════════════════
// ROTAS EXISTENTES
// ═══════════════════════════════════════════════════════════════

router.get(
    '/usuarios/telefone/:telefone',
    validarChaveIntegracao,
    async (req, res) => {
        try {
            const telefone = req.params.telefone.replace(/\D/g, '');

            const usuario = await prisma.usuarios.findFirst({
                where: {
                    telefone: telefone
                },
                select: {
                    nome: true,
                    email: true,
                    telefone: true,
                    permissoes: true,
                    superAdmin: true,
                    status: true,
                    estabelecimentoCnpj: true
                }
            });

            if (!usuario) {
                return res.status(404).json({
                    erro: 'Usuário não encontrado.'
                });
            }

            if (usuario.status !== 'ativo') {
                return res.status(403).json({
                    erro: 'Usuário inativo.'
                });
            }

            const autorizado =
                usuario.superAdmin === true ||
                usuario.permissoes === 1 ||
                usuario.permissoes === 3;

            if (!autorizado) {
                return res.status(403).json({
                    erro: 'Usuário sem permissão para consultar informações do estabelecimento.'
                });
            }

            return res.json({
                autorizado: true,
                usuario: {
                    nome: usuario.nome,
                    email: usuario.email,
                    telefone: usuario.telefone,
                    permissoes: usuario.permissoes,
                    superAdmin: usuario.superAdmin,
                    estabelecimentoCnpj: usuario.estabelecimentoCnpj
                }
            });

        } catch (error) {
            console.error('Erro ao consultar usuário WhatsApp:', error);

            return res.status(500).json({
                erro: 'Erro interno ao consultar usuário.'
            });
        }
    }
);

router.post("/auth/login-cpf", async function(req, res) {
  var cpf = req.body.cpf;
  var telefone = req.body.telefone;
  var usuario = await prisma.usuarios.findFirst({ where: { cpf: cpf } });
  if (!usuario) { return res.status(404).json({ error: "CPF nao encontrado" }); }
  await prisma.usuarios.update({ where: { email: usuario.email }, data: { telefone: telefone } });
  return res.json(usuario);
});

// ═══════════════════════════════════════════════════════════════
// ROTA: GET /producao/telefone/:telefone/hoje
// ═══════════════════════════════════════════════════════════════
// Retorna producao da equipe do dia atual, SOMENTE ate o horario
// da requisicao. Formulas identicas a producaoCompartilhada.js.
// ═══════════════════════════════════════════════════════════════

router.get(
  "/producao/telefone/:telefone/hoje",
  validarChaveIntegracao,
  async function(req, res) {
  try {
    var telefone = req.params.telefone.replace(/\D/g, '');
    // 1. USUARIO
    var usuario = await prisma.usuarios.findFirst({
      where: { telefone: telefone },
      select: {
        email: true,
        nome: true,
        estabelecimentoCnpj: true,
        permissoes: true,
        superAdmin: true,
        status: true
      }
    });

    if (!usuario) {
      return res.status(404).json({
        erro: "Usuario nao encontrado"
      });
    }

    if (usuario.status !== "ativo") {
      return res.status(403).json({
        erro: "Usuario inativo"
      });
    }

    var autorizado =
      usuario.superAdmin === true ||
      usuario.permissoes === 1 ||
      usuario.permissoes === 3;

    if (!autorizado) {
      return res.status(403).json({
        erro: "Usuario sem permissao para consultar a producao"
      });
    }

    var cnpj = usuario.estabelecimentoCnpj;

    // 2. ESTABELECIMENTO (CNPJ como STRING, nunca objeto)
    const dadosEstabelecimento = await prisma.estabelecimento.findUnique({
      where: { cnpj: cnpj },
      select: { nome: true, tipo_de_producao: true },
    });
    if (!dadosEstabelecimento) { return res.status(404).json({ erro: "Estabelecimento nao encontrado" }); }
    const estabelecimento = { nome: dadosEstabelecimento.nome };
    const isFabrica = (dadosEstabelecimento.tipo_de_producao || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes('fabrica');

    // 3. DATA/HORA ATUAL NO BRASIL (NAO usar toISOString() - UTC!)
    var now = new Date();
    var nowBrasilStr = now.toLocaleString('en-US', { timeZone: FUSO_SP });
    var nowBrasil = new Date(nowBrasilStr);
    var horaAtual = nowBrasil.getHours();
    var minutoAtual = nowBrasil.getMinutes();
    var minutosAgora = horaAtual * 60 + minutoAtual;
    var dataHoje = nowBrasil.getFullYear() + '-' + String(nowBrasil.getMonth() + 1).padStart(2, '0') + '-' + String(nowBrasil.getDate()).padStart(2, '0');
    var horaAtualStr = String(horaAtual).padStart(2, '0') + ':' + String(minutoAtual).padStart(2, '0');

    // 4. MINUTOS DISPONIVEIS (mesma regra de producaoCompartilhada.js)
    var minutosDisponiveisTotal = minutosDisponiveisDia(nowBrasil);

    if (minutosDisponiveisTotal === 0) {
      return res.json({
        status: "sucesso", mensagem: "Producao da equipe - Fim de semana",
        estabelecimento,
        periodo: { data: dataHoje, inicio: "00:00", fim: "00:00" },
        resumo: { peca: null, total_pecas_produzidas: 0, eficiencia_ficha: 0, eficiencia_referencia: 0, quantidade_de_colaboradores: 0, tempo_disponivel_minutos: 0 },
        feedback: "Hoje e fim de semana. Nenhuma producao registrada.",
        insight: "A producao e calculada apenas em dias uteis.",
        dados_completos: { producaoPorOP: [] },
      });
    }

    // 5. BUSCAR DADOS DO BANCO
    var partes = dataHoje.split('-').map(Number);
    var anoNum = partes[0], mesNum = partes[1], diaNum = partes[2];
    var inicioDiaUTC = new Date(Date.UTC(anoNum, mesNum - 1, diaNum, 0, 0, 0));
    var fimDiaUTC = new Date(Date.UTC(anoNum, mesNum - 1, diaNum, 23, 59, 59, 999));

    var results = await Promise.all([
      prisma.producao.findMany({
        where: { id_Estabelecimento: cnpj, data_inicio: { gte: inicioDiaUTC, lte: fimDiaUTC } },
        select: {
          id_funcionario: true, quantidade_pecas: true, hora_registro: true, tempo_produzido: true,
          id_da_op: true, id_da_funcao: true,
          producao_funcionario: { select: { nome: true, foto: true } },
          producao_etapa: { select: { id_da_funcao: true, descricao: true, tempo_padrao: true } },
          producao_peca: { select: { id_da_op: true, descricao: true, tempo_padrao: true } },
        },
        orderBy: [{ id_funcionario: 'asc' }, { horaNumero: 'asc' }, { id_da_producao: 'asc' }],
      }),
      prisma.tempoReferencia.findMany({
        where: { estabelecimentoCnpj: cnpj },
        select: { id: true, id_funcionario: true, id_da_funcao: true, tempo_minutos: true, tempo_por_peca: true, criadoEm: true, data_medicao: true, opId: true },
      }),
      prisma.metaDia.findUnique({
        where: { estabelecimentoCnpj_data: { estabelecimentoCnpj: cnpj, data: inicioDiaUTC } },
        select: { funcionarios: { select: { funcionarioId: true } } },
      }),
    ]);
    const [producoesDia, referencias, metaDia] = results;
    const etapasReferenciaMap = agruparReferenciasPorEtapa(referencias);
    const funcionariosMeta = metaDia && new Set(metaDia.funcionarios.map(func => func.funcionarioId));
    const producoesAteAgora = producoesDia.filter(p =>
      p.hora_registro && horaParaMinutos(p.hora_registro) <= minutosAgora &&
      (!funcionariosMeta || funcionariosMeta.has(p.id_funcionario))
    );
    if (producoesAteAgora.length === 0) {
      return res.json({
        status: "sucesso", mensagem: "Produção da equipe ate o momento",
        estabelecimento,
        periodo: { data: dataHoje, inicio: "08:00", fim: horaAtualStr },
        resumo: { peca: null, total_pecas_produzidas: 0, eficiencia_geral: null, eficiencia_ficha: 0, eficiencia_referencia: null, quantidade_de_colaboradores: 0, tempo_disponivel_minutos: 0 },
        feedback: "Nenhuma producao registrada ate o momento.",
        insight: "Verifique se a produção foi iniciada.",
        dados_completos: { producaoPorOP: [] },
        mensagem_whatsapp: "PRODUCAO DA EQUIPE - ATE O MOMENTO\n\nData: " + dataHoje + "\nPeriodo: 08:00 as " + horaAtualStr + "\n\nProducao: 0 pecas\n\nEficiência Geral (Oficial): indisponível"
      });
    }

    const producoesFiltradas = producoesAteAgora
      .filter(p => isEtapaFinal(p.producao_etapa?.descricao))
      .sort((a, b) => horaParaMinutos(a.hora_registro) - horaParaMinutos(b.hora_registro));

    // 7. PECA
    var primeiraPeca = producoesFiltradas[0]?.producao_peca;
    var descricaoPeca = primeiraPeca?.descricao ?? null;
    var tempoPadraoTotalPeca = (primeiraPeca && primeiraPeca.tempo_padrao) || 0;

    // 8. AGRUPAR POR FUNCIONARIO E POR OP
    var agrupado = {};
    const producaoPorOP = new Map();
    for (var pi = 0; pi < producoesFiltradas.length; pi++) {
      var p = producoesFiltradas[pi];
      var funcId = p.id_funcionario;
      var nome = (p.producao_funcionario && p.producao_funcionario.nome) || funcId;
      var foto = (p.producao_funcionario && p.producao_funcionario.foto) || null;
      var quantidade = p.quantidade_pecas || 0;
      var tempoProduzido = p.tempo_produzido || 60;
      var etapaDesc = (p.producao_etapa && p.producao_etapa.descricao) || "Sem Etapa";
      var idOp = p.id_da_op;
      var tempoPadraoEtapa = (p.producao_etapa && p.producao_etapa.tempo_padrao) || 0;
      const referencia = resolverReferencia(p, etapasReferenciaMap, dataHoje);
      const samReferencia = referencia ? tempoDaReferencia(referencia) : 0;
      const origemRef = !referencia ? null : referencia.opId === idOp ? 'peca' : 'ultimo_registrado';
      var samFicha = tempoPadraoEtapa;

      if (!producaoPorOP.has(idOp)) {
        producaoPorOP.set(idOp, { id_da_op: idOp, descricao: p.producao_peca?.descricao ?? null, total_pecas: 0 });
      }
      producaoPorOP.get(idOp).total_pecas += quantidade;
      if (!agrupado[funcId]) {
        agrupado[funcId] = { nome: nome, foto: foto, tempoFicha: 0, tempoReferencia: 0, quantidade: 0, tempoRegistrado: 0, etapas: {} };
      }
      agrupado[funcId].quantidade += quantidade;
      agrupado[funcId].tempoRegistrado += tempoProduzido;
      agrupado[funcId].tempoFicha += quantidade * samFicha;
      agrupado[funcId].tempoReferencia += quantidade * samReferencia;

      if (!agrupado[funcId].etapas[etapaDesc]) {
        agrupado[funcId].etapas[etapaDesc] = { quantidade: 0, tempoFicha: 0, tempoReferencia: 0, samFicha: samFicha, samReferencia: referencia ? samReferencia : null, origemRef };
      }
      agrupado[funcId].etapas[etapaDesc].quantidade += quantidade;
      agrupado[funcId].etapas[etapaDesc].tempoFicha += quantidade * samFicha;
      agrupado[funcId].etapas[etapaDesc].tempoReferencia += quantidade * samReferencia;
    }

    // 9. FUNCIONARIOS COM EFICIENCIAS
    var funcionarios = [];
    var agrupadoKeys = Object.keys(agrupado);
    for (var fi = 0; fi < agrupadoKeys.length; fi++) {
      var id = agrupadoKeys[fi];
      var dados = agrupado[id];
      var efFicha = calcularEficiencia({ producaoPonderada: dados.tempoFicha, funcionarios: 1, tempoTrabalhado: dados.tempoRegistrado });
      var efRef = dados.tempoReferencia > 0 ? calcularEficiencia({ producaoPonderada: dados.tempoReferencia, funcionarios: 1, tempoTrabalhado: dados.tempoRegistrado }) : null;
      var etapasDet = [];
      var etapaKeys = Object.keys(dados.etapas);
      for (var ei = 0; ei < etapaKeys.length; ei++) {
        var desc = etapaKeys[ei];
        var e = dados.etapas[desc];
        etapasDet.push({ descricao: desc, quantidade: e.quantidade, tempo_padrao_etapa: e.samFicha, tempo_padrao_total: Math.round(e.tempoFicha * 100) / 100, tempo_referencia_etapa: e.samReferencia, tempo_referencia_total: Math.round(e.tempoReferencia * 100) / 100, origem_referencia: e.origemRef });
      }
      funcionarios.push({ funcionario: id, nome: dados.nome, foto: dados.foto, total_pecas: dados.quantidade, tempo_padrao_produzido: Math.round(dados.tempoFicha * 100) / 100, tempo_referencia_produzido: Math.round(dados.tempoReferencia * 100) / 100, eficiencia_ficha: efFicha + "%", eficiencia_referencia: efRef !== null ? efRef + "%" : null, tempo_real_total: dados.tempoRegistrado, etapas: etapasDet });
    }

    // 10. EFICIENCIA DA TURMA
    const { quantidadePessoas, tempoTrabalhadoTurma, eficienciaGeralTurma, eficienciaFichaTurma, eficienciaReferenciaTurma } =
      resumirTurma(producoesAteAgora, etapasReferenciaMap, dataHoje, isFabrica);
    const ordens = [...producaoPorOP.values()];
    const totalPecas = ordens.reduce((soma, op) => soma + op.total_pecas, 0);

    // 11. PRODUCAO POR HORA
    var producaoPorHoraMap = {};
    for (var hi = 0; hi < producoesFiltradas.length; hi++) {
      var hp = producoesFiltradas[hi];
      var hHora = hp.hora_registro || "N/A";
      var hEtapa = (hp.producao_etapa && hp.producao_etapa.descricao) || "Sem Etapa";
      var hQtd = hp.quantidade_pecas || 0;
      if (!producaoPorHoraMap[hHora]) { producaoPorHoraMap[hHora] = { total: 0, etapas: {} }; }
      producaoPorHoraMap[hHora].total += hQtd;
      if (!producaoPorHoraMap[hHora].etapas[hEtapa]) { producaoPorHoraMap[hHora].etapas[hEtapa] = 0; }
      producaoPorHoraMap[hHora].etapas[hEtapa] += hQtd;
    }
    var producaoPorHora = Object.entries(producaoPorHoraMap)
      .sort(function(a, b) { return horaParaMinutos(a[0]) - horaParaMinutos(b[0]); })
      .map(function(entry) {
        var h = entry[0];
        var d = entry[1];
        var etaps = [];
        var ek = Object.keys(d.etapas);
        for (var x = 0; x < ek.length; x++) { etaps.push({ etapa: ek[x], total: d.etapas[ek[x]] }); }
        return { hora: h, total: d.total, etapas: etaps };
      });

    // 12. MENSAGEM WHATSAPP
    var inicioExpediente = "08:00";
    const formatarEficiencia = valor => valor == null ? "indisponivel" : valor.toFixed(2).replace('.', ',') + "%";
    const efGeralFmt = eficienciaGeralTurma == null ? "indisponível" : formatarEficiencia(eficienciaGeralTurma);
    const efFichaFmt = formatarEficiencia(eficienciaFichaTurma);
    const efRefFmt = formatarEficiencia(eficienciaReferenciaTurma);
    const feedback = "A equipe produziu " + totalPecas + " peças ate o momento, com eficiencia de ficha de " + efFichaFmt + " e eficiencia de referencia " + efRefFmt + ".";
    var msgParts = [];
    msgParts.push("PRODUÇÃO DA EQUIPE - ATE O MOMENTO");
    msgParts.push("");
    if (descricaoPeca) msgParts.push("Peca: " + descricaoPeca);
    msgParts.push("");
    msgParts.push("Periodo: " + inicioExpediente + " as " + horaAtualStr);
    msgParts.push("");
    msgParts.push("Produção: " + totalPecas + " pecas");
    msgParts.push("");
    msgParts.push("Colaboradores: " + quantidadePessoas);
    msgParts.push("");
    msgParts.push("Eficiência Geral (Oficial): " + efGeralFmt);
    msgParts.push("");
    msgParts.push("Eficiência  da ficha: " + efFichaFmt);
    msgParts.push("");
    msgParts.push("Eficiência  da referencia: " + efRefFmt);
    msgParts.push("");
    msgParts.push("Tempo registrado: " + tempoTrabalhadoTurma + " minutos");
    msgParts.push("");
    msgParts.push(feedback);
    var mensagemWhatsApp = msgParts.join("\n");

    // 13. RESPOSTA
    return res.json({
      status: "sucesso", mensagem: "Produção da equipe ate o momento",
      estabelecimento,
      periodo: { data: dataHoje, inicio: inicioExpediente, fim: horaAtualStr },
      resumo: {
        peca: descricaoPeca, total_pecas_produzidas: totalPecas,
        eficiencia_geral: eficienciaGeralTurma,
        eficiencia_ficha: eficienciaFichaTurma, eficiencia_referencia: eficienciaReferenciaTurma,
        quantidade_de_colaboradores: quantidadePessoas, tempo_disponivel_minutos: tempoTrabalhadoTurma,
      },
      feedback,
      insight: "Dica: Analise as etapas com menor rendimento para aumentar a produção.",
      dados_completos: { funcionarios, producaoPorHora, producaoPorOP: ordens, tempoPadraoTotalPeca, minutosDisponiveisTotal, minutosAgora },
      mensagem_whatsapp: mensagemWhatsApp,
    });

  } catch (error) {
    console.error("Erro producao hoje:", error);
    return res.status(500).json({ erro: "Erro ao buscar producao", detalhes: process.env.NODE_ENV === 'development' ? error.message : undefined });
  }
});

router.get(
  '/whatsapp/monitoramento/gestores',
  validarChaveIntegracao,
  async (req, res) => {
    try {
      const estabelecimentos = await prisma.estabelecimento.findMany({
        select: {
          cnpj: true,
          nome: true,
          usuarios: {
            where: {
              status: 'ativo',
              telefone: { not: null },
              OR: [
                { permissoes: 1 },
                { permissoes: 3 },
                { superAdmin: true },
              ],
            },
            select: {
              nome: true,
              telefone: true,
              permissoes: true,
              superAdmin: true,
            },
          },
        },
      });

      const resultado = [];

      for (const estabelecimento of estabelecimentos) {
        const gestores = estabelecimento.usuarios
          .filter(usuario => String(usuario.telefone || '').replace(/\D/g, '').length >= 10)
          .map(usuario => ({
            nome: usuario.nome,
            telefone: String(usuario.telefone).replace(/\D/g, ''),
          }));

        if (!gestores.length) continue;

        try {
          const evolucao = await obterEvolucaoProducao(estabelecimento.cnpj, { dias: 1 });

          resultado.push({
            cnpj: estabelecimento.cnpj,
            estabelecimento: estabelecimento.nome,
            eficiencia: evolucao?.resumo?.eficienciaUtilizada ?? null,
            periodo: evolucao?.periodo ?? null,
            gestores,
          });
        } catch (erro) {
          console.error(
            `[WhatsApp Monitoramento] Falha ao calcular eficiência do estabelecimento ${estabelecimento.cnpj}:`,
            erro
          );
        }
      }

      return res.json({
        sucesso: true,
        estabelecimentos: resultado,
      });

    } catch (error) {
      console.error(
        'Erro no monitoramento de eficiência WhatsApp:',
        error
      );

      return res.status(500).json({
        sucesso: false,
        erro: 'Erro ao consultar eficiência dos estabelecimentos.',
      });
    }
  }
);

router.get(
  '/whatsapp/relatorio-mensal',
  validarChaveIntegracao,
  async (req, res) => {
    try {
      let mes = req.query.mes;
      let ano = req.query.ano;

      const agora = new Date(new Date().toLocaleString('en-US', { timeZone: FUSO_SP }));
      if (!mes || !ano) {
        const anterior = new Date(agora.getFullYear(), agora.getMonth() - 1, 1);
        mes = String(anterior.getMonth() + 1);
        ano = String(anterior.getFullYear());
      }

      const mesNum = parseInt(mes, 10);
      const anoNum = parseInt(ano, 10);
      if (isNaN(mesNum) || mesNum < 1 || mesNum > 12 || isNaN(anoNum) || anoNum < 2000 || anoNum > 2100) {
        return res.status(400).json({ erro: 'Mês ou ano inválido.' });
      }

      const estabelecimentos = await prisma.estabelecimento.findMany({
        where: { relatorio_auto: true },
        select: {
          cnpj: true,
          nome: true,
          usuarios: {
            where: {
              status: 'ativo',
              telefone: { not: null },
              OR: [
                { permissoes: 1 },
                { permissoes: 3 },
                { superAdmin: true },
              ],
            },
            select: { nome: true, telefone: true },
          },
        },
      });

      const resultado = [];

      for (const estabelecimento of estabelecimentos) {
        const gestores = estabelecimento.usuarios
          .filter(u => String(u.telefone || '').replace(/\D/g, '').length >= 10)
          .map(u => ({ nome: u.nome, telefone: String(u.telefone).replace(/\D/g, '') }));

        if (!gestores.length) continue;

        try {
          const relatorio = await relatorioService.gerarRelatorioCompleto(
            estabelecimento.cnpj,
            { tipo: 'mensal', mes: String(mesNum), ano: String(anoNum) }
          );

          const resumo = relatorio.resumo || {};
          const periodoLabel = relatorio.periodo?.label || `${String(mesNum).padStart(2, '0')}/${anoNum}`;
          const mensagem = [
            `RELATÓRIO MENSAL - ${estabelecimento.nome || 'Estabelecimento'}`,
            `Período: ${periodoLabel}`,
            '',
            `Peças concluídas: ${resumo.pecas ?? 0}`,
            `Profissionais: ${resumo.profissionais ?? 0}`,
            `Eficiência: ${resumo.eficiencia ?? 0}%`,
            `Tempo trabalhado: ${resumo.tempoTrabalhado ?? 0} min`,
          ].join('\n');

          let pdfBase64 = null;
          let pdfNome = null;
          try {
            const pdf = await relatoriosPartesService.gerarParte(estabelecimento.cnpj, 'completo', {
              tipo: 'mensal',
              mes: String(mesNum),
              ano: String(anoNum),
            });
            pdfBase64 = pdf.pdf.toString('base64');
            pdfNome = pdf.nomeArquivo;
          } catch (erroPdf) {
            console.error(`[WhatsApp Relatório Mensal] Falha ao gerar PDF do estabelecimento ${estabelecimento.cnpj}:`, erroPdf);
          }

          resultado.push({
            cnpj: estabelecimento.cnpj,
            estabelecimento: estabelecimento.nome,
            gestores,
            periodo: relatorio.periodo,
            resumo: {
              pecas: resumo.pecas ?? 0,
              profissionais: resumo.profissionais ?? 0,
              eficiencia: resumo.eficiencia ?? null,
              tempoTrabalhado: resumo.tempoTrabalhado ?? 0,
            },
            mensagem,
            pdf_nome: pdfNome,
            pdf_base64: pdfBase64,
          });
        } catch (erro) {
          console.error(`[WhatsApp Relatório Mensal] Falha no estabelecimento ${estabelecimento.cnpj}:`, erro);
        }
      }

      return res.json({ sucesso: true, mes: mesNum, ano: anoNum, estabelecimentos: resultado });
    } catch (error) {
      console.error('Erro no relatório mensal WhatsApp:', error);
      return res.status(500).json({ sucesso: false, erro: 'Erro ao gerar relatório mensal.' });
    }
  }
);

module.exports = router;
