export function chaveDosVistos(usuario) {
  if (!usuario?.email || !usuario?.cnpj) return null
  return 'avisos-dashboard:' + JSON.stringify([usuario.cnpj, usuario.email])
}

export function carregarVistos(chave) {
  if (!chave) return {}
  try {
    const dados = JSON.parse(localStorage.getItem(chave))
    if (dados?.dia === new Date().toDateString() && dados.avisos && typeof dados.avisos === 'object') {
      return dados.avisos
    }
  } catch {
    // O painel também funciona com o armazenamento do navegador bloqueado.
  }
  return {}
}

export function salvarVistos(chave, avisos) {
  if (!chave) return
  try {
    localStorage.setItem(chave, JSON.stringify({ dia: new Date().toDateString(), avisos }))
  } catch {
    // Mantém os vistos em memória durante a visita.
  }
}

export function indicadoresDoAviso({ sugestao, gargalo }) {
  if (sugestao) {
    return { ganho: sugestao.deltaGeralPp, risco: Boolean(sugestao.riscoGargalo) }
  }
  return { eficiencia: gargalo.eficienciaAtual ?? null, pendentes: gargalo.metaPendente ?? 0 }
}

// Compara sempre com o momento do visto para acumular pequenas variações.
export function mudouProducao(anterior, atual) {
  if ('ganho' in atual) {
    return anterior.risco !== atual.risco ||
      Math.abs(Math.round(atual.ganho * 10) - Math.round(anterior.ganho * 10)) >= 10
  }
  return (anterior.eficiencia == null) !== (atual.eficiencia == null) ||
    Math.abs(atual.eficiencia - anterior.eficiencia) >= 5 ||
    Math.abs(atual.pendentes - anterior.pendentes) >= Math.max(1, anterior.pendentes * 0.2)
}
