// Cliente Prisma único do backend: um só pool de conexões para todo o servidor.
// Antes, cada módulo criava seu próprio PrismaClient (um pool por módulo) e o
// MySQL ficava com dezenas de conexões abertas em repouso.
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

module.exports = prisma;
