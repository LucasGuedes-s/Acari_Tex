// Notificações em memória: são exibidas, mas NÃO são gravadas no banco.
// Os dados ficam só na memória do servidor e somem quando ele reinicia.

const LIMITE_LISTAGEM = 50;
const MAX_POR_ESTABELECIMENTO = 200;
const VALIDADE_MS = 24 * 60 * 60 * 1000; // 1 dia (mesma regra do cron antigo)

let proximoId = 1;
const itens = [];

function cortarExcedente(cnpj) {
  const doCnpj = itens.filter(n => n.estabelecimentoCnpj === cnpj);
  if (doCnpj.length <= MAX_POR_ESTABELECIMENTO) return;
  const excedente = doCnpj.length - MAX_POR_ESTABELECIMENTO;
  const antigas = doCnpj
    .slice()
    .sort((a, b) => a.criadaEm - b.criadaEm)
    .slice(0, excedente);
  const remover = new Set(antigas.map(n => n.id));
  for (let i = itens.length - 1; i >= 0; i--) {
    if (remover.has(itens[i].id)) itens.splice(i, 1);
  }
}

function criar({
  estabelecimentoCnpj,
  titulo,
  mensagem,
  etapa = 'Coletiva',
  chaveEvento = null,
  criadaEm = new Date(),
}) {
  // A chaveEvento evita duplicar o mesmo alerta na mesma janela de tempo.
  if (chaveEvento) {
    const existente = itens.find(n => n.chaveEvento === chaveEvento);
    if (existente) return existente;
  }
  const nova = {
    id: proximoId++,
    estabelecimentoCnpj,
    titulo,
    mensagem,
    lida: false,
    criadaEm,
    etapa: etapa || 'Coletiva',
    chaveEvento,
  };
  itens.push(nova);
  cortarExcedente(estabelecimentoCnpj);
  return nova;
}

function atualizarOuCriar({
  estabelecimentoCnpj,
  titulo,
  mensagem,
  etapa = 'Coletiva',
  criadaEm = new Date(),
}) {
  const existente = itens.find(
    n =>
      n.estabelecimentoCnpj === estabelecimentoCnpj &&
      n.titulo === titulo &&
      n.etapa === etapa
  );
  if (existente) {
    existente.mensagem = mensagem;
    existente.criadaEm = criadaEm;
    existente.lida = false;
    return existente;
  }
  return criar({ estabelecimentoCnpj, titulo, mensagem, etapa, criadaEm });
}

function listar(estabelecimentoCnpj) {
  return itens
    .filter(n => n.estabelecimentoCnpj === estabelecimentoCnpj && !n.lida)
    .sort((a, b) => b.criadaEm - a.criadaEm)
    .slice(0, LIMITE_LISTAGEM)
    .map(n => ({ ...n })); // cópia: o chamador não altera o estado interno
}

function marcarLida(id, estabelecimentoCnpj) {
  for (const n of itens) {
    if (n.id === id && n.estabelecimentoCnpj === estabelecimentoCnpj) {
      n.lida = true;
    }
  }
}

function limparAntigas(estabelecimentoCnpj) {
  const limite = Date.now() - VALIDADE_MS;
  let count = 0;
  for (const n of itens) {
    if (n.lida) continue;
    if (estabelecimentoCnpj && n.estabelecimentoCnpj !== estabelecimentoCnpj) continue;
    if (n.criadaEm.getTime() < limite) {
      n.lida = true;
      count++;
    }
  }
  return count;
}

function criarParaTodos(cnpjs, dados) {
  for (const cnpj of cnpjs) criar({ estabelecimentoCnpj: cnpj, ...dados });
  return cnpjs.length;
}

module.exports = {
  criar,
  atualizarOuCriar,
  listar,
  marcarLida,
  limparAntigas,
  criarParaTodos,
};
