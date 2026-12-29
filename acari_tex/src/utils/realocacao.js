import Swal from 'sweetalert2'
import api from '@/Axios'
import { useAuthStore } from '@/store/store'

// Retorna true quando a fila deve ser atualizada, inclusive após conflito com outra aba.
export async function confirmarRealocacao(r, analise, aindaAtual) {
  if (!r || r.avisoSimulacao || analise.janela?.foraDoExpediente) return false
  const store = useAuthStore()
  const confirmacao = await Swal.fire({
    title: 'Confirmar realocação?',
    text: `${r.funcionario} de ${r.etapaOrigem} para ${r.etapaDestino} por ${r.duracaoLabel}. ` +
      'O período começa na confirmação. Durante esse tempo, o profissional ficará fora das novas recomendações. ' +
      'A produção e a etapa cadastrada permanecem inalteradas.',
    icon: 'question',
    showCancelButton: true,
    confirmButtonText: 'Confirmar',
    cancelButtonText: 'Cancelar',
    confirmButtonColor: '#059669',
  })

  if (!confirmacao.isConfirmed || !aindaAtual()) return false

  try {
    await api.post(
      '/inteligencia-produtiva/confirmar-realocacao',
      {
        funcionarioEmail: r.funcionarioEmail,
        etapaOrigemId: r.etapaOrigemId,
        etapaDestinoId: r.etapaDestinoId,
        duracaoMinutos: r.duracaoMinutos,
        modoTempo: analise.parametros?.modoTempo || 'personalizado',
        confianca: r.confianca,
        eficienciaGeralAntes: r.antes.eficienciaGeral,
        eficienciaGeralDepois: r.depois.eficienciaGeral,
        eficienciaOrigemAntes: r.antes.eficienciaOrigem,
        eficienciaOrigemDepois: r.depois.eficienciaOrigem,
        eficienciaDestinoAntes: r.antes.eficienciaDestino,
        eficienciaDestinoDepois: r.depois.eficienciaDestino,
        capacidadeAntes: r.antes.capacidade,
        capacidadeDepois: r.depois.capacidade,
        justificativa: r.justificativa,
        geradoEm: analise.geradoEm,
      },
      { headers: { Authorization: store.pegar_token } },
    )

    Swal.fire({
      icon: 'success',
      title: 'Decisão registrada',
      text: 'Acompanhe o período da realocação em Últimas decisões registradas.',
      confirmButtonColor: '#059669',
    })
  } catch (e) {
    // O interceptor já avisa quando outra aba confirmou a realocação.
    if (e.response?.status !== 409) {
      Swal.fire({
        icon: 'error',
        title: 'Não foi possível registrar',
        text: e?.response?.data?.message || 'Tente novamente.',
        confirmButtonColor: '#059669',
      })
      return false
    }
  }
  return true
}
