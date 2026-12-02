
<template>
  <div class="relatorios-page">
    <SidebarNav />

    <main class="content-wrapper">
      <div class="container-fluid py-4">
        <section class="relatorios-grid">
          <!-- RELAÇÃO GERAL DE OPs -->
          <article class="relatorio-card">
            <div class="card-icon"><i class="bi bi-list-check"></i></div>
            <h3>Relação de OPs</h3>
            <p>
              Relatório geral com todas as ordens de produção,
              separadas por status, quantidade e descrição.
            </p>
            <div class="card-actions">
              <button @click="gerarRelacaoOPs" :disabled="processando">
                <i class="bi bi-file-pdf"></i> Gerar PDF
              </button>
            </div>
          </article>

          <!-- PRODUÇÃO CONSOLIDADA -->
          <article class="relatorio-card">
            <div class="card-icon"><i class="bi bi-graph-up"></i></div>
            <h3>Produção consolidada</h3>
            <p>
              Relatório consolidado de produção, eficiência,
              profissionais, OPs e etapas em um período.
            </p>
            <div class="card-actions">
              <button @click="gerarProducaoConsolidada" :disabled="processando">
                <i class="bi bi-file-pdf"></i> Gerar PDF
              </button>
            </div>
          </article>

          <!-- DESEMPENHO POR OP -->
          <article class="relatorio-card">
            <div class="card-icon"><i class="bi bi-bar-chart-line"></i></div>
            <h3>Desempenho por OP</h3>
            <p>
              Detalhamento da produção de uma ordem, incluindo
              desempenho por etapa e profissional.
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
            <h3>Mapa diário de produção</h3>
            <p>
              Mapa diário com os registros por funcionário,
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
            <h3>OPs selecionadas</h3>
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

    async gerarRelacaoOPs() {
      this.processando = true

      try {
        const pecas = await this.buscarOPs()
        await gerarPDF(pecas, 'Relação geral de OPs')
      } catch (error) {
        console.error(error)
        Swal.fire('Erro', 'Não foi possível gerar a relação de OPs.', 'error')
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

        gerarPdfOPs(selecionadas)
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

    async gerarProducaoConsolidada() {
      const hoje = this.dataAtual()
      const agora = new Date()

      const { value: filtros, isConfirmed } = await Swal.fire({
        title: 'Produção consolidada',
        html: `
          <div class="filtro-relatorio">
            <label>Tipo de período</label>
            <select id="rel-tipo" class="swal2-input">
              <option value="diario">Diário</option>
              <option value="semanal">Semanal</option>
              <option value="quinzenal">Quinzenal</option>
              <option value="mensal">Mensal</option>
              <option value="personalizado">Personalizado</option>
            </select>

            <label>Data inicial</label>
            <input id="rel-inicial" type="date" class="swal2-input" value="${hoje}">

            <label>Data final</label>
            <input id="rel-final" type="date" class="swal2-input" value="${hoje}">

            <label>Mês</label>
            <select id="rel-mes" class="swal2-input">
              ${Array.from({ length: 12 }, (_, i) =>
                `<option value="${i + 1}" ${i + 1 === agora.getMonth() + 1 ? 'selected' : ''}>
                  ${String(i + 1).padStart(2, '0')}
                </option>`
              ).join('')}
            </select>

            <label>Ano</label>
            <input id="rel-ano" type="number" class="swal2-input" value="${agora.getFullYear()}">

            <label>Quinzena</label>
            <select id="rel-quinzena" class="swal2-input">
              <option value="1">Primeira quinzena</option>
              <option value="2">Segunda quinzena</option>
            </select>
          </div>
        `,
        showCancelButton: true,
        confirmButtonText: 'Gerar PDF',
        cancelButtonText: 'Cancelar',
        confirmButtonColor: '#164b33',
        preConfirm: () => {
          const tipo = document.getElementById('rel-tipo').value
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

      if (!isConfirmed) return

      this.processando = true

      try {
        const response = await api.get('/relatorios/producao', {
          params: filtros,
          responseType: 'blob',
          headers: {
            Authorization: this.store.pegar_token
          }
        })

        const nome = `Producao_Consolidada_${filtros.tipo}.pdf`
        saveAs(new Blob([response.data], { type: 'application/pdf' }), nome)
      } catch (error) {
        console.error(error)
        Swal.fire('Erro', 'Não foi possível gerar o relatório consolidado. Verifique se existem dados no período.', 'error')
      } finally {
        this.processando = false
      }
    },

    async gerarMapaDiario(formato) {
      const { value: data, isConfirmed } = await Swal.fire({
        title: 'Mapa diário de produção',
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

.relatorios-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 22px;
  margin-top: 28px;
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
