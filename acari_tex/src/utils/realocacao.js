import AlertaConfirmacao from '@/services/alertaConfirmacao'
import api from '@/Axios'
import { useAuthStore } from '@/store/store'

// Retorna true quando a fila deve ser atualizada, inclusive após conflito com outra aba.
export async function confirmarRealocacao(r, analise, aindaAtual) {
  if (!r || r.avisoSimulacao || analise.janela?.foraDoExpediente) return false
  const store = useAuthStore()
  // Só a recomendação principal herda a troca da análise; itens da fila usam a própria.
  const troca = r.trocaRealocacao ||
    (r === analise.recomendacao ? analise.trocaRealocacao : null)
  const movimentos = troca?.possivel && troca.movimentos?.length >= 2 ? troca.movimentos : null
  const emCadeia = movimentos && movimentos.length > 2
  const lista = movimentos
    ? movimentos.map(m => `${m.funcionario}: ${m.etapaOrigem} → ${m.etapaDestino}`).join('; ')
    : `${r.funcionario} de ${r.etapaOrigem} para ${r.etapaDestino}`
  const titulo = emCadeia
    ? `Confirmar troca em cadeia (${movimentos.length} etapas)?`
    : movimentos ? 'Confirmar troca entre etapas?' : 'Confirmar realocação?'
  const confirmacao = await AlertaConfirmacao.fire({
    title: titulo,
    text: `${lista} por ${r.duracaoLabel}. ` +
      'O período começa na confirmação. Durante esse tempo, os profissionais ficarão fora das novas recomendações. ' +
      'A produção e a etapa cadastrada permanecem inalteradas.',
    icon: 'question',
    showCancelButton: true,
    confirmButtonText: 'Confirmar',
    cancelButtonText: 'Cancelar',
  })

  if (!confirmacao.isConfirmed || !aindaAtual()) return false

  const payload = {
    duracaoMinutos: r.duracaoMinutos,
    modoTempo: analise.parametros?.modoTempo || 'personalizado',
    confianca: r.confianca,
    justificativa: r.justificativa,
    geradoEm: analise.geradoEm,
  }
  if (movimentos) {
    payload.movimentos = movimentos.map(m => ({
      funcionarioEmail: m.funcionarioEmail,
      etapaOrigemId: m.etapaOrigemId,
      etapaDestinoId: m.etapaDestinoId,
      eficienciaGeralAntes: troca.eficienciaGeralAntes ?? r.antes.eficienciaGeral,
      eficienciaGeralDepois: troca.eficienciaGeralDepois ?? r.depois.eficienciaGeral,
      eficienciaOrigemAntes: m.eficienciaOrigemAntes ?? null,
      eficienciaOrigemDepois: m.eficienciaOrigemDepois ?? null,
      eficienciaDestinoAntes: m.eficienciaDestinoAntes ?? null,
      eficienciaDestinoDepois: m.eficienciaDestinoDepois ?? null,
    }))
  } else {
    Object.assign(payload, {
      funcionarioEmail: r.funcionarioEmail,
      etapaOrigemId: r.etapaOrigemId,
      etapaDestinoId: r.etapaDestinoId,
      eficienciaGeralAntes: r.antes.eficienciaGeral,
      eficienciaGeralDepois: r.depois.eficienciaGeral,
      eficienciaOrigemAntes: r.antes.eficienciaOrigem,
      eficienciaOrigemDepois: r.depois.eficienciaOrigem,
      eficienciaDestinoAntes: r.antes.eficienciaDestino,
      eficienciaDestinoDepois: r.depois.eficienciaDestino,
      capacidadeAntes: r.antes.capacidade,
      capacidadeDepois: r.depois.capacidade,
    })
  }

  try {
    await api.post(
      '/inteligencia-produtiva/confirmar-realocacao',
      payload,
      { headers: { Authorization: store.pegar_token } },
    )

    AlertaConfirmacao.fire({
      icon: 'success',
      title: 'Decisão registrada',
      text: movimentos
        ? 'Acompanhe os períodos da troca em Últimas decisões registradas.'
        : 'Acompanhe o período da realocação em Últimas decisões registradas.',
    })
  } catch (e) {
    // O interceptor já avisa quando outra aba confirmou a realocação.
    if (e.response?.status !== 409) {
      AlertaConfirmacao.fire({
        icon: 'error',
        title: 'Não foi possível registrar',
        text: e?.response?.data?.message || 'Tente novamente.',
      })
      return false
    }
  }
  return true
}
