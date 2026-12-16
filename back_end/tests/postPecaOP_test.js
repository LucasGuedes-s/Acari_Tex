const test = require("node:test");
const assert = require("node:assert/strict");
const prisma = require("../config/prisma");
const { postPecaOP } = require("../Services/OP.services");

const local = (id_da_funcao, descricao, id_Estabelecimento = "A") =>
  ({ id_da_funcao, descricao, id_Estabelecimento });

function simular(t, resultados = []) {
  const chamadas = [];
  const tx = {
    $queryRaw: async (sql, cnpj) => {
      assert.match(sql.join("?"), /FOR UPDATE/);
      assert.equal(cnpj, "A");
      chamadas.push("lock");
    },
    etapa: {
      findMany: async ({ where, orderBy }) => {
        chamadas.push("busca");
        if (where.descricao) assert.deepEqual(orderBy, { id_da_funcao: "asc" });
        if (where.OR) assert.deepEqual(where.OR, [{ id_Estabelecimento: "A" }, { id_Estabelecimento: null }]);
        else assert.equal(where.id_Estabelecimento, "A");
        return resultados.shift();
      },
      createMany: async ({ data }) => chamadas.push(data),
    },
    pecasOP: {
      create: async ({ data }) => {
        chamadas.push("op");
        return data.etapas.createMany.data.map(e => e.id_da_funcao);
      },
    },
  };
  const original = prisma.$transaction;
  t.after(() => { prisma.$transaction = original; });
  prisma.$transaction = async (executar, opcoes) => {
    assert.deepEqual(opcoes, { maxWait: 10000, timeout: 30000 });
    return executar(tx);
  };
  return chamadas;
}

const salvar = etapas => postPecaOP({ peca: { etapas } }, { cnpj: "A" });

test("100 etapas novas em lote, na ordem do PDF e sem duplicar nomes", async t => {
  const nomes = Array.from({ length: 100 }, (_, i) => "Etapa " + i);
  const chamadas = simular(t, [[], nomes.map((nome, i) => local(i + 1, nome))]);
  const ids = await salvar([...nomes, " etapa 1 "]);
  assert.deepEqual(ids, nomes.map((_, i) => i + 1));
  assert.deepEqual(chamadas, ["lock", "busca", nomes.map(descricao =>
    ({ descricao, tempo_padrao: null, id_Estabelecimento: "A" })), "busca", "op"]);
});

test("prioriza o menor ID local e mantém o fallback global na ordem de entrada", async t => {
  const chamadas = simular(t, [[local(1, "Corte", null), local(2, "Corte"), local(3, "Corte"),
    local(4, "Barra", null), local(5, "Costura", null)], [local(6, "Barra"), local(7, "Costura")]]);
  const ids = await salvar(["CÓRTE", "Barra", { descricao: "Barra", tempo_padrao: 0 },
    { descricao: "Costura", tempo_padrao: 3 }, "Costura"]);
  assert.deepEqual(ids, [2, 4, 6, 7]);
  assert.deepEqual(chamadas[2], [
    { descricao: "Barra", tempo_padrao: 0, id_Estabelecimento: "A" },
    { descricao: "Costura", tempo_padrao: 3, id_Estabelecimento: "A" },
  ]);
});

test("somente IDs usa uma busca sem bloqueio", async t => {
  const chamadas = simular(t, [[local(1), local(2)]]);
  assert.deepEqual(await salvar([2, 1, 2].map(id_da_funcao => ({ id_da_funcao }))), [2, 1]);
  assert.deepEqual(chamadas, ["busca", "op"]);
});

test("rejeita ID de outra empresa antes de criar etapas", async t => {
  const chamadas = simular(t, [[]]);
  await assert.rejects(salvar(["Corte", { id_da_funcao: 9 }]), { status: 400 });
  assert.deepEqual(chamadas, ["lock", "busca"]);
});

test("tempo negativo falha antes do bloqueio", async t => {
  const chamadas = simular(t);
  await assert.rejects(salvar([{ descricao: "Corte", tempo_padrao: -1 }]), { status: 400 });
  assert.deepEqual(chamadas, []);
});
