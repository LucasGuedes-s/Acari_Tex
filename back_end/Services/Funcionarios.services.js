const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const bcrypt = require('bcrypt');
require('dotenv').config();
function formatarCNPJ(cnpj) {
  const valor = cnpj.replace(/\D/g, "");

  return valor.replace(
    /^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,
    "$1.$2.$3/$4-$5"
  );
}
async function getFuncionarios({ cnpj }, status = 'ativo') {
  return prisma.usuarios.findMany({
    where: {
      estabelecimentoCnpj: cnpj,
      ...(status === 'todos' ? {} : { status }),
    },
    omit: { senha: true },
    include: {
      producao_funcionario: {
        orderBy: {
          data_inicio: 'desc', // ou id_da_producao: 'desc'
        },
        take: 1, // pega apenas a última produção
        include: {
          producao_etapa: true,
          producao_peca: true,
        },

      },
      tempo_referencia: true
    },
  });
}

async function atualizarStatusFuncionario(email, cnpj, status) {
  return prisma.usuarios.update({
    where: { email, estabelecimentoCnpj: cnpj },
    data: { status },
    select: { email: true, status: true },
  });
}
async function getFuncionario(email) {
  const inicioHoje = new Date();
  inicioHoje.setHours(0, 0, 0, 0);

  const fimHoje = new Date();
  fimHoje.setHours(23, 59, 59, 999);

  const funcionario = await prisma.usuarios.findUnique({
    where: { email },
    include: {
      producao_funcionario: {
        where: {
          data_inicio: {
            gte: inicioHoje,
            lte: fimHoje,
          },
        },
        select: {
          id_da_producao: true,
          quantidade_pecas: true,
          data_inicio: true,
          hora_registro: true,

          producao_etapa: {
            select: {
              descricao: true,
              tempo_padrao: true,
            },
          },

          producao_peca: {
            select: {
              descricao: true,
            },
          },
        },
        orderBy: {
          hora_registro: 'asc',
        },
      },
    },
  });

  if (!funcionario) {
    throw new Error('Funcionário não encontrado');
  }

  return funcionario;
}

async function postFuncionario(funcionario, cnpj) {
  // Verifica se já existe usuário
  const usuarioExistente = await prisma.usuarios.findUnique({
    where: { email: funcionario.email }
  });

  if (usuarioExistente) {
    throw new Error("Já existe um usuário com esse email.");
  }

  const cnpjLimpo = cnpj.replace(/\D/g, "");

  // Verifica se o estabelecimento existe
  const estabelecimento = await prisma.estabelecimento.findFirst({
    where: {
      OR: [
        { cnpj: cnpjLimpo },
        { cnpj: formatarCNPJ(cnpjLimpo) }
      ]
    }
  });

  if (!estabelecimento) {
    throw new Error(`Estabelecimento com CNPJ ${cnpj} não encontrado.`);
  }

  const identidade = funcionario.identidade?.toString() || null;
  const cpf = funcionario.cpf?.toString() || null;
  const pis = funcionario.pis?.toString() || null;

  const senhaTexto = funcionario.senha || process.env.SENHA;

  if (!senhaTexto) {
    throw new Error('Senha não informada.');
  }

  const senha = bcrypt.hashSync(senhaTexto, 10);

  // 1 = administrador; 2 = funcionário comum.
  const permissao = Number(
    funcionario.permissoes ?? funcionario.permissao ?? 2
  );

  if (![1, 2].includes(permissao)) {
    throw new Error('Permissão inválida.');
  }

  if(funcionario.fotoUrl === null || funcionario.fotoUrl === undefined){
    funcionario.fotoUrl = "https://pub-f5850e3c1d5b490ea1e15aacf2014355.r2.dev/uploads/648199935_18057936629679738_8568387996695226498_n.jpg"
  }
  const Estabelecimentocnpj = estabelecimento.cnpj;
  const addFuncionario = await prisma.usuarios.create({
    data: {
      email: funcionario.email,
      nome: funcionario.nome,
      senha,
      foto: funcionario.fotoUrl ?? null,
      idade: funcionario.idade,
      funcoes: funcionario.funcoes,
      permissoes: permissao,
      identidade,
      cpf,
      pis,
      pix: funcionario.pix ?? null,
      notas: funcionario.funcoes,
      telefone: funcionario.telefone ?? null,

      // Faz o vínculo com o estabelecimento
      Estabelecimento: {
        connect: {
          cnpj: estabelecimento.cnpj,
        }
      }
    }
  });

  return addFuncionario;
}

async function putFuncionario(email, dadosAtualizados, cnpj) {
  // Verifica se o usuário existe
  const usuarioExistente = await prisma.usuarios.findUnique({
    where: { email }
  });
 
  if (!usuarioExistente) {
    throw new Error("Funcionário não encontrado.");
  }
 
  const cnpjLimpo = cnpj.replace(/\D/g, "");
 
  // Verifica se o estabelecimento existe
  const estabelecimento = await prisma.estabelecimento.findFirst({
    where: {
      OR: [
        { cnpj: cnpjLimpo },
        { cnpj: formatarCNPJ(cnpjLimpo) }
      ]
    }
  });
 
  if (!estabelecimento) {
    throw new Error(`Estabelecimento com CNPJ ${cnpj} não encontrado.`);
  }
 
  // Garante que o funcionário pertence a esse estabelecimento
  if (usuarioExistente.estabelecimentoCnpj !== estabelecimento.cnpj) {
    throw new Error("Esse funcionário não pertence ao seu estabelecimento.");
  }
 
  // Se o email está sendo alterado, garante que o novo email não está em uso
  if (
    dadosAtualizados.email &&
    dadosAtualizados.email !== email
  ) {
    const emailEmUso = await prisma.usuarios.findUnique({
      where: { email: dadosAtualizados.email }
    });
 
    if (emailEmUso) {
      throw new Error("Já existe um usuário com esse email.");
    }
  }
 
  const identidade = dadosAtualizados.identidade?.toString() || usuarioExistente.identidade;
  const cpf = dadosAtualizados.cpf?.toString() || usuarioExistente.cpf;
  const pis = dadosAtualizados.pis?.toString() || usuarioExistente.pis;
 
  const funcionarioAtualizado = await prisma.usuarios.update({
    where: { email },
    data: {
      email: dadosAtualizados.email || usuarioExistente.email,
      nome: dadosAtualizados.nome ?? usuarioExistente.nome,
      foto: dadosAtualizados.fotoUrl ?? usuarioExistente.foto,
      idade: dadosAtualizados.idade ?? usuarioExistente.idade,
      funcoes: dadosAtualizados.funcoes ?? usuarioExistente.funcoes,
      identidade,
      cpf,
      pis,
      pix: dadosAtualizados.pix ?? usuarioExistente.pix,
      notas: dadosAtualizados.notas ?? usuarioExistente.notas,
      telefone: dadosAtualizados.telefone ?? usuarioExistente.telefone
    }
  });
 
  // Atualiza a equipe (vínculo) caso tenha sido enviada
  if (dadosAtualizados.equipe !== undefined) {
    await atualizarEquipeFuncionario(email, dadosAtualizados.equipe);
  }
 
  return funcionarioAtualizado;
}
 
/**
 * Atualiza o vínculo do funcionário com a equipe.
 * Assume uma tabela de relação EquipesUsuarios com campos
 * usuarioEmail / equipeId. Ajuste os nomes conforme o schema real.
 */
async function atualizarEquipeFuncionario(email, equipeId) {
  // Remove o vínculo atual (se existir)
  await prisma.equipesUsuarios.deleteMany({
    where: { usuarioEmail: email }
  });
 
  // Se equipeId vazio/null, o funcionário fica sem equipe ("Disponível")
  if (!equipeId) return;
 
  await prisma.equipesUsuarios.create({
    data: {
      usuarioEmail: email,
      equipeId
    }
  });
}

async function getProducaoFuncionario(email, cnpjEstabelecimento) {
  try {

    const hoje = new Date();
    hoje.setHours(23, 59, 59, 999);

    const inicioPeriodo = new Date();
    inicioPeriodo.setDate(hoje.getDate() - 29);
    inicioPeriodo.setHours(0, 0, 0, 0);

    const estabelecimento = await prisma.estabelecimento.findUnique({
      where: { cnpj: cnpjEstabelecimento },
      select: { tempo_de_producao: true },
    });

    const tempoDisponivel = estabelecimento?.tempo_de_producao || 480;

    const producoes = await prisma.producao.findMany({
      where: {
        id_funcionario: email,
        //id_Estabelecimento: cnpjEstabelecimento,
        data_inicio: {
          gte: inicioPeriodo,
          lte: hoje,
        },
      },
      select: {
        quantidade_pecas: true,
        data_inicio: true,
        producao_etapa: {
          select: {
            id_da_funcao: true,
            descricao: true,
            tempo_padrao: true,
          },
        },
      },
    });
    const dias = {};

    for (const prod of producoes) {
      if (!prod.quantidade_pecas || !prod.producao_etapa) continue;

      const data = prod.data_inicio.toISOString().split('T')[0];
      const etapaId = prod.producao_etapa.id_da_funcao;

      if (!dias[data]) {
        dias[data] = {};
      }

      if (!dias[data][etapaId]) {
        dias[data][etapaId] = {
          etapa: prod.producao_etapa.descricao,
          tempo_padrao: prod.producao_etapa.tempo_padrao || 0,
          quantidade_produzida: 0,
        };
      }

      dias[data][etapaId].quantidade_produzida += prod.quantidade_pecas;
    }
    const resultado = Object.entries(dias).map(([data, etapas]) => {
      const eficienciaPorEtapa = Object.values(etapas).map(et => {
        const tempoNecessario =
          et.quantidade_produzida * et.tempo_padrao;

        const eficiencia =
          tempoDisponivel > 0
            ? (tempoNecessario / tempoDisponivel) * 100
            : 0;

        return {
          etapa: et.etapa,
          quantidade_produzida: et.quantidade_produzida,
          tempo_padrao: et.tempo_padrao,
          tempo_necessario: Number(tempoNecessario.toFixed(2)),
          eficiencia_percentual: Number(eficiencia.toFixed(2)),
        };
      });

      const tempoTotalNecessario = eficienciaPorEtapa.reduce(
        (acc, e) => acc + e.tempo_necessario,
        0
      );

      const eficienciaTotal =
        tempoDisponivel > 0
          ? (tempoTotalNecessario / tempoDisponivel) * 100
          : 0;

      return {
        data,
        tempo_disponivel_min: tempoDisponivel,
        eficiencia_total_percentual: Number(eficienciaTotal.toFixed(2)),
        eficiencia_por_etapa: eficienciaPorEtapa,
      };
    });

    resultado.sort((a, b) => new Date(a.data) - new Date(b.data));
    return {
      funcionario: email,
      periodo: {
        inicio: inicioPeriodo.toISOString().split('T')[0],
        fim: hoje.toISOString().split('T')[0],
      },
      dias: resultado,
    };

  } catch (error) {
    console.error('Erro ao calcular eficiência:', error);
    throw new Error('Erro ao calcular eficiência do funcionário');
  }
}

async function criarEquipe(req, res) {
  try {
    const { nome, descricao, funcionarios } = req.body;
    const cnpj = req.user.cnpj;
    const usuarios = await prisma.usuarios.findMany({
      where: {
        email: { in: funcionarios },
        estabelecimentoCnpj: cnpj,
      },
    });

    if (!usuarios.length) {
      return res.status(400).json({ message: "Nenhum funcionário válido encontrado para este estabelecimento." });
    }

    const equipe = await prisma.equipesGrupos.create({
      data: {
        nome,
        descricao,
        estabelecimentoCnpj: cnpj,
        usuarios: {
          create: usuarios.map((f) => ({
            usuario: {
              connect: { email: f.email }, // conecta cada usuário
            },
          })),
        },
      },
      include: {
        usuarios: {
          include: { usuario: true }, // retorna também os dados do usuário
        },
      },
    });

    return equipe;
  } catch (error) {
    console.error("Erro ao criar equipe:", error);
    return "Erro ao criar a equipe." ;
  }
}
async function moverFuncionario(req) {
  const { email, novaEquipeId } = req.body;
  const cnpj = req.user.cnpj;

  // Verifica se usuário existe
  const usuario = await prisma.usuarios.findUnique({
    where: { email },
  });
  if (!usuario) {
    throw new Error('Funcionário não encontrado.');
  }

  // Verifica se a nova equipe existe e pertence ao mesmo estabelecimento
  const equipe = await prisma.equipesGrupos.findFirst({
    where: {
      id: novaEquipeId,
      estabelecimentoCnpj: cnpj,
    },
  });
  if (!equipe) {
    throw new Error('Equipe não encontrada ou não pertence ao seu estabelecimento.');
  }

  // Verifica se já existe vínculo do usuário em alguma equipe desse CNPJ
  const vinculoExistente = await prisma.equipesUsuarios.findFirst({
    where: {
      usuarioEmail: email,
      equipe: {
        estabelecimentoCnpj: cnpj,
      },
    },
  });

  let resultado;
  if (vinculoExistente) {
    // Atualiza vínculo para a nova equipe
    resultado = await prisma.equipesUsuarios.update({
      where: { id: vinculoExistente.id },
      data: { equipeId: novaEquipeId },
    });
  } else {
    // Cria novo vínculo se não existir
    resultado = await prisma.equipesUsuarios.create({
      data: {
        usuarioEmail: email,
        equipeId: novaEquipeId,
      },
    });
  }
  return resultado;
}

async function getEquipes(req, res) {
  const cnpj = req.user.cnpj;

  try {
    const equipes = await prisma.equipesGrupos.findMany({
      where: { estabelecimentoCnpj: cnpj },
      include: {
        usuarios: {
          include: {
            usuario: {  
              select: {
                nome: true,
                email: true,
                foto: true,
                funcoes: true
              }
            }
          }
        }
      }
    });

    return equipes;
  } catch (error) {
    console.error("Erro ao buscar equipes:", error);
    return "Erro ao buscar as equipes.";
  }
}
async function tempoDeProducao(req) {
   const {
    id_funcionario,
    id_da_funcao,
    tempo_minutos,
    quantidade_pecas,
    observacoes,
  } = req.body;
  const registradoPor = req.user.email
  const estabelecimentoCnpj = req.user.cnpj
  const tempoRef = await prisma.tempoReferencia.create({
    data: {
      estabelecimentoCnpj,
      id_funcionario,
      id_da_funcao,
      tempo_minutos,
      quantidade_pecas,
      observacoes,
      registradoPor,
    },
  });
  return tempoRef
}

async function getTempodeReferencia(id_funcionario, req) {
  const cnpjEstabelecimento = req.user.cnpj
  const tempoRef = await prisma.tempoReferencia.findMany({
      where: {
        id_funcionario,         
        estabelecimentoCnpj: cnpjEstabelecimento, 
      },
      include:{
        etapa: true
      }
    });

    if (!tempoRef) return res.status(404).json({ error: "Registro não encontrado" });

    const producaoPorMinuto = tempoRef.quantidade_pecas / tempoRef.tempo_minutos;
    const tempoDisponivel = 480;
    const eficiencia = 0.85; 

    const producaoProjetada = producaoPorMinuto * tempoDisponivel * eficiencia;

    return {
      ...tempoRef,
      producaoPorMinuto,
      producaoProjetada,
    };
}


module.exports = {
  getFuncionarios,
  atualizarStatusFuncionario,
  getFuncionario,
  postFuncionario,
  getProducaoFuncionario,
  criarEquipe,
  getEquipes,
  moverFuncionario,
  tempoDeProducao,
  getTempodeReferencia,
  putFuncionario,
  atualizarEquipeFuncionario

};
