<template>
  <Teleport to="body">
    <div
      v-if="aberto"
      class="modal-base-overlay"
      :class="overlayClass"
      :style="{ zIndex }"
      role="presentation"
      @click.self="fecharNoBackdrop && fechar()"
    >
      <div
        v-if="card"
        class="modal-base-card"
        :class="cardClass"
        :style="{ maxWidth: largura }"
        role="dialog"
        aria-modal="true"
        :aria-label="titulo || undefined"
      >
        <header v-if="titulo || subtitulo || $slots.header" class="modal-base-header">
          <slot name="header">
            <div class="modal-base-titulos">
              <h2 v-if="titulo" class="modal-base-titulo">{{ titulo }}</h2>
              <p v-if="subtitulo" class="modal-base-subtitulo">{{ subtitulo }}</p>
            </div>
            <button
              v-if="fechavel"
              type="button"
              class="modal-base-fechar"
              aria-label="Fechar"
              @click="fechar"
            >
              ×
            </button>
          </slot>
        </header>

        <div class="modal-base-body">
          <slot />
        </div>

        <footer v-if="$slots.footer" class="modal-base-footer">
          <slot name="footer" />
        </footer>
      </div>

      <slot v-else />
    </div>
  </Teleport>
</template>

<script>
export default {
  name: 'ModalBase',

  props: {
    aberto: { type: Boolean, default: false },
    titulo: { type: String, default: '' },
    subtitulo: { type: String, default: '' },
    largura: { type: String, default: '560px' },
    card: { type: Boolean, default: true },
    fechavel: { type: Boolean, default: true },
    fecharNoBackdrop: { type: Boolean, default: true },
    fecharNoEsc: { type: Boolean, default: true },
    cardClass: { type: [String, Array, Object], default: '' },
    overlayClass: { type: [String, Array, Object], default: '' },
    zIndex: { type: [Number, String], default: 2000 },
  },

  emits: ['fechar'],

  data() {
    return {
      overflowAnterior: '',
      escAtivo: false,
    };
  },

  watch: {
    aberto: {
      immediate: true,
      handler(valor) {
        if (valor) {
          this.ativar();
        } else {
          this.desativar();
        }
      },
    },
  },

  beforeUnmount() {
    this.desativar();
  },

  methods: {
    ativar() {
      if (typeof document === 'undefined') return;
      this.overflowAnterior = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      if (!this.escAtivo) {
        window.addEventListener('keydown', this.aoTeclar);
        this.escAtivo = true;
      }
    },

    desativar() {
      if (typeof document === 'undefined') return;
      if (this.escAtivo) {
        window.removeEventListener('keydown', this.aoTeclar);
        this.escAtivo = false;
      }
      document.body.style.overflow = this.overflowAnterior || '';
    },

    aoTeclar(evento) {
      if (evento.key === 'Escape' && this.aberto && this.fecharNoEsc) {
        this.fechar();
      }
    },

    fechar() {
      this.$emit('fechar');
    },
  },
};
</script>

<style scoped>
.modal-base-overlay {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  overflow-y: auto;
  background: rgba(0, 0, 0, 0.55);
  backdrop-filter: blur(2px);
  box-sizing: border-box;
  text-align: left;
}

.modal-base-card {
  width: 100%;
  max-height: 90vh;
  overflow-y: auto;
  padding: 26px 28px;
  border: 1px solid #e5ece6;
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 12px 34px rgba(0, 0, 0, 0.2);
  color: #26372e;
  box-sizing: border-box;
  margin: auto;
  animation: modalBaseIn 0.2s ease-out;
}

.modal-base-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}

.modal-base-titulos {
  min-width: 0;
}

.modal-base-titulo {
  margin: 0;
  color: var(--verde-escuro, #0d3927);
  font-size: 22px;
  font-weight: 700;
}

.modal-base-subtitulo {
  margin: 6px 0 0;
  color: #6b7280;
  font-size: 14px;
  line-height: 1.45;
}

.modal-base-fechar {
  flex-shrink: 0;
  width: 32px;
  height: 32px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: #6b7280;
  font-size: 24px;
  line-height: 1;
  cursor: pointer;
  transition: background 0.2s, color 0.2s;
}

.modal-base-fechar:hover {
  background: #eef4f0;
  color: var(--verde-escuro, #0d3927);
}

.modal-base-body {
  min-width: 0;
}

.modal-base-footer {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 12px;
  margin-top: 22px;
  padding-top: 16px;
  border-top: 1px solid #edf0ed;
}

@keyframes modalBaseIn {
  from {
    opacity: 0;
    transform: translateY(-10px) scale(0.98);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@media (max-width: 650px) {
  .modal-base-overlay {
    padding: 14px;
  }

  .modal-base-card {
    padding: 22px 18px;
    max-height: 92vh;
  }

  .modal-base-footer {
    flex-direction: column-reverse;
  }

  .modal-base-footer > * {
    width: 100%;
  }
}
</style>
