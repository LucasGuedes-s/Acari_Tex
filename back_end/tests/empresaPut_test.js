// TESTE: PUT /empresa (serviço) com Prisma simulado
// Execute com: node --test tests/empresaPut_test.js

const assert = require('node:assert/strict');
const { test } = require('node:test');

const CNPJ = '12345678000199';

const prismaPath = require.resolve('../config/prisma');
require.cache[prismaPath] = {
  id: prismaPath,
  filename: prismaPath,
  loaded: true,
  exports: {
    Estabelecimento: {
      update: async () => ({}),
    },
  },
};

const service = require('../Services/Dashboard.services');

function req(body, cnpj = CNPJ) {
  return { user: { cnpj }, body };
}

function setUpdate(impl) {
  const prisma = require('../config/prisma');
  prisma.Estabelecimento.update = impl;
}

test('putEmpresa: atualiza campos válidos', async () => {
  setUpdate(async ({ where, data }) => ({ cnpj: where.cnpj, ...data }));
  const result = await service.putEmpresa(req({
    nome: 'Acari Têxtil',
    tempo_de_producao: 480,
    horas_trabalho: 8,
    relatorio_auto: true,
    logo: 'https://example.com/logo.png',
  }));

  assert.equal(result.cnpj, CNPJ);
  assert.equal(result.nome, 'Acari Têxtil');
  assert.equal(result.tempo_de_producao, 480);
  assert.equal(result.relatorio_auto, true);
  assert.equal(result.logo, 'https://example.com/logo.png');
});

test('putEmpresa: rejeita alteração de CNPJ', async () => {
  setUpdate(async () => ({}));
  await assert.rejects(
    () => service.putEmpresa(req({ cnpj: '99999999000199', nome: 'X' })),
    /Não é permitido alterar o CNPJ/
  );
});

test('putEmpresa: valida tempo de produção', async () => {
  setUpdate(async () => ({}));
  await assert.rejects(
    () => service.putEmpresa(req({ tempo_de_producao: 10 })),
    /entre 60 e 1440/
  );
});

test('putEmpresa: valida horas de trabalho', async () => {
  setUpdate(async () => ({}));
  await assert.rejects(
    () => service.putEmpresa(req({ horas_trabalho: 0 })),
    /entre 1 e 24/
  );
});

test('putEmpresa: valida booleanos', async () => {
  setUpdate(async () => ({}));
  await assert.rejects(
    () => service.putEmpresa(req({ relatorio_auto: 'sim' })),
    /relatorio_auto deve ser booleano/
  );
});

test('putEmpresa: rejeita corpo vazio', async () => {
  setUpdate(async () => ({}));
  await assert.rejects(
    () => service.putEmpresa(req({})),
    /Nenhum campo válido/
  );
});

test('putEmpresa: retorna 404 quando estabelecimento não existe', async () => {
  setUpdate(async () => {
    const err = new Error('not found');
    err.code = 'P2025';
    throw err;
  });
  await assert.rejects(
    () => service.putEmpresa(req({ nome: 'X' })),
    (err) => err && err.statusCode === 404
  );
});

test('putEmpresa: exige CNPJ no token', async () => {
  setUpdate(async () => ({}));
  await assert.rejects(
    () => service.putEmpresa({ user: {}, body: { nome: 'X' } }),
    (err) => err && err.statusCode === 401
  );
});