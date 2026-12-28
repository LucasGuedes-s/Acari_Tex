// ── MÉTRICAS DE PRODUÇÃO DO DIA ────────────────────────────────────────
// Ranking, métricas por funcionário e formatação do painel Produção do Dia.
// As funções com ctx recebem o componente (props/computed/métodos ligados):
//   ctx.funcionariosDia, ctx.etapasPorId, ctx.dataSelecionada, ctx.isFabrica,
//   ctx.modoOrdenacao, ctx.busca, ctx.filtroOpId, ctx.ordenarPor,
//   ctx.filtroEficienciaGeral/Ficha/Referencia,
//   ctx.calcularTotalFuncionario, ctx.calcularMetricasFuncionario,
//   ctx.resolverTempoOficialLinha, ctx.mapaMetricas, ctx.temProducao.

import {
  calcularTotalLinha,
  resolverTempoPadrao,
  resolverTempoReferenciaComOrigem,
  calcularEficienciaFuncionarioPadrao,
  calcularEficienciaFuncionarioReferencia,
  horaBloqueadaPorAusencia,
} from '@/utils/producaoCompartilhada'

export const LS_MODO_RANKING = 'painel-modo-ordenacao'

// Um número só é "utilizável" como eficiência/tempo de referência se for
// finito e maior que zero.
export const valido = (n) => Number.isFinite(Number(n)) && Number(n) > 0
export const numValido = (n) => (valido(n) ? Number(n) : null)
export const arred2 = (n) => Math.round(n * 100) / 100

// Acumuladores de (peças × tempo por peça). `totalAcc` devolve o tempo total
// em minutos, ou null se QUALQUER etapa com produção não tiver o tempo.
export const novoAcc = () => ({ q: 0, qOk: 0, s: 0 })
export const somarAcc = (a, q, t) => {
  a.q += q
  if (t != null) { a.qOk += q; a.s += q * t }
}
export const totalAcc = (a) => (a.q > 0 && a.qOk === a.q ? a.s : null)

const METRICA_VAZIA = {
  producao: 0, tempoRegistrado: 0,
  geral: null, ficha: null, referencia: null,
  origem: null, linhas: [],
  totais: { padrao: null, ficha: null, ref: null, usado: null },
}

// ── MÉTRICAS ────────────────────────────────────────────
export function mapaMetricas(ctx) {
  const mapa = new Map()
  for (const f of ctx.funcionariosDia || []) {
    mapa.set(f.email, ctx.calcularMetricasFuncionario(f))
  }
  return mapa
}

export function modoRankingEfetivo(ctx) {
  const m = ctx.modoOrdenacao
  if (m === 'referencia' && !ctx.isFabrica) return 'geral'
  return ['geral', 'ficha', 'referencia'].includes(m) ? m : 'geral'
}

export function rotuloModoRanking(modoEfetivo) {
  return { geral: 'Geral', ficha: 'Ficha', referencia: 'Referência' }[modoEfetivo]
}

export function funcionariosOrdenados(ctx) {
  const modo = ctx.modoRankingEfetivo
  return [...ctx.funcionariosDia]
    .sort((a, b) => ctx.valorMetrica(b, modo) - ctx.valorMetrica(a, modo))
    .map((f, i) => ({ ...f, _idx: i }))
}

export function filtrosEficienciaAtivos(ctx) {
  return (
    ctx.filtroEficienciaGeral !== 'todos' ||
    ctx.filtroEficienciaFicha !== 'todos' ||
    (ctx.isFabrica && ctx.filtroEficienciaReferencia !== 'todos')
  )
}

export function funcionariosFiltrados(ctx) {
  const q = ctx.busca.trim().toLowerCase()
  let lista = ctx.funcionariosOrdenados

  if (q) {
    lista = lista.filter(f =>
      (f.nome || '').toLowerCase().includes(q) ||
      (f.email || '').toLowerCase().includes(q) ||
      (f.linhas || []).some(l => (l.descricao || '').toLowerCase().includes(q))
    )
  }

  if (ctx.filtroOpId !== 'todas') {
    lista = lista.filter(f => (f.linhas || []).some(l => l.opId === ctx.filtroOpId))
  }

  if (ctx.filtrosEficienciaAtivos) {
    lista = lista.filter(f => {
      if (!ctx.temProducao(f)) return false
      const m = ctx.metricasFuncionario(f)
      if (!ctx.passaFaixaEficiencia(m.geral, ctx.filtroEficienciaGeral)) return false
      if (!ctx.passaFaixaEficiencia(m.ficha, ctx.filtroEficienciaFicha)) return false
      if (ctx.isFabrica && !ctx.passaFaixaEficiencia(m.referencia, ctx.filtroEficienciaReferencia)) return false
      return true
    })
  }

  if (ctx.ordenarPor !== 'ranking') {
    lista = [...lista].sort((a, b) => {
      if (ctx.ordenarPor === 'nome') return (a.nome || '').localeCompare(b.nome || '')
      if (ctx.ordenarPor === 'pecas') return ctx.calcularTotalFuncionario(b) - ctx.calcularTotalFuncionario(a)
      if (ctx.ordenarPor === 'geral') return ctx.valorMetrica(b, 'geral') - ctx.valorMetrica(a, 'geral')
      if (ctx.ordenarPor === 'ficha') return ctx.valorMetrica(b, 'ficha') - ctx.valorMetrica(a, 'ficha')
      if (ctx.ordenarPor === 'referencia') return ctx.valorMetrica(b, 'referencia') - ctx.valorMetrica(a, 'referencia')
      return 0
    })
  }

  return lista
}

export function funcionariosComProducao(ctx) {
  return ctx.funcionariosOrdenados.filter(f => ctx.temProducao(f))
}

export function eficienciaGeralTurma(ctx) {
  let tempoAplicadoTotal = 0 // numerador: Σ (peças × tempo aplicado)
  let tempoTrabalhadoTotal = 0 // denominador: Σ minutos trabalhados

  for (const f of ctx.funcionariosComProducao) {
    const m = ctx.metricasFuncionario(f)
    if (m.totais.usado != null && valido(m.tempoRegistrado)) {
      tempoAplicadoTotal += m.totais.usado
      tempoTrabalhadoTotal += m.tempoRegistrado
    }
  }

  return tempoTrabalhadoTotal > 0
    ? arred2((tempoAplicadoTotal / tempoTrabalhadoTotal) * 100)
    : null
}

export function eficienciaReferenciaTurmaExibida(ctx) {
  const algumaReferencia = ctx.funcionariosComProducao.some(f => ctx.metricasFuncionario(f).referencia != null)
  return algumaReferencia ? ctx.eficienciaMediaTurmaReferencia : null
}

export function insights(ctx) {
  const comProducao = ctx.funcionariosComProducao
  if (!comProducao.length) return null

  let melhorReferencia = null
  let maiorProducao = null
  let maiorDiferenca = null

  for (const f of comProducao) {
    const m = ctx.metricasFuncionario(f)
    const producao = ctx.calcularTotalFinalizadoFuncionario(f)

    if (ctx.isFabrica && m.referencia != null && (!melhorReferencia || m.referencia > melhorReferencia.valor)) {
      melhorReferencia = { nome: f.nome, valor: m.referencia }
    }
    if (!maiorProducao || producao > maiorProducao.valor) {
      maiorProducao = { nome: f.nome, valor: producao }
    }
    const diferenca = ctx.calcularDiferencaEficiencia(f)
    if (ctx.isFabrica && diferenca != null && diferenca > 0 && (!maiorDiferenca || diferenca > maiorDiferenca.valor)) {
      maiorDiferenca = { nome: f.nome, valor: diferenca }
    }
  }

  return { melhorReferencia, maiorProducao, maiorDiferenca }
}

// ── TEMPO APLICADO DE UMA LINHA (etapa × OP de UM profissional) ────────
export function resolverTempoOficialLinha(ctx, func, linha, quantidade) {
  const tFicha = numValido(resolverTempoPadrao(linha, ctx.etapasPorId))
  const tPadrao = numValido(linha.tempoPadrao) ?? tFicha
  const tRef = ctx.isFabrica
    ? ctx.extrairTempoRef(ctx.resolverTempoRefDaLinha(func, linha))
    : null

  // Regra SAM: a referência vence quando é o único tempo disponível ou
  // quando é menor que a ficha (empate fica com a ficha).
  const usarReferencia = tRef != null && (tFicha == null || tRef < tFicha)
  const tUsado = usarReferencia ? tRef : (tPadrao ?? tRef)
  const origem = tUsado == null ? null : (usarReferencia ? 'referencia' : 'padrao')

  return {
    id: linha.id,
    etapa: linha.descricao || linha.etapaId || '—',
    quantidade,
    tPadrao,
    tFicha,
    tRef,
    tUsado,
    origem,
    motivo: motivoEscolhaOficial({ tPadrao, tFicha, tRef, origem }),
  }
}

/** Tempo Referência da linha com as referências filtradas pela OP. */
export function resolverTempoRefDaLinha(ctx, func, linha) {
  const lista = ctx.etapasPorId.get(linha.etapaId)
  if (!Array.isArray(lista) || linha.opId == null) {
    return resolverTempoReferenciaComOrigem(func, linha, ctx.etapasPorId, null, ctx.dataSelecionada)
  }

  const doDaOp = ref =>
    ref?.opId == null || Number(ref.opId) === Number(linha.opId)

  const filtradas = lista.map(etapa => ({
    ...etapa,
    tempo_referencia: (etapa.tempo_referencia || etapa.etapa?.tempo_referencia || []).filter(doDaOp),
  }))

  const etapas = new Map(ctx.etapasPorId)
  etapas.set(linha.etapaId, filtradas)

  return resolverTempoReferenciaComOrigem(func, linha, etapas, null, ctx.dataSelecionada)
}

// Explicação textual da escolha feita em resolverTempoOficialLinha.
export function motivoEscolhaOficial({ tPadrao, tFicha, tRef, origem }) {
  const f2 = (n) => formatarDecimal(n)
  if (origem === 'referencia') {
    if (tFicha == null) {
      return `A Eficiência Geral utiliza o Tempo Referência do Profissional (${f2(tRef)} min) porque esta etapa não tem Tempo Ficha cadastrado — pela regra SAM usa-se o único tempo disponível.`
    }
    return `A Eficiência Geral utiliza o Tempo Referência do Profissional (${f2(tRef)} min), pois esse tempo é menor que o Tempo Ficha (${f2(tFicha)} min).`
  }
  if (origem === null) {
    return 'Dados insuficientes: não há Tempo Padrão da Etapa nem Tempo Ficha disponíveis, então a Eficiência Geral não pôde ser determinada para esta etapa.'
  }
  if (tRef == null) {
    return `A Eficiência Geral utiliza o Tempo Padrão da Etapa (${f2(tPadrao)} min) porque não existe Tempo Referência do Profissional disponível.`
  }
  return `A Eficiência Geral utiliza o Tempo Padrão da Etapa (${f2(tPadrao)} min), pois o Tempo Referência do Profissional (${f2(tRef)} min) não é menor que o Tempo Ficha (${f2(tFicha)} min).`
}

// ── EFICIÊNCIA GERAL (OFICIAL) DE UM PROFISSIONAL ──────────────────────
export function calcularMetricasFuncionario(ctx, func) {
  const data = ctx.dataSelecionada
  const producao = ctx.calcularTotalFuncionario(func)
  const totaisVazios = { padrao: null, ficha: null, ref: null, usado: null }

  if (!producao) {
    return {
      producao: 0, tempoRegistrado: 0,
      geral: 0, ficha: 0, referencia: null,
      origem: null, linhas: [], totais: totaisVazios,
    }
  }

  // FICHA — função oficial, independente da Geral.
  const fichaBruta = Number(calcularEficienciaFuncionarioPadrao(func, ctx.etapasPorId, null, data))
  const ficha = Number.isFinite(fichaBruta) ? fichaBruta : null

  // REFERÊNCIA — função oficial; sem Tempo Referência fica null.
  let referencia = null
  if (ctx.isFabrica) {
    const r = Number(calcularEficienciaFuncionarioReferencia(func, ctx.etapasPorId, null, data))
    referencia = valido(r) ? r : null
  }

  // GERAL (OFICIAL) — acumula peças × tempo aplicado e os minutos no MESMO laço.
  const acc = { padrao: novoAcc(), ficha: novoAcc(), ref: novoAcc(), usado: novoAcc() }
  const linhas = []
  let minutosTrabalhados = 0

  for (const linha of func.linhas || []) {
    const q = calcularTotalLinha(linha, func)
    if (!q) continue

    for (const [hora, reg] of Object.entries(linha.registros || {})) {
      if (horaBloqueadaPorAusencia(func, hora)) continue
      if (!reg || !reg.quantidade || !reg.tempoProduzido) continue
      minutosTrabalhados += Number(reg.tempoProduzido)
    }

    const info = ctx.resolverTempoOficialLinha(func, linha, q)
    linhas.push(info)
    somarAcc(acc.padrao, q, info.tPadrao)
    somarAcc(acc.ficha, q, info.tFicha)
    somarAcc(acc.ref, q, info.tRef)
    somarAcc(acc.usado, q, info.tUsado)
  }

  const r2 = (v) => (v == null ? null : arred2(v))
  const totais = {
    padrao: r2(totalAcc(acc.padrao)),
    ficha: r2(totalAcc(acc.ficha)),
    ref: ctx.isFabrica ? r2(totalAcc(acc.ref)) : null,
    usado: r2(totalAcc(acc.usado)),
  }

  const tempoRegistrado = arred2(minutosTrabalhados)
  const geral =
    tempoRegistrado > 0 && totais.usado != null
      ? arred2((totais.usado / tempoRegistrado) * 100)
      : null

  const nRef = linhas.filter(l => l.origem === 'referencia').length
  const nPad = linhas.filter(l => l.origem === 'padrao').length
  const origem = nRef && nPad ? 'misto' : nRef ? 'referencia' : nPad ? 'padrao' : null

  return { producao, tempoRegistrado, geral, ficha, referencia, origem, linhas, totais }
}

export function metricasFuncionario(ctx, func) {
  return ctx.mapaMetricas.get(func?.email) || METRICA_VAZIA
}

export function valorMetrica(ctx, func, modo) {
  const v = ctx.metricasFuncionario(func)[modo]
  return v == null ? -1 : v
}

export function passaFaixaEficiencia(valor, faixa) {
  if (faixa === 'todos') return true
  if (valor == null) return false
  if (faixa === 'acima100') return valor >= 100
  if (faixa === 'entre80100') return valor >= 80 && valor < 100
  if (faixa === 'abaixo80') return valor < 80
  return true
}

export function referenciaIndisponivelFuncionario(ctx, func) {
  return ctx.isFabrica && ctx.temProducao(func) && ctx.metricasFuncionario(func).referencia == null
}

export function calcularDiferencaEficiencia(ctx, func) {
  if (!ctx.isFabrica) return null
  const m = ctx.metricasFuncionario(func)
  if (m.referencia == null || m.ficha == null) return null
  return Math.round((m.referencia - m.ficha) * 100) / 100
}

// ── ORDENAÇÃO ───────────────────────────────────────────
export function definirModoOrdenacao(ctx, modo) {
  ctx.modoOrdenacao = modo
  try { localStorage.setItem(LS_MODO_RANKING, modo) } catch { /* ignora */ }
}

export function carregarModoOrdenacao() {
  try {
    const salvo = localStorage.getItem(LS_MODO_RANKING)
    return salvo === 'referencia' || salvo === 'ficha' ? salvo : 'geral'
  } catch {
    return 'geral'
  }
}

// ── FORMATAÇÃO / UI ─────────────────────────────────────
export function clsEfic(pct) {
  const n = parseFloat(pct)
  if (n >= 90) return 'verde'
  if (n >= 60) return 'amarelo'
  return 'vermelho'
}

export function clsEficPrincipal(pct) {
  if (pct === null || pct === undefined) return 'neutro'
  const n = parseFloat(pct)
  if (isNaN(n)) return 'neutro'
  if (n > 75) return 'verde'
  if (n > 60) return 'amarelo'
  return 'vermelho'
}

export function legendaEfic(pct) {
  if (pct === null || pct === undefined) return 'Eficiência indisponível'
  const n = parseFloat(pct)
  if (n > 75) return 'Eficiência dentro da meta'
  if (n > 60) return 'Eficiência próxima da meta'
  return 'Eficiência abaixo da meta'
}

export function formatarEficiencia(valor) {
  const n = Number(valor)
  if (!n || isNaN(n)) return '0,00'
  return n.toFixed(2).replace('.', ',')
}

export function formatarDecimal(valor) {
  if (valor === null || valor === undefined) return '—'
  const n = Number(valor)
  if (isNaN(n)) return '—'
  return n.toFixed(2).replace('.', ',')
}

export function formatarOrigem(origem) {
  const origens = {
    manual: 'selecionado manualmente',
    peca: 'tempo específico do profissional nesta OP',
    ultimo_registrado: 'último registrado do profissional para esta etapa',
  }
  return origens[origem] || origem || 'desconhecida'
}

export function rotuloOrigem(origem, curto = false) {
  if (origem === 'referencia') return curto ? 'Referência' : 'Referência Profissional'
  if (origem === 'padrao') return curto ? 'Padrão da Etapa' : 'Tempo Padrão da Etapa'
  if (origem === 'misto') return curto ? 'Misto' : 'Misto (varia por etapa)'
  return curto ? '—' : 'Indisponível'
}

export function fmtPct(v) {
  return v === null || v === undefined || isNaN(Number(v)) ? '—' : formatarEficiencia(v) + '%'
}

export function larguraBarra(v) {
  return v === null || v === undefined || isNaN(Number(v)) ? '0%' : Math.min(Number(v), 100) + '%'
}

export function fmtTempo(v) {
  return v === null || v === undefined ? '—' : formatarDecimal(v)
}

export function fmtMin(v) {
  return v === null || v === undefined ? 'indisponível' : formatarDecimal(v) + ' min'
}

export function fmtTempoTotal(v) {
  return valido(v) ? v + ' min' : 'indisponível'
}

export function fmtSinal(n, casas) {
  if (n == null || isNaN(Number(n))) return '—'
  const v = Number(n).toFixed(casas).replace('.', ',')
  return Number(n) > 0 ? '+' + v : v
}

export function fmtDif(v) {
  return v === null || v === undefined ? '—' : fmtSinal(v, 2) + '%'
}

export function fmtPecas(n) {
  if (n == null || isNaN(Number(n))) return '—'
  return Math.round(Number(n)).toLocaleString('pt-BR')
}

export function initials(nome) {
  return (nome || '').split(' ').slice(0, 2).map(p => p[0]).join('').toUpperCase()
}

export function rankIcon(i) {
  return ['🥇', '🥈', '🥉'][i] ?? i + 1
}

/** Reúne tudo num objeto, no padrão dos demais composables. */
export function useMetricasProducaoDia() {
  return {
    valido,
    numValido,
    arred2,
    novoAcc,
    somarAcc,
    totalAcc,
    mapaMetricas,
    modoRankingEfetivo,
    rotuloModoRanking,
    funcionariosOrdenados,
    filtrosEficienciaAtivos,
    funcionariosFiltrados,
    funcionariosComProducao,
    eficienciaGeralTurma,
    eficienciaReferenciaTurmaExibida,
    insights,
    resolverTempoOficialLinha,
    resolverTempoRefDaLinha,
    motivoEscolhaOficial,
    calcularMetricasFuncionario,
    metricasFuncionario,
    valorMetrica,
    passaFaixaEficiencia,
    referenciaIndisponivelFuncionario,
    calcularDiferencaEficiencia,
    definirModoOrdenacao,
    carregarModoOrdenacao,
    clsEfic,
    clsEficPrincipal,
    legendaEfic,
    formatarEficiencia,
    formatarDecimal,
    formatarOrigem,
    rotuloOrigem,
    fmtPct,
    larguraBarra,
    fmtTempo,
    fmtMin,
    fmtTempoTotal,
    fmtSinal,
    fmtDif,
    fmtPecas,
    initials,
    rankIcon,
  }
}
