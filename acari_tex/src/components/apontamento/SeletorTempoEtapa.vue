<template>
  <div class="tempo-toggle-wrap">
    <select
      class="tempo-select"
      :value="valor"
      :disabled="disabled"
      @change="$emit('selecionar', $event.target.value)"
    >
      <option value="__padrao__">⏱ Ficha: {{ linha.tempoPadrao }}min</option>
      <option v-for="ref in refs" :key="ref.id" :value="ref.id">
        👤 {{ ref.nomeFunc }}: {{ ref.tempo }}min
      </option>
    </select>
  </div>
</template>

<script>
export default {
  name: 'SeletorTempoEtapa',

  props: {
    linha: { type: Object, required: true },
    refs: { type: Array, default: () => [] },
    disabled: { type: Boolean, default: false },
  },

  emits: ['selecionar'],

  computed: {
    valor() {
      return this.linha.modoTempo === 'referencia'
        ? this.linha.referenciaSelecionadaId
        : '__padrao__'
    },
  },
}
</script>

<style scoped>
.tempo-toggle-wrap {
  margin-top: 5px;
}

.tempo-select {
  height: 22px;
  border-radius: 7px;
  border: 1px solid #d4e8dc;
  background: #f2faf5;
  color: #052e14;
  font-size: 11px;
  font-weight: 600;
  font-family: inherit;
  padding: 0 6px;
  cursor: pointer;
  width: 100%;
  max-width: 100%;
  transition: border-color .15s;
}

.tempo-select:focus {
  outline: none;
  border-color: #0d6632;
}
</style>
