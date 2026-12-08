const { Prisma } = require('@prisma/client');
const { formatInTimeZone } = require('date-fns-tz');
const prisma = require('../config/prisma');
const config = require('../config/app.config.js');

const BRASIL_TZ = 'America/Sao_Paulo';
const SENSOR_SOURCE = 'sensor-vibracao';

function logCycleEvent(eventId, sessionId, message, level = 'info') {
  const timestamp = new Date().toISOString();
  const logMessage = `[${timestamp}] [CycleCount][Event: ${eventId || 'N/A'}][Session: ${sessionId || 'N/A'}] - ${message}`;
  if (level === 'error') {
    console.error(logMessage);
  } else {
    console.log(logMessage);
  }
}

// ═══════════════════════════════════════════════════════════════
// UTILS
// ═══════════════════════════════════════════════════════════════


function getBrazilDate() {
  const agora = new Date();
  const offsetBrasil = -3;
  const utc = agora.getTime() + agora.getTimezoneOffset() * 60000;
  const brasil = new Date(utc + 3600000 * offsetBrasil);
  return brasil;
}

function getDataInicio() {
  const brasil = getBrazilDate();
  brasil.setHours(0, 0, 0, 0);
  return brasil;
}

function getHoraRegistro(date, includeSeconds) {
  const brasil = date || getBrazilDate();
  const h = String(brasil.getHours()).padStart(2, '0');
  const m = String(brasil.getMinutes()).padStart(2, '0');
  if (includeSeconds) {
    const s = String(brasil.getSeconds()).padStart(2, '0');
    return `${h}:${m}:${s}`;
  }
  return `${h}:${m}`;
}

function getDataReferencia(date) {
  const brasil = date || getBrazilDate();
  brasil.setHours(0, 0, 0, 0);
  return brasil;
}

/**
 * Hora local do Brasil a partir de um instante UTC.
 * Usado pelos eventos da placa, que sempre enviam horários em UTC.
 */
function horaBrasil(dateUtc) {
  return formatInTimeZone(dateUtc, BRASIL_TZ, 'HH:mm:ss');
}

/**
 * Dia de referência (meia-noite local do Brasil) a partir de um instante UTC.
 * Construído com componentes locais, igual ao restante do sistema.
 */
function dataReferenciaBrasil(dateUtc) {
  const [ano, mes, dia] = formatInTimeZone(dateUtc, BRASIL_TZ, 'yyyy-MM-dd').split('-').map(Number);
  return new Date(ano, mes - 1, dia);
}

function normalizarTexto(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function fail(message, statusCode, code) {
  return Object.assign(new Error(message), { statusCode, code });
}

function isUniqueViolation(err) {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
}

/**
 * Executa uma transação curta e repete quando o MySQL recusa o INSERT.
 *
 * Em rajada (várias peças terminando no mesmo segundo), dois INSERTs na
 * Producao disputam o mesmo índice unique: o MySQL devolve deadlock (P2034)
 * ou violação de unique (P2002). Como a transação inteira é desfeita, repetir
 * é seguro e não duplica produção. A repetição acontece FORA da transação,
 * com um segundo de deslocamento, para não prender locks.
 *
 * `fn(tx, { offset })` recebe o deslocamento em segundos para o horário.
 */
async function executarTransacao(fn, { maxAttempts = 40 } = {}) {
  let offset = 0;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await prisma.$transaction((tx) => fn(tx, { offset }), { maxWait: 20000, timeout: 20000 });
    } catch (err) {
      const code = err instanceof Prisma.PrismaClientKnownRequestError ? err.code : null;
      const alvo = String((err && err.meta && err.meta.target) || '');

      // Erros de negócio (evento duplicado etc.) são traduzidos pelos chamadores.
      const colisaoDeHorario = code === 'P2002' && alvo.includes('Producao');
      const deadlock = code === 'P2034';

      if ((!colisaoDeHorario && !deadlock) || attempt === maxAttempts) {
        throw err;
      }

      offset += 1;
      const espera = 10 + Math.floor(Math.random() * 60);
      await new Promise((resolve) => setTimeout(resolve, espera));
    }
  }

  throw fail('Não foi possível reservar um horário de produção para o evento.', 409, 'PRODUCTION_SLOT_BUSY');
}

/**
 * Horário de registro da peça, deslocado em segundos quando o segundo já
 * está ocupado na Producao.
 */
function horarioProducao(base, offset, useBrasil) {
  const candidato = new Date((base || new Date()).getTime() + (offset || 0) * 1000);
  return {
    horaRegistro: useBrasil ? horaBrasil(candidato) : getHoraRegistro(candidato, true),
    dataReferencia: useBrasil
      ? dataReferenciaBrasil(candidato)
      : getDataReferencia(new Date(candidato.getTime())),
  };
}

// ═══════════════════════════════════════════════════════════════
// SESSION MANAGEMENT
// ═══════════════════════════════════════════════════════════════

async function createSession(body, cnpj) {
  const { station_id, operator_id, op_id, operation } = body;

  if (!station_id) {
    throw fail('Campo obrigatório: station_id', 400, 'MISSING_STATION_ID');
  }

  // Validate operator exists
  const funcionario = await prisma.usuarios.findFirst({
    where: { email: operator_id, estabelecimentoCnpj: cnpj },
  });
  if (!funcionario) {
    throw fail('Funcionário não encontrado.', 404, 'OPERATOR_NOT_FOUND');
  }

  // Validate OP exists and belongs to establishment
  const op = await prisma.pecasOP.findFirst({
    where: { id_da_op: Number(op_id), id_Estabelecimento: cnpj },
  });
  if (!op) {
    throw fail('OP não encontrada para este estabelecimento.', 404, 'OP_NOT_FOUND');
  }

  // ── Resolve operation (etapa) with multi-fallback strategy ──
  let operationId = null;

  // Strategy 1: Match by operation description in body
  if (operation) {
    const etapa = await prisma.etapa.findFirst({
      where: {
        descricao: operation,
        id_Estabelecimento: cnpj,
      },
    });
    if (etapa) {
      operationId = etapa.id_da_funcao;
    }
  }

  // Strategy 2: If no match, find first etapa associated with this OP
  if (!operationId) {
    const pecasEtapa = await prisma.pecasEtapas.findFirst({
      where: { id_da_op: Number(op_id) },
      include: { etapa: { select: { id_da_funcao: true, descricao: true } } },
    });
    if (pecasEtapa && pecasEtapa.etapa) {
      operationId = pecasEtapa.etapa.id_da_funcao;
      console.log(`[CycleCount][Session] Stage resolved from OP etapas: id=${operationId}, desc=${pecasEtapa.etapa.descricao}`);
    }
  }

  // Validate OP + etapa relationship if operation was found
  if (operationId) {
    const pecasEtapa = await prisma.pecasEtapas.findUnique({
      where: {
        id_da_op_id_da_funcao: {
          id_da_op: Number(op_id),
          id_da_funcao: operationId,
        },
      },
    });
    if (!pecasEtapa) {
      // Stage exists but is not linked to this OP — warn but don't fail
      console.warn(`[CycleCount][Session] Stage ${operationId} not linked to OP ${op_id}. Session will have null operationId.`);
      operationId = null;
    }
  }

  if (!operationId) {
    console.warn(`[CycleCount][Session] No stage resolved for OP ${op_id} at establishment ${cnpj}. operationId will be null.`);
  }

  const sessionId = `sess-${Date.now()}-${Math.random().toString(36).substring(2, 10)}`;
  const startedAt = new Date();

  // Fecha a sessão aberta da estação e abre a nova na MESMA transação.
  // O índice unique em activeStationKey impede duas sessões abertas na mesma
  // estação mesmo com duas requisições simultâneas.
  const create = () => prisma.$transaction(async (tx) => {
    await tx.cycleCountSession.updateMany({
      where: { stationId: station_id, status: 'active' },
      data: { status: 'closed', endedAt: startedAt, activeStationKey: null },
    });

    return tx.cycleCountSession.create({
      data: {
        sessionId,
        stationId: station_id,
        activeStationKey: station_id,
        estabelecimentoCnpj: cnpj,
        operatorId: operator_id,
        opId: Number(op_id),
        operationId,
        startedAt,
        status: 'active',
      },
    });
  });

  let session;
  try {
    session = await create();
  } catch (err) {
    // Corrida entre duas aberturas para a mesma estação: tenta uma vez mais,
    // agora que a outra transação já liberou o índice.
    if (!isUniqueViolation(err)) throw err;
    logCycleEvent(null, sessionId, 'Corrida ao abrir sessão; repetindo a transação.', 'error');
    session = await create();
  }

  console.log(`[CycleCount][Session] Created: sessionId=${sessionId}, estabelecimento=${cnpj}, station=${station_id}, operator=${operator_id}, op=${op_id}, operationId=${operationId}`);

  return {
    session_id: session.sessionId,
    station_id: session.stationId,
    started_at: session.startedAt,
  };
}

async function closeSession(stationId, cnpj) {
  const session = await prisma.cycleCountSession.findFirst({
    where: { stationId, estabelecimentoCnpj: cnpj, status: 'active' },
  });

  if (!session) {
    throw fail('Sessão ativa não encontrada para esta estação.', 404, 'SESSION_NOT_FOUND');
  }

  const closed = await prisma.cycleCountSession.update({
    where: { id: session.id },
    data: { status: 'closed', endedAt: new Date(), activeStationKey: null },
  });

  return closed;
}

async function getSessions(cnpj) {
  return prisma.cycleCountSession.findMany({
    where: { estabelecimentoCnpj: cnpj },
    orderBy: { startedAt: 'desc' },
    include: {
      operator: { select: { nome: true, email: true } },
      op: { select: { descricao: true } },
      operation: { select: { descricao: true } },
    },
  });
}

async function getSessionByStation(stationId, cnpj) {
  const session = await prisma.cycleCountSession.findFirst({
    where: { stationId, estabelecimentoCnpj: cnpj, status: 'active' },
    include: {
      operator: { select: { nome: true, email: true } },
      op: { select: { descricao: true } },
      operation: { select: { descricao: true } },
    },
  });
  return session;
}

// ═══════════════════════════════════════════════════════════════
// STATION SESSION LOOKUP (placa ESP32)
// ═══════════════════════════════════════════════════════════════

function segundos(minutos) {
  if (minutos === null || minutos === undefined) return 0;
  const valor = Number(minutos);
  if (!Number.isFinite(valor) || valor <= 0) return 0;
  return Number((valor * 60).toFixed(1));
}

/**
 * Resolve a etapa efetiva da sessão. `operationId` pode ser null em sessões
 * antigas; nesse caso cai para a primeira etapa vinculada à OP.
 */
async function resolveSessionStage(session, cnpj) {
  if (session.operationId) {
    const etapa = await prisma.etapa.findFirst({
      where: { id_da_funcao: session.operationId, id_Estabelecimento: cnpj },
    });
    if (etapa) return etapa;
  }

  const pecasEtapa = await prisma.pecasEtapas.findFirst({
    where: { id_da_op: session.opId },
    include: { etapa: true },
  });
  if (pecasEtapa && pecasEtapa.etapa && pecasEtapa.etapa.id_Estabelecimento === cnpj) {
    return pecasEtapa.etapa;
  }

  return null;
}

/**
 * Tempo de referência (por peça) da operadora na etapa, em minutos.
 * Prefere `tempo_por_peca`; senão deriva de tempo_minutos / quantidade.
 */
async function resolveTempoReferenciaMinutos(session, etapaId, cnpj) {
  if (!etapaId) return 0;

  const ref = await prisma.tempoReferencia.findFirst({
    where: {
      estabelecimentoCnpj: cnpj,
      id_funcionario: session.operatorId,
      id_da_funcao: etapaId,
    },
    orderBy: { criadoEm: 'desc' },
  });
  if (!ref) return 0;

  if (Number(ref.tempo_por_peca) > 0) return Number(ref.tempo_por_peca);

  const quantidade = Number(ref.quantidade_ciclos) || Number(ref.quantidade_pecas) || 0;
  if (Number(ref.tempo_minutos) > 0 && quantidade > 0) {
    return Number(ref.tempo_minutos) / quantidade;
  }
  return 0;
}

/**
 * Monta o payload consultado pela placa.
 * Retorna null quando não existe sessão aberta (controlador responde 204).
 */
async function getStationSessionPayload(stationId, cnpj) {
  const session = await prisma.cycleCountSession.findFirst({
    where: { stationId, estabelecimentoCnpj: cnpj, status: 'active' },
    include: {
      operator: { select: { email: true } },
      operation: { select: { descricao: true } },
    },
  });

  if (!session) return null;

  const etapa = await resolveSessionStage(session, cnpj);
  const referenciaMinutos = await resolveTempoReferenciaMinutos(session, etapa ? etapa.id_da_funcao : null, cnpj);

  return {
    session_id: session.sessionId,
    station_id: session.stationId,
    operation: etapa ? etapa.descricao : (session.operation ? session.operation.descricao : null),
    operator_id: session.operatorId,
    // A OP do Linha Tex é identificada por um número inteiro (PecasOP.id_da_op).
    // O rótulo externo estável é `OP-<número>`, formato usado pelo firmware.
    op_id: `OP-${session.opId}`,
    tempo_padrao_s: etapa ? segundos(etapa.tempo_padrao) : 0,
    tempo_referencia_s: segundos(referenciaMinutos),
    estabelecimento_cnpj: session.estabelecimentoCnpj,
  };
}

// ═══════════════════════════════════════════════════════════════
// WEBHOOK EVENT PROCESSING
// ═══════════════════════════════════════════════════════════════

async function resolveStage(eventId, sessionId, opId, cnpj, sessionOperationId, eventOperation) {
  // ── Multi-fallback stage resolution ──
  // Strategy 1: Use session's stored operationId
  if (sessionOperationId) {
    const etapa = await prisma.etapa.findFirst({
      where: {
        id_da_funcao: sessionOperationId,
        id_Estabelecimento: cnpj,
      },
    });
    if (etapa) {
      logCycleEvent(eventId, sessionId, `Stage resolved from session: stageId=${etapa.id_da_funcao}, operation=${etapa.descricao}`);
      return etapa;
    }
  }

  // Strategy 2: Try to match by event's operation description
  if (eventOperation) {
    const etapa = await prisma.etapa.findFirst({
      where: {
        descricao: eventOperation,
        id_Estabelecimento: cnpj,
      },
    });
    if (etapa) {
      logCycleEvent(eventId, sessionId, `Stage resolved from event operation name: stageId=${etapa.id_da_funcao}, operation=${etapa.descricao}`);
      return etapa;
    }
  }

  // Strategy 3: Find first etapa associated with this OP via PecasEtapas
  const pecasEtapa = await prisma.pecasEtapas.findFirst({
    where: { id_da_op: Number(opId) },
    include: { etapa: true },
  });
  if (pecasEtapa && pecasEtapa.etapa) {
    const etapa = pecasEtapa.etapa;
    // Verify the etapa belongs to the same establishment
    if (etapa.id_Estabelecimento === cnpj) {
      logCycleEvent(eventId, sessionId, `Stage resolved from OP etapas: stageId=${etapa.id_da_funcao}, operation=${etapa.descricao}`);
      return etapa;
    }
  }

  // No stage found
  logCycleEvent(eventId, sessionId, `Session context incomplete: operationId=${sessionOperationId}, eventOperation=${eventOperation}. No stage could be resolved for OP ${opId} at establishment ${cnpj}.`, 'error');
  return null;
}

/**
 * Valida a estação de um evento enviado pela placa (ESP32).
 * Só é chamado para eventos de sensor; as câmeras seguem sem cadastro.
 */
async function validateSensorStation({ eventId, sessionId, stationId, cnpj, authenticatedStation }) {
  if (!stationId) {
    logCycleEvent(eventId, sessionId, 'Evento de sensor sem station_id', 'error');
    throw fail('Campo obrigatório para eventos de sensor: station_id', 400, 'MISSING_STATION_ID');
  }

  const station = authenticatedStation || await prisma.cycleCountStation.findUnique({ where: { stationId } });

  if (!station) {
    logCycleEvent(eventId, sessionId, `Estação não cadastrada: station_id=${stationId}`, 'error');
    throw fail('Estação não encontrada. Cadastre a estação no Linha Tex.', 404, 'STATION_NOT_FOUND');
  }

  if (station.stationId !== stationId) {
    logCycleEvent(eventId, sessionId, `Chave da estação ${station.stationId} usada para a estação ${stationId}`, 'error');
    throw fail('A API Key não pertence a esta estação.', 403, 'STATION_KEY_MISMATCH');
  }

  if (station.estabelecimentoCnpj !== cnpj) {
    logCycleEvent(eventId, sessionId, `Estação ${stationId} pertence a outro estabelecimento (${station.estabelecimentoCnpj})`, 'error');
    throw fail('A estação informada não pertence a este estabelecimento.', 400, 'STATION_ESTABLISHMENT_MISMATCH');
  }

  if (station.status !== 'active') {
    logCycleEvent(eventId, sessionId, `Estação inativa: station_id=${stationId}`, 'error');
    throw fail('Estação desativada. Ative a estação no Linha Tex.', 403, 'STATION_INACTIVE');
  }

  return station;
}

/**
 * Carrega a sessão do evento e valida estação/estabelecimento.
 *
 * `isSensor`: para a placa, um evento atrasado de uma sessão encerrada há
 * pouco tempo continua valendo (fila offline). Para as câmeras o
 * comportamento antigo é mantido (SESSION_NOT_ACTIVE).
 */
async function loadSessionForEvent({ eventId, sessionId: sid, cnpj, stationId, isSensor }) {
  const session = await prisma.cycleCountSession.findFirst({
    where: { sessionId: sid, estabelecimentoCnpj: cnpj },
  });

  if (!session) {
    logCycleEvent(eventId, sid, 'Session not found in database', 'error');
    throw fail('Sessão do CycleCount não encontrada.', 404, 'SESSION_NOT_FOUND');
  }

  if (isSensor && stationId && session.stationId !== stationId) {
    logCycleEvent(eventId, sid, `Sessão pertence à estação ${session.stationId}, evento veio da estação ${stationId}`, 'error');
    throw fail('A sessão não pertence à estação informada.', 409, 'STATION_SESSION_MISMATCH');
  }

  if (session.status !== 'active') {
    const endedAtMs = session.endedAt ? session.endedAt.getTime() : null;
    const dentroDaJanela = isSensor
      && session.status === 'closed'
      && endedAtMs !== null
      && (Date.now() - endedAtMs) <= config.cyclecount.closedSessionGraceMs;

    if (!dentroDaJanela) {
      logCycleEvent(eventId, sid, `Session is not active (status: ${session.status})`, 'error');
      throw fail('Sessão não está ativa.', 400, 'SESSION_NOT_ACTIVE');
    }

    logCycleEvent(eventId, sid, `Evento atrasado aceito: sessão encerrada em ${session.endedAt.toISOString()} (dentro da janela de tolerância)`);
  }

  return session;
}

async function processCycleEvent(body, cnpj, rawPayload, opts = {}) {
  const {
    event_id,
    session_id,
    type,
    cycle_id,
    state,
    cycle_completed,
    started_at,
    ended_at,
    confidence,
    duration_s,
    sewing_time_s,
    source,
    estabelecimento_cnpj,
    // body fields that may be sent but session context takes precedence
    operator_id: bodyOperatorId,
    op_id: bodyOpId,
    operation: bodyOperation,
    station_id: bodyStationId,
  } = body;

  const authenticatedStation = opts.station || null;
  const isSensor = source === SENSOR_SOURCE || opts.apiKeyType === 'station';

  // ── 1. Validate universally required fields ──
  if (!event_id) {
    throw fail('Campo obrigatório: event_id', 400, 'MISSING_EVENT_ID');
  }
  if (!session_id) {
    logCycleEvent(event_id, null, 'Missing session_id', 'error');
    throw fail('Campo obrigatório: session_id', 400, 'MISSING_SESSION_ID');
  }
  if (!type) {
    logCycleEvent(event_id, session_id, 'Missing type', 'error');
    throw fail('Campo obrigatório: type', 400, 'MISSING_TYPE');
  }

  logCycleEvent(event_id, session_id, `[Type: ${type}][Source: ${source || 'cyclecount'}] Processing event. State: ${state}, Completed: ${cycle_completed}`);

  // ── 2. Validate and normalize establishment ──
  const eventoCnpj = estabelecimento_cnpj || cnpj;
  if (eventoCnpj && eventoCnpj !== cnpj) {
    logCycleEvent(event_id, session_id, `CNPJ mismatch: event has ${eventoCnpj}, request context has ${cnpj}`, 'error');
    throw fail('estabelecimento_cnpj do evento não corresponde ao contexto da requisição.', 400, 'CNPJ_MISMATCH');
  }

  // ── 3. Station validation (sensor only) ──
  if (isSensor) {
    await validateSensorStation({
      eventId: event_id,
      sessionId: session_id,
      stationId: bodyStationId,
      cnpj,
      authenticatedStation,
    });
  }

  // ── 4. Validate type-specific required fields ──
  if (type === 'cycle') {
    if (cycle_id === undefined || cycle_id === null) {
      logCycleEvent(event_id, session_id, 'Missing cycle_id for cycle event', 'error');
      throw fail('Campo obrigatório para evento cycle: cycle_id', 400, 'MISSING_CYCLE_ID');
    }
    if (!state) {
      logCycleEvent(event_id, session_id, 'Missing state for cycle event', 'error');
      throw fail('Campo obrigatório para evento cycle: state', 400, 'MISSING_STATE');
    }
    if (cycle_completed === undefined || cycle_completed === null) {
      logCycleEvent(event_id, session_id, 'Missing cycle_completed for cycle event', 'error');
      throw fail('Campo obrigatório para evento cycle: cycle_completed', 400, 'MISSING_CYCLE_COMPLETED');
    }
  } else if (type === 'summary') {
    // summary events do not require cycle_id, state, or cycle_completed
    // They are informational/aggregation events — no stage validation needed
    logCycleEvent(event_id, session_id, 'Summary event received — no cycle validation needed');
  } else {
    // Unknown type: accept but log warning (tolerant to future types)
    logCycleEvent(event_id, session_id, `Unknown event type: ${type} — accepting with basic validation only`);
  }

  // ── 5. Idempotency check ──
  const existingEvent = await prisma.cycleCountEvent.findUnique({
    where: { eventId: event_id },
  });

  if (existingEvent) {
    logCycleEvent(event_id, session_id, `Duplicate event ignored: eventId=${event_id}`);
    throw fail('Evento já processado.', 409, 'EVENT_ALREADY_PROCESSED');
  }

  // ── 6. Validate session ──
  const session = await loadSessionForEvent({
    eventId: event_id,
    sessionId: session_id,
    cnpj,
    stationId: bodyStationId,
    isSensor,
  });

  logCycleEvent(event_id, session_id, `Session found: sessionId=${session.sessionId}, estabelecimento=${session.estabelecimentoCnpj}, operator=${session.operatorId}, op=${session.opId}, operationId=${session.operationId}`);

  // ── 7. Use session context as source of truth ──
  const operatorId = session.operatorId;
  const opId = session.opId;

  // ── 8. Validate operator exists ──
  const funcionario = await prisma.usuarios.findFirst({
    where: { email: operatorId, estabelecimentoCnpj: cnpj },
  });
  if (!funcionario) {
    logCycleEvent(event_id, session_id, `Operator ${operatorId} not found in establishment`, 'error');
    throw fail('Funcionário da sessão não encontrado no estabelecimento.', 404, 'OPERATOR_NOT_FOUND');
  }

  // ── 9. Validate OP exists ──
  const op = await prisma.pecasOP.findFirst({
    where: { id_da_op: Number(opId), id_Estabelecimento: cnpj },
  });
  if (!op) {
    logCycleEvent(event_id, session_id, `OP ${opId} not found in establishment`, 'error');
    throw fail('OP da sessão não encontrada no estabelecimento.', 404, 'OP_NOT_FOUND');
  }

  // ── 10. Resolve stage — summary events skip stage validation ──
  let etapa = null;

  if (type === 'summary') {
    // Summary events are informational — stage is not required
    logCycleEvent(event_id, session_id, 'Summary event — stage validation skipped');
  } else {
    // Cycle events (and unknown types) require a valid stage
    etapa = await resolveStage(event_id, session_id, opId, cnpj, session.operationId, bodyOperation);
    if (!etapa) {
      throw fail('Etapa da sessão não encontrada no estabelecimento.', 404, 'STAGE_NOT_FOUND');
    }
  }

  // ── 11. Validate OP + etapa relationship (only for cycle events with resolved stage) ──
  if (etapa) {
    const pecasEtapa = await prisma.pecasEtapas.findUnique({
      where: {
        id_da_op_id_da_funcao: {
          id_da_op: Number(opId),
          id_da_funcao: etapa.id_da_funcao,
        },
      },
    });
    if (!pecasEtapa) {
      logCycleEvent(event_id, session_id, `Etapa ${etapa.id_da_funcao} (${etapa.descricao}) not associated with OP ${opId}`, 'error');
      throw fail('Etapa não está associada a esta OP.', 400, 'OP_STAGE_MISMATCH');
    }
  }

  // ── 12. Determine if production should be created ──
  const shouldCreateProduction = type === 'cycle' && state === 'CONFIRMED' && cycle_completed === true;

  // ── 13. Transactional: create event + optionally create production ──
  const result = await executarTransacao(async (tx, ctx) => {
    const startedAtDate = started_at ? new Date(started_at) : new Date();
    const endedAtDate = ended_at ? new Date(ended_at) : null;

    if (Number.isNaN(startedAtDate.getTime()) || (endedAtDate && Number.isNaN(endedAtDate.getTime()))) {
      throw fail('Horários inválidos em started_at/ended_at. Use ISO 8601 em UTC.', 400, 'INVALID_TIMESTAMP');
    }

    let cycleEvent;
    try {
      cycleEvent = await tx.cycleCountEvent.create({
        data: {
          eventId: event_id,
          sessionId: session_id,
          stationId: session.stationId,
          operatorId,
          opId: Number(opId),
          operation: etapa ? etapa.descricao : (type || null),
          cycleId: cycle_id !== undefined ? Number(cycle_id) : null,
          state: state || type,
          cycleCompleted: cycle_completed === true,
          startedAt: startedAtDate,
          endedAt: endedAtDate,
          confidence: confidence !== undefined ? confidence : null,
          durationS: duration_s !== undefined ? duration_s : null,
          sewingTimeS: sewing_time_s !== undefined ? sewing_time_s : null,
          source: source || 'cyclecount',
          rawPayload: rawPayload || undefined,
          processedAt: new Date(),
        },
      });
    } catch (err) {
      // Corrida entre duas requisições com o mesmo event_id.
      if (isUniqueViolation(err)) {
        logCycleEvent(event_id, session_id, 'Duplicate event detected at insert time (concurrent request)', 'error');
        throw fail('Evento já processado.', 409, 'EVENT_ALREADY_PROCESSED');
      }
      throw err;
    }

    let production = null;

    if (shouldCreateProduction && etapa) {
      const productionDate = endedAtDate || new Date();
      const dataInicio = isSensor ? dataReferenciaBrasil(productionDate) : getDataInicio();
      const { horaRegistro, dataReferencia } = horarioProducao(productionDate, ctx.offset, isSensor);

      production = await tx.producao.create({
        data: {
          quantidade_pecas: 1,
          id_Estabelecimento: cnpj,
          id_da_op: Number(opId),
          id_funcionario: operatorId,
          id_da_funcao: etapa.id_da_funcao,
          data_inicio: dataInicio,
          hora_registro: horaRegistro,
          dataReferencia,
          tipoRegistro: 'cyclecount',
          tempo_produzido: duration_s ? duration_s / 60 : 60,
          cycleCountEventId: cycleEvent.id,
        },
      });

      await tx.cycleCountEvent.update({
        where: { id: cycleEvent.id },
        data: { productionId: production.id_da_producao },
      });

      logCycleEvent(event_id, session_id, `Cycle accepted: eventId=${event_id}, cycleId=${cycle_id}, productionId=${production.id_da_producao}, hora=${production.hora_registro}`);
    } else if (type === 'summary') {
      logCycleEvent(event_id, session_id, `Summary accepted: eventId=${event_id}`);
    } else {
      logCycleEvent(event_id, session_id, `Event stored: eventId=${event_id}. No production (type: ${type}, state: ${state}, completed: ${cycle_completed})`);
    }

    return { cycleEvent, production };
  });

  return result;
}

/**
 * Ajuste (desconto de retrabalho) enviado pela placa.
 *
 * - Idempotência pelo `event_id` do ajuste (unique em CycleCountAdjustment).
 * - Localiza o ciclo original por sessão + cycle_id (o cycle_id reinicia a
 *   cada sessão, então nunca é usado isoladamente).
 * - Cria uma linha de Producao negativa; o registro original do ciclo não é
 *   alterado nem apagado.
 */
async function processAdjustmentEvent(body, cnpj, rawPayload, opts = {}) {
  const {
    event_id,
    session_id,
    station_id,
    delta,
    reason,
    ref_cycle_id,
    at,
    source,
    estabelecimento_cnpj,
  } = body;

  if (!event_id) throw fail('Campo obrigatório: event_id', 400, 'MISSING_EVENT_ID');
  if (!session_id) throw fail('Campo obrigatório: session_id', 400, 'MISSING_SESSION_ID');

  logCycleEvent(event_id, session_id, `[Type: adjustment] Processing adjustment. delta=${delta}, ref_cycle_id=${ref_cycle_id}`);

  const eventoCnpj = estabelecimento_cnpj || cnpj;
  if (eventoCnpj && eventoCnpj !== cnpj) {
    throw fail('estabelecimento_cnpj do evento não corresponde ao contexto da requisição.', 400, 'CNPJ_MISMATCH');
  }

  if (delta === undefined || delta === null || delta === '') {
    throw fail('Campo obrigatório para evento adjustment: delta', 400, 'MISSING_DELTA');
  }
  if (Number(delta) !== -1) {
    throw fail('delta inválido. Nesta versão é aceito apenas o desconto de uma peça (delta: -1).', 400, 'UNSUPPORTED_DELTA');
  }
  if (ref_cycle_id === undefined || ref_cycle_id === null || ref_cycle_id === '') {
    throw fail('Campo obrigatório para evento adjustment: ref_cycle_id', 400, 'MISSING_REF_CYCLE_ID');
  }
  if (Number.isNaN(Number(ref_cycle_id))) {
    throw fail('ref_cycle_id deve ser um número.', 400, 'INVALID_REF_CYCLE_ID');
  }

  const authenticatedStation = opts.station || null;
  await validateSensorStation({
    eventId: event_id,
    sessionId: session_id,
    stationId: station_id,
    cnpj,
    authenticatedStation,
  });

  const existing = await prisma.cycleCountAdjustment.findUnique({ where: { eventId: event_id } });
  if (existing) {
    logCycleEvent(event_id, session_id, `Duplicate adjustment ignored: eventId=${event_id}`);
    throw fail('Ajuste já processado.', 409, 'EVENT_ALREADY_PROCESSED');
  }

  const session = await loadSessionForEvent({
    eventId: event_id,
    sessionId: session_id,
    cnpj,
    stationId: station_id,
    isSensor: true,
  });

  const refEvent = await prisma.cycleCountEvent.findFirst({
    where: {
      sessionId: session.sessionId,
      cycleId: Number(ref_cycle_id),
      opId: session.opId,
    },
    orderBy: { createdAt: 'desc' },
    include: { production: true },
  });

  if (!refEvent) {
    logCycleEvent(event_id, session_id, `Ciclo de referência não encontrado: cycle_id=${ref_cycle_id}`, 'error');
    throw fail('Ciclo de referência não encontrado nesta sessão.', 404, 'REF_CYCLE_NOT_FOUND');
  }

  if (!refEvent.production) {
    logCycleEvent(event_id, session_id, `Ciclo ${ref_cycle_id} não gerou produção; desconto recusado`, 'error');
    throw fail('O ciclo de referência não possui produção para descontar.', 400, 'NO_PRODUCTION');
  }

  const atDate = at ? new Date(at) : new Date();
  if (Number.isNaN(atDate.getTime())) {
    throw fail('Campo at inválido. Use ISO 8601 em UTC.', 400, 'INVALID_TIMESTAMP');
  }

  const result = await executarTransacao(async (tx, ctx) => {
    let adjustment;
    try {
      adjustment = await tx.cycleCountAdjustment.create({
        data: {
          eventId: event_id,
          cycleCountEventId: refEvent.id,
          sessionId: session.sessionId,
          stationId: station_id,
          refCycleId: Number(ref_cycle_id),
          delta: Number(delta),
          reason: reason || null,
          user: session.operatorId,
          source: source || SENSOR_SOURCE,
          rawPayload: rawPayload || undefined,
        },
      });
    } catch (err) {
      if (isUniqueViolation(err)) {
        logCycleEvent(event_id, session_id, 'Duplicate adjustment detected at insert time (concurrent request)', 'error');
        throw fail('Ajuste já processado.', 409, 'EVENT_ALREADY_PROCESSED');
      }
      throw err;
    }

    const { horaRegistro, dataReferencia } = horarioProducao(atDate, ctx.offset, true);
    const adjustmentProd = await tx.producao.create({
      data: {
        quantidade_pecas: Number(delta),
        id_Estabelecimento: cnpj,
        id_da_op: refEvent.opId,
        id_funcionario: refEvent.operatorId,
        id_da_funcao: refEvent.production.id_da_funcao,
        data_inicio: dataReferencia,
        hora_registro: horaRegistro,
        dataReferencia,
        tipoRegistro: 'cyclecount_adjustment',
        tempo_produzido: 0,
      },
    });

    logCycleEvent(event_id, session_id, `Ajuste aceito: delta=${delta}, ciclo=${ref_cycle_id}, producaoAjuste=${adjustmentProd.id_da_producao}`);

    return { adjustment, production: adjustmentProd };
  });

  return result;
}

/**
 * Ponto único de entrada do webhook: decide pelo `type` do evento.
 * Mantém o caminho das câmeras intacto e adiciona o do sensor.
 */
async function processWebhookEvent(body, cnpj, rawPayload, opts = {}) {
  const type = body && body.type;

  if (type === 'adjustment') {
    return { kind: 'adjustment', ...(await processAdjustmentEvent(body, cnpj, rawPayload, opts)) };
  }

  return { kind: 'event', ...(await processCycleEvent(body, cnpj, rawPayload, opts)) };
}

async function getEvents(cnpj, filters = {}) {
  const where = {};
  if (filters.session_id) where.sessionId = filters.session_id;
  if (filters.state) where.state = filters.state;
  if (filters.operator_id) where.operatorId = filters.operator_id;

  return prisma.cycleCountEvent.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: filters.limit || 100,
    include: {
      production: {
        select: {
          id_da_producao: true,
          quantidade_pecas: true,
          hora_registro: true,
          tipoRegistro: true,
        },
      },
    },
  });
}

async function adjustCycleEvent(eventId, delta, reason, user, cnpj) {
  const event = await prisma.cycleCountEvent.findUnique({
    where: { eventId: eventId },
    include: { production: true },
  });

  if (!event) {
    throw fail('Evento não encontrado.', 404, 'EVENT_NOT_FOUND');
  }

  if (!event.production) {
    throw fail('Evento não possui produção associada.', 400, 'NO_PRODUCTION');
  }

  const result = await prisma.$transaction(async (tx) => {
    // Create adjustment record
    const adjustment = await tx.cycleCountAdjustment.create({
      data: {
        cycleCountEventId: event.id,
        sessionId: event.sessionId,
        stationId: event.stationId,
        refCycleId: event.cycleId,
        delta: Number(delta),
        reason: reason || null,
        user: user || null,
        source: 'manual',
      },
    });

    // Create an adjustment production record (negative or positive delta)
    const { horaRegistro, dataReferencia } = horarioProducao(new Date(), 0, true);
    const adjustmentProd = await tx.producao.create({
      data: {
        quantidade_pecas: Number(delta),
        id_Estabelecimento: cnpj,
        id_da_op: event.opId,
        id_funcionario: event.operatorId,
        id_da_funcao: event.production.id_da_funcao,
        data_inicio: dataReferencia,
        hora_registro: horaRegistro,
        dataReferencia,
        tipoRegistro: 'cyclecount_adjustment',
        tempo_produzido: 0,
      },
    });

    return { adjustment, adjustmentProd };
  });

  return result;
}

// ═══════════════════════════════════════════════════════════════
// HEALTH ENDPOINTS
// ═══════════════════════════════════════════════════════════════

async function getHealth() {
  return {
    status: 'ok',
    timestamp: new Date().toISOString(),
  };
}

async function getStationHealth(stationId, cnpj) {
  const session = await prisma.cycleCountSession.findFirst({
    where: { stationId, estabelecimentoCnpj: cnpj, status: 'active' },
  });

  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const eventsLastHour = await prisma.cycleCountEvent.count({
    where: {
      stationId,
      createdAt: { gte: oneHourAgo },
    },
  });

  return {
    station_id: stationId,
    session_open: !!session,
    events_last_hour: eventsLastHour,
    timestamp: new Date().toISOString(),
  };
}

module.exports = {
  createSession,
  closeSession,
  getSessions,
  getSessionByStation,
  getStationSessionPayload,
  processCycleEvent,
  processAdjustmentEvent,
  processWebhookEvent,
  getEvents,
  adjustCycleEvent,
  getHealth,
  getStationHealth,
};
