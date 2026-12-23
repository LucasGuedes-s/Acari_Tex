<template>
  <div class="grid-area">
    <div class="list-header" :class="{ fabrica: isFabrica }">
      <span class="lh-name">Profissional</span>
      <span class="lh-col">Peças</span>
      <span class="lh-col lh-geral">
        Efic. Geral
        <em class="tag-oficial">OFICIAL</em>
      </span>
    </div>

    <div class="list-body">
      <template v-if="loading">
        <div class="list-row skeleton-row" v-for="n in 6" :key="'skr'+n">
          <div class="sk sk-avatar"></div>
          <div class="sk sk-line" style="flex:1"></div>
          <div class="sk sk-badge"></div>
        </div>
      </template>

      <div
        v-for="func in funcionarios"
        :key="func.email"
        class="list-row"
        :class="{ selected: selecionado === func._idx, fabrica: isFabrica, 'sem-producao': !temProducao(func) }"
        @click="$emit('selecionar', func._idx)"
      >
        <div class="lr-name">
          <span
            class="lr-pos"
            :class="{ medal: func._idx < 3 }"
            :title="'Posição ' + (func._idx + 1) + ' no ranking ' + rotuloModoRanking"
          >
            {{ rankIcon(func._idx) }}
          </span>
          <div class="lr-avatar-wrap">
            <img v-if="func.foto" class="lr-avatar" :src="func.foto" :alt="func.nome" @error="onImgError" />
            <div v-else class="lr-avatar-fb">{{ initials(func.nome) }}</div>
            <span
              class="lr-dot"
              :class="clsEficPrincipal(metricasDe(func).geral)"
              :title="legendaEfic(metricasDe(func).geral) + ' (Eficiência Geral)'"
            ></span>
          </div>
          <div class="lr-info">
            <span class="lr-nome">
              {{ func.nome }}
              <span v-if="insights?.maiorProducao?.nome === func.nome" class="mini-tag" title="Maior produção do dia">📦</span>
              <span v-if="isFabrica && insights?.melhorReferencia?.nome === func.nome" class="mini-tag" title="Melhor eficiência de referência">🏆</span>
            </span>
            <span class="lr-sub">{{ func.email }}</span>
          </div>
        </div>

        <span class="lr-col mono">{{ totalFuncionario(func) }}</span>

        <!-- GERAL (OFICIAL) -->
        <span class="lr-col lr-col-badge lr-geral">
          <template v-if="temProducao(func)">
            <span
              class="badge sm"
              :class="clsEficPrincipal(metricasDe(func).geral)"
              :title="'Eficiência Geral (oficial) — origem: ' + rotuloOrigem(metricasDe(func).origem)"
            >
              {{ fmtPct(metricasDe(func).geral) }}
            </span>
            <span class="lr-origem">{{ rotuloOrigem(metricasDe(func).origem, true) }}</span>
          </template>
          <span v-else class="mono small">—</span>
        </span>

        <span class="lr-chevron">›</span>
      </div>

      <div v-if="!loading && !funcionarios.length" class="list-empty">
        <span v-if="busca || filtrosEficienciaAtivos || filtroOpId !== 'todas'">Nenhum resultado para os filtros aplicados</span>
        <span v-else>Sem dados para esta data</span>
      </div>
    </div>
  </div>
</template>

<script>
import { calcularTotalLinha } from '@/utils/producaoCompartilhada'
import * as Metricas from '@/composables/useMetricasProducaoDia'

const METRICA_VAZIA = {
  producao: 0, tempoRegistrado: 0,
  geral: null, ficha: null, referencia: null,
  origem: null, linhas: [],
  totais: { padrao: null, ficha: null, ref: null, usado: null },
}

export default {
  name: 'ListaRankingProfissionais',

  props: {
    funcionarios: { type: Array, default: () => [] },
    metricas: { type: Map, default: () => new Map() },
    loading: { type: Boolean, default: false },
    selecionado: { type: Number, default: null },
    isFabrica: { type: Boolean, default: false },
    rotuloModoRanking: { type: String, default: 'Geral' },
    insights: { type: Object, default: null },
    busca: { type: String, default: '' },
    filtrosEficienciaAtivos: { type: Boolean, default: false },
    filtroOpId: { type: [String, Number], default: 'todas' },
  },

  emits: ['selecionar'],

  methods: {
    metricasDe(func) {
      return this.metricas.get(func?.email) || METRICA_VAZIA
    },

    totalFuncionario(func) {
      if (!Array.isArray(func?.linhas)) return 0
      return func.linhas.reduce((soma, linha) => soma + calcularTotalLinha(linha, func), 0)
    },

    temProducao(func) {
      return this.totalFuncionario(func) > 0
    },

    clsEficPrincipal(pct) { return Metricas.clsEficPrincipal(pct) },
    legendaEfic(pct) { return Metricas.legendaEfic(pct) },
    rotuloOrigem(origem, curto) { return Metricas.rotuloOrigem(origem, curto) },
    fmtPct(v) { return Metricas.fmtPct(v) },
    initials(nome) { return Metricas.initials(nome) },
    rankIcon(i) { return Metricas.rankIcon(i) },

    onImgError(e) { e.target.style.display = 'none' },
  },
}
</script>

<style scoped>
.grid-area{
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
}

.list-header{
  display: grid;
  align-items: center;
  padding: 8px 24px;
  border-bottom: 1px solid var(--line);
  background: var(--surf);
  position: sticky;
  top: 0;
  z-index: 1;
}

.lh-name{
  font-size: 11px;
  font-weight: 700;
  text-align: left;
  text-transform: uppercase;
  letter-spacing: .08em;
  color: var(--ink3);
}

.lh-col{
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: .08em;
  color: var(--ink3);
  text-align: right;
}

.list-body{
  overflow-y: auto;
  max-height: calc(100vh - 320px);
}

.list-row{
  display: grid;
  grid-template-columns: 1fr 72px 110px 18px;
  align-items: center;
  padding: 10px 24px;
  border-bottom: 1px solid var(--line);
  cursor: pointer;
  transition: background .12s;
}

.list-row:hover{ background: var(--surf); }

.list-row.selected{
  background: var(--g50);
  box-shadow: inset 3px 0 0 var(--g600);
}

.list-row.sem-producao{ opacity: .55; }

.lr-chevron{
  color: var(--ink3);
  font-size: 16px;
  text-align: right;
  transition: transform .12s, color .12s;
}

.list-row:hover .lr-chevron{ color: var(--g700); transform: translateX(2px); }

.list-row.selected .lr-chevron{ color: var(--g700); }

.lr-name{
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.lr-pos{
  font-size: 12px;
  font-weight: 600;
  color: var(--ink3);
  width: 24px;
  text-align: center;
  flex-shrink: 0;
  line-height: 1;
}

.lr-pos.medal{ font-size: 18px; }

.lr-avatar-wrap{ position: relative; flex-shrink: 0; }

.lr-avatar{
  width: 34px;
  height: 34px;
  border-radius: 50%;
  object-fit: cover;
  border: 1.5px solid var(--line);
  display: block;
}

.lr-avatar-fb{
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: var(--g100);
  color: var(--g800);
  font-size: 11px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.lr-dot{
  position: absolute;
  bottom: 0;
  right: 0;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  border: 1.5px solid var(--bg);
}

.lr-dot.verde{ background: var(--g600); }

.lr-dot.amarelo{ background: var(--a600); }

.lr-dot.vermelho{ background: var(--r600); }

.lr-info{
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.lr-nome{
  font-size: 14px;
  font-weight: 500;
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  display: flex;
  align-items: center;
  gap: 4px;
}

.mini-tag{ font-size: 11px; }

.lr-sub{
  font-size: 11.5px;
  color: var(--ink3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.lr-col{
  text-align: right;
  font-size: 14px;
  color: var(--ink2);
}

.lr-col-badge{
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
}

.lr-origem{
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: .05em;
  color: var(--ink3);
  white-space: nowrap;
}

.mono{ font-variant-numeric: tabular-nums; }

.list-empty{
  padding: 36px 24px;
  text-align: center;
  color: var(--ink3);
  font-size: 14px;
}

/* ── SKELETON ── */
.sk{
  background: linear-gradient(90deg, var(--surf) 25%, var(--line) 37%, var(--surf) 63%);
  background-size: 400% 100%;
  animation: sk-shimmer 1.4s ease infinite;
  border-radius: var(--rc);
}

@keyframes sk-shimmer{
  0% { background-position: 100% 50%; }
  100% { background-position: 0 50%; }
}

.skeleton-wrap{ grid-template-columns: repeat(2, minmax(160px, 1fr)) 1fr; }

.sk-featured{ min-height: 84px; grid-column: span 2; }

.sk-compact{ min-height: 84px; }

.skeleton-row{ gap: 10px; }

.sk-avatar{ width: 34px; height: 34px; border-radius: 50%; flex-shrink: 0; }

.sk-line{ height: 14px; }

.sk-badge{ width: 48px; height: 20px; border-radius: var(--rp); }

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

.small{ font-size: 12px; color: var(--ink3); }

@media (max-width: 560px) {
.list-header, .list-row{ padding: 8px 16px; }
}

/* ── Estado neutro (indisponível) ── */
.badge.neutro{ background: var(--surf); color: var(--ink3); border: 1px solid var(--line); }

.lr-dot.neutro,
.dp-dot.neutro{ background: var(--line); }

.skeleton-wrap{ grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); }

.sk-featured{ grid-column: span 1; }

.lh-col{ padding-left: 6px; }

.lh-geral{ color: var(--g700); }

.lr-geral,
.lr-ficha,
.lr-referencia{ padding-left: 6px; }

/* Coluna oficial com leve realce, sem competir com as outras */
.lr-geral{
  align-self: stretch;
  justify-content: center;
  border-radius: var(--rs);
  padding: 4px 8px;
}

.list-row.selected .lr-geral{ background: var(--g100); }

@media (max-width: 560px) {
.lr-origem{ display: none; }

.lr-geral{ padding: 2px 4px; }
}


</style>
