const prisma = require('../config/prisma');
const tz = require('date-fns-tz');
const { atualizarResumosDosDias } = require('./resumoDiarioService');

// Reagrega os resumos diários dos dias de cada estabelecimento informado.
async function reagirResumosPorEstabelecimento(linhas = []) {
  const porCnpj = new Map();
  for (const linha of linhas) {
    if (!linha?.id_Estabelecimento || !linha.data_inicio) continue;
    if (!porCnpj.has(linha.id_Estabelecimento)) porCnpj.set(linha.id_Estabelecimento, []);
    porCnpj.get(linha.id_Estabelecimento).push(linha.data_inicio);
  }
  for (const [cnpj, dias] of porCnpj) {
    await atualizarResumosDosDias(cnpj, dias);
  }
}

function getData() {
  const agora = new Date();
  const offsetBrasil = -3;
  const utc = agora.getTime() + agora.getTimezoneOffset() * 60000;
  const brasil = new Date(utc + 3600000 * offsetBrasil);

  brasil.setHours(0, 0, 0, 0);
  return brasil;
}

function prepararEtapa(item) {
  if (item?.id_da_funcao != null) return { id_da_funcao: item.id_da_funcao };

  const nome = typeof item === "string" ? item : item?.descricao;
  const descricao = typeof nome === "string" ? nome.trim() : "";
  const tempo_padrao = item?.tempo_padrao ?? null;
  if (!descricao) throw new Error("Descrição da etapa inválida");
  if (tempo_padrao != null && (!Number.isFinite(tempo_padrao) || tempo_padrao < 0)) {
    throw Object.assign(new Error("Tempo padrão da etapa inválido"), { status: 400 });
  }
  return { descricao, tempo_padrao };
}

// Aproxima a comparação sem distinção de caixa e acentos do utf8mb4_unicode_ci.
function chaveEtapa(descricao) {
  return descricao.trimEnd().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

async function resolverEtapas(tx, etapas, cnpj) {
  const ids = [...new Set(etapas.filter(e => e.id_da_funcao != null).map(e => e.id_da_funcao))];
  const nomes = [...new Set(etapas.map(e => e.descricao).filter(Boolean))];

  if (nomes.length) {
    // A primeira leitura deve aguardar o cadastro concorrente antes de consultar as etapas.
    await tx.$queryRaw`SELECT cnpj FROM Estabelecimento WHERE cnpj = ${cnpj} FOR UPDATE`;
  }
  if (ids.length) {
    const validas = await tx.etapa.findMany({
      where: { id_da_funcao: { in: ids }, id_Estabelecimento: cnpj },
      select: { id_da_funcao: true },
    });
    if (validas.length !== ids.length) {
      throw Object.assign(new Error("Etapa não encontrada no estabelecimento"), { status: 400 });
    }
  }
  if (!nomes.length) return new Set(ids);

  const existentes = await tx.etapa.findMany({
    where: {
      descricao: { in: nomes },
      OR: [{ id_Estabelecimento: cnpj }, { id_Estabelecimento: null }],
    },
    orderBy: { id_da_funcao: "asc" },
    select: { id_da_funcao: true, descricao: true, id_Estabelecimento: true },
  });
  const locais = new Map();
  const globais = new Map();
  for (const etapa of existentes) {
    const mapa = etapa.id_Estabelecimento == null ? globais : locais;
    const chave = chaveEtapa(etapa.descricao);
    if (!mapa.has(chave)) mapa.set(chave, etapa);
  }

  const novas = [];
  const selecionadas = etapas.map(item => {
    if (item.id_da_funcao != null) return item;
    const chave = chaveEtapa(item.descricao);
    if (locais.has(chave)) return locais.get(chave);
    if (item.tempo_padrao == null && globais.has(chave)) return globais.get(chave);

    // Repetições posteriores usam a primeira etapa local, inclusive antes do INSERT.
    locais.set(chave, item);
    novas.push(item);
    return item;
  });

  if (novas.length) {
    await tx.etapa.createMany({
      data: novas.map(item => ({ ...item, id_Estabelecimento: cnpj })),
    });
    // No MySQL, createMany retorna apenas a contagem.
    const criadas = await tx.etapa.findMany({
      where: { id_Estabelecimento: cnpj, descricao: { in: novas.map(e => e.descricao) } },
      orderBy: { id_da_funcao: "asc" },
      select: { id_da_funcao: true, descricao: true },
    });
    for (const etapa of criadas) {
      const local = locais.get(chaveEtapa(etapa.descricao));
      if (local) local.id_da_funcao ??= etapa.id_da_funcao;
    }
    if (novas.some(e => e.id_da_funcao == null)) throw new Error("Falha ao localizar etapas cadastradas");
  }
  return new Set(selecionadas.map(e => e.id_da_funcao));
}

async function postPecaOP({ peca }, user) {
  const etapas = (peca.etapas || []).map(prepararEtapa);
  const cnpj = user.cnpj;

  return prisma.$transaction(async (tx) => {
    const etapasIds = await resolverEtapas(tx, etapas, cnpj);

    return tx.pecasOP.create({
      data: {
        status: "nao_iniciado",
        descricao: peca.descricao || null,
        quantidade_pecas: peca.quantidade_pecas || null,
        pedido_por: peca.pedido_por || null,
        data_do_pedido: new Date().toISOString(),
        data_de_entrega: peca.data_de_entrega || peca.data_entrega || null,
        notas: peca.notas || null,
        valor_peca: parseFloat(peca.valor_peca) || null,
        tempo_padrao: parseFloat(peca.tempo_padrao) || null,
        Estabelecimento: {
          connect: { cnpj },
        },
        etapas: {
          createMany: {
            data: [...etapasIds].map((id_da_funcao) => ({
              id_da_funcao,
              quantidade_meta: peca.quantidade_pecas || 0,
              status: "PENDENTE",
            })),
          },
        },
      },
    });
  }, { maxWait: 10000, timeout: 30000 });
}
async function duplicarOP(opId, dados, user) {
  if (!opId) {
    throw new Error("ID da OP é obrigatório");
  }

  if (!dados?.descricao || !dados?.quantidade) {
    throw new Error("Descrição e quantidade são obrigatórias");
  }

  const quantidade = Number(dados.quantidade);

  if (isNaN(quantidade) || quantidade <= 0) {
    throw new Error("Quantidade inválida");
  }

  const id_da_op = parseInt(opId);

  return await prisma.$transaction(async (tx) => {

    // 🔎 1. Buscar OP com RELAÇÃO CORRETA
    const opOriginal = await tx.pecasOP.findUnique({
      where: { id_da_op },
      include: {
        etapas: true,
      },
    });

    if (!opOriginal) {
      throw new Error("OP não encontrada");
    }

    // 🧱 2. Criar nova OP
    const novaPeca = await tx.pecasOP.create({
      data: {
        status: "nao_iniciado",
        descricao: dados.descricao,
        quantidade_pecas: quantidade,
        pedido_por: opOriginal.pedido_por,
        data_do_pedido: new Date().toISOString(),
        data_de_entrega: opOriginal.data_de_entrega,
        valor_peca: opOriginal.valor_peca,
        tempo_padrao: opOriginal.tempo_padrao,
        Estabelecimento: {
          connect: { cnpj: user.cnpj },
        },
      },
    });

    // 🔁 3. Duplicar etapas (corrigido)
    if (opOriginal.etapas.length > 0) {
      await tx.pecasEtapas.createMany({
        data: opOriginal.etapas.map((etapa) => ({
          id_da_op: novaPeca.id_da_op,
          id_da_funcao: etapa.id_da_funcao,
          quantidade_meta: quantidade,
          status: "pendente", // 👈 mantém padrão do model
        })),
      });
    }

    return novaPeca;
  });
}
async function postProducaoPeca(req, res) {
  try {
    const {
      id_da_op,
      id_funcionario,
      id_da_funcao,
      quantidade_pecas,
      hora_registro,
    } = req.body;

    const id_Estabelecimento = req.user.cnpj;

    // 1️⃣ Buscar etapa relacionada
    const etapaRelacionada = await prisma.pecasEtapas.findUnique({
      where: {
        id_da_op_id_da_funcao: {
          id_da_op,
          id_da_funcao
        }
      }
    });

    if (!etapaRelacionada) {
      return res.status(404).json({ error: "Etapa não encontrada para essa OP." });
    }

    // 2️⃣ Agregar produção total da etapa considerando peças válidas ou corrigidas
    const producaoTotalEtapa = await prisma.producao.aggregate({
      _sum: { quantidade_pecas: true },
      where: {
        id_da_op,
        id_da_funcao,
      }
    });

    const jaProduzidoTotal = producaoTotalEtapa._sum.quantidade_pecas || 0;
    const novaQtdTotal = jaProduzidoTotal + quantidade_pecas;

    if (novaQtdTotal > etapaRelacionada.quantidade_meta) {
      return ({
        error: "A produção total da etapa excede a meta.",
        jaProduzido: jaProduzidoTotal,
        meta: etapaRelacionada.quantidade_meta
      });
    }

    // 3️⃣ Agregar produção individual do funcionário (considerando correção também)
    const producaoFuncionario = await prisma.producao.aggregate({
      _sum: { quantidade_pecas: true },
      where: {
        id_da_op,
        id_da_funcao,
        id_funcionario,
      }
    });

    const jaProduzidoFuncionario = producaoFuncionario._sum.quantidade_pecas || 0;

    const producao = await prisma.producao.create({
      data: {
        id_da_op,
        id_funcionario,
        id_Estabelecimento,
        id_da_funcao,
        hora_registro,
        quantidade_pecas,
        data_inicio: getData()
      }
    });

    await atualizarResumosDosDias(id_Estabelecimento, [getData()]);

    if (novaQtdTotal === etapaRelacionada.quantidade_meta) {
      await prisma.pecasEtapas.update({
        where: {
          id_da_op_id_da_funcao: {
            id_da_op,
            id_da_funcao
          }
        },
        data: { status: "CONCLUIDA" }
      });
    }

    return producao;

  } catch (err) {
    console.error("Erro ao registrar produção:", err);
    return res.status(500).json({ error: "Erro ao registrar produção." });
  }
}
async function postProducaoPecaLote(req, res) {
  try {
    const { producoes } = req.body;
    const id_Estabelecimento = req.user.cnpj;
    if (!Array.isArray(producoes) || !producoes.length) {
      throw new Error("Nenhuma produção");

    }

    const agrupadas = {};

    for (const p of producoes) {
      const key = `${p.id_da_op}_${p.id_da_funcao}`;
      if (!agrupadas[key]) agrupadas[key] = [];
      agrupadas[key].push(p);
    }

    for (const key in agrupadas) {
      const grupo = agrupadas[key];
      const { id_da_op, id_da_funcao } = grupo[0];

      const etapa = await prisma.pecasEtapas.findUnique({
        where: {
          id_da_op_id_da_funcao: { id_da_op, id_da_funcao }
        }
      });

      if (!etapa) {
        throw new Error(`Etapa ${id_da_funcao} não encontrada para OP ${id_da_op}`);
      }

      const totalNovo = grupo.reduce(
        (sum, p) => sum + Number(p.quantidade_pecas || 0),
        0
      );

      const producaoAtual = await prisma.producao.aggregate({
        _sum: { quantidade_pecas: true },
        where: { id_da_op, id_da_funcao }
      });

      const jaProduzido = producaoAtual._sum.quantidade_pecas || 0;
      if (jaProduzido + totalNovo > etapa.quantidade_meta) {
        throw new Error("Produção excede a meta da etapa.");
      }
    }

    const resultado = await prisma.$transaction(
      producoes.map(p =>
        prisma.producao.create({
          data: {
            id_da_op: p.id_da_op,
            id_da_funcao: p.id_da_funcao,
            id_funcionario: p.id_funcionario,
            quantidade_pecas: p.quantidade_pecas,
            hora_registro: p.hora_registro,
            id_Estabelecimento,
            data_inicio: getData()
          }
        })
      )
    );

    for (const key in agrupadas) {
      const grupo = agrupadas[key];
      const { id_da_op, id_da_funcao } = grupo[0];

      const soma = await prisma.producao.aggregate({
        _sum: { quantidade_pecas: true },
        where: { id_da_op, id_da_funcao }
      });

      const etapa = await prisma.pecasEtapas.findUnique({
        where: {
          id_da_op_id_da_funcao: { id_da_op, id_da_funcao }
        }
      });

      if (soma._sum.quantidade_pecas === etapa.quantidade_meta) {
        await prisma.pecasEtapas.update({
          where: {
            id_da_op_id_da_funcao: { id_da_op, id_da_funcao }
          },
          data: { status: 'CONCLUIDA' }
        });
      }
    }

    await atualizarResumosDosDias(id_Estabelecimento, [getData()]);

    return { registros: resultado.length };

  } catch (err) {
    console.error('Erro ao registrar produção em lote:', err);
    return res.status(500).json({ error: 'Erro interno ao registrar produção.' });
  }
}
async function getPecasOP(req) {
  const cnpj = req.cnpj;

  // Queries independentes em paralelo (cada ida ao Aiven custa ~330 ms).
  const [pecasOpBase, estabelecimento, producoes, pecasEtapas, etapas, usuarios, temposReferencia] = await Promise.all([
    prisma.pecasOP.findMany({
      where: { id_Estabelecimento: cnpj },
    }),
    prisma.estabelecimento.findUnique({
      where: { cnpj },
      select: { cnpj: true, nome: true, peca_final: true },
    }),
    prisma.producao.findMany({
      where: { id_Estabelecimento: cnpj },
      select: {
        id_da_op: true,
        id_da_funcao: true,
        id_funcionario: true,
        quantidade_pecas: true,
        data_inicio: true,
        hora_registro: true,
      },
    }),
    prisma.pecasEtapas.findMany({
      where: { peca_op: { id_Estabelecimento: cnpj } },
      orderBy: { id: 'asc' },
    }),
    prisma.etapa.findMany({
      select: { id_da_funcao: true, descricao: true, tempo_padrao: true },
    }),
    prisma.usuarios.findMany({
      select: { email: true, nome: true },
    }),
    prisma.tempoReferencia.findMany({
      where: { estabelecimentoCnpj: cnpj },
      select: {
        id: true,
        id_funcionario: true,
        id_da_funcao: true,
        tempo_minutos: true,
        tempo_por_peca: true,
        data_medicao: true,
        criadoEm: true,
        opId: true,
      },
    }),
  ]);

  if (!pecasOpBase.length) {
    return {
      finalizado: [],
      em_progresso: [],
      nao_iniciado: [],
      coleta: [],
    };
  }

  const etapaPorId = new Map(etapas.map(e => [e.id_da_funcao, e]));
  const usuarioPorEmail = new Map(usuarios.map(u => [u.email, u]));

  // producao_peca aninhada no mesmo formato do include anterior
  const producaoPorOp = new Map();
  for (const p of producoes) {
    const usuario = usuarioPorEmail.get(p.id_funcionario);
    const etapa = etapaPorId.get(p.id_da_funcao);
    const item = {
      quantidade_pecas: p.quantidade_pecas,
      data_inicio: p.data_inicio,
      hora_registro: p.hora_registro,
      producao_funcionario: usuario ? { nome: usuario.nome } : null,
      producao_etapa: etapa ? { descricao: etapa.descricao } : null,
    };
    let lista = producaoPorOp.get(p.id_da_op);
    if (!lista) { lista = []; producaoPorOp.set(p.id_da_op, lista); }
    lista.push(item);
  }

  const etapasPorOp = new Map();
  for (const pe of pecasEtapas) {
    const etapa = etapaPorId.get(pe.id_da_funcao);
    const item = {
      id: pe.id,
      id_da_op: pe.id_da_op,
      id_da_funcao: pe.id_da_funcao,
      quantidade_meta: pe.quantidade_meta,
      status: pe.status,
      etapa: etapa
        ? { id_da_funcao: etapa.id_da_funcao, descricao: etapa.descricao, tempo_padrao: etapa.tempo_padrao }
        : null,
    };
    let lista = etapasPorOp.get(pe.id_da_op);
    if (!lista) { lista = []; etapasPorOp.set(pe.id_da_op, lista); }
    lista.push(item);
  }

  const temposPorEtapa = new Map();
  for (const t of temposReferencia) {
    let lista = temposPorEtapa.get(t.id_da_funcao);
    if (!lista) { lista = []; temposPorEtapa.set(t.id_da_funcao, lista); }
    lista.push(t);
  }

  const pecasOpComTempo = pecasOpBase.map(op => ({
    ...op,
    Estabelecimento: estabelecimento,
    producao_peca: producaoPorOp.get(op.id_da_op) || [],
    etapas: (etapasPorOp.get(op.id_da_op) || []).map(etapa => ({
      ...etapa,
      tempo_referencia: temposPorEtapa.get(etapa.id_da_funcao) || [],
    })),
  }));

  const finalizado = pecasOpComTempo.filter(
    peca => peca.status === "finalizado"
  );

  const em_progresso = pecasOpComTempo.filter(
    peca => peca.status === "em_progresso"
  );

  const nao_iniciado = pecasOpComTempo.filter(
    peca => peca.status === "nao_iniciado"
  );

  const coleta = pecasOpComTempo.filter(
    peca => peca.status === "coleta"
  );

  return {
    finalizado,
    em_progresso,
    nao_iniciado,
    coleta,
  };
}
async function getEtapasProducaoPorPeca(req, res) {
  try {
    const id_da_op = req;

    const producao = await prisma.producao.findMany({
      where: {
        id_da_op: Number(id_da_op)
      },
      include: {
        producao_etapa: true,
        producao_funcionario: {
          select: {
            nome: true,
            email: true
          }
        }
      }
    });

    if (!producao.length) {
      return 'Nenhuma produção encontrada para essa peça.';
    }

    return producao;
  } catch (error) {
    console.error("Erro ao buscar etapas da produção:", error);
    return "Erro ao buscar dados da produção.";
  }
}

async function getEtapasProducaoPorEstabelecimento(req, res) {
  try {
    const cnpj = req.cnpj;
    const producao = await prisma.producao.findMany({
      where: {
        Estabelecimento: {
          cnpj: cnpj
        }
      },
      include: {
        producao_etapa: true,
        producao_funcionario: {
          select: {
            nome: true,
            email: true
          }
        }
      }
    });

    if (!producao.length) {
      return 'Nenhuma produção encontrada para este estabelecimento.';
    }

    return producao;
  } catch (error) {
    console.error("Erro ao buscar etapas da produção:", error);
    return "Erro ao buscar dados da produção.";
  }
}

async function updatePecaStatus(id_da_op, status) {
  try {
    let data = { status: status }
    if (status == "finalizado") {
      data = { status: status, data_de_entrega: new Date().toISOString() }
    }
    const peca = await prisma.PecasOP.update({
      where: { id_da_op },
      data
    });
    return peca;
  } catch (error) {
    console.error("Erro ao atualizar status da peça:", error);
    throw new Error("Erro ao atualizar status da peça.");
  }
}
async function getProducaoEquipe(cnpj, filtrar) {
  try {
    const cnpjEstabelecimento = cnpj;

    const dataFiltro = filtrar;
    if (!dataFiltro || !/^\d{4}-\d{2}-\d{2}$/.test(dataFiltro)) {
      throw new Error("Data inválida. Use o formato YYYY-MM-DD.");
    }
    const [ano, mes, dia] = dataFiltro.split('-').map(Number);
    const inicioDiaUTC = new Date(Date.UTC(ano, mes - 1, dia, 0, 0, 0));
    const fimDiaUTC = new Date(Date.UTC(ano, mes - 1, dia, 23, 59, 59));

    // Consultas independentes em paralelo (cada ida ao Aiven custa ~330 ms).
    const [
      estabelecimento,
      producoesBase,
      usuarios,
      etapas,
      temposRef,
      opsBase,
      pecasEtapasBase,
    ] = await Promise.all([
      prisma.estabelecimento.findUnique({
        where: { cnpj: cnpjEstabelecimento },
        select: { tempo_de_producao: true, peca_final: true },
      }),
      prisma.producao.findMany({
        where: {
          id_Estabelecimento: cnpjEstabelecimento,
          data_inicio: { gte: inicioDiaUTC, lte: fimDiaUTC },
        },
        select: {
          id_funcionario: true,
          quantidade_pecas: true,
          hora_registro: true,
          id_da_op: true,
          id_da_funcao: true,
        },
      }),
      prisma.usuarios.findMany({
        select: { email: true, nome: true, foto: true },
      }),
      prisma.etapa.findMany({
        select: { id_da_funcao: true, descricao: true, tempo_padrao: true },
      }),
      prisma.tempoReferencia.findMany({
        select: {
          id: true,
          id_da_funcao: true,
          tempo_por_peca: true,
          tempo_minutos: true,
          fator_ritmo: true,
          percentual_tolerancia: true,
          criadoEm: true,
          registradoPor: true,
        },
        orderBy: { criadoEm: "desc" },
      }),
      prisma.pecasOP.findMany({
        where: { id_Estabelecimento: cnpjEstabelecimento },
        select: { id_da_op: true, descricao: true, tempo_padrao: true },
      }),
      prisma.pecasEtapas.findMany({
        where: { peca_op: { id_Estabelecimento: cnpjEstabelecimento } },
        select: { id_da_op: true, id_da_funcao: true },
        orderBy: { id: "asc" },
      }),
    ]);

    if (!estabelecimento) {
      return { mensagem: "Estabelecimento não encontrado." };
    }

    const minutosDisponiveis = estabelecimento.tempo_de_producao || 480;
    const etapaFinalConfigurada = (estabelecimento.peca_final || "")
      .trim()
      .toLowerCase();

    const PALAVRAS_CHAVE_ETAPA_FINAL = [
      "final",
      "etapa final",
      "revisão",
      "revisao",
      "revisão final",
      "revisao final",
      "acabamento",
      "acabamento final",
      "finalização",
      "finalizacao",
      "controle final",
      "inspeção final",
      "inspecao final",
    ];

    function normalizarTexto(texto) {
      return String(texto || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim()
        .toLowerCase();
    }

    function isFinalEtapa(descricaoEtapa) {
      if (!descricaoEtapa) return false;

      const descricao = normalizarTexto(descricaoEtapa);

      if (etapaFinalConfigurada) {
        const configurada = normalizarTexto(etapaFinalConfigurada);

        if (
          descricao === configurada ||
          descricao.includes(configurada)
        ) {
          return true;
        }
      }

      return PALAVRAS_CHAVE_ETAPA_FINAL.some((palavra) =>
        descricao.includes(normalizarTexto(palavra))
      );
    }

    // Monta as relações aninhadas no mesmo formato do include anterior.
    const usuarioPorEmail = new Map(usuarios.map(u => [u.email, u]));
    const etapaPorId = new Map(etapas.map(e => [e.id_da_funcao, e]));
    const opPorId = new Map(opsBase.map(o => [o.id_da_op, o]));

    const ultimaRefPorEtapa = new Map();
    for (const t of temposRef) {
      if (!ultimaRefPorEtapa.has(t.id_da_funcao)) {
        ultimaRefPorEtapa.set(t.id_da_funcao, t);
      }
    }
    const refParaEtapa = (idDaFuncao) => {
      const t = ultimaRefPorEtapa.get(idDaFuncao);
      if (!t) return [];
      return [{
        id: t.id,
        tempo_por_peca: t.tempo_por_peca,
        tempo_minutos: t.tempo_minutos,
        fator_ritmo: t.fator_ritmo,
        percentual_tolerancia: t.percentual_tolerancia,
        criadoEm: t.criadoEm,
        registradoPor: t.registradoPor,
      }];
    };

    const etapasPorOp = new Map();
    for (const pe of pecasEtapasBase) {
      const etapa = etapaPorId.get(pe.id_da_funcao);
      const item = {
        id_da_funcao: pe.id_da_funcao,
        etapa: { tempo_padrao: etapa ? etapa.tempo_padrao : null },
      };
      let lista = etapasPorOp.get(pe.id_da_op);
      if (!lista) { lista = []; etapasPorOp.set(pe.id_da_op, lista); }
      lista.push(item);
    }

    const producoesDia = producoesBase.map(p => {
      const usuario = usuarioPorEmail.get(p.id_funcionario);
      const etapa = etapaPorId.get(p.id_da_funcao);
      const op = opPorId.get(p.id_da_op);
      return {
        id_funcionario: p.id_funcionario,
        quantidade_pecas: p.quantidade_pecas,
        hora_registro: p.hora_registro,
        id_da_op: p.id_da_op,
        id_da_funcao: p.id_da_funcao,
        producao_funcionario: usuario
          ? { nome: usuario.nome, foto: usuario.foto }
          : null,
        producao_etapa: etapa
          ? {
              descricao: etapa.descricao,
              tempo_padrao: etapa.tempo_padrao,
              tempo_referencia: refParaEtapa(etapa.id_da_funcao),
            }
          : null,
        producao_peca: op
          ? {
              descricao: op.descricao,
              tempo_padrao: op.tempo_padrao,
              etapas: etapasPorOp.get(op.id_da_op) || [],
            }
          : null,
      };
    });

    if (producoesDia.length === 0) {
      return { mensagem: "Nenhuma produção registrada no período." };
    }

    const tempoPadraoTotalPeca = producoesDia[0].producao_peca?.tempo_padrao;

    if (!tempoPadraoTotalPeca || tempoPadraoTotalPeca <= 0) {
      return { mensagem: "Tempo padrão da peça inválido." };
    }

    const descricaoPeca =
      producoesDia[0].producao_peca?.descricao || "Peça não informada";

    // ═══════════════════════════════════════
    // AGREGAÇÃO POR FUNCIONÁRIO
    // ═══════════════════════════════════════
    const agrupadoDia = {};

    let totalPecasFinalTurma = 0;
    const producaoPorHoraGeral = {};

    for (const p of producoesDia) {
      const funcionarioId = p.id_funcionario;
      const nome = p.producao_funcionario?.nome || funcionarioId;
      const foto = p.producao_funcionario?.foto || null;
      const quantidade = p.quantidade_pecas || 0;
      const hora = p.hora_registro?.padStart(3, "0") || "00h";

      const etapaDescricao = p.producao_etapa?.descricao || "Sem Etapa";

      const tempoPadraoEtapa =
        p.producao_etapa?.tempo_padrao ??
        p.producao_peca?.etapas?.find(
          (e) => e.id_da_funcao === p.id_da_funcao
        )?.etapa?.tempo_padrao ??
        0;

      const tempoReferenciaEtapa =
        p.producao_etapa?.tempo_referencia?.[0]?.tempo_por_peca ?? null;

      if (!agrupadoDia[funcionarioId]) {
        agrupadoDia[funcionarioId] = {
          nome,
          foto,
          tempoPadraoProduzido: 0,
          tempoReferenciaProduzido: 0,
          totalQuantidade: 0,
          totalPecasFinal: 0,
          etapas: {},
          producaoPorHora: {},
        };
      }

      if (tempoPadraoEtapa > 0) {
        agrupadoDia[funcionarioId].tempoPadraoProduzido +=
          quantidade * tempoPadraoEtapa;
      }

      if (tempoReferenciaEtapa > 0) {
        agrupadoDia[funcionarioId].tempoReferenciaProduzido +=
          quantidade * tempoReferenciaEtapa;
      }

      agrupadoDia[funcionarioId].totalQuantidade += quantidade;

      if (!agrupadoDia[funcionarioId].etapas[etapaDescricao]) {
        agrupadoDia[funcionarioId].etapas[etapaDescricao] = {
          tempoPadraoTotal: 0,
          tempoPadraoEtapa,
          tempoReferenciaTotal: 0,
          tempoReferenciaEtapa,
          quantidade: 0,
        };
      }

      if (tempoPadraoEtapa > 0) {
        agrupadoDia[funcionarioId].etapas[etapaDescricao].tempoPadraoTotal +=
          quantidade * tempoPadraoEtapa;
      }

      if (tempoReferenciaEtapa > 0) {
        agrupadoDia[funcionarioId].etapas[etapaDescricao].tempoReferenciaTotal +=
          quantidade * tempoReferenciaEtapa;
      }

      agrupadoDia[funcionarioId].etapas[etapaDescricao].quantidade += quantidade;

      if (!agrupadoDia[funcionarioId].producaoPorHora[hora]) {
        agrupadoDia[funcionarioId].producaoPorHora[hora] = {};
      }

      if (!agrupadoDia[funcionarioId].producaoPorHora[hora][etapaDescricao]) {
        agrupadoDia[funcionarioId].producaoPorHora[hora][etapaDescricao] = {
          quantidade: 0,
          tempoPadraoEtapa,
          tempoReferenciaEtapa,
        };
      }

      agrupadoDia[funcionarioId].producaoPorHora[hora][etapaDescricao].quantidade +=
        quantidade;

      if (isFinalEtapa(etapaDescricao)) {
        agrupadoDia[funcionarioId].totalPecasFinal += quantidade;

        totalPecasFinalTurma += quantidade;

        producaoPorHoraGeral[hora] =
          (producaoPorHoraGeral[hora] || 0) + quantidade;
      }
    }

    // ═══════════════════════════════════════
    // MONTAGEM DO ARRAY DE FUNCIONÁRIOS
    // ═══════════════════════════════════════
    const funcionarios = Object.entries(agrupadoDia).map(([id, dados]) => {
      // Eficiência padrão (engenharia)
      const eficienciaIndividual =
        (dados.tempoPadraoProduzido / minutosDisponiveis) * 100;

      // Eficiência referência (chão de fábrica)
      // Mesma lógica: minutos produzidos no ritmo de chão ÷ jornada disponível
      const eficienciaReferencia =
        dados.tempoReferenciaProduzido > 0
          ? (dados.tempoReferenciaProduzido / minutosDisponiveis) * 100
          : null;

      // Etapas detalhadas
      const etapasDetalhadas = Object.entries(dados.etapas).map(
        ([descricao, etapaDados]) => {
          // ── Bloco padrão ──
          let pecasProduzidasEtapa = 0;
          let eficienciaEtapa = "N/A";

          if (etapaDados.tempoPadraoEtapa > 0) {
            pecasProduzidasEtapa =
              etapaDados.tempoPadraoTotal / etapaDados.tempoPadraoEtapa;
            const capacidade100Etapa =
              minutosDisponiveis / etapaDados.tempoPadraoEtapa;
            eficienciaEtapa =
              ((pecasProduzidasEtapa / capacidade100Etapa) * 100).toFixed(2) + "%";
          }

          // ── Bloco referência (chão de fábrica) ──
          let pecasReferenciaEtapa = null;
          let eficienciaReferenciaEtapa = null;

          if (etapaDados.tempoReferenciaEtapa > 0) {
            pecasReferenciaEtapa =
              etapaDados.tempoReferenciaTotal / etapaDados.tempoReferenciaEtapa;
            const capacidade100Ref =
              minutosDisponiveis / etapaDados.tempoReferenciaEtapa;
            eficienciaReferenciaEtapa =
              ((pecasReferenciaEtapa / capacidade100Ref) * 100).toFixed(2) + "%";
          }

          return {
            descricao,
            // Padrão (engenharia)
            tempo_padrao_total: Number(etapaDados.tempoPadraoTotal.toFixed(2)),
            pecas_produzidas: Math.round(pecasProduzidasEtapa),
            eficiencia_etapa: eficienciaEtapa,
            // Referência (chão de fábrica)
            tempo_referencia_por_peca: etapaDados.tempoReferenciaEtapa ?? null,
            tempo_referencia_total: etapaDados.tempoReferenciaTotal > 0
              ? Number(etapaDados.tempoReferenciaTotal.toFixed(2))
              : null,
            pecas_referencia: pecasReferenciaEtapa !== null
              ? Math.round(pecasReferenciaEtapa)
              : null,
            eficiencia_referencia_etapa: eficienciaReferenciaEtapa,
          };
        }
      );

      // Produção por hora
      const producaoPorHora = Object.entries(dados.producaoPorHora)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([hora, etapasPorHora]) => {
          const etapasHora = Object.entries(etapasPorHora).map(
            ([nomeEtapa, etapaDados]) => {
              const { quantidade, tempoPadraoEtapa, tempoReferenciaEtapa } = etapaDados;

              // Eficiência padrão na hora
              const capacidade100Hora =
                tempoPadraoEtapa > 0 ? 60 / tempoPadraoEtapa : 0;
              const eficienciaHora =
                capacidade100Hora > 0
                  ? (quantidade / capacidade100Hora) * 100
                  : 0;

              // Eficiência referência na hora
              const capacidade100HoraRef =
                tempoReferenciaEtapa > 0 ? 60 / tempoReferenciaEtapa : 0;
              const eficienciaHoraRef =
                capacidade100HoraRef > 0
                  ? (quantidade / capacidade100HoraRef) * 100
                  : null;

              return {
                etapa: nomeEtapa,
                total: quantidade,
                eficiencia_etapa_hora:
                  tempoPadraoEtapa > 0
                    ? eficienciaHora.toFixed(2) + "%"
                    : "N/A",
                eficiencia_referencia_hora:
                  eficienciaHoraRef !== null
                    ? eficienciaHoraRef.toFixed(2) + "%"
                    : null,
              };
            }
          );

          const totalHora = etapasHora.reduce((acc, e) => acc + e.total, 0);

          return {
            hora,
            total: totalHora,
            etapas: etapasHora,
          };
        });

      return {
        funcionario: id,
        nome: dados.nome,
        foto: dados.foto || "/avatar.png",

        eficiencia_pessoal:
          eficienciaIndividual.toFixed(2) + "%",

        tempo_padrao_produzido:
          Number(dados.tempoPadraoProduzido.toFixed(2)),

        eficiencia_pessoal_referencia:
          eficienciaReferencia !== null
            ? eficienciaReferencia.toFixed(2) + "%"
            : null,

        tempo_referencia_produzido:
          Number(dados.tempoReferenciaProduzido.toFixed(2)),

        tempo_real_total: minutosDisponiveis,

        total_pecas: dados.totalQuantidade,

        total_pecas_final: dados.totalPecasFinal,

        etapas: etapasDetalhadas,
        producaoPorHora,
      };
    });

    // ═══════════════════════════════════════
    // EFICIÊNCIA DA TURMA
    // ═══════════════════════════════════════
    const quantidadePessoas = funcionarios.length;
    const producao100Turma =
      (quantidadePessoas * minutosDisponiveis) / tempoPadraoTotalPeca;
    const eficienciaMediaTurma =
      producao100Turma > 0
        ? (totalPecasFinalTurma / producao100Turma) * 100
        : 0;

    return {
      producaoDia: {
        descricaoPeca,
        tempoPadraoTotalPeca,
        quantidadePessoas,
        minutosDisponiveis,
        totalPecas: totalPecasFinalTurma,
        eficienciaMediaTurma: eficienciaMediaTurma.toFixed(2) + "%",
        funcionarios,
        producaoPorHoraGeral: Object.entries(producaoPorHoraGeral)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([hora, total]) => ({ hora, total })),
      },
    };
  } catch (error) {
    console.error("Erro ao buscar produção da equipe:", error);
    return { error: error.message };
  }
}
async function getProducaoPorPeca(req) {
  try {
    const filtro = req.query.filtro || "hoje";
    const cnpjEstabelecimento = req.user.cnpj;
    // 🔹 Busca o tempo de produção padrão do estabelecimento
    const estabelecimento = await prisma.estabelecimento.findUnique({
      where: { cnpj: cnpjEstabelecimento },
      select: { tempo_de_producao: true },
    });

    if (!estabelecimento) {
      return { mensagem: "Estabelecimento não encontrado." };
    }

    const minutosDisponiveis = (estabelecimento.tempo_de_producao || 9) * 60;
    const fusoSP = "America/Sao_Paulo";

    // 🔹 Ajusta data de filtro
    const agora = new Date();
    let diaFiltro = new Date(agora.toLocaleString("en-US", { timeZone: fusoSP }));
    if (filtro === "ontem") diaFiltro.setDate(diaFiltro.getDate() - 1);
    else if (filtro === "antesDeOntem") diaFiltro.setDate(diaFiltro.getDate() - 2);

    const inicioDia = new Date(diaFiltro.setHours(0, 0, 0, 0));
    const fimDia = new Date(diaFiltro.setHours(23, 59, 59, 999));

    // 🔹 Busca produções do dia
    const producoesDia = await prisma.producao.findMany({
      where: {
        id_Estabelecimento: cnpjEstabelecimento,
        data_inicio: { gte: inicioDia, lte: fimDia },
      },
      select: {
        id_da_op: true,
        quantidade_pecas: true,
        hora_registro: true, // "9h", "14h30"
        producao_etapa: { select: { descricao: true, tempo_padrao: true } },
        producao_peca: { select: { descricao: true, tempo_padrao: true } },
      },
    });

    if (producoesDia.length === 0) {
      return { mensagem: "Nenhuma produção registrada neste dia." };
    }

    // 🔹 Função auxiliar para converter "9h30" → 9.5
    function parseHoraString(horaStr) {
      if (!horaStr) return null;
      const match = horaStr.match(/^(\d{1,2})h(?:(\d{1,2}))?$/);
      if (!match) return null;
      const horas = parseInt(match[1], 10);
      const minutos = match[2] ? parseInt(match[2], 10) : 0;
      return horas + minutos / 60;
    }

    const agrupadoPorPeca = {};
    const producaoPorHora = {}; // agrupamento para gráfico de produção

    let totalTempoPadraoGeral = 0;
    let totalTempoTrabalhadoGeral = 0;

    // 🔹 Agrupa produções por peça
    for (const p of producoesDia) {
      const op = p.id_da_op || "Sem OP";
      const descricaoPeca = p.producao_peca?.descricao || "Peça não informada";
      const etapa = p.producao_etapa?.descricao || "Sem Etapa";
      const quantidade = p.quantidade_pecas || 0;
      const tempoPadrao = p.producao_etapa?.tempo_padrao ?? 0;

      const horaDecimal = parseHoraString(p.hora_registro);
      const horaCheia = horaDecimal ? Math.floor(horaDecimal) : null;

      if (!agrupadoPorPeca[op]) {
        agrupadoPorPeca[op] = {
          descricaoPeca,
          etapas: {},
          totalPecas: 0,
          tempoPadraoTotal: 0,
          horas: [],
        };
      }

      const peca = agrupadoPorPeca[op];

      if (!peca.etapas[etapa]) {
        peca.etapas[etapa] = {
          descricao: etapa,
          quantidadeTotal: 0,
          tempoPadraoTotal: 0,
          horas: [],
        };
      }

      const etapaAtual = peca.etapas[etapa];
      etapaAtual.quantidadeTotal += quantidade;
      etapaAtual.tempoPadraoTotal += quantidade * tempoPadrao;
      etapaAtual.horas.push(horaDecimal);

      peca.totalPecas += quantidade;
      peca.tempoPadraoTotal += quantidade * tempoPadrao;
      peca.horas.push(horaDecimal);

      totalTempoPadraoGeral += quantidade * tempoPadrao;

      // 🔹 Contabiliza por hora (para gráfico)
      if (horaCheia !== null) {
        if (!producaoPorHora[horaCheia]) {
          producaoPorHora[horaCheia] = 0;
        }
        producaoPorHora[horaCheia] += quantidade;
      }
    }

    // 🔹 Calcula eficiência e tempo por peça
    const resultadoPecas = [];

    for (const [op, dados] of Object.entries(agrupadoPorPeca)) {
      const etapasCalculadas = [];
      let tempoTotalTrabalhadoPeca = 0;

      for (const [etapaNome, info] of Object.entries(dados.etapas)) {
        const horas = info.horas.filter((h) => h !== null).sort((a, b) => a - b);

        // tempo trabalhado = intervalo entre primeiro e último registro
        const tempoDisponivelEtapa =
          horas.length > 1 ? (horas[horas.length - 1] - horas[0]) * 60 : 60;

        const eficienciaEtapa =
          tempoDisponivelEtapa > 0
            ? (info.tempoPadraoTotal / tempoDisponivelEtapa) * 100
            : 0;

        etapasCalculadas.push({
          descricao: etapaNome,
          quantidadeTotal: info.quantidadeTotal,
          tempoPadraoTotal: info.tempoPadraoTotal,
          tempoDisponivel: tempoDisponivelEtapa,
          eficienciaEtapa: eficienciaEtapa.toFixed(2) + "%",
        });

        tempoTotalTrabalhadoPeca += tempoDisponivelEtapa;
      }

      const eficienciaPeca =
        tempoTotalTrabalhadoPeca > 0
          ? (dados.tempoPadraoTotal / tempoTotalTrabalhadoPeca) * 100
          : 0;

      totalTempoTrabalhadoGeral += tempoTotalTrabalhadoPeca;

      resultadoPecas.push({
        op,
        descricaoPeca: dados.descricaoPeca,
        totalPecas: dados.totalPecas,
        tempoTotalTrabalhado: tempoTotalTrabalhadoPeca,
        eficienciaPeca: eficienciaPeca.toFixed(2) + "%",
        etapas: etapasCalculadas,
      });
    }

    // 🔹 Calcula média geral
    const eficienciaMediaGeral =
      totalTempoTrabalhadoGeral > 0
        ? (totalTempoPadraoGeral / totalTempoTrabalhadoGeral) * 100
        : 0;

    // 🔹 Monta gráfico de produção por hora
    const graficoProducaoPorHora = Object.entries(producaoPorHora)
      .sort((a, b) => a[0] - b[0])
      .map(([hora, quantidade]) => ({
        hora: `${hora}h`,
        quantidadeProduzida: quantidade,
      }));

    return {
      producaoPecas: resultadoPecas,
      eficienciaMediaGeral: eficienciaMediaGeral.toFixed(2) + "%",
      tempoTrabalhado: (totalTempoTrabalhadoGeral / 60).toFixed(2) + "h",
      producaoPorHora: graficoProducaoPorHora,
    };
  } catch (error) {
    console.error("❌ Erro ao buscar produção por peça:", error);
    return { error: error.message };
  }
}
const { isEtapaFinal } = require("../utils/etapaFinal");

async function getEstatisticasPeca(id) {
  try {
    const id_da_op = parseInt(id, 10);

    const peca = await prisma.pecasOP.findUnique({
      where: { id_da_op },
      include: {
        Estabelecimento: {
          select: {
            tempo_de_producao: true,
          },
        },
        etapas: { 
          include: { 
            etapa: {
              include: {
                tempo_referencia: true, // traz os tempos de referência da etapa
              },
            },
          },
        },
        producao_peca: {
          include: {
            producao_funcionario: { select: { nome: true, email: true } },
            producao_etapa: { select: { descricao: true, tempo_padrao: true } },
          },
        },
      },
    });

    if (!peca) throw new Error("Peça não encontrada.");

    const minutosDisponiveisPorDia = peca.Estabelecimento?.tempo_de_producao || 480;
    const tempoPadraoTotalPeca = Number(peca.tempo_padrao) || 0;

    const producaoPorEtapa = {};
    const somaPorEtapa = {};

    let totalLiquido = 0;
    let totalPositivo = 0;
    let totalNegativo = 0;
    let totalConcluido = 0;

    const eficienciaPorFuncionario = {};
    // Dias distintos (YYYY-MM-DD) em que a PEÇA teve produção lançada,
    // usado para a eficiência da peça como um todo.
    const diasTrabalhadosPeca = new Set();

    // Normaliza data_inicio (Date ou string) para uma chave de dia estável.
    function chaveDia(data) {
      if (!data) return null;
      const d = new Date(data);
      if (isNaN(d.getTime())) return null;
      return d.toISOString().slice(0, 10); // "YYYY-MM-DD"
    }

    for (const p of peca.producao_peca) {
      const qtd = Number(p.quantidade_pecas) || 0;
      const etapaNome = p.producao_etapa?.descricao || "Etapa não definida";
      const funcionario = p.producao_funcionario?.nome || p.id_funcionario || "Desconhecido";
      const email = p.producao_funcionario?.email || p.id_funcionario;
      const dia = chaveDia(p.data_inicio);

      const tempoPadraoEtapa =
        p.producao_etapa?.tempo_padrao ??
        peca.etapas.find((e) => e.id_da_funcao === p.id_da_funcao)
          ?.etapa?.tempo_padrao ??
        0;

      if (!producaoPorEtapa[etapaNome]) {
        producaoPorEtapa[etapaNome] = [];
        somaPorEtapa[etapaNome] = { liquido: 0, positivos: 0, estornos: 0 };
      }

      producaoPorEtapa[etapaNome].push({
        id_da_producao: p.id_da_producao,
        funcionario,
        funcionario_email: email,
        quantidade: qtd,
        estorno: qtd < 0,
        data_inicio: p.data_inicio,
        hora_registro: p.hora_registro,
      });

      somaPorEtapa[etapaNome].liquido += qtd;
      if (qtd >= 0) somaPorEtapa[etapaNome].positivos += qtd;
      else somaPorEtapa[etapaNome].estornos += Math.abs(qtd);

      totalLiquido += qtd;
      if (qtd >= 0) totalPositivo += qtd;
      else totalNegativo += Math.abs(qtd);

      if (isEtapaFinal(etapaNome) && qtd > 0) {
        totalConcluido += qtd;
      }

      if (dia) diasTrabalhadosPeca.add(dia);

      if (tempoPadraoEtapa > 0 && qtd > 0) {
        if (!eficienciaPorFuncionario[email]) {
          eficienciaPorFuncionario[email] = {
            nome: funcionario,
            tempoPadraoProduzido: 0,
            // Dias distintos em que ESTE funcionário produziu nesta peça
            diasTrabalhados: new Set(),
          };
        }
        eficienciaPorFuncionario[email].tempoPadraoProduzido += qtd * tempoPadraoEtapa;
        if (dia) eficienciaPorFuncionario[email].diasTrabalhados.add(dia);
      }
    }

    // ================= EFICIÊNCIA POR FUNCIONÁRIO =================
    // Capacidade do funcionário = minutos de um dia × quantos dias distintos
    // ele efetivamente lançou produção nesta peça (não o total de dias da
    // OP inteira, pois um funcionário pode ter trabalhado só parte deles).
    const funcionariosComEficiencia = Object.entries(eficienciaPorFuncionario).map(
      ([email, dados]) => {
        const diasFunc = dados.diasTrabalhados.size || 1;
        const minutosDisponiveisFunc = minutosDisponiveisPorDia * diasFunc;
        const eficiencia =
          minutosDisponiveisFunc > 0
            ? (dados.tempoPadraoProduzido / minutosDisponiveisFunc) * 100
            : 0;
        return {
          email,
          nome: dados.nome,
          tempo_padrao_produzido: Number(dados.tempoPadraoProduzido.toFixed(2)),
          dias_trabalhados: diasFunc,
          eficiencia_individual: eficiencia.toFixed(2) + "%",
        };
      }
    );

    const mediaEficiencia =
      funcionariosComEficiencia.length > 0
        ? funcionariosComEficiencia.reduce(
            (acc, f) => acc + parseFloat(f.eficiencia_individual),
            0
          ) / funcionariosComEficiencia.length
        : 0;

    // ================= EFICIÊNCIA DA PEÇA =================
    // Mesma correção: capacidade total = minutos/dia × funcionários ×
    // quantos dias distintos a PEÇA teve produção (não um dia fixo).
    const diasPeca = diasTrabalhadosPeca.size || 1;
    const eficienciaPeca =
      tempoPadraoTotalPeca > 0 && minutosDisponiveisPorDia > 0 && funcionariosComEficiencia.length > 0
        ? (
            (totalConcluido * tempoPadraoTotalPeca) /
            (funcionariosComEficiencia.length * minutosDisponiveisPorDia * diasPeca)
          ) * 100
        : 0;

    const metaTotal = Number(peca.quantidade_pecas) || 0;

    const etapasFinais = peca.etapas
      .map((e) => e.etapa?.descricao)
      .filter((descricao) => isEtapaFinal(descricao));
    
    return {
      id_da_op: peca.id_da_op,
      descricao: peca.descricao,
      status: peca.status,
      quantidade_pecas: metaTotal,
      tempo_padrao_total: peca.tempo_padrao,

      totalProduzido: totalLiquido,
      totalPositivo,
      totalNegativo,
      saldo: metaTotal - totalLiquido,

      totalConcluido,
      etapasFinais,
      percentualConcluido:
        metaTotal > 0 ? ((totalConcluido / metaTotal) * 100).toFixed(2) + "%" : "0.00%",

      eficienciaPeca: eficienciaPeca.toFixed(2) + "%",
      mediaEficiencia: mediaEficiencia.toFixed(2) + "%",
      diasTrabalhados: diasPeca,
      eficienciaPorFuncionario: funcionariosComEficiencia,

      pedido_por: peca.pedido_por,
      valor_peca: peca.valor_peca,
      data_do_pedido: peca.data_do_pedido,
      data_de_entrega: peca.data_de_entrega,
      notas: peca.notas,
      temposreferencias: peca.tempo_referencia,
      producaoPorEtapa,
      somaPorEtapa,
      pecasEtapas: peca.etapas.map((e) => ({
        id_da_funcao: e.id_da_funcao,
        descricao: e.etapa?.descricao || "Desconhecida",
        tempo_padrao: e.etapa?.tempo_padrao ?? null,
      })),
    };
  } catch (error) {
    console.error("Erro ao buscar estatísticas da peça:", error);
    throw new Error("Erro ao buscar estatísticas da peça.");
  }
}

async function deletarPeca(id) {
  const id_da_op = parseInt(id);
  try {
    // Guarda os dias afetados antes de apagar, para reagregar os resumos.
    const afetadas = await prisma.producao.findMany({
      where: { id_da_op },
      select: { id_Estabelecimento: true, data_inicio: true },
    });

    await prisma.producao.deleteMany({
      where: { id_da_op }
    });

    await reagirResumosPorEstabelecimento(afetadas);

    await prisma.pecasEtapas.deleteMany({
      where: { id_da_op }
    });

    await prisma.PecasOP.delete({
      where: { id_da_op }
    });

    return { message: "Peça e dados relacionados deletados com sucesso." };
  } catch (error) {
    console.error("Erro ao deletar peça:", error);
    throw new Error("Erro ao deletar peça.");
  }
}

async function voltarPeca(req, res) {
  try {
    const { id_da_op, id_funcionario, id_da_funcao, quantidade } = req.body;
    if (!id_da_op || !id_da_funcao || !quantidade) {
      return "ID da OP, etapa e quantidade são obrigatórios.";
    }

    const producaoTotal = await prisma.producao.aggregate({
      _sum: { quantidade_pecas: true },
      where: {
        id_da_op: Number(id_da_op),
        id_da_funcao: Number(id_da_funcao),
        ...(id_funcionario && { id_funcionario }),
      },
    });

    const totalAtual = producaoTotal._sum.quantidade_pecas || 0;

    if (totalAtual <= 0) {
      throw new Error("Não há produção para estornar nessa peça e etapa.");
    }

    const quantidadeEstorno = Math.min(Math.abs(quantidade), totalAtual);

    if (id_funcionario) {
      const producaoEstorno = await prisma.producao.create({
        data: {
          quantidade_pecas: -quantidadeEstorno,
          id_da_op: Number(id_da_op),
          id_funcionario,
          id_da_funcao: Number(id_da_funcao),
          id_Estabelecimento: req.user.cnpj,
          data_inicio: new Date(),
          hora_registro: new Date().toLocaleTimeString("pt-BR"),
        },
      });

      await prisma.pecasOP.update({
        where: { id_da_op: Number(id_da_op) },
        data: { status: "em_progresso" },
      });

      await atualizarResumosDosDias(req.user.cnpj, [new Date()]);
      return producaoEstorno;
    }

    const producoes = await prisma.producao.findMany({
      where: {
        id_da_op: Number(id_da_op),
        id_da_funcao: Number(id_da_funcao),
      },
      select: { id_funcionario: true },
      distinct: ["id_funcionario"],
    });

    if (producoes.length === 0) {
      throw new Error("Nenhum funcionário encontrado para essa peça e etapa.");
    }

    const quantidadePorFuncionario = Math.floor(quantidadeEstorno / producoes.length);
    const resto = quantidadeEstorno % producoes.length;

    const estornos = [];
    for (let i = 0; i < producoes.length; i++) {
      const qnt = quantidadePorFuncionario + (i < resto ? 1 : 0);
      const estorno = await prisma.producao.create({
        data: {
          quantidade_pecas: -qnt,
          id_da_op: Number(id_da_op),
          id_funcionario: producoes[i].id_funcionario,
          id_da_funcao: Number(id_da_funcao),
          id_Estabelecimento: req.user.cnpj,
          data_inicio: new Date(),
          hora_registro: new Date().toLocaleTimeString("pt-BR"),
        },
      });
      estornos.push(estorno);
    }

    const peca = await prisma.pecasOP.update({
      where: { id_da_op: Number(id_da_op) },
      data: { status: "em_progresso" },
    });

    await atualizarResumosDosDias(req.user.cnpj, [new Date()]);
    return peca;

  } catch (err) {
    console.error("Erro ao voltar peça:", err.message);
    throw new Error("Erro ao voltar peça");
  }
}
async function getEtapas(req) {
  const cnpj = req.user.cnpj;
  const pecasEtapas = await prisma.pecasEtapas.findMany({
    where: {
      peca_op: {
        Estabelecimento: { cnpj }
      }
    },
    include: {
      etapa: true,
    }
  });

  // Pega tempos de referência ligados a esse estabelecimento
  const tempos = await prisma.tempoReferencia.findMany({
    where: { estabelecimentoCnpj: cnpj },
    include: { usuario: true, etapa: true }
  });

  // Calcula melhor funcionário por etapa
  const melhorPorEtapa = {};
  tempos.forEach(t => {
    if (!t.tempo_minutos || !t.quantidade_pecas) return;
    const ppm = t.quantidade_pecas / t.tempo_minutos;
    const etapaId = t.id_da_funcao;
    if (!melhorPorEtapa[etapaId] || ppm > melhorPorEtapa[etapaId].ppm) {
      melhorPorEtapa[etapaId] = {
        funcionario: t.usuario,
        ppm,
        quantidade_pecas: t.quantidade_pecas,
        tempo_minutos: t.tempo_minutos,
      };
    }
  });

  // Remove duplicados mantendo array
  const etapasUnicas = pecasEtapas.filter((etapa, index, self) =>
    index === self.findIndex(e => e.id_da_funcao === etapa.id_da_funcao)
  );

  // Adiciona melhor funcionário
  const resultado = etapasUnicas.map(e => ({
    ...e,
    melhorFuncionario: melhorPorEtapa[e.id_da_funcao] || null
  }));
  return resultado;
}

async function postEtapa(req, res) {
  const cnpj = req.user.cnpj;
  const { descricao, tempo_padrao } = req.body;

  const estabelecimento = await prisma.estabelecimento.findUnique({
    where: { cnpj },
  });

  if (!estabelecimento) {
    throw new Error("Estabelecimento não encontrado");
  }

  let etapa = await prisma.etapa.findFirst({
    where: {
      descricao,
      id_Estabelecimento: cnpj,
    },
  });

  if (!etapa) {
    etapa = await prisma.etapa.create({
      data: {
        descricao,
        tempo_padrao: tempo_padrao ?? null,
        id_Estabelecimento: cnpj,
      },
    });
  }

  return etapa;
}

async function postEtapaPeca(req, res) {
  const cnpj = req.user.cnpj;
  const { descricao, id_da_op, tempo_padrao } = req.body;
  const id_da_op_num = parseInt(id_da_op);
  const estabelecimento = await prisma.estabelecimento.findUnique({
    where: { cnpj },
  });

  if (!estabelecimento) {
    throw new Error("Estabelecimento não encontrado");
  }

  const op = await prisma.pecasOP.findFirst({
    where: {
      id_da_op: id_da_op_num,
      id_Estabelecimento: cnpj,
    },
  });

  if (!op) {
    throw new Error("OP não encontrada para este estabelecimento");
  }

  let etapa = await prisma.etapa.findFirst({
    where: {
      descricao,
      id_Estabelecimento: cnpj,
    },
  });

  if (!etapa) {
    etapa = await prisma.etapa.create({
      data: {
        descricao,
        tempo_padrao: parseFloat(tempo_padrao) ?? null,
        id_Estabelecimento: cnpj,
      },
    });
  }

  await prisma.pecasEtapas.upsert({
    where: {
      id_da_op_id_da_funcao: {
        id_da_op: id_da_op_num,
        id_da_funcao: etapa.id_da_funcao,
      },
    },
    update: {}, // não altera se já existir
    create: {
      id_da_op,
      id_da_funcao: etapa.id_da_funcao,
      quantidade_meta: op.quantidade_pecas ?? 0,
    },
  });

  return etapa;
}

async function getEtapasEstabelecimento(req) {
  const cnpj = req.user.cnpj;

  const estabelecimento = await prisma.estabelecimento.findUnique({
    where: { cnpj },
  });

  if (!estabelecimento) {
    throw new Error("Estabelecimento não encontrado");
  }

  const etapas = await prisma.etapa.findMany({
  where: {
    id_Estabelecimento: cnpj,
  },
  include: {
    grupoEtapa: true,

    tempo_referencia: {
      take: 1,
      orderBy: {
        criadoEm: "desc",
      },
      include: {
        usuario: {
          select: {
            nome: true,
            email: true,
            foto: true,
          },
        },
      },
    },

    pecas: {
      include: {
        peca_op: {
          select: {
            id_da_op: true,
            descricao: true,
          },
        },
      },
    },
  },
  orderBy: {
    descricao: "asc",
  },
});

  return etapas;
}

async function criarOuVincularGrupoEtapas(req) {
  const cnpj = req.user.cnpj;
  const { nome, descricao, etapasSelecionadas } = req.body;
  const etapasIds = etapasSelecionadas
  if (!nome) {
    throw new Error("Nome do grupo é obrigatório");
  }

  if (!Array.isArray(etapasIds) || etapasIds.length === 0) {
    throw new Error("Informe ao menos uma etapa para o grupo");
  }

  // 1️⃣ Verifica se o grupo já existe para o estabelecimento
  let grupo = await prisma.grupoEtapas.findFirst({
    where: {
      nome,
      estabelecimentoCnpj: cnpj,
    },
  });

  // 2️⃣ Se não existir, cria o grupo
  if (!grupo) {
    grupo = await prisma.grupoEtapas.create({
      data: {
        nome,
        descricao,
        estabelecimentoCnpj: cnpj,
      },
    });
  }

  const resultado = await prisma.etapa.updateMany({
    where: {
      id_da_funcao: { in: etapasIds },
      id_Estabelecimento: cnpj, // segurança extra
    },
    data: {
      grupoEtapaId: grupo.id,
    },
  });

  return {
    grupo,
    etapasVinculadas: resultado.count,
  };
}

async function getGruposEtapas(req) {
  const cnpj = req.user.cnpj;
  const grupos = await prisma.grupoEtapas.findMany({
    where: { estabelecimentoCnpj: cnpj },
    include: {
      etapas: true,
    },
  });
  return grupos;
}

async function getEficiencia(req, res) {
  const cnpj = req.user.cnpj;
  const hoje = new Date();
  const inicioDoDia = new Date(hoje.setHours(0, 0, 0, 0));
  const fimDoDia = new Date(hoje.setHours(23, 59, 59, 999));

  const producoes = await prisma.producao.findMany({
    where: {
      id_Estabelecimento: cnpj,
      data_inicio: {
        gte: inicioDoDia,
        lte: fimDoDia
      }
    },
    select: {
      quantidade_pecas: true,
      id_funcionario: true,
      hora_registro: true,
      producao_peca: {
        select: {
          tempo_padrao: true,
          descricao: true
        }
      }
    }
  });

  if (producoes.length === 0) {
    return { mensagem: "Nenhuma produção registrada hoje." };
  }

  const quantidadeProduzida = producoes.reduce((acc, p) => acc + (p.quantidade_pecas || 0), 0);

  const pessoasUnicas = new Set(producoes.map(p => p.id_funcionario));
  const quantidadePessoas = pessoasUnicas.size;

  const tempoPadraoPeca = producoes[0].producao_peca?.tempo_padrao || 0;
  const padroesFabrica = await prisma.Estabelecimento.findUnique({
    where: { cnpj },
    select: { tempo_de_producao: true }
  });
  const minutosDisponiveis = padroesFabrica?.tempo_de_producao
    ? padroesFabrica.tempo_de_producao * 60
    : 480;

  const producao100 = (minutosDisponiveis * quantidadePessoas) / tempoPadraoPeca;
  const eficiencia = (quantidadeProduzida / producao100) * 100;

  const eficienciaAtualizada = await prisma.eficienciaTurma.upsert({
    where: { estabelecimentoCnpj: cnpj },
    update: {
      tempo_padrao: tempoPadraoPeca,
      minutos_disponiveis: minutosDisponiveis,
      quantidade_produzida: quantidadeProduzida,
      quantidade_pessoas: quantidadePessoas,
      eficiencia_percent: eficiencia,
      calculadoEm: new Date()
    },
    create: {
      estabelecimentoCnpj: cnpj,
      tempo_padrao: tempoPadraoPeca,
      minutos_disponiveis: minutosDisponiveis,
      quantidade_produzida: quantidadeProduzida,
      quantidade_pessoas: quantidadePessoas,
      eficiencia_percent: eficiencia
    }
  });

  return {
    data: {
      descricaoPeca: producoes[0].producao_peca?.descricao,
      tempoPadraoPeca,
      minutosDisponiveis,
      quantidadePessoas,
      quantidadeProduzida,
      producao100: producao100.toFixed(2),
      eficiencia: eficiencia.toFixed(2) + "%",
      calculadoEm: eficienciaAtualizada.calculadoEm
    }
  };
}
async function getProducaoTodasPecas(req, res) {
  const cnpjEstabelecimento = req.user.cnpj;

  // Janela opcional `?dias=N` (otimização para o dashboard, que exibe apenas
  // os últimos 30 dias): sem o parâmetro o comportamento é o de antes
  // (histórico completo), preservando os demais consumidores da rota.
  const dias = Number(req.query && req.query.dias);
  const janelaData = Number.isFinite(dias) && dias > 0
    ? { gte: new Date(Date.now() - dias * 24 * 60 * 60 * 1000) }
    : undefined;

  // Consultas independentes em paralelo (cada ida ao Aiven custa ~330 ms).
  const [estabelecimento, producoes, linhasMeta] = await Promise.all([
    prisma.estabelecimento.findUnique({
      where: { cnpj: cnpjEstabelecimento },
      select: { peca_final: true }
    }),
    prisma.producao.findMany({
      where: {
        id_Estabelecimento: cnpjEstabelecimento,
        ...(janelaData ? { data_inicio: janelaData } : {}),
      },
      select: {
        quantidade_pecas: true,
        data_inicio: true,
        id_da_op: true,
        producao_peca: {
          select: { descricao: true }
        },
        producao_etapa: {
          select: { descricao: true }
        }
      }
    }),
    prisma.pecasEtapas.findMany({
      where: {
        peca_op: { id_Estabelecimento: cnpjEstabelecimento }
      },
      select: {
        id: true,
        id_da_op: true,
        quantidade_meta: true
      },
      orderBy: { id: 'asc' }
    }),
  ]);

  const etapaFinal = estabelecimento?.peca_final;

  if (!producoes || producoes.length === 0) {
    // Correção de bug: `res` não existe aqui (o controlador chama a função só
    // com `req`) — o antigo `res.json([])` derrubava a rota com 500 para um
    // estabelecimento ainda sem produções.
    return {};
  }

  // 2️⃣ Metas por OP: já carregadas em paralelo acima.

  // 3️⃣ Criar mapa: OP → Meta
  const metasPorOP = {};
  for (const linha of linhasMeta) {
    if (metasPorOP[linha.id_da_op] === undefined) {
      metasPorOP[linha.id_da_op] = linha.quantidade_meta ?? 0;
    }
  }

  // 4️⃣ Agrupar produções por peça
  const agrupado = {};

  for (const item of producoes) {
    const nomePeca = item.producao_peca?.descricao || "Peça sem descrição";
    const etapa = item.producao_etapa?.descricao || "Etapa não informada";
    const quantidade = item.quantidade_pecas ?? 0;

    if (!agrupado[nomePeca]) {
      agrupado[nomePeca] = {
        peca: nomePeca,
        total: 0,
        meta: metasPorOP[item.id_da_op] ?? 0,
        historico: []
      };
    }

    // ✅ SOMA APENAS SE FOR A ETAPA FINAL
    if (etapaFinal && etapa === etapaFinal) {
      agrupado[nomePeca].total += quantidade;
    }

    // Histórico continua completo
    agrupado[nomePeca].historico.push({
      data: item.data_inicio,
      quantidade,
      etapa
    });
  }

  return agrupado;
}


async function deletarEtapa(id) {
  const etapaId = Number(id);
  const etapaExiste = await prisma.etapa.findUnique({
    where: { id_da_funcao: Number(etapaId) }
  });

  if (!etapaExiste) {
    return res.status(404).json({ erro: "Etapa não encontrada." });
  }

  // Guarda os dias afetados antes de apagar, para reagregar os resumos.
  const afetadas = await prisma.producao.findMany({
    where: { id_da_funcao: etapaId },
    select: { id_Estabelecimento: true, data_inicio: true },
  });

  await prisma.pecasEtapas.deleteMany({
    where: { id_da_funcao: etapaId }
  });

  await prisma.producao.deleteMany({
    where: { id_da_funcao: etapaId }
  });

  await reagirResumosPorEstabelecimento(afetadas);

  await prisma.tempoReferencia.deleteMany({
    where: { id_da_funcao: etapaId }
  });

  await prisma.etapa.delete({
    where: { id_da_funcao: Number(id) }
  });

  return { mensagem: "Etapa deletada com sucesso." };
}

async function definirMetaDiaria(req) {
  const { data, meta_diaria, observacoes, id_da_op } = req.body;

  const registradoPor = req.user.nome;
  const estabelecimentoCnpj = req.user.cnpj;

  // 🔒 Garante data sem horário
  const dataFormatada = new Date(data + "T00:00:00");
  dataFormatada.setHours(0, 0, 0, 0);
  // (Opcional) valida se o estabelecimento existe
  const estabelecimento = await prisma.estabelecimento.findUnique({
    where: { cnpj: estabelecimentoCnpj },
  });

  if (!estabelecimento) {
    throw new Error("Estabelecimento não encontrado");
  }

  const novaMeta = await prisma.metaDia.upsert({
    where: {
      estabelecimentoCnpj_data: {
        estabelecimentoCnpj,
        data: dataFormatada
      }
    },
    update: {
      meta_diaria: meta_diaria ? Number(meta_diaria) : null,
      observacoes: observacoes || null,
      registradoPor,
      id_da_op: id_da_op ? Number(id_da_op) : null
    },
    create: {
      estabelecimentoCnpj,
      data: dataFormatada,
      meta_diaria: meta_diaria ? Number(meta_diaria) : null,
      observacoes: observacoes || null,
      registradoPor,
      id_da_op: id_da_op ? Number(id_da_op) : null
    }
  });

  return novaMeta;
}
async function getMetaDiaria(req) {
  const estabelecimentoCnpj = req.user.cnpj;
  const hoje = new Date();

  const inicioDiaUTC = new Date(Date.UTC(
    hoje.getUTCFullYear(),
    hoje.getUTCMonth(),
    hoje.getUTCDate(),
    0, 0, 0, 0
  ));

  const meta = await prisma.metaDia.findUnique({
    where: {
      estabelecimentoCnpj_data: {
        estabelecimentoCnpj,
        data: inicioDiaUTC
      }
    }
  });
  if (!meta) {
    return { mensagem: "Nenhuma meta definida para hoje." };
  }
  return meta;
}
async function criarTempoReferencia(req) {
  try {
    const {

      id_funcionario,
      id_da_funcao,
      tipo_medicao,         // "continua" | "repetitiva" | "uph"

      // Cronometragem contínua
      tempo_total,
      quantidade_ciclos,

      // Cronometragem repetitiva (voltagem zero)
      tempos_ciclos,        // array com o tempo de cada ciclo medido
      limite_variacao,      // percentual de variação aceito (padrão 0.10 = ±10%)

      // UPH
      quantidade_hora,      // peças produzidas em 1 hora

      // Dados comuns
      fator_ritmo,
      percentual_tolerancia,
      quantidade_pecas,
      observacoes,
      data_medicao,
      maquina,
      opId,
      produtoId,
      tipo_operacao,
    } = req.body;
    const estabelecimentoCnpj = req.user.cnpj;
    const registradoPor = req.user.nome;
    // ================= VALIDAÇÕES =================
    if (!estabelecimentoCnpj || !id_funcionario || !id_da_funcao) {
      throw new Error("Campos obrigatórios ausentes: estabelecimentoCnpj, id_funcionario, id_da_funcao.");
    }
    if (!tipo_medicao) {
      throw new Error("Informe o tipo_medicao: 'continua', 'repetitiva' ou 'uph'.");
    }

    // ================= CÁLCULO DO TC POR MÉTODO =================
    let TC;
    let ciclosValidos = [];
    let ciclosDescartados = [];
    let quantidadeCiclos = quantidade_ciclos ?? null;

    if (tipo_medicao === "continua") {
      // TC = tempo total do lote / número de operações
      if (!tempo_total || tempo_total <= 0)
        throw new Error("Informe o tempo_total para cronometragem contínua.");
      if (!quantidade_ciclos || quantidade_ciclos <= 0)
        throw new Error("Informe a quantidade_ciclos para cronometragem contínua.");

      TC = tempo_total / quantidade_ciclos;

    } else if (tipo_medicao === "repetitiva") {
      // Voltagem zero — descarte automático de anomalias por ±limite_variacao
      if (!Array.isArray(tempos_ciclos) || tempos_ciclos.length === 0)
        throw new Error("Informe o array tempos_ciclos para cronometragem repetitiva.");

      const ciclosBrutos = tempos_ciclos.filter((t) => typeof t === "number" && t > 0);
      if (ciclosBrutos.length === 0)
        throw new Error("Nenhum tempo de ciclo válido informado.");

      // 1. Média provisória com todos os ciclos válidos
      const mediaProv =
        ciclosBrutos.reduce((acc, t) => acc + t, 0) / ciclosBrutos.length;

      // 2. Limites de aceitação (padrão ±10%)
      const variacao = typeof limite_variacao === "number" && limite_variacao > 0
        ? limite_variacao
        : 0.10;
      const limiteInferior = mediaProv * (1 - variacao);
      const limiteSuperior = mediaProv * (1 + variacao);

      // 3. Separa ciclos aceitos e descartados
      ciclosBrutos.forEach((t) => {
        if (t >= limiteInferior && t <= limiteSuperior) {
          ciclosValidos.push(t);
        } else {
          ciclosDescartados.push(t);
        }
      });

      if (ciclosValidos.length === 0)
        throw new Error("Todos os ciclos foram descartados. Revise os tempos informados.");

      // 4. TC = média dos ciclos aceitos
      TC = ciclosValidos.reduce((acc, t) => acc + t, 0) / ciclosValidos.length;
      quantidadeCiclos = ciclosValidos.length;

    } else if (tipo_medicao === "uph") {
      // TC = 60 / peças produzidas em 1 hora
      if (!quantidade_hora || quantidade_hora <= 0)
        throw new Error("Informe a quantidade_hora para o método UPH.");

      TC = 60 / quantidade_hora;
      quantidadeCiclos = quantidade_hora;

    } else {
      throw new Error("tipo_medicao inválido. Use: 'continua', 'repetitiva' ou 'uph'.");
    }

    // ================= CÁLCULO DA CRONOANÁLISE =================
    const v = typeof fator_ritmo === "number" && fator_ritmo > 0 ? fator_ritmo : 1.0;
    const E = typeof percentual_tolerancia === "number" && percentual_tolerancia >= 0
      ? percentual_tolerancia
      : 0.10;

    const TN = TC * v;
    const tempoPorPeca = TN * (1 + E);

    // ================= VERIFICA EXISTÊNCIA =================
    const [funcionario, etapa] = await Promise.all([
      prisma.Usuarios.findUnique({ where: { email: id_funcionario } }),
      prisma.Etapa.findUnique({ where: { id_da_funcao } }),
    ]);

    if (!funcionario) throw new Error(`Funcionário não encontrado: ${id_funcionario}`);
    if (!etapa) throw new Error(`Etapa não encontrada: ${id_da_funcao}`);

    // ================= PERSISTÊNCIA =================
    const registro = await prisma.TempoReferencia.create({
      data: {
        estabelecimentoCnpj,
        id_funcionario,
        id_da_funcao,
        quantidade_ciclos: quantidadeCiclos,
        tempo_minutos: Number(TC.toFixed(4)),
        fator_ritmo: Number(v.toFixed(4)),
        percentual_tolerancia: Number(E.toFixed(4)),
        tempo_por_peca: Number(tempoPorPeca.toFixed(4)),
        quantidade_pecas: quantidade_pecas ?? null,
        observacoes: observacoes ?? null,
        registradoPor: registradoPor ?? null,
        data_medicao: data_medicao ? new Date(data_medicao) : new Date(),
        maquina: maquina ?? null,
        opId: opId ?? null,
        produtoId: produtoId ?? null,
        tipo_medicao: tipo_medicao,
        tipo_operacao: tipo_operacao ?? null,
      },
    });

    // ================= RETORNO =================
    return {
      sucesso: true,
      id: registro.id,
      cronanalise: {
        tipo_medicao,

        // Detalhamento por método
        ...(tipo_medicao === "continua" && {
          tempo_total_lote: Number(tempo_total.toFixed(4)),
          quantidade_ciclos: quantidadeCiclos,
        }),
        ...(tipo_medicao === "repetitiva" && {
          ciclos_informados: tempos_ciclos.length,
          ciclos_validos: ciclosValidos.length,
          ciclos_descartados: ciclosDescartados.length,
          tempos_descartados: ciclosDescartados,
          limite_variacao: Number(((limite_variacao ?? 0.10) * 100).toFixed(0)) + "%",
        }),
        ...(tipo_medicao === "uph" && {
          pecas_por_hora: quantidade_hora,
        }),

        // Cronoanálise comum
        tempo_cronometrado_TC: Number(TC.toFixed(4)),
        fator_ritmo_v: Number(v.toFixed(4)),
        tempo_normal_TN: Number(TN.toFixed(4)),
        percentual_tolerancia: Number((E * 100).toFixed(2)) + "%",
        tempo_padrao_TP: Number(tempoPorPeca.toFixed(4)),
      },
      registro,
    };
  } catch (error) {
    console.error("Erro ao criar tempo de referência:", error);
    throw new Error(error.message || "Erro ao criar tempo de referência.");
  }
}
async function updateEtapa(req) {
  const cnpj = req.user.cnpj;
  const { id_da_funcao } = req.params;
  const { descricao, tempo_padrao } = req.body;
  const etapa = await prisma.etapa.findUnique({
    where: { id_da_funcao: Number(id_da_funcao) },
  });

  if(etapa){
    const updatedEtapa = await prisma.etapa.update({
      where: { id_da_funcao: Number(id_da_funcao) },
      data: {
        descricao: descricao ?? etapa.descricao,
        tempo_padrao: tempo_padrao ?? etapa.tempo_padrao,
      },
    });
    return updatedEtapa;
  }
}

const ETAPAS_FINAIS = [
    "revisão",
    "revisao",
    "revisão final",
    "revisao final",
    "acabamento",
    "acabamento final",
    "final",
    "expedição",
    "expedicao"
];

async function concluirOpsAutomaticamente() {

    const ops = await prisma.pecasOP.findMany({
        where: {
            status: {
                notIn: ["Concluída", "Concluida", "concluída", "concluida"]
            }
        },
        include: {
            etapas: {
                include: {
                    etapa: true
                }
            }
        }
    });

    let quantidadeAtualizada = 0;

    for (const op of ops) {

        const etapaFinal = op.etapas.find(e => {

            const nome = e.etapa.descricao
                .toLowerCase()
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "");

            return ETAPAS_FINAIS.some(palavra =>
                nome.includes(
                    palavra
                        .normalize("NFD")
                        .replace(/[\u0300-\u036f]/g, "")
                )
            );

        });

        if (!etapaFinal) continue;

        const producao = await prisma.producao.aggregate({
            where: {
                id_da_op: op.id_da_op,
                id_da_funcao: etapaFinal.id_da_funcao
            },
            _sum: {
                quantidade_pecas: true
            }
        });

        const produzido = producao._sum.quantidade_pecas || 0;

        if (produzido >= op.quantidade_pecas) {

            await prisma.pecasOP.update({
                where: {
                    id_da_op: op.id_da_op
                },
                data: {
                    status: "Concluída"
                }
            });

            quantidadeAtualizada++;

            console.log(
                `OP ${op.id_da_op} concluída automaticamente.`
            );
        }
    }

    return quantidadeAtualizada;
}

module.exports = {
  postPecaOP,
  duplicarOP,
  getPecasOP,
  postProducaoPeca,
  postProducaoPecaLote,
  getEtapasProducaoPorPeca,
  getEtapasProducaoPorEstabelecimento,
  getGruposEtapas,
  updatePecaStatus,
  getProducaoEquipe,
  getProducaoPorPeca,
  getEstatisticasPeca,
  deletarPeca,
  voltarPeca,
  getEtapas,
  getEtapasEstabelecimento,
  postEtapa,
  postEtapaPeca,
  getEficiencia,
  getProducaoTodasPecas,
  deletarEtapa,
  criarOuVincularGrupoEtapas,
  definirMetaDiaria,
  getMetaDiaria,
  criarTempoReferencia,
  updateEtapa,
  concluirOpsAutomaticamente
};
