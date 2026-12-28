<template>
  <div class="relatorios-page">
    <SidebarNav />

    <main class="content-wrapper">
      <div class="container-fluid py-4">
        <header class="page-header">
          <h2>Relatórios</h2>
          <p>
            Relatórios de produção gerados no servidor. Escolha um relatório, informe o
            período e o PDF é montado no back end com a mesma base de cálculo dos
            indicadores.
          </p>
        </header>

        <section class="relatorios-grid">
          <article
            v-for="parte in partes"
            :key="parte.id"
            class="relatorio-card"
            :class="{ 'card-ocupado': processandoId === parte.id }"
          >
            <div class="card-topo">
              <div class="card-icon"><i :class="iconeParte(parte)"></i></div>
              <span class="card-numero">{{ String(parte.numero).padStart(2, '0') }}</span>
            </div>

            <h3>{{ parte.titulo }}</h3>
            <p>{{ parte.descricao }}</p>

            <div class="card-actions">
              <button
                type="button"
                :disabled="processando"
                @click="gerarParte(parte)"
              >
                <template v-if="processandoId === parte.id">
                  <i class="bi bi-arrow-repeat"></i> Gerando…
                </template>
                <template v-else>
                  <i class="bi bi-file-pdf"></i> Gerar PDF
                </template>
              </button>
            </div>
          </article>
        </section>
      </div>
    </main>
  </div>
</template>

<script>
import SidebarNav from '@/components/Sidebar.vue'
import { useAuthStore } from '@/store/store'
import api from '@/Axios'
import AlertaConfirmacao from '@/services/alertaConfirmacao'
import { saveAs } from 'file-saver'

const ROTULOS_PERIODO = {
  diario: 'Diário',
  semanal: 'Semanal',
  quinzenal: 'Quinzenal',
  mensal: 'Mensal',
  personalizado: 'Personalizado'
}

// Quais campos aparecem para cada tipo de período.
const GRUPOS_PERIODO = {
  diario: ['inicio'],
  semanal: ['inicio', 'fim'],
  personalizado: ['inicio', 'fim'],
  quinzenal: ['mesano', 'quinzena'],
  mensal: ['mesano']
}

const NOMES_MES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
]

// Ícones por relatório (mesma lista de 14 usada no back end).
const ICONES = {
  'periodo-resumo': 'bi bi-clipboard-data',
  'indicadores-qualidade': 'bi bi-shield-check',
  'comparacao-eficiencias': 'bi bi-speedometer2',
  'evolucao-diaria': 'bi bi-bar-chart-line',
  'desempenho-profissionais': 'bi bi-people',
  'analise-etapas': 'bi bi-diagram-3',
  'analise-ops': 'bi bi-box-seam',
  'metas-produtividade': 'bi bi-bullseye',
  'diagnostico-gerencial': 'bi bi-clipboard-pulse',
  'conclusao-executiva': 'bi bi-file-earmark-text',
  'tabela-etapas': 'bi bi-table',
  'metodologia-validacao': 'bi bi-calculator',
  'tabela-ops-status': 'bi bi-list-columns-reverse',
  'tabela-funcionarios': 'bi bi-person-vcard',
  completo: 'bi bi-file-earmark-pdf'
}

// Fallback local (a lista oficial vem do back end).
const PARTES_PADRAO = [
  { id: 'periodo-resumo', numero: 1, titulo: 'Identificação do período e resumo executivo', descricao: 'Identificação do estabelecimento e do período, indicadores-síntese e leitura rápida.' },
  { id: 'indicadores-qualidade', numero: 2, titulo: 'Indicadores gerais e qualidade dos dados', descricao: 'Volume, tempos, equipe e checklist de qualidade da base (cobertura, descartes e duplicidades).' },
  { id: 'comparacao-eficiencias', numero: 3, titulo: 'Comparação das 3 eficiências', descricao: 'Tempo padrão, tempo referência e tempo aplicado (eficiência geral) com decomposição do cálculo.' },
  { id: 'evolucao-diaria', numero: 4, titulo: 'Evolução diária da produção', descricao: 'Gráfico de barras da produção diária, gráfico de linhas das eficiências e tabela diária.' },
  { id: 'desempenho-profissionais', numero: 5, titulo: 'Desempenho individual dos profissionais', descricao: 'Ranking por eficiência geral, volume concluído e registrado e tempo trabalhado por profissional.' },
  { id: 'analise-etapas', numero: 6, titulo: 'Análise por etapa de produção', descricao: 'Volume, tempos e eficiências por etapa, por profissional e por OP.' },
  { id: 'analise-ops', numero: 7, titulo: 'Análise das ordens de produção', descricao: 'Panorama das OPs movimentadas, produção e eficiência por ordem.' },
  { id: 'metas-produtividade', numero: 8, titulo: 'Metas e produtividade', descricao: 'Produtividade diária e peças concluídas por profissional presente.' },
  { id: 'diagnostico-gerencial', numero: 9, titulo: 'Diagnóstico gerencial', descricao: 'Achados classificados por severidade, OPs com entrega vencida e indicadores de atenção.' },
  { id: 'conclusao-executiva', numero: 10, titulo: 'Conclusão executiva', descricao: 'Síntese narrativa do período, recomendações e resumo dos números que sustentam a decisão.' },
  { id: 'tabela-etapas', numero: 11, titulo: 'Tabela completa por etapa', descricao: 'Todos os campos calculados por etapa: produção, tempos, profissionais e as três eficiências.' },
  { id: 'metodologia-validacao', numero: 12, titulo: 'Metodologia e validação dos totais', descricao: 'Regras oficiais de cálculo e reconciliação entre dias, OPs, etapas e profissionais.' },
  { id: 'tabela-ops-status', numero: 13, titulo: 'Tabela completa das OPs e seus status', descricao: 'Todas as OPs com status, quantidade, datas e percentual da meta no período.' },
  { id: 'tabela-funcionarios', numero: 14, titulo: 'Tabela dos funcionários', descricao: 'Quadro de funcionários com dados cadastrais, volume, tempo trabalhado e eficiências.' },
  { id: 'completo', numero: 15, titulo: 'Relatório completo — todas as partes', descricao: 'As 14 partes reunidas em um único PDF, com índice, cada parte em página própria e paginação contínua.' }
]

export default {
  name: 'RelatoriosView',

  components: {
    SidebarNav,
  },

  setup() {
    const store = useAuthStore()
    return { store }
  },

  data() {
    return {
      partes: PARTES_PADRAO,
      processando: false,
      processandoId: null
    }
  },

  mounted() {
    this.carregarPartes()
  },

  methods: {
    iconeParte(parte) {
      return ICONES[parte.id] || 'bi bi-file-earmark-bar-graph'
    },

    dataAtual() {
      const hoje = new Date()
      const ano = hoje.getFullYear()
      const mes = String(hoje.getMonth() + 1).padStart(2, '0')
      const dia = String(hoje.getDate()).padStart(2, '0')
      return `${ano}-${mes}-${dia}`
    },

    async carregarPartes() {
      try {
        const { data } = await api.get('/relatorios/producao/partes', {
          headers: { Authorization: this.store.pegar_token }
        })

        if (Array.isArray(data?.partes) && data.partes.length) {
          this.partes = data.partes
        }
      } catch (error) {
        // A grade local mantém a página utilizável mesmo sem a lista do servidor.
        console.warn('Não foi possível carregar a lista de relatórios:', error?.message)
      }
    },

    /**
     * Seletor de período (mesmo contrato usado pelos relatórios do back end).
     */
    async pedirPeriodo(titulo = 'Período do relatório') {
      const hoje = this.dataAtual()
      const agora = new Date()

      const { value: filtros, isConfirmed } = await AlertaConfirmacao.fire({
        title: titulo,
        width: 560,
        buttonsStyling: false,
        customClass: {
          popup: 'mp-popup',
          title: 'mp-titulo',
          htmlContainer: 'mp-corpo',
          confirmButton: 'mp-btn mp-btn--principal',
          cancelButton: 'mp-btn mp-btn--secundario',
          actions: 'mp-acoes'
        },
        html: `
          <div class="mp">
            <p class="mp-sub">Escolha o recorte de tempo do relatório.</p>

            <div class="mp-tipos" role="radiogroup" aria-label="Tipo de período">
              ${Object.keys(ROTULOS_PERIODO).map(tipo => `
                <label class="mp-tipo">
                  <input type="radio" name="rel-tipo" value="${tipo}" ${tipo === 'diario' ? 'checked' : ''}>
                  <span>${ROTULOS_PERIODO[tipo]}</span>
                </label>
              `).join('')}
            </div>

            <div class="mp-grid">
              <div class="mp-campo" data-grupo="inicio">
                <label for="rel-inicial">Data inicial</label>
                <input id="rel-inicial" class="mp-input" type="date" value="${hoje}">
              </div>

              <div class="mp-campo" data-grupo="fim">
                <label for="rel-final">Data final</label>
                <input id="rel-final" class="mp-input" type="date" value="${hoje}">
              </div>

              <div class="mp-campo" data-grupo="mesano">
                <label for="rel-mes">Mês</label>
                <select id="rel-mes" class="mp-input">
                  ${Array.from({ length: 12 }, (_, i) => `
                    <option value="${i + 1}" ${i + 1 === agora.getMonth() + 1 ? 'selected' : ''}>
                      ${NOMES_MES[i]}
                    </option>
                  `).join('')}
                </select>
              </div>

              <div class="mp-campo" data-grupo="mesano">
                <label for="rel-ano">Ano</label>
                <input id="rel-ano" class="mp-input" type="number" min="2000" max="2100" value="${agora.getFullYear()}">
              </div>

              <div class="mp-campo mp-campo--full" data-grupo="quinzena">
                <label for="rel-quinzena">Quinzena</label>
                <select id="rel-quinzena" class="mp-input">
                  <option value="1">1ª quinzena (01 a 15)</option>
                  <option value="2">2ª quinzena (16 ao fim do mês)</option>
                </select>
              </div>
            </div>
          </div>
        `,
        showCancelButton: true,
        confirmButtonText: 'Continuar',
        cancelButtonText: 'Cancelar',
        didOpen: () => {
          const popup = AlertaConfirmacao.getPopup()
          const radios = popup.querySelectorAll('input[name="rel-tipo"]')
          const rotuloInicio = popup.querySelector('label[for="rel-inicial"]')

          const atualizar = () => {
            const marcado = popup.querySelector('input[name="rel-tipo"]:checked')
            const tipo = marcado ? marcado.value : 'diario'
            const grupos = GRUPOS_PERIODO[tipo] || []

            popup.querySelectorAll('[data-grupo]').forEach(el => {
              el.classList.toggle('mp-oculto', !grupos.includes(el.dataset.grupo))
            })

            if (rotuloInicio) {
              rotuloInicio.textContent = tipo === 'diario' ? 'Data' : 'Data inicial'
            }
          }

          radios.forEach(radio => radio.addEventListener('change', atualizar))
          atualizar()
        },
        preConfirm: () => {
          const marcado = document.querySelector('input[name="rel-tipo"]:checked')
          const tipo = marcado ? marcado.value : 'diario'
          const dataInicial = document.getElementById('rel-inicial').value
          const dataFinal = document.getElementById('rel-final').value
          const mes = document.getElementById('rel-mes').value
          const ano = document.getElementById('rel-ano').value
          const quinzena = document.getElementById('rel-quinzena').value

          if (tipo === 'diario' && !dataInicial) {
            AlertaConfirmacao.showValidationMessage('Informe a data.')
            return false
          }

          if (['semanal', 'personalizado'].includes(tipo)) {
            if (!dataInicial || !dataFinal || dataInicial > dataFinal) {
              AlertaConfirmacao.showValidationMessage('Informe um intervalo de datas válido.')
              return false
            }
          }

          if (['mensal', 'quinzenal'].includes(tipo) && !ano) {
            AlertaConfirmacao.showValidationMessage('Informe o ano.')
            return false
          }

          const params = { tipo }

          if (['diario', 'semanal', 'personalizado'].includes(tipo)) {
            params.dataInicial = dataInicial
          }

          if (['semanal', 'personalizado'].includes(tipo)) {
            params.dataFinal = dataFinal
          }

          if (['mensal', 'quinzenal'].includes(tipo)) {
            params.mes = mes
            params.ano = ano
          }

          if (tipo === 'quinzenal') {
            params.quinzena = quinzena
          }

          return params
        }
      })

      return isConfirmed ? filtros : null
    },

    nomeArquivoDaResposta(resposta, parte) {
      const disposicao = resposta?.headers?.['content-disposition'] || ''
      const trecho = /filename="([^"]+)"/i.exec(disposicao)

      if (trecho?.[1]) return trecho[1]

      return `LinhaTex_${String(parte.numero).padStart(2, '0')}_${parte.id}.pdf`
    },

    async gerarParte(parte) {
      const filtros = await this.pedirPeriodo(parte.titulo)
      if (!filtros) return

      this.processando = true
      this.processandoId = parte.id

      try {
        const resposta = await api.get(`/relatorios/producao/partes/${parte.id}`, {
          params: filtros,
          responseType: 'blob',
          headers: { Authorization: this.store.pegar_token }
        })

        saveAs(
          new Blob([resposta.data], { type: 'application/pdf' }),
          this.nomeArquivoDaResposta(resposta, parte)
        )
      } catch (error) {
        console.error(error)

        let mensagem = 'Não foi possível gerar o relatório. Verifique se existem dados no período.'
        const dados = error?.response?.data

        if (dados instanceof Blob) {
          try {
            const texto = await dados.text()
            const json = JSON.parse(texto)
            if (json?.message) mensagem = json.message
          } catch (_) {
            /* mantém a mensagem padrão */
          }
        } else if (dados?.message) {
          mensagem = dados.message
        }

        AlertaConfirmacao.fire('Erro', mensagem, 'error')
      } finally {
        this.processando = false
        this.processandoId = null
      }
    }
  }
}
</script>

<style scoped>
.content-wrapper {
  min-height: 100vh;
  padding-left: var(--sidebar-largura, 200px);
  flex-grow: 1;
  background: #f7f8fa;
}

.page-header h2 {
  font-size: 22px;
  font-weight: 700;
  color: #202923;
  margin-bottom: 6px;
}

.page-header p {
  color: #68736c;
  font-size: 13.5px;
  line-height: 1.6;
  max-width: 780px;
  margin: 0;
}

.relatorios-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(272px, 1fr));
  grid-auto-rows: 1fr;
  gap: 20px;
  margin-top: 24px;
}

.relatorio-card {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 268px;
  background: #fff;
  border: 1px solid #e8ece9;
  border-radius: 14px;
  padding: 22px;
  box-shadow: 0 3px 12px rgba(0, 0, 0, .04);
  transition: transform .2s, box-shadow .2s, border-color .2s;
}

.relatorio-card:hover {
  transform: translateY(-3px);
  border-color: #c7e3d4;
  box-shadow: 0 8px 22px rgba(0, 0, 0, .08);
}

.card-ocupado {
  border-color: #c7e3d4;
}

.card-topo {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 16px;
}

.card-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 12px;
  background: #eaf3ed;
  color: #164b33;
  font-size: 21px;
}

.card-numero {
  font-size: 12px;
  font-weight: 700;
  letter-spacing: .06em;
  color: #164b33;
  background: #f2fbf6;
  border: 1px solid #c7e3d4;
  border-radius: 999px;
  padding: 4px 9px;
}

.relatorio-card h3 {
  font-size: 15.5px;
  font-weight: 700;
  line-height: 1.35;
  color: #202923;
  margin: 0 0 8px;
}

.relatorio-card p {
  color: #68736c;
  font-size: 13px;
  line-height: 1.55;
  margin: 0;
  flex-grow: 1;
}

.card-actions {
  display: flex;
  gap: 9px;
  margin-top: 18px;
}

.card-actions button {
  width: 100%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  border: 0;
  border-radius: 8px;
  padding: 10px 14px;
  background: #164b33;
  color: #fff;
  font-family: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background .15s;
}

.card-actions button:hover {
  background: #236344;
}

.card-actions button:disabled {
  opacity: .6;
  cursor: not-allowed;
}

@media (max-width: 768px) {
  .content-wrapper {
    padding-left: 0;
  }
}
</style>

<!-- Estilos do modal de período (SweetAlert é renderizado no body) -->
<style>
.mp-popup {
  border-radius: 18px;
  padding: 26px 26px 20px;
  box-shadow: 0 24px 60px rgba(12, 40, 26, .22);
}

.mp-titulo {
  padding: 0;
  font-size: 18px;
  font-weight: 700;
  color: #14281d;
  text-align: left;
}

.mp-corpo {
  margin-top: 10px;
}

.mp-sub {
  margin: 0 0 18px;
  font-size: 12.5px;
  line-height: 1.55;
  color: #6b7a71;
}

.mp-tipos {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(92px, 1fr));
  gap: 8px;
  margin-bottom: 20px;
}

.mp-tipo {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 9px 8px;
  border: 1px solid #dde5e0;
  border-radius: 10px;
  background: #f7faf8;
  font-size: 12.5px;
  font-weight: 600;
  color: #4a5b51;
  cursor: pointer;
  transition: background .15s ease, border-color .15s ease, color .15s ease, box-shadow .15s ease;
}

.mp-tipo input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.mp-tipo:hover {
  border-color: #b9d7c7;
  background: #eff8f3;
}

.mp-tipo input:checked + span {
  color: #fff;
  font-weight: 700;
}

.mp-tipo:has(input:checked) {
  background: #164b33;
  border-color: #164b33;
  box-shadow: 0 4px 10px rgba(22, 75, 51, .22);
}

.mp-tipo:has(input:focus-visible) {
  outline: 2px solid #164b33;
  outline-offset: 2px;
}

.mp-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px 12px;
  text-align: left;
}

.mp-campo {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.mp-campo--full {
  grid-column: 1 / -1;
}

.mp-campo label {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: .04em;
  text-transform: uppercase;
  color: #7b8a81;
}

.mp-input {
  width: 100%;
  box-sizing: border-box;
  margin: 0;
  padding: 10px 12px;
  border: 1px solid #dde5e0;
  border-radius: 10px;
  background: #fff;
  font-family: inherit;
  font-size: 13.5px;
  color: #223029;
  transition: border-color .15s ease, box-shadow .15s ease;
}

.mp-input:focus {
  outline: none;
  border-color: #164b33;
  box-shadow: 0 0 0 3px rgba(22, 75, 51, .12);
}

.mp-oculto {
  display: none !important;
}

.mp-acoes {
  margin-top: 22px;
  gap: 10px;
}

.mp-btn {
  border: 0;
  border-radius: 10px;
  padding: 11px 18px;
  font-family: inherit;
  font-size: 13.5px;
  font-weight: 700;
  cursor: pointer;
  transition: background .15s ease;
}

.mp-btn--principal {
  background: #164b33;
  color: #fff;
}

.mp-btn--principal:hover {
  background: #1d6543;
}

.mp-btn--secundario {
  background: #eef2f0;
  color: #47554c;
}

.mp-btn--secundario:hover {
  background: #e2e8e4;
}

@media (max-width: 520px) {
  .mp-popup {
    padding: 20px 16px 16px;
  }

  .mp-grid {
    grid-template-columns: 1fr;
  }

  .mp-acoes {
    flex-direction: column-reverse;
  }

  .mp-btn {
    width: 100%;
  }
}
</style>
