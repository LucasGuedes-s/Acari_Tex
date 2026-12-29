<template>
  <td class="sticky-r sticky-r-1 efic-dia-col" :rowspan="rowspan">
    <span v-if="ausente" class="efic-badge ausencia-tag--dia_inteiro">Ausente</span>
    <template v-else>
      <!-- Card de alta visibilidade. Cor: >75 verde · >60 e ≤75 amarelo · ≤60 vermelho -->
      <div :class="['efic-dia-oficial', getEficClass(resumo.efDia)]">
        <span class="efic-dia-oficial-label">EFICIÊNCIA</span>
        <span class="efic-dia-oficial-valor">
          {{ resumo.efDia ? fmtPct(resumo.efDia) : '—' }}
        </span>
      </div>
      <span v-if="resumo.capacidade" class="efic-dia-sub">
        {{ resumo.total }} de {{ fmtNum(resumo.capacidade) }} pç
      </span>
    </template>

    <button
      class="btn-detalhar"
      :aria-expanded="!!detalhesAberto"
      @click="$emit('alternar-detalhes')"
    >
      {{ detalhesAberto ? '⌃ Ocultar detalhes' : '⌄ Ver detalhes' }}
    </button>
  </td>
</template>

<script>
export default {
  name: 'CardEficienciaDia',

  props: {
    resumo: { type: Object, default: () => ({ total: 0, capacidade: 0, efDia: 0 }) },
    ausente: { type: Boolean, default: false },
    detalhesAberto: { type: Boolean, default: false },
    rowspan: { type: Number, default: 1 },
  },

  emits: ['alternar-detalhes'],

  methods: {
    fmtNum(n) {
      return Number(n || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 })
    },

    fmtPct(n) {
      if (n === null || n === undefined || !isFinite(n)) return '—'
      return Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%'
    },

    getEficClass(pct) {
      const v = Number(pct)
      if (!v || v <= 0) return ''
      if (v > 75) return 'efic-alta'
      if (v > 60) return 'efic-media'
      return 'efic-baixa'
    },
  },
}
</script>

<style scoped>
.efic-dia-col {
  text-align: left;
  vertical-align: middle !important;
}

.efic-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 70px;
  height: 32px;
  border-radius: 20px;
  font-size: 14px;
  font-weight: 800;
  padding: 0 12px;
}

.ausencia-tag--dia_inteiro {
  background: #f3e6e6;
  color: #9a4b4b;
}

.efic-dia-sub {
  display: block;
  margin-top: 4px;
  font-size: 10px;
  font-weight: 600;
  color: #648673;
}

.efic-dia-oficial {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-width: 96px;
  padding: 8px 10px;
  border-radius: 12px;
  border: 1.5px solid #dceee3;
  background: #f7fcf9;
  color: #648673;
  text-align: center;
}

.efic-dia-oficial-label {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: .1em;
  color: inherit;
  opacity: .85;
}

.efic-dia-oficial-valor {
  font-size: 24px;
  font-weight: 800;
  line-height: 1.1;
  letter-spacing: -.01em;
  color: inherit;
}

/* Cores só visuais: >75 verde · >60 e ≤75 amarelo · ≤60 vermelho */
.efic-dia-oficial.efic-alta {
  background: #d4f1df;
  border-color: #7fcf9e;
  color: #0c6b34;
  box-shadow: none;
}

.efic-dia-oficial.efic-media {
  background: #fff4cf;
  border-color: #ecd36a;
  color: #8a6a00;
  box-shadow: none;
}

.efic-dia-oficial.efic-baixa {
  background: #ffe8e8;
  border-color: #f0a9a9;
  color: #b12626;
  box-shadow: none;
}

.btn-detalhar {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  margin-top: 8px;
  padding: 6px 8px;
  border-radius: 9px;
  font-size: 11px;
  font-weight: 800;
  background: #0d6632;
  border-color: #0d6632;
  color: #fff;
  border-style: solid;
  border-width: 1px;
  cursor: pointer;
  font-family: inherit;
}

.btn-detalhar:hover {
  background: #118a43;
  border-color: #118a43;
}

.btn-detalhar[aria-expanded="true"] {
  background: #fff;
  color: #0d6632;
  border-color: #118a43;
}

@media (max-width: 1024px) {
  .efic-dia-oficial {
    min-width: 84px;
    padding: 6px 8px;
  }

  .efic-dia-oficial-valor {
    font-size: 20px;
  }

  .btn-detalhar {
    font-size: 9.5px;
    padding: 3px 6px;
  }
}
</style>
