<template>
  <div class="campo-formulario" :class="classe">
    <label v-if="rotulo" class="campo-formulario-rotulo" :for="id">
      {{ rotulo }}
      <span v-if="obrigatorio" class="campo-formulario-obrigatorio" aria-hidden="true">*</span>
    </label>

    <slot />

    <small v-if="dica" class="campo-formulario-dica">{{ dica }}</small>
    <small v-if="erro" class="campo-formulario-erro" role="alert">{{ erro }}</small>
  </div>
</template>

<script>
export default {
  name: 'CampoFormulario',

  props: {
    rotulo: { type: String, default: '' },
    id: { type: String, default: '' },
    obrigatorio: { type: Boolean, default: false },
    dica: { type: String, default: '' },
    erro: { type: String, default: '' },
    classe: { type: [String, Array, Object], default: '' },
  },
};
</script>

<style scoped>
.campo-formulario {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
  min-width: 0;
  margin: 0;
  text-align: left;
}

.campo-formulario-rotulo {
  display: block;
  margin: 0;
  color: #444;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.3;
}

.campo-formulario-obrigatorio {
  color: #b3261e;
  font-weight: 700;
}

.campo-formulario-dica {
  color: #6b7280;
  font-size: 12px;
  font-weight: 400;
  line-height: 1.35;
}

.campo-formulario-erro {
  color: #b3261e;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.35;
}
</style>
