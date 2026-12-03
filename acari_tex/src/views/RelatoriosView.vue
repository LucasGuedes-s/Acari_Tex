<template>
  <div class="relatorios-page">
    <SidebarNav />

    <main class="content-wrapper">
      <div class="container-fluid py-4">
        <header class="page-header">
          <h2>Relatórios</h2>
          <p>
            Relatório executivo de produção e relatórios específicos:
            situação das OPs, ficha de uma OP, mapa do dia e OPs selecionadas.
          </p>
        </header>

        <!-- RELATÓRIO COMPLETO (PRINCIPAL) -->
        <section class="relatorio-principal">
          <article class="relatorio-card relatorio-card--principal">
            <div class="principal-topo">
              <div class="card-icon"><i class="bi bi-file-earmark-bar-graph"></i></div>
              <span class="badge-completo"><i class="bi bi-stars"></i> Completo · 8 seções</span>
            </div>
            <h3>Relatório executivo de produção</h3>
            <p>
              Relatório executivo com capa e metodologia, resumo executivo, evolução diária,
              desempenho por OP, desempenho dos profissionais, análise por etapa,
              detalhamento auditável dos apontamentos e conclusão com indicadores de atenção.
            </p>
            <div class="card-actions">
              <button @click="gerarRelatorioCompleto" :disabled="processando">
                <i class="bi bi-file-pdf"></i> Gerar relatório executivo
              </button>
            </div>
          </article>
        </section>

        <h3 class="titulo-partes">Relatórios específicos</h3>

        <section class="relatorios-grid">
          <!-- RELAÇÃO GERAL DE OPs -->
          <article class="relatorio-card">
            <div class="card-icon"><i class="bi bi-list-check"></i></div>
            <h3>Situação das OPs</h3>
            <p>
              Retrato atual de todas as ordens de produção,
              separadas por status, quantidade e descrição.
            </p>
            <div class="card-actions">
              <button @click="gerarRelacaoOPs" :disabled="processando">
                <i class="bi bi-file-pdf"></i> Gerar PDF
              </button>
            </div>
          </article>

          <!-- DESEMPENHO POR OP -->
          <article class="relatorio-card">
            <div class="card-icon"><i class="bi bi-bar-chart-line"></i></div>
            <h3>Ficha da OP</h3>
            <p>
              Ficha completa de uma ordem de produção: quantidades,
              produção por etapa e por profissional.
            </p>
            <div class="card-actions">
              <button @click="gerarDesempenhoOP('pdf')" :disabled="processando">
                <i class="bi bi-file-pdf"></i> PDF
              </button>
              <button class="btn-secundario" @click="gerarDesempenhoOP('excel')" :disabled="processando">
                <i class="bi bi-file-earmark-excel"></i> Excel
              </button>
            </div>
          </article>

          <!-- MAPA DIÁRIO -->
          <article class="relatorio-card">
            <div class="card-icon"><i class="bi bi-calendar3"></i></div>
            <h3>Mapa do dia (hora × profissional)</h3>
            <p>
              Mapa do dia com os registros por funcionário,
              OP, etapa, horário e eficiência.
            </p>
            <div class="card-actions">
              <button @click="gerarMapaDiario('pdf')">
                <i class="bi bi-file-pdf"></i> PDF
              </button>
              <button class="btn-secundario" @click="gerarMapaDiario('excel')">
                <i class="bi bi-file-earmark-excel"></i> Excel
              </button>
            </div>
          </article>

          <!-- OPs SELECIONADAS -->
          <article class="relatorio-card">
            <div class="card-icon"><i class="bi bi-check2-square"></i></div>
            <h3>Relatório de OPs selecionadas</h3>
            <p>
              Escolha uma ou mais ordens de produção para
              gerar um relatório personalizado.
            </p>
            <div class="card-actions">
              <button @click="gerarRelatorioOPsSelecionadas" :disabled="processando">
                <i class="bi bi-file-pdf"></i> Gerar PDF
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
import Swal from 'sweetalert2'
import { gerarPDF } from '@/utils/functions/GerarPDF'
import { gerarPdfOPs } from '@/utils/functions/PDFDashboard'
import { exportarProducaoPDF } from '@/utils/functions/GerarPDFPeca'
import { exportarProducaoExcel } from '@/utils/functions/GerarExcel'
import { saveAs } from 'file-saver'

const STATUS = {
  nao_iniciado: 'Não iniciadas',
  em_progresso: 'Em andamento',
  coleta: 'Aguardando coleta',
  finalizado: 'Finalizadas'
}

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
      processando: false
    }
  },

  methods: {
    dataAtual() {
      const hoje = new Date()
      const ano = hoje.getFullYear()
      const mes = String(hoje.getMonth() + 1).padStart(2, '0')
      const dia = String(hoje.getDate()).padStart(2, '0')
      return `${ano}-${mes}-${dia}`
    },

    escaparHtml(valor) {
      return String(valor ?? '').replace(/[&<>"']/g, caractere => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
      })[caractere])
    },

    async buscarOPs() {
      const { data } = await api.get('/pecas', {
        headers: {
          Authorization: this.store.pegar_token
        }
      })

      return data.peca || {}
    },

    todasAsOPs(pecasPorStatus) {
      return Object.entries(pecasPorStatus).flatMap(([status, lista]) =>
        (Array.isArray(lista) ? lista : []).map(peca => ({
          ...peca,
          status
        }))
      )
    },

    /**
     * Seletor de período do relatório completo (mesmo contrato de antes).
     */
    async pedirPeriodo(titulo = 'Período do relatório') {
      const hoje = this.dataAtual()
      const agora = new Date()

      const { value: filtros, isConfirmed } = await Swal.fire({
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
          const popup = Swal.getPopup()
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
            Swal.showValidationMessage('Informe a data.')
            return false
          }

          if (['semanal', 'personalizado'].includes(tipo)) {
            if (!dataInicial || !dataFinal || dataInicial > dataFinal) {
              Swal.showValidationMessage('Informe um intervalo de datas válido.')
              return false
            }
          }

          if (['mensal', 'quinzenal'].includes(tipo) && !ano) {
            Swal.showValidationMessage('Informe o ano.')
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

    async gerarRelacaoOPs() {
      this.processando = true

      try {
        const pecas = await this.buscarOPs()
        await gerarPDF(pecas, 'Situação das OPs', 'LinhaTex_Situacao-OPs.pdf')
      } catch (error) {
        console.error(error)
        Swal.fire('Erro', 'Não foi possível gerar a situação das OPs.', 'error')
      } finally {
        this.processando = false
      }
    },

    async gerarRelatorioCompleto() {
      const filtros = await this.pedirPeriodo('Relatório executivo de produção')
      if (!filtros) return

      this.processando = true

      try {
        const response = await api.get('/relatorios/producao', {
          params: filtros,
          responseType: 'blob',
          headers: {
            Authorization: this.store.pegar_token
          }
        })

        saveAs(
          new Blob([response.data], { type: 'application/pdf' }),
          `LinhaTex_Executivo_${filtros.tipo}.pdf`
        )
      } catch (error) {
        console.error(error)
        Swal.fire('Erro', 'Não foi possível gerar o relatório completo. Verifique se existem dados no período.', 'error')
      } finally {
        this.processando = false
      }
    },

    async gerarRelatorioOPsSelecionadas() {
      this.processando = true

      try {
        const pecasPorStatus = await this.buscarOPs()
        const todas = this.todasAsOPs(pecasPorStatus)

        if (!todas.length) {
          return Swal.fire('Aviso', 'Não existem OPs para selecionar.', 'info')
        }

        const opcoesStatus = {
          '': 'Todos os status',
          ...STATUS
        }

        const { value: status, isConfirmed } = await Swal.fire({
          title: 'Filtrar OPs',
          input: 'select',
          inputOptions: opcoesStatus,
          inputPlaceholder: 'Selecione um status',
          showCancelButton: true,
          confirmButtonText: 'Continuar',
          cancelButtonText: 'Cancelar',
          confirmButtonColor: '#164b33'
        })

        if (!isConfirmed) return

        const filtradas = status
          ? todas.filter(op => op.status === status)
          : todas

        if (!filtradas.length) {
          return Swal.fire('Aviso', 'Não existem OPs nesse status.', 'info')
        }

        const html = filtradas.map(op => `
          <label class="op-check">
            <input
              type="checkbox"
              class="swal-op-selecionada"
              value="${Number(op.id_da_op)}"
              checked
            >
            <span>
              <strong>OP #${Number(op.id_da_op)}</strong>
              — ${this.escaparHtml(op.descricao)}
              <small>${Number(op.quantidade_pecas) || 0} peças</small>
            </span>
          </label>
        `).join('')

        const resultado = await Swal.fire({
          title: 'Selecionar ordens de produção',
          html: `<div class="lista-op-modal">${html}</div>`,
          width: 650,
          showCancelButton: true,
          confirmButtonText: 'Gerar PDF',
          cancelButtonText: 'Cancelar',
          confirmButtonColor: '#164b33',
          preConfirm: () => {
            const selecionadas = [
              ...document.querySelectorAll('.swal-op-selecionada:checked')
            ].map(input => Number(input.value))

            if (!selecionadas.length) {
              Swal.showValidationMessage('Selecione pelo menos uma OP.')
              return false
            }

            return selecionadas
          }
        })

        if (!resultado.isConfirmed) return

        const ids = resultado.value
        const selecionadas = filtradas.filter(op =>
          ids.includes(Number(op.id_da_op))
        )

        await gerarPdfOPs(selecionadas)
      } catch (error) {
        console.error(error)
        Swal.fire('Erro', 'Não foi possível gerar o relatório.', 'error')
      } finally {
        this.processando = false
      }
    },

    async gerarDesempenhoOP(formato) {
      this.processando = true

      try {
        const pecasPorStatus = await this.buscarOPs()
        const todas = this.todasAsOPs(pecasPorStatus)

        if (!todas.length) {
          return Swal.fire('Aviso', 'Não existem OPs cadastradas.', 'info')
        }

        const inputOptions = {}
        todas.forEach(op => {
          inputOptions[op.id_da_op] =
            `OP #${op.id_da_op} — ${op.descricao}`
        })

        const { value: id, isConfirmed } = await Swal.fire({
          title: 'Selecionar OP',
          input: 'select',
          inputOptions,
          inputPlaceholder: 'Escolha uma ordem de produção',
          showCancelButton: true,
          confirmButtonText: 'Gerar relatório',
          cancelButtonText: 'Cancelar',
          confirmButtonColor: '#164b33'
        })

        if (!isConfirmed || !id) return

        const { data } = await api.get(`/estatisticas/${id}`, {
          headers: {
            Authorization: this.store.pegar_token
          }
        })

        const detalhes = data.estatisticas

        if (!detalhes) {
          return Swal.fire('Aviso', 'Não foram encontrados dados para essa OP.', 'info')
        }

        if (formato === 'pdf') {
          await exportarProducaoPDF(detalhes)
        } else {
          await exportarProducaoExcel(detalhes)
        }
      } catch (error) {
        console.error(error)
        Swal.fire('Erro', 'Não foi possível gerar o relatório da OP.', 'error')
      } finally {
        this.processando = false
      }
    },

    async gerarMapaDiario(formato) {
      const { value: data, isConfirmed } = await Swal.fire({
        title: 'Mapa do dia (hora × profissional)',
        input: 'date',
        inputValue: this.dataAtual(),
        showCancelButton: true,
        confirmButtonText: 'Continuar',
        cancelButtonText: 'Cancelar',
        confirmButtonColor: '#164b33',
        inputValidator: value => !value ? 'Selecione uma data.' : undefined
      })

      if (!isConfirmed || !data) return

      this.$router.push({
        path: '/producao-funcionarios',
        query: {
          exportar: formato,
          data
        }
      })
    }
  }
}
</script>

<style scoped>
.content-wrapper {
  min-height: 100vh;
  padding-left: 200px;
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

.relatorio-principal {
  margin-top: 22px;
}

.relatorio-card--principal {
  max-width: 780px;
  border: 1px solid #c7e3d4;
  background: linear-gradient(180deg, #f2fbf6 0%, #ffffff 60%);
  box-shadow: 0 6px 18px rgba(13, 102, 50, .08);
}

.principal-topo {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}

.principal-topo .card-icon {
  margin-bottom: 0;
}

.badge-completo {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: #164b33;
  color: #fff;
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: .02em;
  padding: 6px 10px;
  border-radius: 999px;
  white-space: nowrap;
}

.titulo-partes {
  margin: 30px 0 4px;
  font-size: 15px;
  font-weight: 700;
  color: #202923;
}

.relatorios-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 22px;
  margin-top: 16px;
}

.relatorio-card {
  display: flex;
  flex-direction: column;
  background: #fff;
  border: 1px solid #e8ece9;
  border-radius: 14px;
  padding: 24px;
  min-height: 250px;
  box-shadow: 0 3px 12px rgba(0, 0, 0, .04);
  transition: transform .2s, box-shadow .2s;
}

.relatorio-card:hover {
  transform: translateY(-3px);
  box-shadow: 0 8px 22px rgba(0, 0, 0, .08);
}

.card-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  border-radius: 12px;
  background: #eaf3ed;
  color: #164b33;
  font-size: 23px;
  margin-bottom: 18px;
}

.relatorio-card h3 {
  font-size: 18px;
  font-weight: 700;
  color: #202923;
  margin-bottom: 10px;
}

.relatorio-card p {
  color: #68736c;
  font-size: 14px;
  line-height: 1.6;
  flex-grow: 1;
}

.card-actions {
  display: flex;
  gap: 9px;
  flex-wrap: wrap;
  margin-top: 18px;
}

.card-actions button {
  border: 0;
  border-radius: 8px;
  padding: 10px 14px;
  background: #164b33;
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.card-actions button:hover {
  background: #236344;
}

.card-actions button:disabled {
  opacity: .6;
  cursor: not-allowed;
}

.card-actions .btn-secundario {
  background: #eaf3ed;
  color: #164b33;
}

.card-actions .btn-secundario:hover {
  background: #dcebe1;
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
