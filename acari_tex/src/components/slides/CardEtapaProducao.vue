<template>
  <article class="etapa-card" :class="`borda-${faixa(etapa.eficiencia)}`">
    <header class="etapa-card-topo">
      <div class="etapa-card-identidade">
        <span class="etapa-card-rotulo">Etapa</span>
        <h3 class="etapa-card-nome">{{ etapa.etapa }}</h3>
      </div>

      <span class="etapa-card-badge" :class="`badge-${faixa(etapa.eficiencia)}`">
        {{ percentualOuTraco(etapa.eficiencia) }}
      </span>
    </header>

    <div class="etapa-card-metricas">
      <div class="etapa-metrica-bloco">
        <span class="etapa-metrica-rotulo">Peças processadas</span>
        <strong class="etapa-metrica-valor">
          {{ formatarNumero(etapa.producao) }}
        </strong>
      </div>

      <div class="etapa-metrica-bloco">
        <span class="etapa-metrica-rotulo">Eficiência</span>
        <strong class="etapa-metrica-valor" :class="`faixa-${faixa(etapa.eficiencia)}`">
          {{ percentualOuTraco(etapa.eficiencia) }}
        </strong>
      </div>
    </div>

    <div class="etapa-card-progresso">
      <div class="barra barra-grande">
        <div
          class="barra-preenchida"
          :class="`fill-${faixa(etapa.eficiencia)}`"
          :style="{ width: `${Math.min(100, Math.max(0, Number(etapa.eficiencia) || 0))}%` }"
        ></div>
      </div>
    </div>
  </article>
</template>

<script>
export default {
  name: 'CardEtapaProducao',

  props: {
    etapa: { type: Object, required: true },
  },

  methods: {
    formatarNumero(valor) {
      return Number(valor || 0).toLocaleString('pt-BR')
    },

    formatarPercentual(valor) {
      if (valor === null || valor === undefined) return '—'
      const n = Number(valor)
      if (!Number.isFinite(n)) return '—'
      return `${n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`
    },

    percentualOuTraco(valor) {
      const n = Number(valor)
      if (!Number.isFinite(n) || n <= 0) return '—'
      return this.formatarPercentual(n)
    },

    faixa(valor) {
      if (valor === null || valor === undefined) return 'neutra'
      const n = Number(valor)
      if (!Number.isFinite(n) || n <= 0) return 'neutra'
      if (n >= 85) return 'alta'
      if (n >= 65) return 'media'
      return 'baixa'
    },
  },
}
</script>

<style scoped>
.faixa-info{
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: clamp(8px, 1vw, 14px);
  flex: 1;
  min-height: 0;
  align-content: start;
}

/* ======================================================================
   BARRAS / CORES DE FAIXA
   ====================================================================== */
.barra{
  height: 8px;
  border-radius: 999px;
  background: #e8efea;
  overflow: hidden;
  margin-top: 2px;
}

.barra-grande{
  height: 14px;
}

.barra-preenchida{
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--verde-medio), #3f8f7a);
  transition: width 0.6s ease;
}

.fill-alta{ background: linear-gradient(90deg, #145a32, #2e9e63); }

.fill-media{ background: linear-gradient(90deg, #a8763e, #c9a06a); }

.fill-baixa{ background: linear-gradient(90deg, #b3261e, #d05a4e); }

.fill-neutra{ background: #c3d3c9; }

.faixa-alta{ color: #145a32; }

.faixa-media{ color: #a8763e; }

.faixa-baixa{ color: #b3261e; }

.faixa-neutra{ color: var(--texto-suave); }

.etapa-card{
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: clamp(10px, 1.2vh, 18px);
  background: var(--card);
  border: 1px solid var(--verde-linha);
  border-top: 5px solid var(--verde-medio);
  border-radius: 18px;
  padding: clamp(14px, 1.6vw, 24px);
  box-shadow: var(--sombra);
  min-height: 0;
  overflow: hidden;
}

.etapa-card.borda-alta{ border-top-color: #2e9e63; }

.etapa-card.borda-media{ border-top-color: #c9a06a; }

.etapa-card.borda-baixa{ border-top-color: #d05a4e; }

.etapa-card.borda-neutra{ border-top-color: #c3d3c9; }

.etapa-card-topo{
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: clamp(8px, 1vh, 14px);
  border-bottom: 1px solid var(--verde-linha);
}

.etapa-card-identidade{
  min-width: 0;
  flex: 1;
}

.etapa-card-rotulo{
  display: block;
  font-size: clamp(0.6rem, 0.8vw, 0.78rem);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--texto-suave);
}

.etapa-card-nome{
  margin: 3px 0 0;
  font-size: clamp(1.1rem, 1.8vw, 1.65rem);
  font-weight: 800;
  line-height: 1.15;
  color: var(--verde);
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.etapa-card-badge{
  flex-shrink: 0;
  padding: 5px 12px;
  border-radius: 999px;
  font-size: clamp(0.75rem, 1vw, 0.95rem);
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  background: var(--verde-claro);
  color: var(--verde-medio);
}

.etapa-card-badge.badge-alta{ background: #e6f5ed; color: #145a32; }

.etapa-card-badge.badge-media{ background: #fbf3e6; color: #8a6420; }

.etapa-card-badge.badge-baixa{ background: #fdeceb; color: #b3261e; }

.etapa-card-badge.badge-neutra{ background: #f1f4f2; color: var(--texto-suave); }

.etapa-card-metricas{
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: clamp(10px, 1.2vw, 18px);
}

.etapa-metrica-bloco{
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: clamp(10px, 1.1vw, 16px);
  border-radius: 14px;
  background: #f7faf8;
  border: 1px solid var(--verde-linha);
}

.etapa-metrica-rotulo{
  font-size: clamp(0.6rem, 0.82vw, 0.8rem);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--texto-suave);
}

.etapa-metrica-valor{
  font-size: clamp(1.5rem, 2.6vw, 2.5rem);
  font-weight: 800;
  line-height: 1.05;
  color: var(--verde);
  font-variant-numeric: tabular-nums;
}

.etapa-card-progresso{
  margin-top: auto;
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
