/**
 * Integração ESP32 (sensor de vibração) ↔ Linha Tex / CycleCount.
 *
 * Teste de integração HTTP (mesmo padrão de tests/cyclecount_test.js).
 * Requer o servidor rodando em http://localhost:3333 e o seed aplicado
 * (node seed_cyclecount_test.js).
 *
 * Uso: node tests/esp32_station_test.js
 */

const axios = require('axios');
const prisma = require('../config/prisma');
const stations = require('../Services/CycleCountStations.services');

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3333';
const GLOBAL_API_KEY = process.env.CYCLECOUNT_API_KEY || 'cyclecount_secret_key_2026';
const CNPJ = '12345678';
const OPERATOR_ID = 'test@example.com';
const OP_ID = 123;
const OPERATION = 'Etapa 1';
const STATION_A = 'tia-maq-01';
const STATION_B = 'tia-maq-02';

const RUN = `t${Date.now()}`;

const globalClient = axios.create({ baseURL: BASE_URL, headers: { 'x-api-key': GLOBAL_API_KEY } });
let stationClient; // chave individual da estação A
let stationBKey;
let stationA;

let passed = 0;
let failed = 0;
let total = 0;

const results = [];

async function runTest(name, testFn) {
  total++;
  console.log(`\n[${total}] ${name}`);
  try {
    await testFn();
    passed++;
    results.push({ name, ok: true });
    console.log('   PASSED');
  } catch (err) {
    failed++;
    results.push({ name, ok: false, error: err.message });
    const response = err.response;
    if (response) {
      console.log(`   FAILED: HTTP ${response.status} ${JSON.stringify(response.data)}`);
    } else {
      console.log(`   FAILED: ${err.message}`);
    }
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(`Assertion failed: ${message}`);
}

function assertEqual(actual, expected, message) {
  if (actual !== expected) throw new Error(`${message || 'AssertEqual'}: expected ${expected}, got ${actual}`);
}

function assertStatus(err, expectedStatus, message) {
  if (!err.response) throw new Error(`${message || 'No response'}: ${err.message}`);
  assertEqual(err.response.status, expectedStatus, message);
}

function assertError(err, expectedStatus, expectedCode) {
  assertStatus(err, expectedStatus);
  assertEqual(err.response.data.error, expectedCode, 'Error code');
}

function iso(offsetSeconds = 0) {
  return new Date(Date.now() + offsetSeconds * 1000).toISOString();
}

function sensorPayload(overrides = {}) {
  return {
    type: 'cycle',
    event_id: `${RUN}-evt-${Math.random().toString(36).slice(2, 10)}`,
    station_id: STATION_A,
    session_id: overrides.session_id,
    operation: OPERATION,
    cycle_id: 1,
    state: 'CONFIRMED',
    cycle_completed: true,
    started_at: iso(-16),
    ended_at: iso(-1),
    confidence: 0.9,
    duration_s: 15.8,
    sewing_time_s: 15.8,
    source: 'sensor-vibracao',
    ensaio: false,
    estabelecimento_cnpj: CNPJ,
    ...overrides,
  };
}

async function openSession(stationId, operatorId = OPERATOR_ID, opId = OP_ID, operation = OPERATION) {
  const res = await globalClient.post('/cyclecount/sessions/external', {
    estabelecimento_cnpj: CNPJ,
    station_id: stationId,
    operator_id: operatorId,
    op_id: opId,
    operation,
  });
  assertEqual(res.status, 201, 'session creation status');
  return res.data.session_id;
}

async function closeActiveSessions(stationId) {
  await prisma.cycleCountSession.updateMany({
    where: { stationId, status: 'active' },
    data: { status: 'closed', endedAt: new Date(), activeStationKey: null },
  });
}

async function setup() {
  // Dados base (idempotente).
  await prisma.estabelecimento.upsert({
    where: { cnpj: CNPJ },
    update: {},
    create: { cnpj: CNPJ, nome: 'Linha Tex Teste' },
  });

  await prisma.usuarios.upsert({
    where: { email: OPERATOR_ID },
    update: { estabelecimentoCnpj: CNPJ },
    create: {
      email: OPERATOR_ID,
      nome: 'Test User',
      senha: 'placeholder',
      foto: '',
      permissoes: 2,
      estabelecimentoCnpj: CNPJ,
    },
  });

  let etapa = await prisma.etapa.findFirst({ where: { descricao: OPERATION, id_Estabelecimento: CNPJ } });
  if (!etapa) {
    etapa = await prisma.etapa.create({
      data: { descricao: OPERATION, tempo_padrao: 1.0, id_Estabelecimento: CNPJ },
    });
  }

  let op = await prisma.pecasOP.findFirst({ where: { id_da_op: OP_ID } });
  if (!op) {
    op = await prisma.pecasOP.create({
      data: {
        id_da_op: OP_ID,
        id_Estabelecimento: CNPJ,
        descricao: 'Peça Teste CycleCount',
        status: 'em_producao',
        quantidade_pecas: 100,
      },
    });
  }

  const vinculo = await prisma.pecasEtapas.findUnique({
    where: { id_da_op_id_da_funcao: { id_da_op: op.id_da_op, id_da_funcao: etapa.id_da_funcao } },
  });
  if (!vinculo) {
    await prisma.pecasEtapas.create({
      data: { id_da_op: op.id_da_op, id_da_funcao: etapa.id_da_funcao, quantidade_meta: 100 },
    });
  }

  // Tempo de referência da operadora: 0,9 min/peça => 54 s.
  const ref = await prisma.tempoReferencia.findFirst({
    where: { estabelecimentoCnpj: CNPJ, id_funcionario: OPERATOR_ID, id_da_funcao: etapa.id_da_funcao },
  });
  if (!ref) {
    await prisma.tempoReferencia.create({
      data: {
        estabelecimentoCnpj: CNPJ,
        id_funcionario: OPERATOR_ID,
        id_da_funcao: etapa.id_da_funcao,
        tempo_por_peca: 0.9,
        tipo_medicao: 'manual',
        data_medicao: new Date(),
      },
    });
  }

  // Estações: cria ou rotaciona a chave (a chave antiga nunca é reaproveitada).
  const keyA = await ensureStation(STATION_A, 'Máquina 01');
  const keyB = await ensureStation(STATION_B, 'Máquina 02');
  stationClient = axios.create({ baseURL: BASE_URL, headers: { 'x-api-key': keyA } });
  stationBKey = keyB;
  stationA = await prisma.cycleCountStation.findUnique({ where: { stationId: STATION_A } });

  console.log('Setup concluído.');
  console.log(`  Estação A: ${STATION_A}; estação B: ${STATION_B}`);
}

async function ensureStation(stationId, name) {
  const existing = await prisma.cycleCountStation.findUnique({ where: { stationId } });
  if (!existing) {
    const created = await stations.createStation({ station_id: stationId, name }, CNPJ);
    return created.api_key;
  }
  const rotated = await stations.updateStation(stationId, CNPJ, { rotate_key: true, active: true });
  return rotated.api_key;
}

async function main() {
  console.log('═══════════════════════════════════════════════════════');
  console.log('  ESP32 Sensor ↔ Linha Tex — Integration Test Suite');
  console.log('═══════════════════════════════════════════════════════');

  await setup();

  // ═══════════════════════════════════════════════════════
  // 1. Consulta de estação com sessão aberta
  // ═══════════════════════════════════════════════════════
  let sessionA;
  let skippedSessionTest = false;

  await runTest('1. GET /cyclecount/stations/:id/session com sessão aberta → 200', async () => {
    sessionA = await openSession(STATION_A);
    const res = await stationClient.get(`/cyclecount/stations/${STATION_A}/session`);
    assertEqual(res.status, 200, 'status');
    assertEqual(res.data.session_id, sessionA, 'session_id');
    assertEqual(res.data.station_id, STATION_A, 'station_id');
    assertEqual(res.data.operator_id, OPERATOR_ID, 'operator_id');
    assertEqual(res.data.op_id, `OP-${OP_ID}`, 'op_id');
    assertEqual(res.data.operation, OPERATION, 'operation');
    assertEqual(res.data.estabelecimento_cnpj, CNPJ, 'estabelecimento_cnpj');
    assert(typeof res.data.tempo_padrao_s === 'number', 'tempo_padrao_s numérico');
    assert(typeof res.data.tempo_referencia_s === 'number', 'tempo_referencia_s numérico');
    console.log(`   tempo_padrao_s=${res.data.tempo_padrao_s}, tempo_referencia_s=${res.data.tempo_referencia_s}`);
  });

  // ═══════════════════════════════════════════════════════
  // 2. Consulta sem sessão aberta → 204
  // ═══════════════════════════════════════════════════════
  await runTest('2. GET session sem sessão aberta → 204 sem corpo', async () => {
    await closeActiveSessions(STATION_A);
    const res = await stationClient.get(`/cyclecount/stations/${STATION_A}/session`);
    assertEqual(res.status, 204, 'status');
    assert(!res.data || (typeof res.data === 'string' && res.data.length === 0), 'corpo vazio');
  });

  // ═══════════════════════════════════════════════════════
  // 3. Estação inexistente / inativa
  // ═══════════════════════════════════════════════════════
  await runTest('3a. Estação inexistente (chave não cadastrada) → 401', async () => {
    const anonymous = axios.create({ baseURL: BASE_URL, headers: { 'x-api-key': 'stk_' + '0'.repeat(48) } });
    try {
      await anonymous.get('/cyclecount/stations/estacao-fantasma/session');
      throw new Error('Deveria ter falhado com 401');
    } catch (err) {
      assertError(err, 401, 'INVALID_AUTH');
    }
  });

  await runTest('3b. Chave da estação A usada na estação B → 403 STATION_KEY_MISMATCH', async () => {
    try {
      await stationClient.get(`/cyclecount/stations/${STATION_B}/session`);
      throw new Error('Deveria ter falhado com 403');
    } catch (err) {
      assertError(err, 403, 'STATION_KEY_MISMATCH');
    }
  });

  await runTest('3c. Estação desativada → 403 STATION_INACTIVE (e reativação)', async () => {
    await stations.updateStation(STATION_A, CNPJ, { active: false });
    try {
      await stationClient.get(`/cyclecount/stations/${STATION_A}/session`);
      throw new Error('Deveria ter falhado com 403');
    } catch (err) {
      assertError(err, 403, 'STATION_INACTIVE');
    } finally {
      await stations.updateStation(STATION_A, CNPJ, { active: true });
    }
  });

  // ═══════════════════════════════════════════════════════
  // 4. Chave de API inválida
  // ═══════════════════════════════════════════════════════
  await runTest('4a. Chave inválida na consulta de sessão → 401', async () => {
    const bad = axios.create({ baseURL: BASE_URL, headers: { 'x-api-key': 'wrong_key_123' } });
    try {
      await bad.get(`/cyclecount/stations/${STATION_A}/session`);
      throw new Error('Deveria ter falhado com 401');
    } catch (err) {
      assertError(err, 401, 'INVALID_AUTH');
    }
  });

  await runTest('4b. Chave inválida no webhook → 401', async () => {
    const bad = axios.create({ baseURL: BASE_URL, headers: { 'x-api-key': 'wrong_key_123' } });
    try {
      await bad.post('/cyclecount/webhook', sensorPayload({ session_id: 'sess-x', source: 'sensor-vibracao' }));
      throw new Error('Deveria ter falhado com 401');
    } catch (err) {
      assertError(err, 401, 'INVALID_AUTH');
    }
  });

  // Sessão nova para os testes de evento.
  sessionA = await openSession(STATION_A);

  // ═══════════════════════════════════════════════════════
  // 5/6. Peça válida + contexto obtido da sessão
  // ═══════════════════════════════════════════════════════
  let firstEventId;
  await runTest('5+6. Peça válida → 201 e operadora/OP/etapa vindos da sessão', async () => {
    firstEventId = `${RUN}-cycle-1`;
    const res = await stationClient.post('/cyclecount/webhook', sensorPayload({
      event_id: firstEventId,
      session_id: sessionA,
      source: 'sensor-vibracao',
      cycle_id: 1,
    }));
    assertEqual(res.status, 201, 'status');
    assert(res.data.production_id, 'production_id');
    assert(!('operator_id' in sensorPayload()), 'payload da placa não envia operator_id');

    const event = await prisma.cycleCountEvent.findUnique({
      where: { eventId: firstEventId },
      include: { production: true },
    });
    assertEqual(event.operatorId, OPERATOR_ID, 'operadora da sessão');
    assertEqual(event.opId, OP_ID, 'OP da sessão');
    assertEqual(event.operation, OPERATION, 'etapa da sessão');
    assertEqual(event.stationId, STATION_A, 'station_id');
    assertEqual(event.source, 'sensor-vibracao', 'source');
    assertEqual(event.production.quantidade_pecas, 1, 'quantidade produzida');
    console.log(`   event=${firstEventId}, production=${event.production.id_da_producao}, hora=${event.production.hora_registro}`);
  });

  // ═══════════════════════════════════════════════════════
  // 7. Evento repetido
  // ═══════════════════════════════════════════════════════
  await runTest('7. Evento repetido com o mesmo event_id → 409 sem duplicar', async () => {
    try {
      await stationClient.post('/cyclecount/webhook', sensorPayload({
        event_id: firstEventId,
        session_id: sessionA,
        source: 'sensor-vibracao',
        cycle_id: 1,
      }));
      throw new Error('Deveria ter falhado com 409');
    } catch (err) {
      assertError(err, 409, 'EVENT_ALREADY_PROCESSED');
    }
    const count = await prisma.cycleCountEvent.count({ where: { eventId: firstEventId } });
    assertEqual(count, 1, 'apenas um evento gravado');
  });

  // ═══════════════════════════════════════════════════════
  // 8. Dois eventos simultâneos com o mesmo event_id
  // ═══════════════════════════════════════════════════════
  await runTest('8. Dois eventos simultâneos com o mesmo event_id → 1 produção', async () => {
    const eventId = `${RUN}-race-1`;
    const payload = sensorPayload({
      event_id: eventId,
      session_id: sessionA,
      source: 'sensor-vibracao',
      cycle_id: 2,
    });

    const responses = await Promise.allSettled([
      stationClient.post('/cyclecount/webhook', payload),
      stationClient.post('/cyclecount/webhook', payload),
    ]);

    const ok = responses.filter((r) => r.status === 'fulfilled' && r.value.status === 201).length;
    const duplicate = responses.filter((r) => r.status === 'rejected' && r.reason.response && r.reason.response.status === 409).length;

    assertEqual(ok, 1, 'uma requisição criou produção');
    assertEqual(duplicate, 1, 'a outra recebeu 409');
    const count = await prisma.producao.count({ where: { cycleCountEvent: { eventId } } });
    assertEqual(count, 1, 'uma única produção');
  });

  // ═══════════════════════════════════════════════════════
  // 9. Evento atrasado após queda de internet
  // ═══════════════════════════════════════════════════════
  await runTest('9. Evento atrasado de sessão recém-encerrada → aceito', async () => {
    const sessionId = await openSession(STATION_A);
    await closeActiveSessions(STATION_A); // sessão encerrada agora

    const eventId = `${RUN}-late-1`;
    const res = await stationClient.post('/cyclecount/webhook', sensorPayload({
      event_id: eventId,
      session_id: sessionId,
      source: 'sensor-vibracao',
      cycle_id: 3,
      started_at: iso(-3600),
      ended_at: iso(-3400),
    }));
    assertEqual(res.status, 201, 'status');
    const event = await prisma.cycleCountEvent.findUnique({ where: { eventId } });
    assert(event.productionId, 'produção criada para o evento atrasado');
    console.log(`   Evento atrasado aceito: ${eventId}, production=${event.productionId}`);
  });

  // ═══════════════════════════════════════════════════════
  // 10. Sessão incompatível com a estação
  // ═══════════════════════════════════════════════════════
  await runTest('10. Sessão de outra estação → 409 STATION_SESSION_MISMATCH', async () => {
    const sessionB = await openSession(STATION_B);
    try {
      await stationClient.post('/cyclecount/webhook', sensorPayload({
        event_id: `${RUN}-mismatch-1`,
        station_id: STATION_A,
        session_id: sessionB,
        source: 'sensor-vibracao',
        cycle_id: 1,
      }));
      throw new Error('Deveria ter falhado com 409');
    } catch (err) {
      assertError(err, 409, 'STATION_SESSION_MISMATCH');
    }
  });

  // Sessão A aberta novamente para os testes de ajuste.
  sessionA = await openSession(STATION_A);
  const adjustCycleId = 4;
  const adjustEventId = `${RUN}-cycle-adjust`;

  await runTest('11a. Ciclo base para ajuste → 201', async () => {
    const res = await stationClient.post('/cyclecount/webhook', sensorPayload({
      event_id: adjustEventId,
      session_id: sessionA,
      source: 'sensor-vibracao',
      cycle_id: adjustCycleId,
    }));
    assertEqual(res.status, 201, 'status');
  });

  // ═══════════════════════════════════════════════════════
  // 11. Desconto de retrabalho
  // ═══════════════════════════════════════════════════════
  const adjustmentEventId = `${RUN}-adj-1`;
  await runTest('11b. Ajuste delta -1 → 201 e produção líquida reduzida', async () => {
    const before = await prisma.producao.aggregate({
      where: { id_funcionario: OPERATOR_ID, id_da_op: OP_ID, tipoRegistro: { in: ['cyclecount', 'cyclecount_adjustment'] } },
      _sum: { quantidade_pecas: true },
    });

    const res = await stationClient.post('/cyclecount/webhook', {
      type: 'adjustment',
      event_id: adjustmentEventId,
      station_id: STATION_A,
      session_id: sessionA,
      delta: -1,
      reason: 'retrabalho',
      ref_cycle_id: adjustCycleId,
      at: iso(),
      source: 'sensor-vibracao',
      estabelecimento_cnpj: CNPJ,
    });
    assertEqual(res.status, 201, 'status');
    assertEqual(res.data.delta, -1, 'delta');

    const after = await prisma.producao.aggregate({
      where: { id_funcionario: OPERATOR_ID, id_da_op: OP_ID, tipoRegistro: { in: ['cyclecount', 'cyclecount_adjustment'] } },
      _sum: { quantidade_pecas: true },
    });
    assertEqual(after._sum.quantidade_pecas, before._sum.quantidade_pecas - 1, 'produção líquida caiu 1');

    // O ciclo original continua existindo, com a produção original intacta.
    const original = await prisma.cycleCountEvent.findUnique({
      where: { eventId: adjustEventId },
      include: { production: true },
    });
    assertEqual(original.production.quantidade_pecas, 1, 'produção original preservada');

    const adjustment = await prisma.cycleCountAdjustment.findUnique({ where: { eventId: adjustmentEventId } });
    assertEqual(adjustment.delta, -1, 'delta gravado');
    assertEqual(adjustment.refCycleId, adjustCycleId, 'ref_cycle_id gravado');
    console.log(`   Ajuste ${adjustmentEventId} aplicado; líquido ${before._sum.quantidade_pecas} → ${after._sum.quantidade_pecas}`);
  });

  // ═══════════════════════════════════════════════════════
  // 12. Desconto repetido
  // ═══════════════════════════════════════════════════════
  await runTest('12. Ajuste repetido com o mesmo event_id → 409 sem duplicar', async () => {
    try {
      await stationClient.post('/cyclecount/webhook', {
        type: 'adjustment',
        event_id: adjustmentEventId,
        station_id: STATION_A,
        session_id: sessionA,
        delta: -1,
        reason: 'retrabalho',
        ref_cycle_id: adjustCycleId,
        at: iso(),
        source: 'sensor-vibracao',
        estabelecimento_cnpj: CNPJ,
      });
      throw new Error('Deveria ter falhado com 409');
    } catch (err) {
      assertError(err, 409, 'EVENT_ALREADY_PROCESSED');
    }

    const count = await prisma.cycleCountAdjustment.count({ where: { eventId: adjustmentEventId } });
    assertEqual(count, 1, 'apenas um ajuste gravado');
    const negative = await prisma.producao.count({ where: { quantidade_pecas: -1, tipoRegistro: 'cyclecount_adjustment' } });
    assert(negative >= 1, 'linha de ajuste existe');
  });

  // ═══════════════════════════════════════════════════════
  // 13. Compatibilidade com as câmeras atuais
  // ═══════════════════════════════════════════════════════
  await runTest('13a. Evento de câmera (chave global, formato antigo) → 201', async () => {
    const sessionCamera = await openSession(STATION_A);
    const eventId = `${RUN}-camera-1`;
    const res = await globalClient.post('/cyclecount/webhook', {
      estabelecimento_cnpj: CNPJ,
      event_id: eventId,
      session_id: sessionCamera,
      type: 'cycle',
      cycle_id: 10,
      state: 'CONFIRMED',
      cycle_completed: true,
      started_at: iso(-20),
      ended_at: iso(-5),
      duration_s: 15,
      sewing_time_s: 15,
      confidence: 0.97,
    });
    assertEqual(res.status, 201, 'status');
    assert(res.data.production_id, 'production_id');
  });

  await runTest('13b. Evento summary de câmera (sem cycle_id) → 200', async () => {
    const sessionCamera = await openSession(STATION_A);
    const res = await globalClient.post('/cyclecount/webhook', {
      estabelecimento_cnpj: CNPJ,
      event_id: `${RUN}-camera-summary`,
      session_id: sessionCamera,
      type: 'summary',
    });
    assertEqual(res.status, 200, 'status');
    assertEqual(res.data.state, 'summary', 'state');
  });

  // ═══════════════════════════════════════════════════════
  // 14. cycle_id reiniciando em 1 em outra sessão
  // ═══════════════════════════════════════════════════════
  await runTest('14. cycle_id = 1 em sessão nova → nova produção (não é duplicata)', async () => {
    const session1 = await openSession(STATION_A);
    const evt1 = `${RUN}-restart-1`;
    const res1 = await stationClient.post('/cyclecount/webhook', sensorPayload({
      event_id: evt1,
      session_id: session1,
      source: 'sensor-vibracao',
      cycle_id: 1,
    }));
    assertEqual(res1.status, 201, 'primeira sessão');

    const session2 = await openSession(STATION_A);
    const evt2 = `${RUN}-restart-2`;
    const res2 = await stationClient.post('/cyclecount/webhook', sensorPayload({
      event_id: evt2,
      session_id: session2,
      source: 'sensor-vibracao',
      cycle_id: 1,
    }));
    assertEqual(res2.status, 201, 'segunda sessão com cycle_id 1');
    assert(res1.data.production_id !== res2.data.production_id, 'produções distintas');

    const events = await prisma.cycleCountEvent.findMany({
      where: { eventId: { in: [evt1, evt2] } },
      select: { eventId: true, sessionId: true, cycleId: true },
    });
    assertEqual(events.length, 2, 'dois eventos distintos');
    assertEqual(events.filter((e) => e.cycleId === 1).length, 2, 'ambos com cycle_id 1');
  });

  // ═══════════════════════════════════════════════════════
  // RESULTADOS
  // ═══════════════════════════════════════════════════════
  console.log('\n═══════════════════════════════════════════════════════');
  results.forEach((r) => console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok ? '' : ' -> ' + r.error}`));
  console.log(`Resultados: ${passed}/${total} passaram, ${failed} falharam`);
  console.log('═══════════════════════════════════════════════════════');

  await prisma.$disconnect();
  if (failed > 0) process.exit(1);
}

main().catch(async (err) => {
  console.error('Suíte interrompida:', err);
  try { await prisma.$disconnect(); } catch (_) {}
  process.exit(1);
});
