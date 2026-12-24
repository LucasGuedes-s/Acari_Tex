<template>
  <div class="row align-items-stretch">

    <!-- NOTIFICAÇÕES -->
    <div class="col-12 col-lg-5 col-xxl-4 mb-3">
      <div class="card border-0 shadow-sm h-100 text-start p-3 bg-white">
        <div class="card-body d-flex flex-column p-1 painel-avisos">

          <div class="d-flex align-items-center gap-2 mb-3 flex-wrap">
            <svg width="23" height="23" viewBox="0 0 24 24" class="desenho" aria-hidden="true">
              <path d="M5 10a7 7 0 0 1 14 0c0 5 2 6 2 8H3c0-2 2-3 2-8ZM10 21q2 2 4 0M12 2v1"/>
            </svg>
            <h6 class="fw-bold mb-0">Notificações</h6>
            <span v-if="avisos.length" class="contador">{{ avisos.length }}</span>
          </div>

          <div v-if="!avisos.length && (loading || analisando)" class="text-center text-muted small">
            Carregando notificações...
          </div>
          <div v-else-if="!avisos.length && !falhaAnalise" class="text-center text-muted small">
            Nenhuma notificação no momento.
          </div>

          <div id="avisos-dashboard" class="notificacoes-list">
            <template v-for="{ chave, sugestao, gargalo, notif, acao } in avisos" :key="chave">
              <div v-if="!notif" class="aviso-com-visto">
                <router-link v-if="sugestao" class="aviso-inteligente" :to="destinoSugestao(sugestao)">
                  <svg class="icone-aviso desenho" viewBox="0 0 32 32" aria-hidden="true">
                    <path d="m14 3 2.8 8.2L25 14l-8.2 2.8L14 25l-2.8-8.2L3 14l8.2-2.8ZM25 20l1.4 3.6L30 25l-3.6 1.4L25 30l-1.4-3.6L20 25l3.6-1.4Z"/>
                  </svg>
                  <div class="conteudo-aviso">
                    <div class="topo-aviso">
                      <span>Recomendação inteligente</span>
                      <small>{{ horarioAnalise }}</small>
                    </div>
                    <strong class="nome-aviso">{{ sugestao.funcionario }}</strong>
                    <div>{{ sugestao.etapaOrigem }} → <b>{{ sugestao.etapaDestino }}</b> · {{ sugestao.duracaoLabel }}</div>
                    <div class="ganho">
                      <div>Eficiência geral
                        <strong>{{ percentual(sugestao.antes.eficienciaGeral) }} → {{ percentual(sugestao.depois.eficienciaGeral) }}</strong>
                      </div>
                      <b>+{{ decimal(sugestao.deltaGeralPp) }} p.p.</b>
                    </div>
                    <small v-if="sugestao.riscoGargalo" class="risco">Risco de gargalo na origem</small>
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
                <button type="button" class="acao-leitura visto-inteligente"
                  :title="acao" @click="dispensarAviso({ chave, sugestao, gargalo })">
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
          <small v-if="falhaAnalise" class="text-muted" role="status">
            Recomendações indisponíveis.
            <button type="button" class="ver-todas" @click="carregarSugestoes">Tentar novamente</button>
          </small>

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
                <h6>Produção Hoje</h6>
                <canvas ref="graficoProducao"></canvas>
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
import Swal from "sweetalert2"
import Chart from "chart.js/auto"
import { chaveDosVistos, carregarVistos, salvarVistos, indicadoresDoAviso, mudouProducao } from '@/utils/avisosDashboard'

export default {

  name: "ContainersGerais",

  data() {
    return {
      notificacoes: [],
      loading: true,
      analise: null,
      vistos: {},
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
        .map(sugestao => ({
          chave: JSON.stringify([sugestao.funcionarioEmail, sugestao.etapaOrigemId, sugestao.etapaDestinoId]),
          sugestao,
          acao: 'Dispensar sugestão',
        }))
      const gargalo = dados?.etapaPrioritaria
      if (gargalo?.podeSerPrioridade && dados.demandaDestino?.necessidadeAdicional !== 0) {
        sugestoes.unshift({ chave: 'gargalo-' + gargalo.idEtapa, gargalo, acao: 'Marcar gargalo como visualizado' })
      }
      return sugestoes
    },
    avisos() {
      const tradicionais = this.notificacoes.map(notif => ({ chave: 'notif-' + notif.id, notif }))
      return [...tradicionais, ...this.inteligentes.filter(aviso => !this.vistos[aviso.chave])]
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
        this.vistos = carregarVistos(chave)
      },
    },
  },

  methods: {
    dispensarAviso(aviso) {
      this.vistos[aviso.chave] = indicadoresDoAviso(aviso)
      salvarVistos(this.chaveVistos, this.vistos)
    },
    revisarVistos() {
      let mudou = false
      for (const aviso of this.inteligentes) {
        const visto = this.vistos[aviso.chave]
        if (visto && mudouProducao(visto, indicadoresDoAviso(aviso))) {
          delete this.vistos[aviso.chave]
          mudou = true
        }
      }
      if (mudou) salvarVistos(this.chaveVistos, this.vistos)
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
    async carregarSugestoes() {
      const store = useAuthStore()
      if (![1, 2].includes(store.pegar_usuario?.permissoes)) return
      if (this.analisando) {
        this._atualizarDepois = true
        return
      }
      this.analisando = true
      this.falhaAnalise = false
      const controller = new AbortController()
      this._consulta = controller
      try {
        const { data } = await api.post('/inteligencia-produtiva/simular-realocacao',
          { modoTempo: 'restante', intervaloMinutos: 0, incluirFila: true, explicarComIA: false },
          { headers: { Authorization: store.pegar_token }, timeout: 30000, signal: controller.signal })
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

        Swal.fire({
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
.conteudo-aviso::before {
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
.ganho strong { display: block; font-size: .94rem; }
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
