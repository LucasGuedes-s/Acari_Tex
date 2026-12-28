<template>
  <div class="slide-cabecalho">
    <div>
      <h2 class="slide-titulo">Produção por etapa</h2>
      <p class="slide-sub">
        Somente etapas com produção registrada hoje · {{ pagina.rotuloLinhas }}
      </p>
    </div>

    <span class="selo">
      {{ pagina.itens.length === 1
        ? `etapa ${pagina.indiceInicio} de ${pagina.totalEtapas}`
        : `página ${pagina.paginaIndice} de ${pagina.totalPaginas}` }}
    </span>
  </div>

  <div
    class="grade-etapas"
    :class="{ 'grade-etapas-unica': pagina.itens.length === 1 }"
    :style="{ '--colunas': pagina.colunas }"
  >
    <CardEtapaProducao
      v-for="etapa in pagina.itens"
      :key="etapa.idEtapa ?? etapa.etapa"
      :etapa="etapa"
    />
  </div>
</template>

<script>
import CardEtapaProducao from './CardEtapaProducao.vue'

export default {
  name: 'SlideProducaoPorEtapa',

  components: { CardEtapaProducao },

  props: {
    pagina: { type: Object, required: true },
  },
}
</script>

<style scoped>
.slide-cabecalho{
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
}

.slide-titulo{
  margin: 0;
  font-size: clamp(1.1rem, 1.75vw, 1.6rem);
  color: var(--verde);
  font-weight: 800;
  letter-spacing: -0.01em;
}

.slide-sub{
  margin: 2px 0 0;
  font-size: clamp(0.7rem, 0.92vw, 0.88rem);
  color: var(--texto-suave);
}

.selo{
  flex-shrink: 0;
  padding: 6px 12px;
  border-radius: 999px;
  background: var(--verde-claro);
  color: var(--verde-medio);
  font-size: clamp(0.65rem, 0.85vw, 0.8rem);
  font-weight: 700;
  white-space: nowrap;
}

.selo-meta{
  background: #fdf5e3;
  color: #8a6420;
}

/* ======================================================================
   SLIDE 2 — PRODUÇÃO POR ETAPA
   ====================================================================== */
.grade-etapas{
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: repeat(var(--colunas, 3), minmax(0, 1fr));
  grid-auto-rows: minmax(0, 1fr);
  gap: clamp(10px, 1.2vw, 18px);
  overflow: hidden;
}

.grade-etapas-unica{
  grid-template-columns: 1fr;
}

.grade-etapas-unica .etapa-card{
  padding: clamp(22px, 2.8vw, 40px);
}

.grade-etapas-unica .etapa-card-nome{
  font-size: clamp(2rem, 3.8vw, 3.6rem);
  -webkit-line-clamp: 3;
}

.grade-etapas-unica .etapa-metrica-valor{
  font-size: clamp(2.8rem, 5.2vw, 4.8rem);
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
