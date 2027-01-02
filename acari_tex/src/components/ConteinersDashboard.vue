<template>
  <div class="row align-items-stretch">

    <!-- NOTIFICAÇÕES -->
    <div class="col-12 col-lg-5 col-xxl-4 mb-3">
      <div class="card border-0 shadow-sm h-100 text-start p-3 bg-white">
        <div class="card-body d-flex flex-column p-1 painel-avisos">

          <div class="d-flex align-items-center gap-2 mb-3 flex-wrap">
            <div v-if="podeAnalisar" class="abas-avisos" role="tablist" aria-label="Avisos do dashboard">
              <button v-for="(aba, i) in abas" :key="aba.id" type="button" role="tab"
                :id="'aba-' + aba.id" aria-controls="avisos-dashboard"
                :aria-selected="aba.id === abaAtual.id" :tabindex="aba.id === abaAtual.id ? 0 : -1"
                @click="abaSelecionada = aba.id" @keydown="navegarAbas($event, i)">
                {{ aba.nome }}
                <span v-if="aba.id === 'realocacoes' && analisando && !analise" class="spinner-border spinner-border-sm" role="status">
                  <span class="visually-hidden">Carregando realocações...</span>
                </span>
                <span v-else class="contador">{{ aba.itens.length }}</span>
              </button>
            </div>
            <template v-else>
              <h6 id="aba-notificacoes" class="fw-bold mb-0">Notificações</h6>
              <span class="contador">{{ notificacoes.length }}</span>
            </template>
            <label v-if="abaAtual.id === 'realocacoes'" class="duracao-sugestao">
              <span>
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                  stroke-width="2" stroke-linecap="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l3 2" />
                </svg>
                Duração
              </span>
              <select class="form-select form-select-sm" v-model.number="duracaoMinutos" @change="alterarDuracao">
                <option :value="0">Automática</option>
                <option v-for="m in [30, 60, 120, 180]" :key="m" :value="m">{{ m }} min</option>
              </select>
            </label>
          </div>

          <div id="avisos-dashboard" :key="abaAtual.id" class="notificacoes-list"
            :role="podeAnalisar ? 'tabpanel' : 'region'" :aria-labelledby="'aba-' + abaAtual.id" tabindex="0">
            <div v-if="!abaAtual.itens.length" class="text-center text-muted small py-3" role="status">
              <template v-if="abaAtual.id === 'notificacoes' ? loading : analisando">Carregando...</template>
              <template v-else-if="abaAtual.id !== 'notificacoes' && falhaAnalise">
                Recomendações indisponíveis.
                <button type="button" class="ver-todas" @click="carregarSugestoes">Tentar novamente</button>
              </template>
              <template v-else>{{ abaAtual.vazio }}</template>
            </div>
            <template v-for="{ chave, sugestao, foto, demanda, gargalo, notif, acao } in abaAtual.itens" :key="chave">
              <div v-if="!notif" :class="sugestao ? 'recomendacao' : 'aviso-com-visto'">
                <router-link v-if="sugestao" class="aviso-inteligente" :to="destinoSugestao(sugestao)">
                  <img v-if="foto && !fotosComErro.has(foto)" :key="foto" class="icone-aviso"
                    :src="foto" alt="" @error="fotosComErro.add(foto)" />
                  <svg v-else class="icone-aviso desenho" viewBox="0 0 32 32" aria-hidden="true">
                    <path d="m14 3 2.8 8.2L25 14l-8.2 2.8L14 25l-2.8-8.2L3 14l8.2-2.8ZM25 20l1.4 3.6L30 25l-3.6 1.4L25 30l-1.4-3.6L20 25l3.6-1.4Z"/>
                  </svg>
                  <div class="conteudo-aviso">
                    <div class="topo-aviso">
                      <span>Sugestão de realocação</span>
                      <small>{{ horarioAnalise }}</small>
                    </div>
                    <strong class="nome-aviso">{{ sugestao.funcionario }}</strong>
                    <div class="trajeto">
                      <span>{{ sugestao.etapaOrigem }} → <strong>{{ sugestao.etapaDestino }}</strong></span>
                      <span class="tempo-realocacao">
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                          stroke-width="2" stroke-linecap="round" aria-hidden="true">
                          <circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" />
                        </svg>
                        <span class="visually-hidden">Duração de </span>{{ sugestao.duracaoLabel }}
                      </span>
                    </div>
                    <div class="ganho">
                      <div>Eficiência geral prevista
                        <strong>{{ percentual(sugestao.antes.eficienciaGeral) }} → {{ percentual(sugestao.depois.eficienciaGeral) }}</strong>
                      </div>
                      <b>+{{ decimal(sugestao.deltaGeralPp) }} p.p.</b>
                      <div v-if="sugestao.pecasAdicionaisDestino != null" class="capacidade-prevista">
                        <template v-if="demanda?.pecasEquipe != null">
                          <div v-if="demanda.periodoMinutos !== sugestao.duracaoMinutos" class="periodo-projecao">
                            Projeção da equipe em {{ formatarPeriodo(demanda.periodoMinutos) }}
                          </div>
                          <div class="cenario-pecas">
                            Sem realocação <strong>{{ pecas(demanda.pecasEquipe) }}</strong>
                          </div>
                          <div class="cenario-pecas">
                            Com realocação <strong>{{ pecas(demanda.pecasEquipe + sugestao.pecasAdicionaisDestino) }}</strong>
                          </div>
                        </template>
                        <strong>{{ pecas(sugestao.pecasAdicionaisDestino) }} a mais</strong> em {{ sugestao.etapaDestino }}
                      </div>
                    </div>
                    <small v-if="sugestao.riscoGargalo || sugestao.origemSemEquipe" class="risco">
                      <span aria-hidden="true">⚠</span> {{ sugestao.etapaOrigem }}
                      {{ sugestao.origemSemEquipe ? 'pode ficar sem equipe.' : 'pode virar um gargalo.' }}
                    </small>
                    <small v-if="sugestao.confianca === 'baixa'" class="risco">
                      Baseado em poucos dados; use como apoio.
                    </small>
                    <details class="detalhes-sugestao" @click.stop>
                      <summary>Ver detalhes</summary>
                      <small>
                        Eficiência prevista de {{ sugestao.funcionario }} em {{ sugestao.etapaOrigem }}
                        ({{ percentual(sugestao.eficienciaIndividualPrevistaOrigem) }}) e em {{ sugestao.etapaDestino }}
                        ({{ percentual(sugestao.eficienciaIndividualPrevistaDestino) }}).
                      </small>
                    </details>

                  </div>
                </router-link>
                <router-link v-else class="aviso-inteligente gargalo"
                  :to="{ path: '/inteligencia-produtiva', query: { etapa: gargalo.idEtapa } }">
                  <svg class="icone-aviso desenho" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M10.3 4a2 2 0 0 1 3.4 0l8 14a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3ZM12 9v4m0 4v.1"/>
                  </svg>
                  <div class="conteudo-aviso">
                    <div class="topo-aviso"><span>Gargalo identificado</span><small>{{ horarioAnalise }}</small></div>
                    <strong class="nome-aviso">{{ gargalo.descricao }}</strong>
                    <div v-if="gargalo.eficienciaAtual != null">Eficiência de <b>{{ percentual(gargalo.eficienciaAtual) }}</b>.</div>
                    <div v-if="gargalo.metaPendente">{{ gargalo.metaPendente.toLocaleString('pt-BR') }}
                      {{ gargalo.metaPendente === 1 ? 'peça pendente' : 'peças pendentes' }}.</div>
                    <small>Ver análise da etapa →</small>
                  </div>
                </router-link>
                <div v-if="sugestao" class="acoes-recomendacao">
                  <small v-if="analise.janela?.foraDoExpediente" class="w-100 text-muted">
                    A confirmação estará disponível no início do turno.
                  </small>
                  <button type="button" class="btn btn-sm btn-success"
                    :disabled="confirmando || analisando || analise.janela?.foraDoExpediente"
                    @click="confirmarSugestao(sugestao)">Confirmar</button>

                </div>
                <button v-else type="button" class="acao-leitura visto-inteligente"
                  :title="acao" @click="marcarGargaloVisto(chave, gargalo)">
                  <span class="btn btn-sm btn-sm-notif" aria-hidden="true">✔</span>
                  <span>Marcar como lido</span>
                </button>
              </div>
              <div v-else class="notificacao-item mb-2 p-2 rounded shadow-sm d-flex justify-content-between align-items-start"
                :class="{ 'bg-light': !notif.lida, 'bg-body-tertiary': notif.lida }">
                <div>
                  <h6 class="mb-1 fw-semibold small">{{ notif.titulo }}</h6>
                  <p class="mb-1 text-muted very-small">{{ notif.mensagem }}</p>
                  <small class="text-secondary">
                    {{ formatarData(notif.criadaEm) }}
                  </small>
                </div>

                <button v-if="!notif.lida" type="button" class="acao-leitura" @click="marcarComoLida(notif.id)">
                  <span class="btn btn-sm btn-sm-notif" aria-hidden="true">✔</span>
                  <span>Marcar como lido</span>
                </button>
              </div>
            </template>
          </div>

        </div>
      </div>
    </div>

    <!-- DASHBOARD -->
    <div class="col-12 col-lg-7 col-xxl-8 mb-3">
      <div class="card border-0 shadow h-100 p-4 text-start bg-white">

        <div class="card-body">

          <h4 class="card-title mb-4">Indicadores de Produção</h4>

          <div class="row">

            <!-- PRODUÇÃO -->
            <div>
              <div class="grafico-card">
                <h6 id="titulo-producao-hoje">Produção Hoje</h6>
                <canvas ref="graficoProducao" role="img" aria-labelledby="titulo-producao-hoje"></canvas>
              </div>
            </div>
          </div>

        </div>

      </div>
    </div>

  </div>
</template>

<script>
import { useAuthStore } from "@/store/store"
import api from "@/Axios"
import { compartilhar, chaveGet } from "@/utils/requestControl"
import AlertaConfirmacao from "@/services/alertaConfirmacao"
import Chart from "chart.js/auto"
import { confirmarRealocacao } from '@/utils/realocacao'
import { chaveDosVistos, carregarVistos, salvarVistos, indicadoresDoGargalo, mudouProducao } from '@/utils/avisosDashboard'

export default {

  name: "ContainersGerais",

  data() {
    return {
      notificacoes: [],
      duracaoMinutos: 0,
      loading: true,
      analise: null,
      fotosComErro: new Set(),
      vistos: {},
      abaSelecionada: 'notificacoes',
      confirmando: false,
      analisando: false,
      falhaAnalise: false,

      resumoProducao: null,

      charts: {
        producao: null,
        funcionarios: null,
        etapas: null
      }
    }
  },

  computed: {
    chaveVistos() {
      return chaveDosVistos(useAuthStore().pegar_usuario)
    },
    inteligentes() {
      const dados = this.analise
      const fila = dados?.recomendacao ? [dados.recomendacao, ...(dados.outrasOportunidades || [])] : []
      const sugestoes = fila.filter(r => !r.avisoSimulacao && r.deltaGeralPp > 0)
        .map(sugestao => {
          const destino = dados.destinosFila?.[sugestao.etapaDestinoId] || dados
          return {
            chave: JSON.stringify([sugestao.funcionarioEmail, sugestao.etapaOrigemId, sugestao.etapaDestinoId]),
            foto: destino.profissionaisElegiveis?.find(pessoa => pessoa.funcionarioEmail === sugestao.funcionarioEmail)?.foto,
            demanda: destino.demandaDestino,
            sugestao,
          }
        })
      const gargalo = dados?.etapaPrioritaria
      if (gargalo?.podeSerPrioridade && dados.demandaDestino?.necessidadeAdicional !== 0) {
        sugestoes.unshift({ chave: 'gargalo-' + gargalo.idEtapa, gargalo, acao: 'Marcar gargalo como visualizado' })
      }
      return sugestoes
    },
    podeAnalisar() {
      return [1, 2].includes(useAuthStore().pegar_usuario?.permissoes)
    },
    abas() {
      const abas = [{
        id: 'notificacoes', nome: 'Notificações', vazio: 'Nenhuma notificação no momento.',
        itens: this.notificacoes.map(notif => ({ chave: 'notif-' + notif.id, notif })),
      }]
      if (this.podeAnalisar) {
        abas.push({
          id: 'realocacoes', nome: 'Realocações', vazio: 'Nenhum gargalo ou sugestão de realocação no momento.',
          itens: this.inteligentes.filter(aviso => !this.vistos[aviso.chave]),
        })
      }
      return abas
    },
    abaAtual() {
      return this.abas.find(aba => aba.id === this.abaSelecionada) || this.abas[0]
    },
    horarioAnalise() {
      if (this.analise.janela?.foraDoExpediente) return 'Próximo turno'
      return new Date(this.analise.geradoEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    },
  },

  watch: {
    chaveVistos: {
      immediate: true,
      handler(chave) {
        this.abaSelecionada = 'notificacoes'
        this.vistos = carregarVistos(chave)
      },
    },
  },

  methods: {
    navegarAbas(evento, indice) {
      const total = this.abas.length
      const destino = {
        ArrowRight: (indice + 1) % total,
        ArrowLeft: (indice + total - 1) % total,
        Home: 0,
        End: total - 1,
      }[evento.key]
      if (destino == null) return
      evento.preventDefault()
      this.abaSelecionada = this.abas[destino].id
      evento.currentTarget.parentElement.children[destino].focus()
    },
    async confirmarSugestao(sugestao) {
      if (this.confirmando || this.analisando) return
      const analise = this.analise
      this.confirmando = true
      try {
        const atualizar = await confirmarRealocacao(sugestao, analise,
          () => !this.analisando && analise === this.analise)
        if (atualizar) {
          this.analise = null
          await this.carregarSugestoes()
        }
      } finally {
        this.confirmando = false
      }
    },
    marcarGargaloVisto(chave, gargalo) {
      this.vistos[chave] = indicadoresDoGargalo(gargalo)
      salvarVistos(this.chaveVistos, this.vistos)
    },
    revisarVistos() {
      const aviso = this.inteligentes.find(item => item.gargalo)
      if (!aviso) return
      const visto = this.vistos[aviso.chave]
      if (visto && mudouProducao(visto, indicadoresDoGargalo(aviso.gargalo))) {
        delete this.vistos[aviso.chave]
        salvarVistos(this.chaveVistos, this.vistos)
      }
    },
    agendarViradaDoDia() {
      const meiaNoite = new Date().setHours(24, 0, 0, 0)
      this._virada = setTimeout(() => {
        this.analise = null
        this.vistos = carregarVistos(this.chaveVistos)
        this.carregarSugestoes()
        this.agendarViradaDoDia()
      }, meiaNoite - Date.now())
    },
    formatarPeriodo(minutos) {
      const horas = Math.floor(minutos / 60)
      const resto = minutos % 60
      return [horas && horas + 'h', resto && resto + 'min'].filter(Boolean).join(' ')
    },
    pecas(valor) {
      return valor.toLocaleString('pt-BR') + (valor === 1 ? ' peça' : ' peças')
    },
    decimal(valor) {
      return valor.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
    },
    percentual(valor) {
      return valor == null ? '—' : this.decimal(valor) + '%'
    },
    destinoSugestao({ funcionarioEmail, etapaOrigemId, etapaDestinoId }) {
      return {
        path: '/inteligencia-produtiva',
        state: { sugestaoDashboard: { funcionarioEmail, etapaOrigemId, etapaDestinoId } },
      }
    },
    alterarDuracao() {
      this.analise = null
      this.carregarSugestoes()
    },

    async carregarSugestoes() {
      const store = useAuthStore()
      if (!this.podeAnalisar) return
      if (this.analisando) {
        this._atualizarDepois = true
        return
      }
      this.analisando = true
      this.falhaAnalise = false
      const controller = new AbortController()
      this._consulta = controller
      try {
        const params = this.duracaoMinutos > 0
          ? { modoTempo: 'personalizado', minutos: this.duracaoMinutos, duracaoFixa: true, intervaloMinutos: 0, incluirFila: true, explicarComIA: false }
          : { modoTempo: 'restante', intervaloMinutos: 0, incluirFila: true, explicarComIA: false }
        const { data } = await api.post('/inteligencia-produtiva/simular-realocacao',
          params,
          { headers: { Authorization: store.pegar_token }, timeout: 30000, signal: controller.signal })
        if ((params.minutos ?? 0) !== this.duracaoMinutos) return
        this.analise = data
        this.revisarVistos()
      } catch {
        this.analise = null
        this.falhaAnalise = !controller.signal.aborted
      } finally {
        this.analisando = false
        if (this._atualizarDepois && !controller.signal.aborted) {
          this._atualizarDepois = false
          this.carregarSugestoes()
        }
      }
    },

    async carregarNotificacoes() {

      try {

        const store = useAuthStore()
        const token = store.pegar_token

        // Consulta idêntica em andamento é compartilhada (nunca disparada 2x)
        // e uma resposta antiga nunca sobrescreve a mais nova (seq).
        const chave = chaveGet("/notificacoes")
        const seq = (this._seqNotificacoes = (this._seqNotificacoes || 0) + 1)

        const response = await compartilhar(chave, () =>
          api.get("/notificacoes", {
            headers: { Authorization: token }
          })
        )

        if (seq !== this._seqNotificacoes) return // resposta antiga: ignora
        this.notificacoes = response.data.notificacoes || []

      } catch (error) {

        console.error("Erro ao carregar notificações:", error)

      } finally {

        this.loading = false

      }

    },

    async marcarComoLida(id) {

      try {

        const store = useAuthStore()
        const token = store.pegar_token

        await api.put(`/notificacoes/${id}/lida`,
          { lida: true },
          { headers: { Authorization: token } }
        )

        AlertaConfirmacao.fire({
          icon: "success",
          title: "Notificação marcada como lida!",
          timer: 1200,
          showConfirmButton: false
        })

        this.notificacoes = this.notificacoes.map(n =>
          n.id === id ? { ...n, lida: true } : n
        )

      } catch (error) {

        console.error("Erro ao marcar notificação:", error)

      }

    },

    async carregarResumoProducao() {

      try {

        const store = useAuthStore()
        const token = store.pegar_token

        const chave = chaveGet("/producao/resumo")
        const seq = (this._seqResumo = (this._seqResumo || 0) + 1)

        const response = await compartilhar(chave, () =>
          api.get("/producao/resumo", {
            headers: { Authorization: token }
          })
        )

        if (seq !== this._seqResumo) return // resposta antiga: ignora
        this.resumoProducao = response.data
        console.log("Resumo produção:", this.resumoProducao)
        await this.$nextTick()

        this.criarGraficos()

      } catch (error) {

        console.error("Erro ao carregar resumo produção:", error)

      }

    },

    criarGraficos() {

      if (!this.resumoProducao) return

      const dados = this.resumoProducao
      console.log("Dados para gráficos:", dados)
      /* ÚLTIMOS 7 DIAS */

      const diasOrdenados = Object.entries(dados.producaoPorDia || {})
        .sort((a, b) => new Date(a[0]) - new Date(b[0]))
        .slice(-7)

      const labelsDias = diasOrdenados.map(d => this.formatarDataGrafico(d[0]))
      const valoresDias = diasOrdenados.map(d => d[1])


      /* MÉDIA DE PRODUÇÃO */

      const total = valoresDias.reduce((acc, v) => acc + v, 0)
      const media = Math.round(total / valoresDias.length)

      const linhaMedia = labelsDias.map(() => media)


      /* DESTRUIR GRÁFICO ANTIGO */

      if (this.charts.producao) {
        this.charts.producao.destroy()
      }


      /* CRIAR GRÁFICO UNIFICADO */

      this.charts.producao = new Chart(
        this.$refs.graficoProducao.getContext("2d"),
        {
          data: {
            labels: labelsDias,

            datasets: [

              {
                type: "bar",
                label: "Produção diária",
                data: valoresDias,
                backgroundColor: "#14532D"
              },

              {
                type: "line",
                label: "Média produção",
                data: linhaMedia,
                borderColor: "#FF9F1C",
                tension: 0.3
              }

            ]
          },

          options: {

            responsive: true,

            plugins: {
              legend: {
                position: "bottom"
              },
              tooltip: {
                callbacks: {
                  footer: (items) => {
                    let total = items.reduce((s, i) => s + i.parsed.y, 0)
                    return "Total: " + total
                  }
                }
              }
            },

            scales: {
              x: {
                ticks: {
                  maxRotation: 45,
                  minRotation: 45
                }
              },
              y: {
                beginAtZero: true
              }
            }

          }

        }
      )

    },
    formatarDataGrafico(data) {
      console.log("Formatando data para gráfico:", data)
      const [ano, mes, dia] = data.split("-")

      return `${dia}/${mes}/${ano}`
    },
    formatarData(data) {

      const d = new Date(data)

      return d.toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit"
      })

    }

  },

  mounted() {
    this.agendarViradaDoDia()

    this.carregarNotificacoes()
    this.carregarSugestoes()
    this.carregarResumoProducao()
  },
  beforeUnmount() {
    clearTimeout(this._virada)
    this._consulta?.abort()
  }

}
</script>
<style scoped>
.abas-avisos {
  display: flex;
  flex: 1 0 100%;
  min-width: 0;
  border-bottom: 1px solid #dce5e1;
}
.abas-avisos button {
  display: flex;
  flex: 1 1 auto;
  justify-content: center;
  align-items: center;
  gap: .3rem;
  min-width: 0;
  margin: 0;
  padding: .65rem .15rem;
  background: transparent;
  border: 0;
  border-bottom: 3px solid transparent;
  border-radius: 0;
  color: #475569;
  font-size: .8rem;
  font-weight: 600;
}
.abas-avisos button:hover { background: #f5f7f8; }
.abas-avisos button[aria-selected="true"] {
  color: #103c30;
  border-bottom-color: #00683e;
}
.abas-avisos button:focus-visible { outline: 2px solid #374151; outline-offset: -2px; }
.abas-avisos .contador {
  background: #eef1f4;
  color: #374151;
  border-radius: 1rem;
  min-width: 1.25rem;
  line-height: 1.25rem;
  padding: 0 .32rem;
  font-size: .72rem;
}
.duracao-sugestao {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: .5rem;
  width: 100%;
  padding: .5rem .75rem;
  background: #f1f8f5;
  border-radius: .75rem;
  color: #103c30;
  font-size: .85rem;
  font-weight: 600;
}
.duracao-sugestao span {
  display: inline-flex;
  align-items: center;
  gap: .4rem;
}
.duracao-sugestao select {
  width: auto;
  min-height: 2.25rem;
  padding-left: .75rem;
  border: 1px solid #a3cbb9;
  border-radius: .55rem;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.duracao-sugestao select:hover { border-color: #00683e; }
.duracao-sugestao select:focus {
  border-color: #00683e;
  box-shadow: 0 0 0 .18rem rgba(0, 104, 62, .18);
}
@container (max-width: 421px) {
  .abas-avisos button { flex-direction: column; font-size: .74rem; overflow-wrap: anywhere; }
}
.painel-avisos {
  color: #103c30;
  min-width: 0;
  container-type: inline-size;
}
.contador {
  color: white;
  background: #00683e;
  border-radius: .55rem;
  font-size: .84rem;
  line-height: 1.4rem;
  font-weight: 700;
  text-align: center;
  min-width: 1.7rem;
  padding: .15rem .4rem;
}
.ver-todas {
  border: 0;
  background: transparent;
  padding: .25rem 0;
  color: #00683e;
  font-size: .82rem;
  font-weight: 700;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.notificacoes-list {
  /* Mantém os rótulos absolutos de acessibilidade na rolagem do painel. */
  position: relative;
  max-height: 355px;
  overflow-y: auto;
  padding: 3px;
  overflow-wrap: anywhere;
}
.aviso-com-visto { position: relative; }
.visto-inteligente {
  position: absolute;
  top: 1rem;
  right: 1rem;
  margin: 0;
}
.recomendacao {
  margin-bottom: .7rem;
  border: 1px solid #b9e4d3;
  border-radius: 1rem;
}
.recomendacao .aviso-inteligente {
  border: 0;
  margin: 0;
  box-shadow: none;
}
.acoes-recomendacao {
  display: flex;
  flex-wrap: wrap;
  gap: .5rem;
  padding: 0 .85rem .85rem;
}
.acoes-recomendacao button { flex: 1 0 auto; margin: 0; }
.gargalo .conteudo-aviso::before {
  content: '';
  float: right;
  width: 4.9rem;
  height: 4rem;
}
.topo-aviso { min-height: 1.9rem; }
.topo-aviso small { white-space: nowrap; }
.aviso-inteligente {
  display: flex;
  gap: .7rem;
  border: 1px solid #b9e4d3;
  border-radius: 1rem;
  padding: .85rem;
  margin-bottom: .7rem;
  text-decoration: none;
  color: #122f27;
  font-size: .84rem;
  line-height: 1.4;
  box-shadow: 0 2px 7px #123a2910;
}
.desenho {
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.icone-aviso {
  flex: none;
  padding: .55rem;
  width: 2.55rem;
  height: 2.55rem;
  border-radius: .7rem;
  color: white;
  background: #00683e;
}
img.icone-aviso { padding: 0; object-fit: cover; }
.conteudo-aviso { flex: 1; min-width: 0; }
.nome-aviso { display: block; margin: .25rem 0 .1rem; font-size: 1.08rem; }
.topo-aviso, .ganho {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: .35rem;
  flex-wrap: wrap;
}
.topo-aviso span, .ganho b {
  background: #d6f5e6;
  color: #005534;
  padding: .2rem .55rem;
  border-radius: 1rem;
  font-weight: 750;
}
.topo-aviso span { text-transform: uppercase; font-size: .65rem; letter-spacing: .025em; }
.conteudo-aviso small { color: #50635d; font-size: .75rem; }
.ganho {
  background: #f3f8f5;
  margin-top: .55rem;
  border-radius: .65rem;
  padding: .45rem .65rem;
  font-size: .75rem;
}
.trajeto, .tempo-realocacao { display: flex; align-items: center; gap: .35rem; }
.trajeto { flex-wrap: wrap; justify-content: space-between; overflow-wrap: anywhere; }
.trajeto strong, .detalhes-sugestao summary { color: #00683e; }
.tempo-realocacao { font-size: .78rem; font-weight: 600; white-space: nowrap; }
.ganho > div:first-child strong { display: block; font-size: .94rem; }
.capacidade-prevista { width: 100%; border-top: 1px solid #d8e7df; padding-top: .35rem; }
.periodo-projecao { color: #50635d; margin-bottom: .25rem; }
.cenario-pecas { display: flex; flex-wrap: wrap; gap: .1rem .4rem; margin-bottom: .2rem; }
.cenario-pecas strong { margin-left: auto; font-variant-numeric: tabular-nums; }
.capacidade-prevista > strong { color: #00683e; }
.detalhes-sugestao { margin-top: .45rem; font-size: .78rem; }
.detalhes-sugestao summary { font-weight: 600; }
.ganho b { font-size: .86rem; }
.gargalo { border-color: #e5e5de; }
.gargalo .icone-aviso, .gargalo .topo-aviso span { background: #ffe59b; color: #802e00; }
.gargalo .conteudo-aviso > small, .conteudo-aviso .risco { display: block; margin-top: .4rem; }
.conteudo-aviso .risco { color: #903b00; font-weight: bold; }
.aviso-inteligente:hover, .aviso-inteligente:focus-visible { border-color: #00794c; background: #f9fcfa; }
@container (max-width: 360px) {
  .aviso-inteligente { padding: .65rem; gap: .4rem; }
  .icone-aviso { width: 1.9rem; height: 1.9rem; padding: .36rem; }
  .topo-aviso span { font-size: .6rem; }
  .ganho { padding: .4rem; }
}

.notificacao-item {
  background: #f9f9f9;
  border-left: 3px solid var(--verde-escuro);
  font-size: .85rem;
  transition: .2s;
}

.notificacao-item:hover {
  background: #eef5ff;
}

.acao-leitura {
  display: flex;
  flex: none;
  flex-direction: column;
  align-items: center;
  gap: .2rem;
  width: 4rem;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--verde-escuro);
  font-size: .68rem;
  font-weight: 600;
  line-height: 1.2;
  text-align: center;
  text-wrap: balance;
}
.notificacao-item .acao-leitura { margin-left: .5rem; }
.btn-sm-notif {
  border-radius: 6px;
  font-size: .7rem;
  background: var(--verde-escuro);
  color: white;
  padding: .25rem .4rem;
}

.acao-leitura:hover .btn-sm-notif {
  background: #076d00;
}

.very-small {
  font-size: .75rem;
}

.grafico-card {
  background: #fafafa;
  border-radius: 10px;
  height: 300px;
}
</style>
