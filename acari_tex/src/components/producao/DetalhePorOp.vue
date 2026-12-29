<template>
  <section class="ops-detalhe">
    <div class="ops-detalhe-grid">
      <button
        v-for="op in grupos"
        :key="op.opId"
        class="op-card"
        :class="{ ativa: filtroOpId === op.opId }"
        @click="$emit('alternar-filtro', op.opId)"
        :title="'Clique para filtrar a lista de profissionais por esta OP'"
      >
        <div class="op-card-head">
          <span class="op-card-nome">{{ op.nome }}</span>
          <span
            v-if="op.multiplasEtapas"
            class="op-detalhe-tag"
            title="Esta OP teve mais de uma etapa registrada — os totais já somam todos os lançamentos"
          >várias etapas</span>
        </div>

        <div class="op-card-numeros">
          <div class="op-num">
            <span class="op-num-val">{{ op.producao }}</span>
            <span class="op-num-label">produzidas{{ op.metaConfigurada !== null ? ' / ' + op.metaConfigurada : '' }}</span>
          </div>
          <div class="op-num">
            <span class="op-num-val">{{ op.tempoTrabalhado }}<small>min</small></span>
            <span class="op-num-label">tempo registrado</span>
          </div>
          <div class="op-num">
            <span class="op-num-val">{{ op.tempoPadraoTotal }}<small>min</small></span>
            <span class="op-num-label">capacidade (ficha)</span>
          </div>
          <div class="op-num" v-if="isFabrica">
            <span class="op-num-val">{{ op.tempoReferenciaTotal }}<small>min</small></span>
            <span class="op-num-label">capacidade (referência){{ op.refFallback ? ' *' : '' }}</span>
          </div>
        </div>

        <div class="op-card-eficiencias">
          <span class="badge" :class="clsEfic(op.eficienciaFicha)">
            Ficha {{ formatarEficiencia(op.eficienciaFicha) }}%
          </span>
          <span v-if="isFabrica" class="badge" :class="clsEfic(op.eficienciaReferencia)">
            Ref. {{ formatarEficiencia(op.eficienciaReferencia) }}%{{ op.refFallback ? ' *' : '' }}
          </span>
        </div>

        <details class="op-card-formulas" @click.stop>
          <summary>ver fórmula</summary>
          <div class="op-detalhe-formula">
            <span class="formula-expr">{{ op.tempoPadraoTotal }} ÷ {{ op.tempoTrabalhado }} × 100</span>
            <span class="formula-result" :class="clsEfic(op.eficienciaFicha)">= {{ formatarEficiencia(op.eficienciaFicha) }}%</span>
          </div>
          <div v-if="isFabrica" class="op-detalhe-formula">
            <span class="formula-expr">{{ op.tempoReferenciaTotal }} ÷ {{ op.tempoTrabalhado }} × 100</span>
            <span class="formula-result" :class="clsEfic(op.eficienciaReferencia)">= {{ formatarEficiencia(op.eficienciaReferencia) }}%</span>
          </div>
        </details>
      </button>
    </div>

    <div class="resumo-medias" :class="{ single: !isFabrica }">
      <div class="resumo-card">
        <span class="resumo-icon">📊</span>
        <span class="resumo-label">Eficiência Média da Ficha</span>
        <strong class="resumo-valor" :class="clsEfic(mediaFicha)">
          {{ formatarEficiencia(mediaFicha) }}%
        </strong>
        <span class="resumo-formula">{{ formulas.ficha }}</span>
      </div>

      <div class="resumo-card" v-if="isFabrica">
        <span class="resumo-icon">📈</span>
        <span class="resumo-label">Eficiência Média de Referência</span>
        <strong class="resumo-valor" :class="clsEfic(mediaReferencia)">
          {{ mediaReferencia == null ? '—' : formatarEficiencia(mediaReferencia) + '%' }}
        </strong>
        <span class="resumo-formula">{{ formulas.referencia }}</span>
      </div>
    </div>
  </section>
</template>

<script>
import { clsEfic, formatarEficiencia } from '@/composables/useMetricasProducaoDia'

export default {
  name: 'DetalhePorOp',

  props: {
    grupos: { type: Array, default: () => [] },
    isFabrica: { type: Boolean, default: false },
    filtroOpId: { type: [String, Number], default: 'todas' },
    mediaFicha: { type: [Number, String], default: null },
    mediaReferencia: { type: [Number, String], default: null },
    formulas: { type: Object, default: () => ({ ficha: '', referencia: '' }) },
  },

  emits: ['alternar-filtro'],

  methods: {
    clsEfic(pct) { return clsEfic(pct) },
    formatarEficiencia(valor) { return formatarEficiencia(valor) },
  },
}
</script>

<style scoped>
/* ══════════════ DETALHE POR OP ══════════════ */
.ops-detalhe{
  padding: 16px 24px;
  border-bottom: 1px solid var(--line);
  background: var(--surf);
}

.ops-detalhe-grid{
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 12px;
}

.op-card{
  display: flex;
  flex-direction: column;
  gap: 10px;
  text-align: left;
  background: var(--bg);
  border: 1px solid var(--line);
  border-radius: var(--rc);
  padding: 14px 16px;
  cursor: pointer;
  font-family: inherit;
  transition: border-color .12s, box-shadow .12s, transform .1s;
}

.op-card:hover{ border-color: var(--g600); }

.op-card:active{ transform: scale(.995); }

.op-card.ativa{
  border-color: var(--g600);
  box-shadow: 0 0 0 2px var(--g100);
}

.op-card-head{
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.op-card-nome{
  font-size: 14.5px;
  font-weight: 700;
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.op-detalhe-tag{
  font-size: 9.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: .05em;
  color: var(--a700);
  background: var(--a100);
  border-radius: var(--rp);
  padding: 2px 7px;
  white-space: nowrap;
  flex-shrink: 0;
}

.op-card-numeros{
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px 14px;
}

.op-num{ display: flex; flex-direction: column; gap: 1px; }

.op-num-val{
  font-size: 16px;
  font-weight: 700;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}

.op-num-val small{ font-size: 11px; font-weight: 600; color: var(--ink3); margin-left: 2px; }

.op-num-label{
  font-size: 10px;
  font-weight: 600;
  color: var(--ink3);
  text-transform: uppercase;
  letter-spacing: .04em;
}

.op-card-eficiencias{
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.op-card-formulas{
  border-top: 1px dashed var(--line);
  padding-top: 8px;
  margin-top: -2px;
}

.op-card-formulas summary{
  font-size: 10.5px;
  font-weight: 600;
  color: var(--ink3);
  cursor: pointer;
  list-style: none;
}

.op-card-formulas summary::-webkit-details-marker{ display: none; }

.op-card-formulas summary:hover{ color: var(--ink2); }

.op-detalhe-formula{
  display: flex;
  align-items: center;
  gap: 6px;
  font-family: monospace;
  font-size: 11px;
  color: var(--ink3);
  flex-wrap: wrap;
  margin-top: 6px;
}

.formula-expr{ color: var(--ink3); }

.formula-result{ font-weight: 700; }

.formula-result.verde{ color: var(--g700); }

.formula-result.amarelo{ color: var(--a600); }

.formula-result.vermelho{ color: var(--r600); }

/* Resumo das médias — dois cards lado a lado */
.resumo-medias{
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
  margin-top: 14px;
}

.resumo-medias.single{ grid-template-columns: 1fr; }

.resumo-card{
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
  background: var(--bg);
  border: 1px solid var(--line);
  border-radius: var(--rc);
  padding: 14px 16px;
}

.resumo-icon{ font-size: 16px; margin-bottom: 2px; }

.resumo-label{
  font-size: 11.5px;
  font-weight: 600;
  color: var(--ink3);
}

.resumo-valor{
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -.02em;
}

.resumo-valor.verde{ color: var(--g700); }

.resumo-valor.amarelo{ color: var(--a600); }

.resumo-valor.vermelho{ color: var(--r600); }

.resumo-formula{
  font-family: monospace;
  font-size: 10.5px;
  color: var(--ink3);
  word-break: break-all;
  margin-top: 2px;
}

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

@media (max-width: 560px) {
.resumo-medias{ grid-template-columns: 1fr; }
}

/* ── Estado neutro (indisponível) ── */
.badge.neutro{ background: var(--surf); color: var(--ink3); border: 1px solid var(--line); }


</style>
