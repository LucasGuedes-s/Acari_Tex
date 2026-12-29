/**
 * resumoDiarioService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Agregação diária da produção por profissional, etapa e OP.
 *
 * A Inteligência Produtiva lê estes resumos em vez de carregar toda a tabela
 * Producao a cada requisição. Cada dia é agregado uma vez e marcado em
 * ResumoDiarioSync; o dia de hoje é reagregado a cada leitura porque ainda
 * recebe lançamentos.
 */

const prisma = require('../config/prisma')
const {
  dateToSP,
  diaDaProducao,
  resolverSAMPorProducao,
  agruparReferenciasPorEtapa,
  tempoTrabalhadoDoLancamento,
  removerProducoesDuplicadas,
  rangeConsultaAmpliada,
} = require('../utils/producaoCalculos')

function somarDias(diaISO, dias) {
  const [ano, mes, dia] = String(diaISO).split('-').map(Number)
  const data = new Date(Date.UTC(ano, mes - 1, dia))
  data.setUTCDate(data.getUTCDate() + dias)
  return data.toISOString().slice(0, 10)
}

function listaDeDias(inicio, fim) {
  const dias = []
  for (let dia = inicio; dia <= fim; dia = somarDias(dia, 1)) dias.push(dia)
  return dias
}

// Minutos desde 00:00 a partir de "HH:MM" ou do número de horas.
function minutosDaHora(valor) {
  if (valor == null || valor === '') return null
  if (typeof valor === 'number' && Number.isFinite(valor)) {
    return Math.max(0, Math.min(24 * 60, Math.round(valor * 60)))
  }
  const match = String(valor).trim().match(/^(\d{1,2}):(\d{2})/)
  if (!match) return null
  const horas = Number(match[1])
  const minutos = Number(match[2])
  if (horas < 0 || horas > 24 || minutos < 0 || minutos > 59) return null
  return horas * 60 + minutos
}

function minutosDaProducao(prod) {
  return minutosDaHora(prod?.hora_registro) ?? minutosDaHora(prod?.horaNumero)
}

// Agrega lançamentos já deduplicados em linhas diárias.
function agregarProducoes(producoes, referenciasPorEtapa) {
  const grupos = new Map()
  for (const prod of producoes) {
    const quantidade = Number(prod.quantidade_pecas) || 0
    if (quantidade <= 0) continue
    const email = prod.id_funcionario
    const etapaId = prod.id_da_funcao
    if (!email || etapaId == null) continue
    const dia = diaDaProducao(prod.data_inicio)
    if (!dia) continue
    const tempoPadrao = Number(prod.producao_etapa?.tempo_padrao) || 0
    const samRes = resolverSAMPorProducao({
      refs: referenciasPorEtapa.get(etapaId) || [],
      funcionarioEmail: email,
      idOp: prod.id_da_op,
      dataProducao: dia,
      tempoPadrao,
      usarMenorTempo: true,
    })
    const sam = Number(samRes?.tempo) || 0
    if (sam <= 0) continue
    const tempo = tempoTrabalhadoDoLancamento(prod)
    const minuto = minutosDaProducao(prod)
    const chave = `${dia}|${email}|${etapaId}|${prod.id_da_op ?? ''}`
    let linha = grupos.get(chave)
    if (!linha) {
      linha = {
        dia,
        funcionarioEmail: email,
        etapaId: Number(etapaId),
        opId: prod.id_da_op == null ? 0 : Number(prod.id_da_op),
        registros: 0,
        producao: 0,
        producaoPonderada: 0,
        tempoTrabalhado: 0,
        minutoInicio: null,
        ultimoMinuto: null,
      }
      grupos.set(chave, linha)
    }
    linha.registros += 1
    linha.producao += quantidade
    linha.producaoPonderada += quantidade * sam
    linha.tempoTrabalhado += tempo
    if (minuto != null) {
      linha.minutoInicio = linha.minutoInicio == null ? minuto : Math.min(linha.minutoInicio, minuto)
      linha.ultimoMinuto = linha.ultimoMinuto == null ? minuto : Math.max(linha.ultimoMinuto, minuto)
    }
  }
  return [...grupos.values()]
}

// Trava em memória por estabelecimento: duas sincronizações simultâneas do
// mesmo CNPJ rodam em fila, sem apagar e inserir o mesmo dia ao mesmo tempo.
const travas = new Map()

async function comTrava(cnpj, tarefa) {
  const anterior = travas.get(cnpj) || Promise.resolve()
  const atual = anterior.then(() => tarefa())
  const fim = atual.catch(() => {})
  travas.set(cnpj, fim)
  return atual.finally(() => {
    if (travas.get(cnpj) === fim) travas.delete(cnpj)
  })
}

// Lock wait timeout (MySQL 1205): o banco já esperou ~50 s. Não tente de novo.
function ehLockWaitTimeout(erro) {
  return String(erro?.code || '') === '1205'
    || String(erro?.meta?.code || '') === '1205'
    || /lock wait timeout/i.test(String(erro?.message || ''))
}

// Corrida com outra gravação: chave duplicada ou deadlock.
function erroDeCorrida(erro) {
  if (ehLockWaitTimeout(erro)) return false
  return erro?.code === 'P2002'
    || erro?.code === 'P2034'
    || String(erro?.meta?.code || '') === '1213'
}

// As operações são criadas a cada tentativa: uma promessa do Prisma não pode
// ser executada duas vezes.
function operacoesDeGravacao(cnpj, pendentes, linhas) {
  return [
    prisma.resumoDiarioProducao.deleteMany({
      where: { estabelecimentoCnpj: cnpj, dia: { in: pendentes } },
    }),
    ...(linhas.length
      ? [prisma.resumoDiarioProducao.createMany({
          data: linhas.map(linha => ({ ...linha, estabelecimentoCnpj: cnpj })),
        })]
      : []),
    ...pendentes.map(dia => prisma.resumoDiarioSync.upsert({
      where: { estabelecimentoCnpj_dia: { estabelecimentoCnpj: cnpj, dia } },
      update: { atualizadoEm: new Date() },
      create: { estabelecimentoCnpj: cnpj, dia },
    })),
  ]
}

async function gravarResumos(cnpj, pendentes, linhas) {
  const tentativas = 3
  for (let tentativa = 1; ; tentativa += 1) {
    try {
      await prisma.$transaction(operacoesDeGravacao(cnpj, pendentes, linhas))
      return
    } catch (erro) {
      if (!erroDeCorrida(erro) || tentativa >= tentativas) throw erro
      await new Promise(resolve => setTimeout(resolve, 25 * tentativa))
    }
  }
}

// Lê os lançamentos do período e grava os resumos dos dias informados.
async function agregarDias(cnpj, pendentes) {
  if (!pendentes.length) return { pendentes: 0, linhas: 0 }
  return comTrava(cnpj, () => agregarDiasSemTrava(cnpj, pendentes))
}

async function agregarDiasSemTrava(cnpj, pendentes) {
  const primeiro = pendentes[0]
  const ultimo = pendentes[pendentes.length - 1]
  const faixa = rangeConsultaAmpliada(primeiro, ultimo)
  const [producoesBrutas, referencias] = await Promise.all([
    prisma.producao.findMany({
      where: {
        id_Estabelecimento: cnpj,
        data_inicio: { gte: faixa.gte, lt: faixa.lt },
      },
      select: {
        id_da_producao: true,
        id_funcionario: true,
        id_da_funcao: true,
        id_da_op: true,
        quantidade_pecas: true,
        data_inicio: true,
        dataReferencia: true,
        hora_registro: true,
        horaNumero: true,
        tempo_produzido: true,
        tipoRegistro: true,
        producao_etapa: { select: { tempo_padrao: true } },
      },
    }),
    prisma.tempoReferencia.findMany({
      where: { estabelecimentoCnpj: cnpj },
      select: {
        id: true,
        id_funcionario: true,
        id_da_funcao: true,
        tempo_minutos: true,
        tempo_por_peca: true,
        criadoEm: true,
        data_medicao: true,
        opId: true,
      },
    }),
  ])

  const { producoes } = removerProducoesDuplicadas(producoesBrutas)
  const permitidos = new Set(pendentes)
  const linhas = agregarProducoes(producoes, agruparReferenciasPorEtapa(referencias))
    .filter(linha => permitidos.has(linha.dia))

  await gravarResumos(cnpj, pendentes, linhas)

  return { pendentes: pendentes.length, linhas: linhas.length }
}

// Lê os lançamentos do período pendente e grava os resumos diários.
async function sincronizarResumos(cnpj, { dias = 30, hoje = dateToSP(new Date()), forcar = false } = {}) {
  const inicio = somarDias(hoje, -(Math.max(1, Number(dias) || 30) - 1))
  const todos = listaDeDias(inicio, hoje)
  const sincronizados = await prisma.resumoDiarioSync.findMany({
    where: { estabelecimentoCnpj: cnpj, dia: { gte: inicio, lte: hoje } },
    select: { dia: true },
  })
  const jaFeitos = new Set(sincronizados.map(item => item.dia))
  const pendentes = todos.filter(dia => forcar || !jaFeitos.has(dia) || dia === hoje)
  return agregarDias(cnpj, pendentes)
}

// Converte dia em "YYYY-MM-DD", aceitando Date (mesma regra de diaDaProducao)
// ou texto. Meia-noite UTC preserva o dia gravado; instante real usa São Paulo.
function normalizarDia(valor) {
  if (valor instanceof Date) return diaDaProducao(valor) || null
  const texto = String(valor ?? '').slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(texto) ? texto : null
}

// Reagrega dias específicos (ex.: depois de editar, excluir ou reimportar
// produção antiga). Dias sem vínculo com uma produção válida são ignorados.
async function sincronizarDias(cnpj, dias = []) {
  if (!cnpj) return { pendentes: 0, linhas: 0 }
  const alvos = [...new Set((Array.isArray(dias) ? dias : [dias])
    .map(normalizarDia)
    .filter(Boolean))].sort()
  return agregarDias(cnpj, alvos)
}

// Reagrega dias afetados sem derrubar o fluxo que alterou a produção.
async function atualizarResumosDosDias(cnpj, dias = []) {
  try {
    return await sincronizarDias(cnpj, dias)
  } catch (erro) {
    console.error('[resumoDiario] falha ao reagregar dias:', erro?.message || erro)
    return { pendentes: 0, linhas: 0 }
  }
}

// Carrega os resumos do período, sincronizando apenas os dias pendentes.
async function carregarResumos(cnpj, { dias = 30, hoje = dateToSP(new Date()) } = {}) {
  const inicio = somarDias(hoje, -(Math.max(1, Number(dias) || 30) - 1))
  await sincronizarResumos(cnpj, { dias, hoje })
  return prisma.resumoDiarioProducao.findMany({
    where: { estabelecimentoCnpj: cnpj, dia: { gte: inicio, lte: hoje } },
    orderBy: [{ dia: 'asc' }, { id: 'asc' }],
  })
}

module.exports = {
  sincronizarResumos,
  sincronizarDias,
  atualizarResumosDosDias,
  carregarResumos,
  agregarProducoes,
}
