<template>
  <td class="hora-td">
    <div v-if="bloqueada" class="hora-ausente-marker">
      🚫 Ausente
    </div>
    <div v-else class="hora-card">
      <div class="qtd-input-wrap">
        <span
          v-if="status !== 'idle'"
          class="save-dot"
          :class="'save-dot--' + status"
          :title="tituloStatus"
        ></span>
        <!-- Quantidade -->
        <input
          :value="registro.quantidade"
          type="number"
          min="0"
          inputmode="numeric"
          placeholder="0"
          :aria-label="`Quantidade produzida às ${hora}`"
          :class="['hora-input', registro.quantidade > 0 ? 'tem-producao' : '']"
          @input="onInputQuantidade"
        />
      </div>

      <div class="hora-meta">
        <!-- Minutos -->
        <label
          class="tempo-wrap"
          :title="`Minutos desta etapa nesta hora (a soma das etapas não pode passar de ${maxMinutos})`"
        >
          <input
            :value="registro.tempoProduzido"
            type="number"
            min="1"
            :max="maxMinutos"
            class="min-input"
            @input="onInputMinutos"
          />
          <span class="min-label">min</span>
        </label>

        <span
          v-if="info.sam"
          class="hora-tr"
          title="Tempo utilizado no cálculo por peça — o menor entre o Tempo Ficha e o Tempo Referência do profissional"
        >
          TR {{ fmtNum(info.sam) }}
        </span>
      </div>

      <div class="hora-ef-par">
        <span
          v-if="info.capacidade"
          :class="['hora-ef-mini', getEficClass(info.efUtilizado)]"
          :title="`Eficiência oficial: TR utilizado ${fmtNum(samUtilizado)} min · capacidade ${fmtNum(info.capacidade)} pçs neste horário`"
        >
          {{ info.efUtilizado ? info.efUtilizado + '%' : '—' }}
        </span>
        <span
          v-else
          class="hora-ef-mini hora-ef-mini--vazio"
          title="Sem tempo válido — nenhum lançamento de produção nesta hora"
        >
          —
        </span>
      </div>

      <button
        v-if="alteracaoPendente"
        type="button"
        class="btn-salvar-celula"
        title="Salvar agora"
        @click="$emit('salvar')"
      >💾</button>
    </div>
  </td>
</template>

<script>
export default {
  name: 'CelulaHoraApontamento',

  props: {
    hora: { type: String, required: true },
    registro: { type: Object, required: true },
    info: { type: Object, default: () => ({ sam: 0, capacidade: 0, efUtilizado: 0 }) },
    status: { type: String, default: 'idle' },
    bloqueada: { type: Boolean, default: false },
    alteracaoPendente: { type: Boolean, default: false },
    maxMinutos: { type: Number, default: 60 },
    samUtilizado: { type: Number, default: 0 },
  },

  emits: ['atualizar', 'digitar-quantidade', 'digitar-minutos', 'salvar'],

  computed: {
    tituloStatus() {
      switch (this.status) {
        case 'pending': return 'Alterado — ainda não salvo'
        case 'saving': return 'Salvando…'
        case 'saved': return 'Salvo com sucesso'
        case 'error': return 'Erro ao salvar — clique em 💾 para tentar de novo'
        default: return ''
      }
    },
  },

  methods: {
    onInputQuantidade(event) {
      const bruto = event.target.value
      this.$emit('atualizar', {
        campo: 'quantidade',
        valor: bruto === '' ? '' : Number(bruto),
      })
      this.$emit('digitar-quantidade')
    },

    onInputMinutos(event) {
      const bruto = event.target.value
      this.$emit('atualizar', {
        campo: 'tempoProduzido',
        valor: bruto === '' ? '' : Number(bruto),
      })
      this.$emit('digitar-minutos')
    },

    fmtNum(n) {
      return Number(n || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 })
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
/* célula de hora */
.hora-td {
  padding: 6px !important;
  text-align: center;
}

.hora-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.qtd-input-wrap {
  position: relative;
  display: inline-block;
}

.hora-input {
  width: 76px;
  height: 44px;
  border-radius: 10px;
  border: 2px solid #cfe5d7;
  background: #fff;
  text-align: center;
  font-size: 18px;
  font-weight: 800;
  font-family: inherit;
  color: #052e14;
  transition: .15s;
}

.hora-input::placeholder {
  color: #c3d4ca;
}

.hora-input:focus {
  outline: none;
  border-color: #118a43;
  box-shadow: 0 0 0 4px rgba(17, 138, 67, .12);
}

.hora-input.tem-producao {
  background: #f0faf4;
  border-color: #118a43;
}

.hora-meta {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 11px;
  color: #8ca998;
}

.tempo-wrap {
  display: flex;
  align-items: center;
  gap: 2px;
}

.min-input {
  width: 34px;
  height: 20px;
  border-radius: 6px;
  border: 1px solid #ddebe3;
  text-align: center;
  font-size: 11px;
  background: #f8fcf9;
  color: #69907b;
}

.min-label {
  font-size: 10px;
  color: #8ca998;
}

.hora-tr {
  font-weight: 700;
  white-space: nowrap;
}

.efic-alta {
  background: #d4f1df;
  color: #0c6b34;
}

.efic-media {
  background: #fff4cf;
  color: #8a6a00;
}

.efic-baixa {
  background: #ffe8e8;
  color: #b12626;
  box-shadow: inset 0 0 0 1px rgba(177, 38, 38, .28);
}

.save-dot {
  position: absolute;
  top: -3px;
  right: -3px;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  border: 1.5px solid white;
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.08);
  pointer-events: none;
  z-index: 2;
}

.save-dot--pending {
  background: #9aa5a1;
}

.save-dot--saving {
  background: #f0b400;
  animation: pulseFade 0.9s ease-in-out infinite;
}

.save-dot--saved {
  background: #1fae57;
}

.save-dot--error {
  background: #e13b3b;
}

@keyframes pulseFade {

  100% {
    opacity: 1;
  }

  50% {
    opacity: .45;
  }
}

.btn-salvar-celula {
  position: absolute;
  top: -2px;
  left: 0;
  width: 24px;
  height: 24px;
  border: none;
  border-radius: 7px;
  background: #fff4cf;
  font-size: 12px;
  line-height: 1;
  cursor: pointer;
}

.hora-ausente-marker {
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  background: #f4f4f4;
  border: 1px dashed #d5d5d5;
  color: #9a9a9a;
  font-size: 11px;
  font-weight: 700;
}

.hora-ef-par {
  display: flex;
  gap: 4px;
  justify-content: center;
}

.hora-ef-mini {
  min-width: 42px;
  height: 18px;
  padding: 0 5px;
  border-radius: 6px;
  font-size: 10px;
  font-weight: 800;
  line-height: 18px;
  text-align: center;
  color: #9aa5a1;
  background: #f4f4f4;
  white-space: nowrap;
}

.hora-ef-mini--vazio {
  color: #c3d4ca;
  background: #f8f8f8;
}

@media (max-width: 1024px) {
  .btn-salvar-celula {
    width: 28px;
    height: 28px;
  }

  .save-dot {
    width: 10px;
    height: 10px;
  }
}
</style>
