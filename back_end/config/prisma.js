// Cliente Prisma único do backend: um só pool de conexões para todo o servidor.
// Antes, cada módulo criava seu próprio PrismaClient (um pool por módulo) e o
// MySQL ficava com dezenas de conexões abertas em repouso.
require('dotenv').config();
const { PrismaClient } = require('@prisma/client');

// Acrescenta os parâmetros do pool na DATABASE_URL quando ainda não existirem.
// Assim o pool fica com um limite fixo e um tempo de espera definido, mesmo que
// o .env do servidor só tenha a URL base.
function urlComPool(baseUrl) {
  if (!baseUrl) return baseUrl;
  let url = baseUrl;
  const limite = process.env.PRISMA_CONNECTION_LIMIT || '10';
  const espera = process.env.PRISMA_POOL_TIMEOUT || '20';
  const sep = url.includes('?') ? '&' : '?';
  if (!/[?&]connection_limit=/.test(url)) url += `${sep}connection_limit=${limite}`;
  if (!/[?&]pool_timeout=/.test(url)) url += `${url.includes('?') ? '&' : '?'}pool_timeout=${espera}`;
  return url;
}

const urlPool = urlComPool(process.env.DATABASE_URL);
const prisma = urlPool
  ? new PrismaClient({ datasourceUrl: urlPool })
  : new PrismaClient();

// Abre as conexões do pool no boot do servidor. O Prisma abre conexões sob
// demanda; cada conexão nova gasta o handshake TLS (~0,8 s com o banco na
// Aiven). Aquecer no boot evita esse custo no meio dos requests.
async function aquecerPool(quantidade) {
  const total = Math.max(1, Number(quantidade || process.env.PRISMA_WARMUP_CONEXOES || 10));
  const inicio = Date.now();
  await prisma.$connect();
  // Uma única onda: menos handshakes TLS em bancos remotos (Aiven), mantendo
  // o pool aquecido sem atrasar o boot com uma segunda rodada redundante.
  await Promise.all(
    Array.from({ length: total }, () => prisma.$queryRawUnsafe('SELECT 1 AS x'))
  );
  return Date.now() - inicio;
}

prisma.aquecerPool = aquecerPool;

module.exports = prisma;
