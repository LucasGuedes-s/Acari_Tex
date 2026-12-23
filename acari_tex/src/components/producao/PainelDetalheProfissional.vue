<template>
  <aside class="detail-panel">
    <div class="dp-topbar">
      <span class="dp-topbar-title">Detalhes do profissional</span>
      <button class="dp-close" @click="$emit('fechar')">✕</button>
    </div>

    <div class="dp-profile">
      <div class="dp-avatar-wrap">
        <img v-if="funcionario.foto" class="dp-avatar" :src="funcionario.foto" :alt="funcionario.nome" @error="onImgError" />
        <div v-else class="dp-avatar-fb">{{ initials(funcionario.nome) }}</div>
        <span class="dp-dot" :class="clsEficPrincipal(metricas.geral)"></span>
      </div>
      <div class="dp-profile-info">
        <h3 class="dp-nome">{{ funcionario.nome }}</h3>
        <p class="dp-email">{{ funcionario.email }} · #{{ posicao + 1 }} no ranking {{ rotuloModoRanking }}</p>
      </div>
    </div>

    <!-- TRÊS INDICADORES -->
    <div class="dp-eff-cards tres" :class="{ single: !isFabrica }">
      <div class="dp-eff-card oficial">
        <span class="dp-eff-card-label">
          Eficiência Geral
          <em class="tag-oficial">OFICIAL</em>
        </span>
        <strong class="dp-eff-card-val" :class="clsEficPrincipal(metricas.geral)">
          {{ fmtPct(metricas.geral) }}
        </strong>
        <div class="dp-eff-bar-track">
          <div
            class="dp-eff-bar-fill"
            :class="clsEficPrincipal(metricas.geral)"
            :style="{ width: larguraBarra(metricas.geral) }"
          ></div>
        </div>
        <span class="dp-eff-card-sub">Origem: {{ rotuloOrigem(metricas.origem) }}</span>
      </div>

      <div class="dp-eff-card ficha">
        <span class="dp-eff-card-label">Eficiência Ficha</span>
        <strong class="dp-eff-card-val" :class="clsEficPrincipal(metricas.ficha)">
          {{ fmtPct(metricas.ficha) }}
        </strong>
        <div class="dp-eff-bar-track">
          <div
            class="dp-eff-bar-fill"
            :class="clsEficPrincipal(metricas.ficha)"
            :style="{ width: larguraBarra(metricas.ficha) }"
          ></div>
        </div>
        <span class="dp-eff-card-sub">Tempo Ficha</span>
      </div>

      <div v-if="isFabrica" class="dp-eff-card referencia">
        <span class="dp-eff-card-label">Eficiência Referência</span>
        <strong class="dp-eff-card-val" :class="clsEficPrincipal(metricas.referencia)">
          {{ fmtPct(metricas.referencia) }}
        </strong>
        <div class="dp-eff-bar-track">
          <div
            class="dp-eff-bar-fill"
            :class="clsEficPrincipal(metricas.referencia)"
            :style="{ width: larguraBarra(metricas.referencia) }"
          ></div>
        </div>
        <span class="dp-eff-card-sub">
          {{ metricas.referencia == null ? 'Sem Tempo Referência disponível' : 'Tempo Referência do Profissional' }}
        </span>
      </div>
    </div>

    <div class="dp-eff-acoes">
      <button type="button" class="btn-detalhes" @click="mostrarDetalhesAnalise = !mostrarDetalhesAnalise">
        {{ mostrarDetalhesAnalise ? 'Ocultar detalhes' : 'Ver detalhes' }}
      </button>
    </div>

    <!-- DETALHAMENTO (na própria tela, sem modal/rota) -->
    <section v-if="mostrarDetalhesAnalise" class="dp-analise">
      <template v-if="analise">

        <h4 class="an-titulo">Detalhes da Produção</h4>
        <div class="an-cards">
          <div class="an-card">
            <span class="an-card-label">Produção</span>
            <strong class="an-card-val">{{ fmtPecas(analise.producao) }} <small>peças</small></strong>
          </div>
          <div class="an-card">
            <span class="an-card-label">Tempo trabalhado</span>
            <strong class="an-card-val">{{ formatarDecimal(analise.tempoTrabalhado) }} <small>min</small></strong>
          </div>
          <div class="an-card an-card-oficial">
            <span class="an-card-label">Eficiência Geral <em class="tag-oficial">OFICIAL</em></span>
            <strong class="an-card-val" :class="clsEficPrincipal(analise.geral.eficiencia)">
              {{ fmtPct(analise.geral.eficiencia) }}
            </strong>
            <span class="an-card-sub">{{ rotuloOrigem(analise.origem) }}</span>
          </div>
          <div class="an-card">
            <span class="an-card-label">Tempo utilizado</span>
            <strong class="an-card-val">
              {{ fmtTempo(analise.geral.tempo) }}
              <small v-if="analise.geral.tempo != null">min/peça</small>
            </strong>
          </div>
        </div>
        <p v-if="analise.multiplasEtapas" class="an-nota">
          Há mais de uma etapa lançada: os tempos por peça são médias ponderadas pela quantidade de cada etapa.
        </p>

        <h4 class="an-titulo">Análise dos Tempos</h4>
        <div class="an-tabela-wrap">
          <table class="an-tabela">
            <thead>
              <tr>
                <th>Referência</th>
                <th class="num">Tempo</th>
                <th class="num">Capacidade teórica</th>
                <th class="num">Eficiência</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="r in analise.referencias"
                :key="r.chave"
                :class="{ 'an-destaque': r.destaque, 'an-indisp': r.tempo == null }"
              >
                <td>
                  {{ r.rotulo }}
                  <em v-if="r.destaque" class="an-tag">OFICIAL</em>
                  <small class="an-cenario">{{ r.cenario }}</small>
                </td>
                <td class="num">{{ r.tempo == null ? 'indisponível' : formatarDecimal(r.tempo) + ' min' }}</td>
                <td class="num">{{ r.capacidade == null ? '—' : fmtPecas(r.capacidade) + ' peças' }}</td>
                <td class="num">{{ fmtPct(r.eficiencia) }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <h4 class="an-titulo">Como o tempo foi escolhido? (Eficiência Geral — Oficial)</h4>
        <div class="an-explica">
          <p>{{ analise.explicacao }}</p>
          <p v-if="analise.aviso" class="an-aviso">{{ analise.aviso }}</p>
        </div>

        <ul v-if="analise.escolhas.length > 1" class="an-etapas">
          <li v-for="l in analise.escolhas" :key="l.id" class="an-etapa-item">
            <div class="an-etapa-top">
              <span class="an-etapa-nome">{{ l.etapa }} <small class="small">· {{ l.quantidade }} peças</small></span>
              <span class="an-etapa-origem" :class="l.origem || 'indisp'">{{ rotuloOrigem(l.origem, true) }}</span>
            </div>
            <div class="an-etapa-tempos mono small">
              Padrão {{ fmtTempo(l.tPadrao) }} · Ficha {{ fmtTempo(l.tFicha) }}<template v-if="isFabrica"> · Ref. {{ fmtTempo(l.tRef) }}</template> · Usado {{ fmtTempo(l.tUsado) }}
            </div>
            <div class="an-etapa-motivo small">{{ l.motivo }}</div>
          </li>
        </ul>

        <h4 class="an-titulo">Eficiência Ficha</h4>
        <ul class="an-lista">
          <li><span>Tempo Ficha</span><strong>{{ fmtMin(analise.ficha.tempo) }}</strong></li>
          <li><span>Eficiência Ficha</span><strong>{{ fmtPct(analise.ficha.eficiencia) }}</strong></li>
          <li><span>Capacidade teórica</span><strong>{{ analise.ficha.capacidade == null ? '—' : fmtPecas(analise.ficha.capacidade) + ' peças' }}</strong></li>
        </ul>

        <template v-if="isFabrica && analise.referenciaProf">
          <h4 class="an-titulo">Eficiência Referência</h4>
          <ul class="an-lista">
            <li><span>Tempo Referência do Profissional</span><strong>{{ fmtMin(analise.referenciaProf.tempo) }}</strong></li>
            <li><span>Eficiência Referência</span><strong>{{ fmtPct(analise.referenciaProf.eficiencia) }}</strong></li>
            <li><span>Capacidade teórica</span><strong>{{ analise.referenciaProf.capacidade == null ? '—' : fmtPecas(analise.referenciaProf.capacidade) + ' peças' }}</strong></li>
          </ul>
        </template>

        <h4 class="an-titulo">Comparativo de Eficiência</h4>
        <ul class="an-lista">
          <li
            v-for="r in analise.referencias"
            :key="'ce' + r.chave"
            :class="{ 'an-destaque': r.destaque }"
          >
            <span>
              {{ r.rotulo }}
              <em v-if="r.destaque" class="an-tag">OFICIAL</em>
            </span>
            <strong>{{ fmtPct(r.eficiencia) }}</strong>
          </li>
        </ul>
        <p class="an-nota">A Eficiência Geral (Tempo Efetivo) é a oficial. Tempo Padrão, Ficha e Referência são cenários comparativos independentes.</p>

        <h4 class="an-titulo">Comparativo de Produção</h4>
        <div class="an-legenda">
          <span class="an-leg teorica">Capacidade teórica</span>
          <span class="an-leg oficial">Capacidade — Geral (oficial)</span>
          <span class="an-leg real">Produção real</span>
        </div>
        <div class="an-chart">
          <canvas ref="canvasProducao"></canvas>
        </div>
        <ul class="an-lista">
          <li v-for="g in analise.grafico" :key="'g' + g.chave" :class="g.tipo">
            <span>{{ g.rotulo }}</span>
            <strong>{{ g.valor == null ? '—' : fmtPecas(g.valor) + ' peças' }}</strong>
          </li>
        </ul>

        <h4 class="an-titulo">Impacto da Referência de Tempo</h4>
        <ul v-if="analise.impacto" class="an-lista">
          <li><span>Tempo Ficha</span><strong>{{ formatarDecimal(analise.impacto.tempoFicha) }} min</strong></li>
          <li><span>Tempo Referência</span><strong>{{ formatarDecimal(analise.impacto.tempoRef) }} min</strong></li>
          <li><span>Diferença</span><strong>{{ fmtSinal(analise.impacto.difMin, 2) }} min</strong></li>
          <li><span>Variação</span><strong>{{ fmtSinal(analise.impacto.varPct, 1) }}%</strong></li>
          <li><span>Capacidade Ficha</span><strong>{{ fmtPecas(analise.impacto.capFicha) }} peças</strong></li>
          <li><span>Capacidade Profissional</span><strong>{{ fmtPecas(analise.impacto.capRef) }} peças</strong></li>
          <li class="an-destaque">
            <span>Impacto</span>
            <strong>{{ analise.impacto.impactoPecas > 0 ? '+' : '' }}{{ fmtPecas(analise.impacto.impactoPecas) }} peças teóricas</strong>
          </li>
        </ul>
        <p v-else class="an-nota">
          Impacto indisponível: é preciso haver Tempo Ficha e Tempo Referência do Profissional para todas as etapas com produção.
        </p>

      </template>
      <p v-else class="an-nota">Sem dados suficientes para detalhar esta produção.</p>
    </section>

    <div class="dp-mini-stats">
      <div class="dp-mini-stat">
        <span class="dp-stat-label">Peças (final)</span>
        <span class="dp-stat-val">{{ calcularTotalFinalizadoFuncionario(funcionario) }}</span>
      </div>
      <div class="dp-mini-stat">
        <span class="dp-stat-label">Linhas</span>
        <span class="dp-stat-val">{{ (funcionario.linhas || []).length }}</span>
      </div>
      <div class="dp-mini-stat" v-if="isFabrica">
        <span class="dp-stat-label">Diferença Ref. × Ficha</span>
        <span
          class="dp-stat-val"
          :class="diferenca == null ? '' : (diferenca >= 0 ? 'verde' : 'vermelho')"
        >
          {{ fmtDif(diferenca) }}
        </span>
      </div>
    </div>

    <div v-if="totais" class="dp-auditoria">
      <div class="dp-auditoria-titulo">Tempos utilizados no cálculo</div>
      <div class="dp-auditoria-grid">
        <div class="dp-auditoria-item">
          <span class="dp-auditoria-label">Tempo registrado</span>
          <span class="dp-auditoria-val">{{ totais.tempoRegistrado }} min</span>
        </div>
        <div class="dp-auditoria-item">
          <span class="dp-auditoria-label" title="Tempo padrão da ficha técnica">Tempo da Ficha</span>
          <span class="dp-auditoria-val">{{ fmtTempoTotal(totais.tempoFicha) }}</span>
        </div>
        <div v-if="isFabrica" class="dp-auditoria-item">
          <span class="dp-auditoria-label" title="Tempo específico do profissional, quando cadastrado">Tempo de Referência</span>
          <span class="dp-auditoria-val">{{ fmtTempoTotal(totais.tempoReferencia) }}</span>
        </div>
      </div>
      <details class="dp-auditoria-formula-wrap">
        <summary>ver fórmula usada</summary>
        <div class="dp-auditoria-formula">
          <div><strong>Eficiência Ficha:</strong> {{ totais.formulaFicha }}</div>
          <div v-if="isFabrica"><strong>Eficiência Referência:</strong> {{ totais.formulaReferencia }}</div>
          <div>
            <strong>Eficiência Geral (oficial):</strong>
            {{ metricas.totais.usado == null
              ? 'indisponível — há lançamento com produção sem Tempo Ficha nem Tempo Referência'
              : formatarDecimal(metricas.totais.usado) + ' ÷ ' + formatarDecimal(metricas.tempoRegistrado) + ' × 100 = ' + fmtPct(metricas.geral) }}
          </div>
        </div>
      </details>

      <div v-if="isFabrica && totais.resumoRef?.length" class="dp-ref-detalhes">
        <div class="dp-ref-detalhes-titulo">Origem do tempo de referência</div>
        <div v-for="(ref, ri) in totais.resumoRef" :key="ri" class="dp-ref-detalhes-linha">
          <span class="dp-ref-etapa">
            {{ ref.etapa }}
            <span v-if="totais.resumoRef.length > 1" class="dp-ref-op-tag">OP</span>
          </span>
          <span class="dp-ref-valor" v-if="ref.tempoRef != null">
            {{ formatarDecimal(ref.tempoRef) }} min
            <span class="dp-ref-origem" :class="ref.origem">
              ({{ formatarOrigem(ref.origem) }})
            </span>
          </span>
          <span class="dp-ref-valor dp-ref-sem" v-else>— (indisponível)</span>
        </div>
      </div>
    </div>

    <div class="dp-tabs">
      <button
        v-for="tab in tabs"
        :key="tab"
        class="dp-tab"
        :class="{ active: abaAtiva === tab }"
        @click="abaAtiva = tab"
      >{{ tab }}</button>
    </div>

    <!-- TAB: Etapas -->
    <div v-if="abaAtiva === 'Etapas'" class="dp-content">
      <div v-for="linha in (funcionario.linhas || [])" :key="linha.id" class="dp-etapa">
        <div class="dp-etapa-top">
          <span class="dp-etapa-nome">
            {{ linha.descricao || linha.etapaId || '—' }}
            <span v-if="isEtapaFinal(linha)" class="tag-final">final</span>
          </span>
          <span v-if="!isFabrica" class="badge sm" :class="clsEfic(calcularEficienciaLinha(linha))">
            {{ calcularEficienciaLinha(linha) }}%
          </span>
          <span v-else style="display:flex; gap:4px;">
            <span class="badge sm" :class="clsEfic(calcularEficienciaLinha(linha))" title="Eficiência da ficha">
              F {{ calcularEficienciaLinha(linha) }}%
            </span>
            <span class="badge sm" :class="clsEfic(calcularEficienciaReferenciaLinha(linha))" title="Eficiência de referência">
              R {{ calcularEficienciaReferenciaLinha(linha) }}%{{ referenciaEhFallbackLinha(linha) ? ' *' : '' }}
            </span>
          </span>
        </div>
        <div class="dp-etapa-bar-track">
          <div
            class="dp-etapa-bar-fill"
            :class="clsEfic(calcularEficienciaLinha(linha))"
            :style="{ width: Math.min(calcularEficienciaLinha(linha), 100) + '%' }"
          ></div>
        </div>
        <div v-if="isFabrica" class="dp-etapa-bar-track">
          <div
            class="dp-etapa-bar-fill"
            :class="clsEfic(calcularEficienciaReferenciaLinha(linha))"
            :style="{ width: Math.min(calcularEficienciaReferenciaLinha(linha), 100) + '%' }"
          ></div>
        </div>
        <div class="dp-etapa-bottom">
          <span class="mono small">{{ calcularTotalLinha(linha) }} peças</span>
          <span class="mono small" v-if="!isFabrica">tempo padrão: {{ linha.tempoPadrao }} min/pç</span>
          <span class="mono small" v-else>
            padrão: {{ linha.tempoPadrao }} min/pç · referência: {{ formatarDecimal(tempoEfetivoLinha(linha)) }} min/pç
            <span v-if="referenciaEhFallbackLinha(linha)" class="dp-ref-origem-inline ultimo_registrado">(usando ficha)</span>
            <span v-else-if="obterOrigemRefLinha(linha)" class="dp-ref-origem-inline" :class="obterOrigemRefLinha(linha)">
              ({{ formatarOrigem(obterOrigemRefLinha(linha)) }})
            </span>
          </span>
        </div>
      </div>

      <div v-if="!(funcionario.linhas || []).length" class="dp-empty">
        Sem etapas registradas
      </div>
    </div>

    <!-- TAB: Por hora -->
    <div v-if="abaAtiva === 'Por hora'" class="dp-content">
      <div v-for="(hg, hi) in horasPorFuncionario(funcionario)" :key="hi" class="dp-hora-bloco">
        <div class="dp-hora-head">
          <div class="dp-hora-head-left">
            <span class="dp-hora-clock">🕐</span>
            <span class="dp-hora-label">{{ hg.hora }}</span>
          </div>
          <span class="dp-hora-total-pecas">{{ hg.totalPecas }} peças</span>
        </div>

        <div class="dp-hora-eff-summary">
          <span v-if="!isFabrica" :class="clsEfic(hg.eficiencia)">{{ formatarEficiencia(hg.eficiencia) }}% eficiência</span>
          <template v-else>
            <span :class="clsEfic(hg.eficiencia)">F {{ formatarEficiencia(hg.eficiencia) }}%</span>
            <span :class="clsEfic(hg.eficienciaReferencia)">R {{ hg.eficienciaReferencia == null ? '—' : formatarEficiencia(hg.eficienciaReferencia) + '%' }}</span>
          </template>
        </div>

        <div class="dp-hora-eff-row">
          <div class="dp-hora-eff-bar-track">
            <div
              class="dp-hora-eff-bar-fill"
              :class="clsEfic(hg.eficiencia)"
              :style="{ width: Math.min(hg.eficiencia, 100) + '%' }"
            ></div>
          </div>
          <div v-if="isFabrica" class="dp-hora-eff-bar-track">
            <div
              class="dp-hora-eff-bar-fill"
              :class="clsEfic(hg.eficienciaReferencia)"
              :style="{ width: Math.min(hg.eficienciaReferencia, 100) + '%' }"
            ></div>
          </div>
        </div>

        <div class="dp-hora-etapas-list">
          <div v-for="(et, ei) in hg.etapas" :key="ei" class="dp-hora-etapa-item">
            <div class="dp-hora-etapa-item-top">
              <span class="dp-hora-etapa-nome">
                {{ et.descricao }}
                <span v-if="et.isFinal" class="tag-final">final</span>
              </span>
              <span class="mono small">{{ et.quantidade }} pç · {{ et.tempoProduzido }} min</span>
            </div>
            <div class="dp-hora-etapa-item-badges">
              <span class="badge sm" :class="clsEfic(et.eficiencia)">F {{ et.eficiencia }}%</span>
              <span v-if="isFabrica" class="badge sm" :class="clsEfic(et.eficienciaReferencia)">R {{ et.eficienciaReferencia == null ? '—' : et.eficienciaReferencia + '%' }}</span>
            </div>
          </div>
        </div>
      </div>

      <div v-if="!horasPorFuncionario(funcionario).length" class="dp-empty">
        Sem dados de produção por hora
      </div>
    </div>

  </aside>
</template>

<script>
import Chart from 'chart.js/auto'
import {
  isEtapaFinal,
  resolverTempoPadrao,
  resolverTempoReferenciaIndicador,
  resolverTempoReferenciaComOrigem,
  calcularTotalLinha as calcularTotalLinhaUtil,
  calcularPecasFinalizadasFuncionario,
  calcularEficienciaLinhaPadrao,
  calcularEficienciaLinhaReferencia,
  calcularEficienciaRegistroPadrao,
  calcularEficienciaRegistroReferencia,
  horaBloqueadaPorAusencia,
} from '@/utils/producaoCompartilhada'
import * as Metricas from '@/composables/useMetricasProducaoDia'

const COR_GRAFICO = { teorica: '#9db8b0', oficial: '#2563eb', real: '#16a34a' }

export default {
  name: 'PainelDetalheProfissional',

  props: {
    funcionario: { type: Object, required: true },
    metricas: { type: Object, required: true },
    posicao: { type: Number, default: 0 },
    rotuloModoRanking: { type: String, default: 'Geral' },
    isFabrica: { type: Boolean, default: false },
    diferenca: { type: Number, default: null },
    totais: { type: Object, default: null },
    analise: { type: Object, default: null },
    etapasPorId: { type: Map, default: () => new Map() },
    etapasFinaisPorOp: { type: Map, default: () => new Map() },
    todasHoras: { type: Array, default: () => [] },
    dataSelecionada: { type: String, default: null },
  },

  emits: ['fechar'],

  data() {
    return {
      abaAtiva: 'Etapas',
      tabs: ['Etapas', 'Por hora'],
      mostrarDetalhesAnalise: false,
    }
  },

  watch: {
    funcionario() {
      this.mostrarDetalhesAnalise = false
      this.abaAtiva = 'Etapas'
      this.$nextTick(() => this.renderizarGrafico())
    },
    mostrarDetalhesAnalise() {
      this.renderizarGrafico()
    },
    analise() {
      this.renderizarGrafico()
    },
  },

  mounted() {
    this.renderizarGrafico()
  },

  beforeUnmount() {
    this.destruirGrafico()
  },

  methods: {
    // ── TOTAIS ────────────────────────────────────────────
    isEtapaFinal(linha) {
      return isEtapaFinal(linha)
    },

    calcularTotalLinha(linha) {
      return calcularTotalLinhaUtil(linha, this.funcionario)
    },

    calcularTotalFinalizadoFuncionario(func) {
      return calcularPecasFinalizadasFuncionario(func, this.etapasFinaisPorOp)
    },

    // ── EFICIÊNCIA POR ETAPA (aba "Etapas") ───────────────
    calcularEficienciaLinha(linha) {
      return calcularEficienciaLinhaPadrao(linha, this.funcionario, this.etapasPorId)
    },

    calcularEficienciaReferenciaLinha(linha) {
      const ref = calcularEficienciaLinhaReferencia(this.funcionario, linha, this.etapasPorId, null, this.dataSelecionada)
      return Metricas.valido(ref) ? ref : this.calcularEficienciaLinha(linha)
    },

    referenciaEhFallbackLinha(linha) {
      if (!this.isFabrica || !this.funcionario) return false
      const ref = calcularEficienciaLinhaReferencia(this.funcionario, linha, this.etapasPorId, null, this.dataSelecionada)
      return !Metricas.valido(ref) && Metricas.valido(this.calcularEficienciaLinha(linha))
    },

    tempoEfetivoLinha(linha) {
      const t = resolverTempoReferenciaIndicador(this.funcionario, linha, this.etapasPorId, null, this.dataSelecionada)
      return Metricas.valido(t) ? t : Number(linha.tempoPadrao || 0)
    },

    obterOrigemRefLinha(linha) {
      if (!this.funcionario || !this.isFabrica) return null
      const { origem } = resolverTempoReferenciaComOrigem(
        this.funcionario, linha, this.etapasPorId, null, this.dataSelecionada
      ) || {}
      return origem || null
    },

    // ── POR HORA ──────────────────────────────────────────
    horasPorFuncionario(func) {
      if (!func?.linhas?.length) return []
      const resultado = []
      const valido = Metricas.valido

      for (const hora of this.todasHoras) {
        if (horaBloqueadaPorAusencia(func, hora)) continue

        const etapas = []
        let totalPecas = 0
        let somaProduzida = 0
        let somaProduzidaReferencia = 0
        let somaTempoProduzido = 0
        let referenciaCompletaHora = true

        for (const linha of func.linhas) {
          const reg = linha.registros?.[hora]
          if (!reg || !reg.quantidade || !reg.tempoProduzido) continue

          const tempoPadrao = resolverTempoPadrao(linha, this.etapasPorId)
          const tempoReferencia = resolverTempoReferenciaIndicador(func, linha, this.etapasPorId, null, this.dataSelecionada)
          if (!valido(tempoReferencia)) referenciaCompletaHora = false

          const eficiencia = calcularEficienciaRegistroPadrao(reg.quantidade, reg.tempoProduzido, linha, this.etapasPorId)
          const eficienciaReferencia = calcularEficienciaRegistroReferencia(reg.quantidade, reg.tempoProduzido, linha, func, this.etapasPorId, null, this.dataSelecionada)

          etapas.push({
            descricao: linha.descricao || linha.etapaId || '—',
            isFinal: isEtapaFinal(linha),
            quantidade: reg.quantidade,
            tempoProduzido: reg.tempoProduzido,
            eficiencia,
            eficienciaReferencia,
          })

          totalPecas += reg.quantidade
          somaProduzida += reg.quantidade * tempoPadrao
          if (valido(tempoReferencia)) somaProduzidaReferencia += reg.quantidade * Number(tempoReferencia)
          somaTempoProduzido += reg.tempoProduzido
        }

        if (!etapas.length) continue

        resultado.push({
          hora,
          etapas,
          totalPecas,
          eficiencia: somaTempoProduzido ? Math.round((somaProduzida / somaTempoProduzido) * 10000) / 100 : 0,
          eficienciaReferencia:
            somaTempoProduzido && referenciaCompletaHora
              ? Math.round((somaProduzidaReferencia / somaTempoProduzido) * 10000) / 100
              : null,
        })
      }

      return resultado
    },

    // ── FORMATAÇÃO (composable) ───────────────────────────
    clsEfic(pct) { return Metricas.clsEfic(pct) },
    clsEficPrincipal(pct) { return Metricas.clsEficPrincipal(pct) },
    legendaEfic(pct) { return Metricas.legendaEfic(pct) },
    formatarEficiencia(valor) { return Metricas.formatarEficiencia(valor) },
    formatarDecimal(valor) { return Metricas.formatarDecimal(valor) },
    formatarOrigem(origem) { return Metricas.formatarOrigem(origem) },
    rotuloOrigem(origem, curto) { return Metricas.rotuloOrigem(origem, curto) },
    fmtPct(v) { return Metricas.fmtPct(v) },
    larguraBarra(v) { return Metricas.larguraBarra(v) },
    fmtTempo(v) { return Metricas.fmtTempo(v) },
    fmtMin(v) { return Metricas.fmtMin(v) },
    fmtTempoTotal(v) { return Metricas.fmtTempoTotal(v) },
    fmtDif(v) { return Metricas.fmtDif(v) },
    fmtPecas(n) { return Metricas.fmtPecas(n) },
    fmtSinal(n, casas) { return Metricas.fmtSinal(n, casas) },
    initials(nome) { return Metricas.initials(nome) },

    onImgError(e) { e.target.style.display = 'none' },

    // ── GRÁFICO ───────────────────────────────────────────
    destruirGrafico() {
      if (this._chart) {
        this._chart.destroy()
        this._chart = null
      }
    },

    async renderizarGrafico() {
      await this.$nextTick()

      const visivel = this.mostrarDetalhesAnalise && this.analise
      const canvas = this.$refs.canvasProducao
      if (!visivel || !canvas) {
        this.destruirGrafico()
        return
      }

      const itens = this.analise.grafico.filter(g => g.valor != null)
      this.destruirGrafico()
      if (!itens.length) return

      this._chart = new Chart(canvas, {
        type: 'bar',
        data: {
          labels: itens.map(g => g.rotulo),
          datasets: [{
            data: itens.map(g => g.valor),
            backgroundColor: itens.map(g => COR_GRAFICO[g.tipo] || COR_GRAFICO.teorica),
            borderRadius: 4,
          }],
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (ctx) => ` ${Math.round(ctx.parsed.x).toLocaleString('pt-BR')} peças`,
              },
            },
          },
          scales: {
            x: { beginAtZero: true, title: { display: true, text: 'peças' } },
          },
        },
      })
    },
  },
}
</script>

<style scoped>
.mono{ font-variant-numeric: tabular-nums; }

@keyframes sk-shimmer{
  0% { background-position: 100% 50%; }
  100% { background-position: 0 50%; }
}

/* ══════════════ BADGES ══════════════ */
.badge{
  display: inline-flex;
  align-items: center;
  padding: 3px 10px;
  border-radius: var(--rp);
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
}

.badge.verde{ background: var(--g100); color: var(--g800); }

.badge.amarelo{ background: var(--a100); color: var(--a700); }

.badge.vermelho{ background: var(--r100); color: var(--r700); }

.badge.sm{ font-size: 12px; padding: 2px 8px; }

.badge.lg{ font-size: 13px; padding: 4px 12px; }

.badge.xlg{ font-size: 15px; padding: 5px 16px; }

.tag-final{
  display: inline-block;
  font-size: 9px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: .08em;
  background: var(--g100);
  color: var(--g800);
  border-radius: var(--rp);
  padding: 1px 6px;
  margin-left: 5px;
  vertical-align: middle;
}

.detail-panel{
  border-left: 1px solid var(--line);
  background: var(--bg);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  max-height: calc(100vh - 320px);
}

.dp-topbar{
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 13px 18px;
  border-bottom: 1px solid var(--line);
  position: sticky;
  top: 0;
  background: var(--bg);
  z-index: 2;
}

.dp-topbar-title{
  font-size: 12.5px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: .09em;
  color: var(--ink3);
}

.dp-close{
  background: var(--surf);
  border: 1px solid var(--line);
  border-radius: 50%;
  width: 28px;
  height: 28px;
  font-size: 12px;
  color: var(--ink3);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background .1s;
}

.dp-close:hover{ background: var(--line); color: var(--ink); }

.dp-profile{
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 18px;
  border-bottom: 1px solid var(--line);
}

.dp-avatar-wrap{ position: relative; flex-shrink: 0; }

.dp-avatar{
  width: 56px;
  height: 56px;
  border-radius: 50%;
  object-fit: cover;
  border: 2px solid var(--line);
  display: block;
}

.dp-avatar-fb{
  width: 56px;
  height: 56px;
  border-radius: 50%;
  background: var(--g100);
  color: var(--g800);
  font-size: 18px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.dp-dot{
  position: absolute;
  bottom: 2px;
  right: 2px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 2px solid var(--bg);
}

.dp-dot.verde{ background: var(--g600); }

.dp-dot.amarelo{ background: var(--a600); }

.dp-dot.vermelho{ background: var(--r600); }

.dp-profile-info{ flex: 1; min-width: 0; }

.dp-nome{
  font-size: 16px;
  font-weight: 600;
  color: var(--ink);
  margin: 0 0 2px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.dp-email{
  font-size: 12px;
  color: var(--ink3);
  margin: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.dp-eff-card-label{
  font-size: 10.5px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: .06em;
  color: var(--ink3);
}

.dp-eff-bar-track{
  height: 5px;
  background: var(--line);
  border-radius: var(--rp);
  overflow: hidden;
}

.dp-eff-bar-fill{
  height: 100%;
  border-radius: var(--rp);
  transition: width .5s ease;
}

.dp-eff-bar-fill.verde{ background: var(--g600); }

.dp-eff-bar-fill.amarelo{ background: var(--a600); }

.dp-eff-bar-fill.vermelho{ background: var(--r600); }

.dp-mini-stats{
  display: flex;
  padding: 12px 18px;
  border-bottom: 1px solid var(--line);
  gap: 8px;
}

.dp-mini-stat{
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
  text-align: center;
}

.dp-stat-label{
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: .06em;
  color: var(--ink3);
}

.dp-stat-val{
  font-size: 16px;
  font-weight: 700;
  color: var(--ink);
}

.dp-stat-val.verde{ color: var(--g700); }

.dp-stat-val.vermelho{ color: var(--r600); }

/* Auditoria de tempos utilizados */
.dp-auditoria{
  margin: 14px 18px;
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: var(--rc);
  background: var(--surf);
}

.dp-auditoria-titulo{
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: .07em;
  color: var(--ink3);
  margin-bottom: 10px;
}

.dp-auditoria-grid{
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  gap: 10px;
  margin-bottom: 8px;
}

.dp-auditoria-item{ display: flex; flex-direction: column; gap: 2px; }

.dp-auditoria-label{ font-size: 10.5px; color: var(--ink3); font-weight: 600; }

.dp-auditoria-val{
  font-size: 15px;
  font-weight: 600;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}

.dp-auditoria-formula-wrap summary{
  font-size: 11px;
  font-weight: 600;
  color: var(--ink3);
  cursor: pointer;
  list-style: none;
  padding-top: 8px;
  border-top: 1px dashed var(--line);
}

.dp-auditoria-formula-wrap summary::-webkit-details-marker{ display: none; }

.dp-auditoria-formula-wrap summary:hover{ color: var(--ink2); }

.dp-auditoria-formula{
  font-size: 12.5px;
  color: var(--ink2);
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-top: 8px;
}

.dp-auditoria-formula strong{ color: var(--ink); }

.dp-ref-detalhes{
  padding-top: 10px;
  border-top: 1px dashed var(--line);
  margin-top: 10px;
}

.dp-ref-detalhes-titulo{
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: .06em;
  color: var(--ink3);
  margin-bottom: 6px;
}

.dp-ref-detalhes-linha{
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 0;
  gap: 8px;
}

.dp-ref-etapa{
  font-size: 12px;
  color: var(--ink2);
  font-weight: 500;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dp-ref-valor{
  font-size: 12px;
  color: var(--ink);
  font-weight: 600;
  font-family: monospace;
  white-space: nowrap;
  display: flex;
  align-items: center;
  gap: 4px;
}

.dp-ref-op-tag{
  font-size: 9px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: .04em;
  color: var(--ink3);
  background: var(--line);
  border-radius: var(--rp);
  padding: 1px 5px;
  margin-left: 4px;
}

.dp-ref-sem{ color: var(--ink3); font-weight: 400; }

.dp-ref-origem{ font-size: 10px; font-weight: 500; color: var(--ink3); font-family: inherit; }

.dp-ref-origem.manual{ color: var(--g700); }

.dp-ref-origem.peca{ color: #2563eb; }

.dp-ref-origem.ultimo_registrado{ color: var(--a600); }

.dp-ref-origem-inline{ font-size: 10px; font-weight: 500; font-style: normal; color: var(--ink3); }

.dp-ref-origem-inline.manual{ color: var(--g700); }

.dp-ref-origem-inline.peca{ color: #2563eb; }

.dp-ref-origem-inline.ultimo_registrado{ color: var(--a600); }

.dp-tabs{
  display: flex;
  border-bottom: 1px solid var(--line);
  padding: 0 18px;
}

.dp-tab{
  font-size: 13.5px;
  font-weight: 500;
  color: var(--ink3);
  background: none;
  border: none;
  border-bottom: 2px solid transparent;
  padding: 10px 16px;
  cursor: pointer;
  transition: color .12s, border-color .12s;
  margin-bottom: -1px;
  font-family: inherit;
}

.dp-tab:hover{ color: var(--ink); }

.dp-tab.active{ color: var(--g700); border-bottom-color: var(--g600); font-weight: 600; }

.dp-content{ padding: 16px 18px; flex: 1; }

.dp-etapa{ padding: 12px 0; border-bottom: 1px solid var(--line); }

.dp-etapa:last-child{ border-bottom: none; }

.dp-etapa-top{ display: flex; align-items: center; justify-content: space-between; margin-bottom: 7px; gap: 8px; }

.dp-etapa-nome{
  font-size: 14px;
  font-weight: 500;
  color: var(--ink);
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.dp-etapa-bar-track{ height: 5px; background: var(--line); border-radius: var(--rp); overflow: hidden; margin-bottom: 6px; }

.dp-etapa-bar-fill{ height: 100%; border-radius: var(--rp); transition: width .4s ease; }

.dp-etapa-bar-fill.verde{ background: var(--g600); }

.dp-etapa-bar-fill.amarelo{ background: var(--a600); }

.dp-etapa-bar-fill.vermelho{ background: var(--r600); }

.dp-etapa-bottom{ display: flex; justify-content: space-between; }

.small{ font-size: 12px; color: var(--ink3); }

/* POR HORA */
.dp-hora-bloco{ border: 1px solid var(--line); border-radius: var(--rs); overflow: hidden; margin-bottom: 12px; }

.dp-hora-head{
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  background: var(--surf);
}

.dp-hora-head-left{ display: flex; align-items: center; gap: 7px; }

.dp-hora-clock{ font-size: 14px; line-height: 1; }

.dp-hora-label{ font-size: 14px; font-weight: 700; color: var(--ink); }

.dp-hora-total-pecas{ font-size: 12.5px; font-weight: 600; color: var(--ink2); }

.dp-hora-eff-summary{
  display: flex;
  gap: 12px;
  padding: 0 14px 8px;
  background: var(--surf);
  font-size: 12px;
  font-weight: 700;
}

.dp-hora-eff-summary .verde{ color: var(--g700); }

.dp-hora-eff-summary .amarelo{ color: var(--a600); }

.dp-hora-eff-summary .vermelho{ color: var(--r600); }

.dp-hora-eff-row{ padding: 0 14px 10px; background: var(--surf); border-bottom: 1px solid var(--line); }

.dp-hora-eff-bar-track{ height: 4px; background: var(--line); border-radius: var(--rp); overflow: hidden; margin-bottom: 6px; }

.dp-hora-eff-bar-track:last-child{ margin-bottom: 0; }

.dp-hora-eff-bar-fill{ height: 100%; border-radius: var(--rp); transition: width .4s ease; }

.dp-hora-eff-bar-fill.verde{ background: var(--g600); }

.dp-hora-eff-bar-fill.amarelo{ background: var(--a600); }

.dp-hora-eff-bar-fill.vermelho{ background: var(--r600); }

.dp-hora-etapas-list{ display: flex; flex-direction: column; }

.dp-hora-etapa-item{ padding: 10px 14px; border-top: 1px solid var(--line); display: flex; flex-direction: column; gap: 6px; }

.dp-hora-etapa-item-top{ display: flex; align-items: center; justify-content: space-between; gap: 8px; }

.dp-hora-etapa-nome{ font-weight: 500; color: var(--ink2); font-size: 13.5px; }

.dp-hora-etapa-item-badges{ display: flex; gap: 6px; }

.dp-empty{ text-align: center; color: var(--ink3); font-size: 14px; padding: 28px 0; }

/* ══════════════ EFICIÊNCIA ÚNICA + DETALHAMENTO ══════════════ */
.dp-eff-principal{
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px 18px;
  border-bottom: 1px solid var(--line);
}

.dp-eff-principal-val{ font-size: 34px; font-weight: 700; letter-spacing: -.03em; line-height: 1; }

.dp-eff-principal-val small{ font-size: 18px; opacity: .8; }

.dp-eff-principal-val.verde{ color: var(--g700); }

.dp-eff-principal-val.amarelo{ color: var(--a600); }

.dp-eff-principal-val.vermelho{ color: var(--r600); }

.dp-eff-origem{
  display: block;
  margin-top: 6px;
  font-size: 13px;
  font-weight: 600;
  font-style: normal;
  letter-spacing: .01em;
  color: var(--ink3);
}

.btn-detalhes{
  align-self: flex-start;
  height: 32px;
  padding: 0 16px;
  border-radius: var(--rp);
  border: 1px solid var(--g600);
  background: var(--g50);
  color: var(--g800);
  font-size: 12.5px;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
}

.btn-detalhes:hover{ background: var(--g100); }

.dp-analise{ padding: 14px 18px; border-bottom: 1px solid var(--line); background: var(--surf); }

.an-titulo{
  margin: 18px 0 8px;
  font-size: 11.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: .08em;
  color: var(--ink3);
}

.an-titulo:first-child{ margin-top: 0; }

.an-cards{ display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 10px; }

.an-card{
  display: flex; flex-direction: column; gap: 3px;
  background: var(--bg); border: 1px solid var(--line);
  border-radius: var(--rc); padding: 10px 12px;
}

.an-card-label{ font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: .06em; color: var(--ink3); }

.an-card-val{ font-size: 17px; font-weight: 700; color: var(--ink); font-variant-numeric: tabular-nums; }

.an-card-val small{ font-size: 11px; font-weight: 600; color: var(--ink3); }

.an-card-val.verde{ color: var(--g700); }

.an-card-val.amarelo{ color: var(--a600); }

.an-card-val.vermelho{ color: var(--r600); }

.an-card-sub{
  font-size: 11px;
  font-weight: 600;
  color: var(--ink3);
}

.an-nota{ margin: 8px 0 0; font-size: 11.5px; color: var(--ink3); }

.an-tabela-wrap{ overflow-x: auto; background: var(--bg); border: 1px solid var(--line); border-radius: var(--rc); }

.an-tabela{ width: 100%; border-collapse: collapse; font-size: 12px; }

.an-tabela th, .an-tabela td{ padding: 7px 8px; border-bottom: 1px solid var(--line); text-align: left; }

.an-tabela th{ font-size: 10px; text-transform: uppercase; letter-spacing: .05em; color: var(--ink3); }

.an-tabela .num{ text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }

.an-tabela tr:last-child td{ border-bottom: none; }

.an-tabela tr.an-indisp td{ color: var(--ink3); }

.an-tabela tr.an-destaque td{ background: var(--g100); font-weight: 700; color: var(--g900); }

.an-explica{ background: var(--bg); border: 1px solid var(--line); border-radius: var(--rc); padding: 10px 12px; font-size: 13px; color: var(--ink2); }

.an-explica p{ margin: 0; }

.an-aviso{ margin-top: 8px !important; color: var(--a700); background: var(--a100); border-radius: var(--rs); padding: 6px 8px; font-size: 12px; }

.an-lista{ list-style: none; margin: 0; padding: 0; background: var(--bg); border: 1px solid var(--line); border-radius: var(--rc); overflow: hidden; }

.an-lista li{ display: flex; justify-content: space-between; gap: 8px; padding: 7px 12px; border-bottom: 1px solid var(--line); font-size: 13px; color: var(--ink2); }

.an-lista li:last-child{ border-bottom: none; }

.an-lista li strong{ font-variant-numeric: tabular-nums; color: var(--ink); white-space: nowrap; }

.an-lista li.an-destaque{ background: var(--g100); font-weight: 700; }

.an-lista li.real strong{ color: var(--g700); }

.an-tag{ font-style: normal; font-size: 9px; font-weight: 700; text-transform: uppercase; background: var(--g600); color: #fff; border-radius: var(--rp); padding: 1px 6px; margin-left: 4px; }

.an-legenda{ display: flex; gap: 12px; margin-bottom: 6px; font-size: 11.5px; color: var(--ink2); }

.an-leg::before{ content: ''; display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 5px; vertical-align: middle; }

.an-leg.teorica::before{ background: #9db8b0; }

.an-leg.real::before{ background: #16a34a; }

.an-chart{ position: relative; height: 220px; background: var(--bg); border: 1px solid var(--line); border-radius: var(--rc); padding: 8px; margin-bottom: 8px; }

/* RESPONSIVO */
@media (max-width: 900px) {
.detail-panel{
    position: fixed;
    top: 0;
    right: 0;
    bottom: 0;
    width: min(420px, 92vw);
    max-height: 100vh;
    z-index: 21;
    box-shadow: -8px 0 24px rgba(0,0,0,.12);
  }
}

/* ── Estado neutro (indisponível) ── */
.badge.neutro{ background: var(--surf); color: var(--ink3); border: 1px solid var(--line); }

.lr-dot.neutro,
.dp-dot.neutro{ background: var(--line); }

.dp-eff-bar-fill.neutro{ background: var(--line); }

.dp-eff-card-val.neutro,
.an-card-val.neutro{ color: var(--ink3); }

/* ══════════════ PAINEL: três cards de eficiência ══════════════ */
.dp-eff-cards{
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  padding: 14px 18px 8px;
}

.dp-eff-cards.single{ grid-template-columns: repeat(2, 1fr); }

.dp-eff-card{
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  background: var(--surf);
  border: 1px solid var(--line);
  border-radius: var(--rc);
  padding: 12px 14px;
}

.dp-eff-card.oficial{
  background: var(--g50);
  border-color: var(--g600);
  box-shadow: 0 0 0 1px var(--g600) inset;
}

.dp-eff-card-val{
  font-size: 24px;
  font-weight: 700;
  letter-spacing: -.02em;
  line-height: 1.1;
}

.dp-eff-card-val.verde{ color: var(--g700); }

.dp-eff-card-val.amarelo{ color: var(--a600); }

.dp-eff-card-val.vermelho{ color: var(--r600); }

.dp-eff-card-sub{
  font-size: 10.5px;
  font-weight: 600;
  color: var(--ink3);
  line-height: 1.3;
}

.dp-eff-acoes{
  padding: 4px 18px 14px;
  border-bottom: 1px solid var(--line);
}

/* ══════════════ DETALHAMENTO ══════════════ */
.an-card-oficial{
  border-color: var(--g600);
  background: var(--g50);
}

.an-cenario{
  display: block;
  font-size: 9.5px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: .05em;
  color: var(--ink3);
  margin-top: 1px;
}

.an-tabela tr.an-destaque .an-cenario{ color: var(--g700); }

/* Escolha do tempo, etapa por etapa */
.an-etapas{
  list-style: none;
  margin: 10px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.an-etapa-item{
  display: flex;
  flex-direction: column;
  gap: 4px;
  background: var(--bg);
  border: 1px solid var(--line);
  border-radius: var(--rc);
  padding: 10px 12px;
}

.an-etapa-top{
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.an-etapa-nome{
  font-size: 13px;
  font-weight: 600;
  color: var(--ink);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.an-etapa-origem{
  flex-shrink: 0;
  font-size: 9.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: .05em;
  border-radius: var(--rp);
  padding: 2px 8px;
  background: var(--line);
  color: var(--ink3);
}

.an-etapa-origem.referencia{ background: var(--g100); color: var(--g800); }

.an-etapa-origem.padrao{ background: var(--a100); color: var(--a700); }

.an-etapa-origem.indisp{ background: var(--r100); color: var(--r700); }

.an-etapa-tempos{ color: var(--ink2); }

.an-etapa-motivo{ line-height: 1.4; }

/* Lista do comparativo de produção: capacidade da Geral oficial */
.an-lista li.oficial{ background: #eff6ff; }

.an-lista li.oficial strong{ color: #2563eb; }

/* Legenda do gráfico */
.an-legenda{ flex-wrap: wrap; }

.an-leg.oficial::before{ background: #2563eb; }

/* ══════════════ RESPONSIVO (acréscimos) ══════════════ */
@media (max-width: 900px) {
.dp-eff-cards{ grid-template-columns: repeat(3, 1fr); }
}

@media (max-width: 560px) {
.dp-eff-cards,
  .dp-eff-cards.single{ grid-template-columns: 1fr; }
}


</style>
