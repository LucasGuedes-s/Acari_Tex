// TESTE: GET /whatsapp/relatorio-mensal (rota) com Prisma e serviço simulados
// Execute com: node --test tests/whatsappRelatorioMensal_test.js

const assert = require('node:assert/strict');
const { test } = require('node:test');
const http = require('node:http');
const express = require('express');

process.env.INTEGRACAO_WHATSAPP_API_KEY = 'test-key';

const prismaPath = require.resolve('../config/prisma');
require.cache[prismaPath] = {
  id: prismaPath,
  filename: prismaPath,
  loaded: true,
  exports: {
    estabelecimento: {
      findMany: async () => ([
        {
          cnpj: '12345678000199',
          nome: 'Acari Têxtil',
          usuarios: [
            { nome: 'Gestor', telefone: '5511999999999' },
          ],
        },
      ]),
    },
  },
};

const relatorioPath = require.resolve('../Services/relatorioProducaoService');
require.cache[relatorioPath] = {
  id: relatorioPath,
  filename: relatorioPath,
  loaded: true,
  exports: {
    gerarRelatorioCompleto: async () => ({
      periodo: { label: '09/2026' },
      resumo: {
        pecas: 120,
        profissionais: 5,
        eficiencia: 91.5,
        tempoTrabalhado: 2400,
      },
    }),
  },
};

const pdfTeste = Buffer.from('%PDF-1.4 teste');
const partesPath = require.resolve('../Services/relatoriosPartesService');
require.cache[partesPath] = {
  id: partesPath,
  filename: partesPath,
  loaded: true,
  exports: {
    gerarParte: async () => ({
      pdf: pdfTeste,
      nomeArquivo: 'LinhaTex_15_Relatorio-Completo_09-2026.pdf',
    }),
  },
};

const router = require('../Routes/Integracoes.router.js');

function request(server, path, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, `http://127.0.0.1:${server.address().port}`);
    http.get(url, { headers }, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(body); } catch { json = null; }
        resolve({ status: res.statusCode, body: json, raw: body });
      });
    }).on('error', reject);
  });
}

test('relatorio mensal: exige x-api-key', async (t) => {
  const app = express();
  app.use(express.json());
  app.use(router);
  const server = app.listen(0);
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  t.after(() => server.close());

  const res = await request(server, '/whatsapp/relatorio-mensal');
  assert.equal(res.status, 401);
});

test('relatorio mensal: retorna estabelecimentos e mensagem', async (t) => {
  const app = express();
  app.use(express.json());
  app.use(router);
  const server = app.listen(0);
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  t.after(() => server.close());

  const res = await request(server, '/whatsapp/relatorio-mensal?mes=9&ano=2026', {
    'x-api-key': 'test-key',
  });

  assert.equal(res.status, 200);
  assert.equal(res.body.sucesso, true);
  assert.equal(res.body.mes, 9);
  assert.equal(res.body.ano, 2026);
  assert.equal(res.body.estabelecimentos.length, 1);

  const item = res.body.estabelecimentos[0];
  assert.equal(item.cnpj, '12345678000199');
  assert.equal(item.gestores.length, 1);
  assert.equal(item.gestores[0].telefone, '5511999999999');
  assert.match(item.mensagem, /RELATÓRIO MENSAL/);
  assert.match(item.mensagem, /Peças concluídas: 120/);
  assert.equal(item.pdf_nome, 'LinhaTex_15_Relatorio-Completo_09-2026.pdf');
  assert.equal(item.pdf_base64, pdfTeste.toString('base64'));
});

test('relatorio mensal: rejeita mês inválido', async (t) => {
  const app = express();
  app.use(express.json());
  app.use(router);
  const server = app.listen(0);
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  t.after(() => server.close());

  const res = await request(server, '/whatsapp/relatorio-mensal?mes=13&ano=2026', {
    'x-api-key': 'test-key',
  });
  assert.equal(res.status, 400);
});