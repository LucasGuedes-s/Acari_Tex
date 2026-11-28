
require('dotenv').config();
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function excluirOPsSemProducao() {
  try {
    const resultado = await prisma.pecasOP.deleteMany({
      where: {
        status: 'finalizado',

        producao_peca: {
          none: {}
        },

        metaDiaPeca: {
          none: {}
        },

        alocacaoProducaoDia: {
          none: {}
        },

        cycleCountSessions: {
          none: {}
        }
      }
    });

    console.log('\n===== LIMPEZA CONCLUÍDA =====');
    console.log(`OPs excluídas: ${resultado.count}`);

  } catch (error) {
    console.error('Erro ao excluir OPs:', error);
  } finally {
    await prisma.$disconnect();
  }
}

excluirOPsSemProducao();
