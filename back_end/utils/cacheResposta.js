// Cache curto em memória para respostas GET pesadas de produção.
// Guarda o corpo JSON de cada resposta por alguns segundos. Qualquer escrita
// (HTTP POST/PUT/PATCH/DELETE, socket de produção ou cron) limpa o cache todo.
// Escopo: um processo Node; reiniciar o servidor também limpa o cache.
const TTL_PADRAO_MS = 15000;
const store = new Map();

function ttlAtual() {
  const n = Number(process.env.CACHE_PRODUCAO_TTL_MS);
  return Number.isFinite(n) && n >= 0 ? n : TTL_PADRAO_MS;
}

function limparExpirados() {
  const agora = Date.now();
  for (const [chave, entrada] of store) {
    if (entrada.expiraEm <= agora) store.delete(chave);
  }
}

function middleware(req, res, next) {
  if (req.method !== 'GET' || !req.user?.cnpj) return next();

  const ttl = ttlAtual();
  if (!ttl) return next();

  const chave = `${req.user.cnpj}|${req.originalUrl}`;
  const agora = Date.now();
  const entrada = store.get(chave);

  if (entrada && entrada.expiraEm > agora) {
    res.set('X-Cache', 'HIT');
    return res.status(entrada.status).json(entrada.body);
  }
  if (entrada) store.delete(chave);

  res.set('X-Cache', 'MISS');
  const jsonOriginal = res.json.bind(res);
  res.json = (body) => {
    if (res.statusCode === 200 && body !== undefined) {
      if (store.size > 200) limparExpirados();
      store.set(chave, {
        status: res.statusCode,
        body,
        expiraEm: Date.now() + ttl,
      });
    }
    return jsonOriginal(body);
  };
  return next();
}

function invalidarTudo() {
  store.clear();
}

function estatisticas() {
  return { tamanho: store.size, chaves: [...store.keys()] };
}

module.exports = { middleware, invalidarTudo, estatisticas };
