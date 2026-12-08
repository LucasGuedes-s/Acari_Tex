const crypto = require('crypto');
const prisma = require('../config/prisma');

// ═══════════════════════════════════════════════════════════════
// Cadastro e autenticação das estações (placas ESP32)
//
// Cada estação tem uma chave própria. A chave em texto puro só existe
// no momento da criação/rotação: o banco guarda apenas o hash SHA-256
// (a chave tem 192 bits de entropia, então o hash é seguro e permite
// busca direta pelo índice unique). O `apiKeyHint` serve só para
// identificação visual no painel.
// ═══════════════════════════════════════════════════════════════

const KEY_PREFIX = 'stk_';
const KEY_BYTES = 24; // 48 caracteres hex

function hashApiKey(apiKey) {
  return crypto.createHash('sha256').update(String(apiKey)).digest('hex');
}

function generateStationApiKey() {
  const plain = `${KEY_PREFIX}${crypto.randomBytes(KEY_BYTES).toString('hex')}`;
  return {
    plain,
    hash: hashApiKey(plain),
    hint: plain.slice(0, 12),
  };
}

function serializeStation(station) {
  if (!station) return null;
  return {
    station_id: station.stationId,
    name: station.name,
    estabelecimento_cnpj: station.estabelecimentoCnpj,
    status: station.status,
    api_key_hint: station.apiKeyHint,
    last_seen_at: station.lastSeenAt,
    created_at: station.createdAt,
    updated_at: station.updatedAt,
  };
}

function fail(message, statusCode, code) {
  return Object.assign(new Error(message), { statusCode, code });
}

function normalizeStationId(value) {
  return String(value || '').trim();
}

function validateStationId(stationId) {
  if (!stationId) {
    throw fail('Campo obrigatório: station_id', 400, 'MISSING_STATION_ID');
  }
  if (!/^[A-Za-z0-9._:-]{3,64}$/.test(stationId)) {
    throw fail(
      'station_id inválido. Use de 3 a 64 caracteres: letras, números, ponto, hífen, dois-pontos ou sublinhado.',
      400,
      'INVALID_STATION_ID'
    );
  }
}

async function createStation(body, cnpj) {
  const stationId = normalizeStationId(body.station_id);
  const name = String(body.name || body.nome || '').trim();
  validateStationId(stationId);

  if (!name) {
    throw fail('Campo obrigatório: name', 400, 'MISSING_NAME');
  }

  const estabelecimento = await prisma.estabelecimento.findUnique({ where: { cnpj } });
  if (!estabelecimento) {
    throw fail('Estabelecimento não encontrado.', 404, 'ESTABLISHMENT_NOT_FOUND');
  }

  const existing = await prisma.cycleCountStation.findUnique({ where: { stationId } });
  if (existing) {
    throw fail('Já existe uma estação cadastrada com este station_id.', 409, 'STATION_ALREADY_EXISTS');
  }

  const key = generateStationApiKey();
  const status = body.active === false || body.status === 'inactive' ? 'inactive' : 'active';

  const station = await prisma.cycleCountStation.create({
    data: {
      stationId,
      name,
      estabelecimentoCnpj: cnpj,
      apiKeyHash: key.hash,
      apiKeyHint: key.hint,
      status,
    },
  });

  console.log(`[CycleCount][Station] Criada station_id=${station.stationId}, estabelecimento=${cnpj}, status=${status}`);

  // A chave em texto puro é devolvida UMA única vez.
  return { station: serializeStation(station), api_key: key.plain };
}

async function listStations(cnpj) {
  const stations = await prisma.cycleCountStation.findMany({
    where: { estabelecimentoCnpj: cnpj },
    orderBy: { stationId: 'asc' },
  });
  return stations.map(serializeStation);
}

async function updateStation(stationIdRaw, cnpj, body) {
  const stationId = normalizeStationId(stationIdRaw);
  const station = await prisma.cycleCountStation.findFirst({
    where: { stationId, estabelecimentoCnpj: cnpj },
  });
  if (!station) {
    throw fail('Estação não encontrada.', 404, 'STATION_NOT_FOUND');
  }

  const data = {};

  if (body.name !== undefined || body.nome !== undefined) {
    const name = String(body.name ?? body.nome).trim();
    if (!name) throw fail('name não pode ser vazio.', 400, 'INVALID_NAME');
    data.name = name;
  }

  if (body.status !== undefined) {
    if (!['active', 'inactive'].includes(body.status)) {
      throw fail('status deve ser "active" ou "inactive".', 400, 'INVALID_STATUS');
    }
    data.status = body.status;
  } else if (body.active !== undefined) {
    data.status = body.active ? 'active' : 'inactive';
  }

  let newKey = null;
  if (body.rotate_key === true || body.rotate_key === 'true') {
    newKey = generateStationApiKey();
    data.apiKeyHash = newKey.hash;
    data.apiKeyHint = newKey.hint;
  }

  const updated = await prisma.cycleCountStation.update({
    where: { id: station.id },
    data,
  });

  console.log(`[CycleCount][Station] Atualizada station_id=${updated.stationId}, status=${updated.status}, rotacionouChave=${!!newKey}`);

  return { station: serializeStation(updated), api_key: newKey ? newKey.plain : undefined };
}

/**
 * Autentica uma chave de estação. Retorna a estação (ativa ou não) para que o
 * chamador decida o código HTTP correto, ou null se a chave não existe.
 */
async function findStationByApiKey(apiKey) {
  if (!apiKey || typeof apiKey !== 'string' || !apiKey.startsWith(KEY_PREFIX)) {
    return null;
  }
  return prisma.cycleCountStation.findUnique({
    where: { apiKeyHash: hashApiKey(apiKey) },
  });
}

async function touchStation(stationDbId) {
  // Fire-and-forget: só para observabilidade (última comunicação da placa).
  prisma.cycleCountStation
    .update({ where: { id: stationDbId }, data: { lastSeenAt: new Date() } })
    .catch((err) => console.error(`[CycleCount][Station] Falha ao atualizar lastSeenAt (id=${stationDbId}):`, err.message));
}

module.exports = {
  KEY_PREFIX,
  hashApiKey,
  generateStationApiKey,
  serializeStation,
  createStation,
  listStations,
  updateStation,
  findStationByApiKey,
  touchStation,
};
