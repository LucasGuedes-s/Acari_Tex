// Regressão Ridge sobre a diferença entre o ritmo do próximo dia e a
// média histórica ponderada do profissional na etapa. Ritmo 1 equivale a 100%.
const DIA = 86400000
const dataNumerica = dia => Date.parse(dia) / DIA
const media = dias => dias.reduce((s, d) => s + d.ponderada, 0) /
  dias.reduce((s, d) => s + d.tempo, 0)

function entrada(serie, alvo) {
  const dias = serie.filter(d => d.data < alvo && d.data >= alvo - 30)
  if (dias.length < 3) return null
  const base = media(dias)
  const recentes = dias.slice(-3)
  const mesmoDia = dias.filter(d => (alvo - d.data) % 7 === 0)
  const ritmos = dias.map(d => d.ponderada / d.tempo)
  return {
    base,
    x: [
      ritmos.at(-1) - base,
      media(recentes) - base,
      (ritmos.at(-1) - ritmos.at(-3)) / 2,
      mesmoDia.length ? media(mesmoDia) - base : 0,
    ],
    minimo: Math.min(...ritmos),
    maximo: Math.max(...ritmos),
  }
}

function serieDiaria(dias) {
  return Array.from(dias, ([dia, valores]) => ({ data: dataNumerica(dia), ...valores }))
    .filter(d => Number.isFinite(d.data) && d.tempo > 0 && Number.isFinite(d.ponderada))
    .sort((a, b) => a.data - b.data)
}

// Descida por coordenadas com penalização L2. Começar em zero reproduz
// a previsão histórica quando não existe sinal nos indicadores.
function ajustar(amostras) {
  const pesos = amostras[0].x.map(() => 0)
  const residuos = amostras.map(a => a.real - a.base)
  for (let passo = 0; passo < 80; passo++) {
    let mudanca = 0
    for (let j = 0; j < pesos.length; j++) {
      let produto = 0
      let somaQuadrados = 0
      amostras.forEach(({ x }, i) => {
        produto += x[j] * residuos[i]
        somaQuadrados += x[j] ** 2
      })
      const lambda = 0.001 * amostras.length
      const delta = (produto - lambda * pesos[j]) / (somaQuadrados + lambda)
      pesos[j] += delta
      amostras.forEach(({ x }, i) => { residuos[i] -= delta * x[j] })
      mudanca = Math.max(mudanca, Math.abs(delta))
    }
    if (mudanca < 1e-8) break
  }
  return pesos
}

function estimar(pesos, { x, base, minimo, maximo }) {
  const ritmo = pesos.reduce((s, peso, i) => s + peso * x[i], base)
  return Math.max(minimo, Math.min(maximo, ritmo))
}

function treinar(perfis, hoje, anterior) {
  const limite = dataNumerica(hoje)
  const amostras = []
  for (const { porEtapa } of perfis.porFuncionario.values()) {
    for (const perfil of porEtapa.values()) {
      const serie = serieDiaria(perfil.diario).filter(d => d.data < limite)
      for (const dia of serie) {
        const dados = entrada(serie, dia.data)
        if (dados) amostras.push({ ...dados, data: dia.data, real: dia.ponderada / dia.tempo })
      }
    }
  }
  // Separar datas inteiras, inclusive quando há vários profissionais no mesmo dia.
  const datas = [...new Set(amostras.map(a => a.data))].sort((a, b) => a - b)
  const corte = datas.at(-Math.max(3, Math.ceil(datas.length * 0.25)))
  const treino = amostras.filter(a => a.data < corte)
  const teste = amostras.filter(a => a.data >= corte)
  const info = { treinadoEm: hoje, treino: treino.length, teste: teste.length, ativo: false }
  if (!treino.length || !teste.length) return { ...info, motivo: 'historico_insuficiente' }
  const pesos = ajustar(treino)
  const erro = modelo => 100 * teste.reduce((s, a) =>
    s + Math.abs(a.real - (modelo ? estimar(modelo, a) : a.base)), 0) / teste.length
  const base = erro(null)
  const candidato = erro(pesos)
  // A versão anterior nunca viu os dias de avaliação usados nesta comparação.
  const anteriorValido = anterior?.ativo && dataNumerica(anterior.treinadoEm) <= corte
  const manter = anteriorValido && erro(anterior.pesos) <= candidato
  const melhor = manter ? anterior.pesos : pesos
  const mae = erro(melhor)
  const suficiente = treino.length >= 40 && teste.length >= 20 && datas.length >= 7
  const ativo = suficiente && mae < base && mae <= base * 0.95
  return {
    ...info, ativo, pesos: melhor,
    motivo: !suficiente ? 'historico_insuficiente' : !ativo ? 'sem_melhoria' :
      manter ? 'mantido' : 'aprovado',
    erroModeloPp: Number(mae.toFixed(3)), erroHistoricoPp: Number(base.toFixed(3)),
    inicioTeste: new Date(corte * DIA).toISOString().slice(0, 10),
  }
}

function prever(modelo, perfil, dia) {
  if (!modelo?.ativo || !perfil?.diario || dia < modelo.treinadoEm) return null
  const dados = entrada(serieDiaria(perfil.diario), dataNumerica(dia))
  if (!dados) return null
  const ritmo = estimar(modelo.pesos, dados)
  return Number.isFinite(ritmo) && ritmo > 0 ? ritmo : null
}

module.exports = { treinar, prever }
