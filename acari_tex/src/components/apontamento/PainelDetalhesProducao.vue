<template>
  <div class="dp-panel">
    <div class="dp-header">
      <span class="dp-titulo">Detalhes da produção</span>
      <span class="dp-contexto">{{ nomeFuncionario }} · {{ contexto }}</span>
    </div>

    <p v-if="dados.vazio" class="dp-vazio">
      Este profissional ainda não tem produção lançada neste módulo no dia selecionado.
    </p>

    <template v-else>
      <!-- 1) RESUMO DA PRODUÇÃO -->
      <div class="dp-cards">
        <div class="dp-card">
          <span class="dp-card-label">Produção</span>
          <span class="dp-card-valor">{{ fmtNum(dados.producao) }} peças</span>
        </div>
        <div class="dp-card">
          <span class="dp-card-label">Tempo trabalhado</span>
          <span class="dp-card-valor">{{ fmtNum(dados.minutos) }} min</span>
        </div>
        <div :class="['dp-card', 'dp-card--ef', dados.classeEf]">
          <span class="dp-card-label">Eficiência oficial</span>
          <span class="dp-card-valor">{{ dados.efOficial ? fmtPct(dados.efOficial) : '—' }}</span>
        </div>
        <div class="dp-card">
          <span class="dp-card-label">Tempo utilizado</span>
          <span class="dp-card-valor">{{ dados.efetivo.disponivel ? fmtTempo(dados.efetivo.tempo) + ' min/peça' : '—' }}</span>
        </div>
      </div>

      <div class="dp-grid">
        <!-- 2) ANÁLISE DOS TEMPOS -->
        <section class="dp-box dp-box--wide">
          <h4 class="dp-box-titulo">Análise dos Tempos</h4>
          <div class="dp-scroll">
            <table class="dp-tabela">
              <thead>
                <tr>
                  <th>Referência</th>
                  <th>Tempo (min/peça)</th>
                  <th>Capacidade teórica</th>
                  <th>Eficiência</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="l in dados.analise"
                  :key="l.chave"
                  :class="{ 'dp-linha-efetiva': l.destaque, 'dp-linha-indisp': !l.disponivel }"
                >
                  <td>{{ l.rotulo }}</td>
                  <td>{{ l.disponivel ? fmtTempo(l.tempo) : '—' }}</td>
                  <td>{{ l.disponivel ? fmtQtd(l.capacidade) + ' peças' : '—' }}</td>
                  <td>{{ l.disponivel ? fmtPct(l.eficiencia) : '—' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-if="dados.mesmaOrigemPadraoFicha" class="dp-nota">
            No cadastro atual, Tempo Padrão e Tempo Ficha vêm do mesmo valor da etapa.
          </p>
          <p v-if="dados.etapasMultiplas" class="dp-nota">
            Há mais de uma etapa com produção: os tempos exibidos são equivalentes
            (tempo trabalhado ÷ capacidade somada das etapas).
          </p>
          <p v-if="!dados.referencia.disponivel" class="dp-nota">
            O Tempo Referência do Profissional não está disponível em todas as etapas
            produzidas, por isso não é comparado.
          </p>
        </section>

        <!-- 3) COMO O TEMPO FOI ESCOLHIDO -->
        <section class="dp-box">
          <h4 class="dp-box-titulo">Como o tempo foi escolhido?</h4>
          <ul class="dp-motivos">
            <li v-for="m in dados.decisoes" :key="m.chave">
              <strong v-if="dados.decisoes.length > 1">{{ m.etapa }}: </strong>{{ m.texto }}
            </li>
          </ul>
        </section>

        <!-- 4) COMPARATIVO DE EFICIÊNCIA -->
        <section class="dp-box">
          <h4 class="dp-box-titulo">Comparativo de Eficiência</h4>
          <div class="dp-ef-lista">
            <div
              v-for="l in dados.analise"
              :key="'ef-' + l.chave"
              :class="['dp-ef-item', l.destaque ? 'dp-ef-item--oficial' : '']"
            >
              <span class="dp-ef-nome">
                {{ l.rotuloCurto }}
                <em v-if="l.destaque" class="dp-tag-oficial">Oficial</em>
              </span>
              <span class="dp-ef-valor">{{ l.disponivel ? fmtPct(l.eficiencia) : '—' }}</span>
            </div>
          </div>
          <p class="dp-nota">
            Apenas a eficiência do Tempo Efetivo é a oficial (a mesma da tabela).
            As demais são comparativos analíticos.
          </p>
        </section>

        <!-- 5) GRÁFICO: COMPARATIVO DE PRODUÇÃO -->
        <section class="dp-box dp-box--wide">
          <h4 class="dp-box-titulo">Comparativo de Produção</h4>
          <div class="dp-grafico">
            <canvas ref="canvas"></canvas>
          </div>
          <ul class="dp-legenda">
            <li v-for="item in dados.grafico.itens" :key="item.rotulo">
              <span class="dp-legenda-cor" :style="{ background: item.cor }"></span>
              {{ item.rotulo }}:
              <strong>{{ item.valor === null ? 'indisponível' : fmtQtd(item.valor) + ' peças' }}</strong>
              <em>({{ item.tipo }})</em>
            </li>
          </ul>
        </section>

        <!-- 6) IMPACTO DA REFERÊNCIA DE TEMPO -->
        <section class="dp-box dp-box--wide">
          <h4 class="dp-box-titulo">Impacto da Referência de Tempo</h4>
          <template v-if="dados.impacto.disponivel">
            <div class="dp-impacto-par">
              <div class="dp-impacto-item">
                <span>Tempo Ficha</span>
                <strong>{{ fmtTempo(dados.impacto.tempoFicha) }} min</strong>
              </div>
              <div class="dp-impacto-item">
                <span>Tempo Profissional</span>
                <strong>{{ fmtTempo(dados.impacto.tempoRef) }} min</strong>
              </div>
            </div>
            <dl class="dp-impacto-lista">
              <div><dt>Diferença</dt><dd>{{ fmtSinal(dados.impacto.difMin, 2) }} min</dd></div>
              <div><dt>Variação</dt><dd>{{ fmtSinal(dados.impacto.difPct, 1) }}%</dd></div>
              <div><dt>Impacto na capacidade</dt><dd>{{ fmtSinal(dados.impacto.difCap, 1) }} peças teóricas</dd></div>
            </dl>
          </template>
          <p v-else class="dp-nota">
            Sem Tempo Referência do Profissional disponível: não há como comparar com o Tempo Ficha.
          </p>
        </section>
      </div>
    </template>
  </div>
</template>

<script>
import Chart from 'chart.js/auto'

export default {
  name: 'PainelDetalhesProducao',

  props: {
    dados: { type: Object, required: true },
    nomeFuncionario: { type: String, default: '' },
    contexto: { type: String, default: '' },
  },

  watch: {
    dados: {
      handler() {
        this.$nextTick(() => this.sincronizarGrafico())
      },
      deep: true,
    },
  },

  created() {
    // Instância do Chart.js NÃO pode ser reativa.
    this._chart = null
  },

  mounted() {
    this.$nextTick(() => this.sincronizarGrafico())
  },

  beforeUnmount() {
    this.destruirGrafico()
  },

  methods: {
    fmtNum(n) {
      return Number(n || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 })
    },

    fmtQtd(n) {
      return Number(n || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 })
    },

    fmtTempo(n) {
      if (n === null || n === undefined || !isFinite(n)) return '—'
      return Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    },

    fmtPct(n) {
      if (n === null || n === undefined || !isFinite(n)) return '—'
      return Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%'
    },

    fmtSinal(n, casas = 2) {
      if (n === null || n === undefined || !isFinite(n)) return '—'
      const arred = Number(n.toFixed(casas))
      const sinal = arred > 0 ? '+' : arred < 0 ? '-' : ''
      return sinal + Math.abs(arred).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })
    },

    destruirGrafico() {
      if (this._chart) {
        this._chart.destroy()
        this._chart = null
      }
    },

    sincronizarGrafico() {
      const canvas = this.$refs.canvas
      if (this.dados.vazio || !canvas) {
        this.destruirGrafico()
        return
      }

      const g = this.dados.grafico
      if (this._chart && this._chart.canvas !== canvas) {
        this.destruirGrafico()
      }

      if (this._chart) {
        this._chart.data.labels = [...g.labels]
        this._chart.data.datasets[0].data = [...g.valores]
        this._chart.data.datasets[0].backgroundColor = [...g.cores]
        this._chart.update('none')
      } else {
        this._chart = this.criarGrafico(canvas, g)
      }
    },

    criarGrafico(canvas, g) {
      // Evita "Canvas is already in use" se sobrou um gráfico nesse canvas.
      const antigo = Chart.getChart(canvas)
      if (antigo) antigo.destroy()

      const fmt = v => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 })
      const rotulosNasBarras = {
        id: 'rotulosNasBarras',
        afterDatasetsDraw(chart) {
          const { ctx } = chart
          ctx.save()
          ctx.font = '700 12px sans-serif'
          ctx.fillStyle = '#052e14'
          ctx.textBaseline = 'middle'
          chart.getDatasetMeta(0).data.forEach((barra, i) => {
            const v = chart.data.datasets[0].data[i]
            if (v === null || v === undefined) return
            ctx.fillText(`${fmt(v)} peças`, barra.x + 6, barra.y)
          })
          ctx.restore()
        },
      }

      return new Chart(canvas, {
        type: 'bar',
        data: {
          labels: [...g.labels],
          datasets: [{
            label: 'Peças',
            data: [...g.valores],
            backgroundColor: [...g.cores],
            borderRadius: 6,
            maxBarThickness: 34,
          }],
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          animation: { duration: 350 },
          layout: { padding: { right: 90 } },
          plugins: {
            legend: { display: false },
            tooltip: { callbacks: { label: c => ` ${fmt(c.parsed.x)} peças` } },
          },
          scales: {
            x: { beginAtZero: true, title: { display: true, text: 'Peças' } },
            y: { grid: { display: false } },
          },
        },
        plugins: [rotulosNasBarras],
      })
    },
  },
}
</script>

<style scoped>
.dp-panel {
  position: sticky;
  left: 0;
  width: calc(100vw - 260px);
  max-width: 100%;
  padding: 16px 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  box-sizing: border-box;
}

@supports (width: 100cqw) {
  .dp-panel {
    width: 100cqw;
  }
}

/* ── Cabeçalho ───────────────────────────────────────────────────── */
.dp-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  padding-bottom: 8px;
  border-bottom: 1px solid #dceee3;
}

.dp-titulo {
  font-size: 12px;
  font-weight: 800;
  letter-spacing: .1em;
  text-transform: uppercase;
  color: #0d6632;
}

.dp-contexto {
  font-size: 12px;
  font-weight: 600;
  color: #648673;
}

.dp-vazio {
  margin: 0;
  padding: 12px 14px;
  border-radius: 10px;
  background: #fff8e1;
  border: 1px dashed #f0d97a;
  font-size: 13px;
  color: #8a6a00;
}

/* ── Cards de resumo ─────────────────────────────────────────────── */
.dp-cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 10px;
}

.dp-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  padding: 12px 16px;
  background: #fff;
  border: 1px solid #dceee3;
  border-radius: 14px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, .03);
}

.dp-card-label {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: .07em;
  text-transform: uppercase;
  color: #648673;
}

.dp-card-valor {
  font-size: 22px;
  font-weight: 800;
  color: #052e14;
  line-height: 1.15;
}

/* Card da eficiência oficial acompanha a cor do card principal */
.dp-card--ef.efic-alta {
  background: #d4f1df;
  border-color: #7fcf9e;
  box-shadow: none;
}

.dp-card--ef.efic-media {
  background: #fff4cf;
  border-color: #ecd36a;
  box-shadow: none;
}

.dp-card--ef.efic-baixa {
  background: #ffe8e8;
  border-color: #f0a9a9;
  box-shadow: none;
}

.dp-card--ef.efic-alta .dp-card-valor,
.dp-card--ef.efic-alta .dp-card-label {
  color: #0c6b34;
}

.dp-card--ef.efic-media .dp-card-valor,
.dp-card--ef.efic-media .dp-card-label {
  color: #8a6a00;
}

.dp-card--ef.efic-baixa .dp-card-valor,
.dp-card--ef.efic-baixa .dp-card-label {
  color: #b12626;
}

/* ── Grade de seções ─────────────────────────────────────────────── */
.dp-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: 14px;
  align-items: start;
}

.dp-box {
  min-width: 0;
  padding: 14px 16px;
  background: #fff;
  border: 1px solid #dceee3;
  border-radius: 14px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, .03);
}

.dp-box--wide {
  grid-column: 1 / -1;
}

.dp-box-titulo {
  margin: 0 0 10px;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: .07em;
  text-transform: uppercase;
  color: #537664;
}

.dp-nota {
  margin: 10px 0 0;
  padding: 8px 10px;
  border-radius: 8px;
  background: #f4faf6;
  font-size: 11.5px;
  line-height: 1.45;
  color: #648673;
}

/* ── Análise dos Tempos (tabela) ─────────────────────────────────── */
.dp-scroll {
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
}

.dp-tabela {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.dp-tabela th {
  padding: 8px 12px;
  background: #f2f8f4;
  color: #537664;
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: .05em;
  text-transform: uppercase;
  text-align: left;
  white-space: nowrap;
}

.dp-tabela td {
  padding: 9px 12px;
  border-top: 1px solid #eef6f1;
  color: #052e14;
  white-space: nowrap;
}

.dp-tabela th:not(:first-child),
.dp-tabela td:not(:first-child) {
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.dp-linha-efetiva td {
  background: #e7f8ef;
  color: #0d6632;
  font-weight: 800;
  border-top: 2px solid #118a43;
  border-bottom: 2px solid #118a43;
}

.dp-linha-efetiva td:first-child {
  border-left: 4px solid #118a43;
}

.dp-linha-indisp td {
  color: #9aa5a1;
}

/* ── Como o tempo foi escolhido ──────────────────────────────────── */
.dp-motivos {
  margin: 0;
  padding: 10px 14px 10px 30px;
  border-radius: 10px;
  background: #f4faf6;
  border-left: 4px solid #118a43;
  font-size: 13px;
  line-height: 1.55;
  color: #052e14;
}

.dp-motivos li+li {
  margin-top: 8px;
}

/* ── Comparativo de eficiência ───────────────────────────────────── */
.dp-ef-lista {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.dp-ef-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 12px;
  border-radius: 10px;
  background: #f7faf8;
  font-size: 13px;
  color: #4c6656;
}

.dp-ef-valor {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

/* Única eficiência oficial: destacada; as demais são só analíticas */
.dp-ef-item--oficial {
  background: #e7f8ef;
  border: 1.5px solid #118a43;
  color: #0d6632;
  font-weight: 800;
}

.dp-ef-item--oficial .dp-ef-valor {
  font-size: 16px;
  font-weight: 800;
}

.dp-tag-oficial {
  margin-left: 6px;
  padding: 1px 7px;
  border-radius: 5px;
  background: #0d6632;
  color: #fff;
  font-size: 9.5px;
  font-style: normal;
  font-weight: 800;
  letter-spacing: .05em;
  text-transform: uppercase;
}

/* ── Gráfico ─────────────────────────────────────────────────────── */
.dp-grafico {
  position: relative;
  width: 100%;
  height: 300px;
  min-width: 0;
}

.dp-grafico canvas {
  max-width: 100%;
}

.dp-legenda {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 20px;
  margin: 12px 0 0;
  padding: 10px 0 0;
  list-style: none;
  border-top: 1px dashed #dceee3;
  font-size: 12px;
  color: #4c6656;
}

.dp-legenda strong {
  color: #052e14;
}

.dp-legenda em {
  font-style: normal;
  color: #93a89c;
}

.dp-legenda-cor {
  display: inline-block;
  width: 10px;
  height: 10px;
  margin-right: 5px;
  border-radius: 3px;
  vertical-align: baseline;
}

/* ── Impacto da referência ───────────────────────────────────────── */
.dp-impacto-par {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 10px;
  margin-bottom: 10px;
}

.dp-impacto-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px 14px;
  border-radius: 10px;
  background: #f7faf8;
  border: 1px solid #e3f0e7;
  font-size: 12px;
  font-weight: 600;
  color: #648673;
}

.dp-impacto-item strong {
  font-size: 18px;
  font-weight: 800;
  color: #052e14;
}

.dp-impacto-lista {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 10px;
  margin: 0;
}

.dp-impacto-lista>div {
  padding: 10px 14px;
  border-radius: 10px;
  background: #e7f8ef;
  border: 1px solid #b7e4c7;
}

.dp-impacto-lista dt {
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: .05em;
  text-transform: uppercase;
  color: #537664;
}

.dp-impacto-lista dd {
  margin: 3px 0 0;
  font-size: 17px;
  font-weight: 800;
  color: #0d6632;
  font-variant-numeric: tabular-nums;
}

/* ── Responsivo do painel ────────────────────────────────────────── */
@media (max-width: 1024px) {
  .dp-panel {
    width: calc(100vw - 32px);
  }

  .dp-grid {
    grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  }
}

@media (max-width: 768px) {
  .dp-panel {
    padding: 12px;
    gap: 12px;
  }

  .dp-grid {
    grid-template-columns: 1fr;
  }

  .dp-card-valor {
    font-size: 18px;
  }

  .dp-grafico {
    height: 260px;
  }

  .dp-tabela th,
  .dp-tabela td {
    padding: 8px;
  }
}
</style>
