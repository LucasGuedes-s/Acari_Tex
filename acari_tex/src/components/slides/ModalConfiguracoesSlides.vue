<template>
  <div v-if="aberto" class="modal-config-overlay" @click.self="fechar">
    <section
      class="modal-config"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-config-slides"
    >
      <header class="modal-config-cabecalho">
        <div>
          <h2 id="titulo-config-slides">Personalizar apresentação</h2>
          <p>Escolha quais informações serão exibidas e ajuste o tempo dos slides.</p>
        </div>
        <button
          type="button"
          class="modal-config-fechar"
          aria-label="Fechar configurações"
          @click="fechar"
        >
          ×
        </button>
      </header>

      <div class="modal-config-conteudo" v-if="rascunho">
        <div class="config-grupo">
          <h3>Tempo e quantidade por página</h3>

          <label class="config-campo">
            <span>Duração de cada slide (segundos)</span>
            <input v-model.number="rascunho.duracaoSlide" type="number" min="5" max="300" />
          </label>

          <label class="config-campo">
            <span>Profissionais por página (6º+)</span>
            <input v-model.number="rascunho.profissionaisPorPagina" type="number" min="1" max="20" />
          </label>

          <label class="config-campo">
            <span>Etapas por página</span>
            <input v-model.number="rascunho.etapasPorPagina" type="number" min="1" max="20" />
          </label>
        </div>

        <div class="config-grupo">
          <h3>Slides exibidos</h3>
          <p class="config-ajuda">Desmarque os conteúdos que não devem aparecer na apresentação.</p>

          <label class="config-opcao">
            <input type="checkbox" v-model="rascunho.slides.resumo" />
            <span>Resumo da produção</span>
          </label>
          <label class="config-opcao">
            <input type="checkbox" v-model="rascunho.slides.meta" />
            <span>Meta de produção diária</span>
          </label>
          <label class="config-opcao">
            <input type="checkbox" v-model="rascunho.slides.etapa" />
            <span>Produção por etapa</span>
          </label>
          <label class="config-opcao">
            <input type="checkbox" v-model="rascunho.slides.ranking" />
            <span>Pódio e ranking de profissionais</span>
          </label>
          <label class="config-opcao">
            <input type="checkbox" v-model="rascunho.slides.grupos" />
            <span>Desempenho por ordem de produção</span>
          </label>
        </div>

        <p v-if="erro" class="config-erro" role="alert">
          {{ erro }}
        </p>
      </div>

      <footer class="modal-config-acoes">
        <button type="button" class="config-botao config-botao-secundario" @click="fechar">
          Cancelar
        </button>
        <button type="button" class="config-botao config-botao-principal" @click="salvar">
          Salvar configurações
        </button>
      </footer>
    </section>
  </div>
</template>

<script>
function clonarConfiguracoes(valor) {
  return JSON.parse(JSON.stringify(valor))
}

export default {
  name: 'ModalConfiguracoesSlides',

  props: {
    aberto: { type: Boolean, default: false },
    configuracoes: { type: Object, required: true },
    erro: { type: String, default: '' },
  },

  emits: ['fechar', 'salvar'],

  data() {
    return {
      rascunho: null,
    }
  },

  watch: {
    aberto: {
      immediate: true,
      handler(aberto) {
        this.rascunho = aberto ? clonarConfiguracoes(this.configuracoes) : null
      },
    },
  },

  methods: {
    fechar() {
      this.$emit('fechar')
    },

    salvar() {
      if (!this.rascunho) return
      this.$emit('salvar', clonarConfiguracoes(this.rascunho))
    },
  },
}
</script>

<style scoped>
/* ======================================================================
   MODAL DE CONFIGURAÇÕES
   ====================================================================== */
.modal-config-overlay{
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(7, 25, 16, 0.58);
  backdrop-filter: blur(3px);
}

.modal-config{
  width: min(620px, 100%);
  max-height: min(88vh, 760px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--verde-linha);
  border-radius: 18px;
  background: var(--card);
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.24);
}

.modal-config-cabecalho{
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 22px 24px 16px;
  border-bottom: 1px solid var(--verde-linha);
}

.modal-config-cabecalho h2{
  margin: 0;
  color: var(--verde);
  font-size: 1.2rem;
  font-weight: 800;
}

.modal-config-cabecalho p,
.config-ajuda{
  margin: 5px 0 0;
  color: var(--texto-suave);
  font-size: 0.82rem;
}

.modal-config-fechar{
  width: 32px;
  height: 32px;
  flex: 0 0 auto;
  border: 0;
  border-radius: 8px;
  background: var(--verde-claro);
  color: var(--verde);
  font-size: 1.4rem;
  line-height: 1;
  cursor: pointer;
}

.modal-config-conteudo{
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 22px;
  overflow-y: auto;
  padding: 20px 24px;
}

.config-grupo{
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.config-grupo h3{
  margin: 0;
  color: var(--verde);
  font-size: 0.9rem;
  font-weight: 800;
}

.config-campo{
  display: flex;
  flex-direction: column;
  gap: 6px;
  color: var(--texto);
  font-size: 0.8rem;
  font-weight: 600;
}

.config-campo input{
  width: 100%;
  min-height: 38px;
  padding: 7px 10px;
  border: 1px solid var(--verde-linha);
  border-radius: 8px;
  background: #fff;
  color: var(--texto);
  font: inherit;
}

.config-opcao{
  display: flex;
  align-items: center;
  gap: 9px;
  color: var(--texto);
  font-size: 0.82rem;
  cursor: pointer;
}

.config-opcao input{
  width: 16px;
  height: 16px;
  accent-color: var(--verde-medio);
}

.config-erro{
  grid-column: 1 / -1;
  margin: 0;
  color: var(--alerta);
  font-size: 0.82rem;
  font-weight: 700;
}

.modal-config-acoes{
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding: 15px 24px 20px;
  border-top: 1px solid var(--verde-linha);
}

.config-botao{
  min-height: 38px;
  padding: 8px 14px;
  border: 1px solid transparent;
  border-radius: 9px;
  font-size: 0.82rem;
  font-weight: 700;
  cursor: pointer;
}

.config-botao-secundario{
  border-color: var(--verde-linha);
  background: #fff;
  color: var(--verde);
}

.config-botao-principal{
  background: var(--verde-medio);
  color: #fff;
}

.config-botao-principal:hover{
  background: var(--verde);
}

@media (max-width: 620px) {
.modal-config-conteudo{
    grid-template-columns: 1fr;
  }

.modal-config-cabecalho,
  .modal-config-conteudo{
    padding-left: 18px;
    padding-right: 18px;
  }

.modal-config-acoes{
    padding-left: 18px;
    padding-right: 18px;
  }
}

@keyframes entrar{
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
}

@keyframes pulso{
  0%, 100% { opacity: 1; }
  50% { opacity: 0.35; }
}

@keyframes medalha-pop{
  0%, 100% { transform: scale(1) rotate(-4deg); }
  50% { transform: scale(1.12) rotate(4deg); }
}

@keyframes foguete-subir{
  0% { transform: translateY(0) rotate(8deg) scale(0.9); opacity: 0; }
  10% { opacity: 1; }
  70% { opacity: 1; }
  100% { transform: translateY(-115vh) rotate(8deg) scale(1.15); opacity: 0; }
}

@keyframes confete-subir{
  0% { transform: translateY(0) rotate(0deg); opacity: 0; }
  10% { opacity: 1; }
  85% { opacity: 1; }
  100% { transform: translateY(-105vh) rotate(320deg); opacity: 0; }
}


</style>
