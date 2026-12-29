<template>
  <div class="slide-cabecalho">
    <div>
      <h2 class="slide-titulo">
        {{ pagina.isPodio ? 'Pódio e ranking do dia' : 'Ranking de profissionais' }}
      </h2>
      <p class="slide-sub">
        Ordenado por eficiência (ficha ou referência, o menor) · meta da hora =
        {{ resumo.metaHora || 100 }}% · {{ pagina.rotuloLinhas }}
      </p>
    </div>
    <span v-if="destaques.quantidadeNaMeta" class="selo selo-meta">
      🎉 {{ destaques.quantidadeNaMeta }} bateram a meta
    </span>
    <span v-else class="selo selo-meta">🏆 Top profissionais</span>
  </div>

  <!-- PÁGINA PRINCIPAL DO PÓDIO (TOP 3 + 4º E 5º ABAIXO) -->
  <template v-if="pagina.isPodio">
    <div v-if="podioOrdenadoVisual.length" class="podio-palco-wrap">
      <!-- Animação de foguetes e confetes da página de destaque -->
      <span class="destaque-foguetes" aria-hidden="true">
        <i class="foguete f1">🚀</i>
        <i class="foguete f2">🚀</i>
        <i class="foguete f3">🚀</i>
        <i class="foguete f4">✨</i>
        <i class="foguete f5">🏆</i>
      </span>
      <span class="destaque-confete" aria-hidden="true">
        <i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i>
      </span>

      <!-- PÓDIO TOP 3 (Ordem visual: 2º - 1º - 3º) -->
      <div class="podio-etapas">
        <article
          v-for="p in podioOrdenadoVisual"
          :key="p.email"
          class="podio-coluna"
          :class="`lugar-${p.posicao}`"
        >
          <div class="podio-pessoa">
            <div class="podio-avatar-box">
              <span v-if="p.posicao === 1" class="podio-coroa" aria-hidden="true">👑</span>
              <img v-if="p.foto" :src="p.foto" class="podio-avatar" :alt="p.nome" />
              <span v-else class="podio-avatar podio-avatar-iniciais">
                {{ iniciais(p.nome) }}
              </span>
              <span class="podio-medalha-badge">{{ medalha(p.posicao) }}</span>
            </div>

            <h3 class="podio-nome" :title="p.nome">{{ p.nome }}</h3>
            <span class="podio-etapa-tag">{{ resumoEtapas(p) }}</span>

            <strong class="podio-efic" :class="`faixa-${faixa(p.eficiencia)}`">
              {{ formatarPercentual(p.eficiencia) }}
            </strong>

            <span class="podio-subdados">
              {{ formatarNumero(p.producao) }} peças · {{ formatarHoras(p.tempoNoDia) }}
            </span>

            <span v-if="p.bateuMeta" class="podio-meta-chip">
              META 1h 🎉
            </span>
          </div>

          <div class="podio-degrau">
            <span class="podio-degrau-num">{{ p.posicao }}º</span>
            <span class="podio-degrau-texto">lugar</span>
          </div>
        </article>
      </div>

      <!-- 4º E 5º LUGARES ABAIXO DO PÓDIO -->
      <div v-if="quartoEQuinto.length" class="podio-pelotao">
        <article
          v-for="p in quartoEQuinto"
          :key="p.email"
          class="pelotao-card"
          :class="{ 'prof-meta': p.bateuMeta }"
        >
          <span class="pelotao-pos">{{ p.posicao }}º</span>

          <div class="pelotao-avatar-wrap">
            <img v-if="p.foto" :src="p.foto" class="pelotao-avatar" :alt="p.nome" />
            <span v-else class="pelotao-avatar pelotao-iniciais">
              {{ iniciais(p.nome) }}
            </span>
          </div>

          <div class="pelotao-info">
            <span class="pelotao-nome">{{ p.nome }}</span>
            <span class="pelotao-sub">
              {{ formatarNumero(p.producao) }} peças · {{ formatarHoras(p.tempoNoDia) }} · {{ resumoEtapas(p) }}
            </span>
          </div>

          <div class="pelotao-direita">
            <strong class="pelotao-efic" :class="`faixa-${faixa(p.eficiencia)}`">
              {{ formatarPercentual(p.eficiencia) }}
            </strong>
            <span v-if="p.bateuMeta" class="pelotao-meta">META 1h 🎉</span>
          </div>
        </article>
      </div>
    </div>

    <div v-else class="estado-interno">
      <p>Nenhum profissional com produção válida neste dia.</p>
      <small>O pódio aparece quando houver apontamento com tempo calculado.</small>
    </div>
  </template>

  <!-- DEMAIS COLOCADOS (6º EM DIANTE, SE HOUVER) -->
  <div v-else class="grade-prof" :style="{ '--colunas': pagina.colunas }">
    <article
      v-for="p in pagina.itens"
      :key="p.email"
      class="prof-card"
      :class="{ 'prof-meta': p.bateuMeta }"
    >
      <div class="prof-posicao">{{ p.posicao }}º</div>

      <div class="avatar-wrap">
        <img v-if="p.foto" :src="p.foto" class="avatar-foto" :alt="p.nome" />
        <span v-else class="avatar-foto avatar-iniciais">{{ iniciais(p.nome) }}</span>
      </div>

      <div class="prof-info">
        <span class="prof-nome">{{ p.nome }}</span>
        <strong class="prof-efic" :class="`faixa-${faixa(p.eficiencia)}`">
          {{ formatarPercentual(p.eficiencia) }}
        </strong>
        <span class="prof-nota">
          {{ formatarNumero(p.producao) }} peças · {{ formatarHoras(p.tempoNoDia) }}
        </span>
        <span class="prof-etapas">{{ resumoEtapas(p) }}</span>
      </div>

      <span v-if="p.bateuMeta" class="prof-selo">META 1h 🎉</span>
    </article>
  </div>
</template>

<script>
const MEDALHAS = ['🥇', '🥈', '🥉']

export default {
  name: 'SlidePodioProfissionais',

  props: {
    pagina: { type: Object, required: true },
    resumo: { type: Object, default: () => ({}) },
    destaques: { type: Object, default: () => ({ quantidadeNaMeta: 0 }) },
    podioOrdenadoVisual: { type: Array, default: () => [] },
    quartoEQuinto: { type: Array, default: () => [] },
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

    formatarHoras(minutos) {
      const total = Math.round(Number(minutos) || 0)
      return `${total.toLocaleString('pt-BR')} min`
    },

    medalha(posicao) {
      return MEDALHAS[Number(posicao) - 1] || ''
    },

    iniciais(nome) {
      const partes = String(nome || '')
        .trim()
        .split(/\s+/)
        .filter(Boolean)
      if (!partes.length) return '?'
      if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase()
      return `${partes[0][0]}${partes[partes.length - 1][0]}`.toUpperCase()
    },

    resumoEtapas(p) {
      const lista = p?.etapas || []
      if (!lista.length) return 'sem etapa registrada'
      const primeira = lista[0]
      if (lista.length === 1) return `${primeira.etapa} · ${this.formatarNumero(primeira.quantidade)}`
      return `${primeira.etapa} +${lista.length - 1} etapa(s)`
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
.estado-interno{
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  text-align: center;
  color: var(--texto-suave);
}

.estado-interno p{
  margin: 0;
  font-size: clamp(1rem, 1.4vw, 1.3rem);
  font-weight: 600;
  color: var(--verde);
}

.estado-interno small{
  font-size: 0.85rem;
}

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

.faixa-info{
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: clamp(8px, 1vw, 14px);
  flex: 1;
  min-height: 0;
  align-content: start;
}

.faixa-alta{ color: #145a32; }

.faixa-media{ color: #a8763e; }

.faixa-baixa{ color: #b3261e; }

.faixa-neutra{ color: var(--texto-suave); }

/* ======================================================================
   SLIDE UNIFICADO — PÓDIO (TOP 3) + 4º E 5º LUGARES
   ====================================================================== */
.podio-palco-wrap{
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: clamp(10px, 1.3vh, 18px);
  padding: clamp(12px, 1.5vh, 22px) clamp(14px, 1.8vw, 28px);
  border-radius: 20px;
  background: linear-gradient(155deg, #ffffff 0%, #eff7f2 58%, #e4f2e9 100%);
  border: 1px solid #cfe4d9;
  overflow: hidden;
}

.podio-etapas{
  position: relative;
  z-index: 2;
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  align-items: end;
  gap: clamp(10px, 1.4vw, 24px);
  max-width: 1180px;
  width: 100%;
  margin: 0 auto;
}

.podio-coluna{
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  min-width: 0;
  height: 100%;
}

.podio-pessoa{
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: clamp(2px, 0.45vh, 6px);
  padding: 0 6px clamp(8px, 1vh, 14px);
  width: 100%;
  min-width: 0;
}

.podio-avatar-box{
  position: relative;
  margin-bottom: 4px;
}

.podio-coroa{
  position: absolute;
  top: -22px;
  left: 50%;
  transform: translateX(-50%);
  font-size: clamp(1.3rem, 2.1vw, 1.9rem);
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.16));
  animation: medalha-pop 2.2s ease-in-out infinite;
  z-index: 2;
}

.podio-avatar{
  width: clamp(64px, 6.8vw, 96px);
  height: clamp(64px, 6.8vw, 96px);
  border-radius: 50%;
  object-fit: cover;
  border: 4px solid #ffffff;
  box-shadow: 0 6px 18px rgba(13, 57, 39, 0.16);
  background: var(--verde-claro);
  display: flex;
  align-items: center;
  justify-content: center;
}

.lugar-1 .podio-avatar{
  width: clamp(82px, 8.6vw, 122px);
  height: clamp(82px, 8.6vw, 122px);
  border-width: 5px;
  border-color: #f3d266;
  box-shadow: 0 8px 26px rgba(212, 165, 32, 0.32);
}

.lugar-2 .podio-avatar{
  border-color: #cfd8dc;
}

.lugar-3 .podio-avatar{
  border-color: #deb487;
}

.podio-avatar-iniciais{
  font-size: clamp(1.2rem, 1.9vw, 1.75rem);
  font-weight: 800;
  color: var(--verde-medio);
}

.lugar-1 .podio-avatar-iniciais{
  font-size: clamp(1.5rem, 2.3vw, 2.1rem);
}

.podio-medalha-badge{
  position: absolute;
  bottom: -4px;
  right: -6px;
  font-size: clamp(1.25rem, 1.9vw, 1.75rem);
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.2));
  animation: medalha-pop 2.6s ease-in-out infinite;
}

.podio-nome{
  margin: 0;
  font-size: clamp(0.95rem, 1.35vw, 1.3rem);
  font-weight: 800;
  color: var(--verde);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lugar-1 .podio-nome{
  font-size: clamp(1.15rem, 1.65vw, 1.55rem);
}

.podio-etapa-tag{
  font-size: clamp(0.62rem, 0.8vw, 0.76rem);
  color: var(--texto-suave);
  font-weight: 600;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.podio-efic{
  font-size: clamp(1.45rem, 2.4vw, 2.2rem);
  font-weight: 900;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.lugar-1 .podio-efic{
  font-size: clamp(1.85rem, 3.1vw, 2.85rem);
}

.podio-subdados{
  font-size: clamp(0.62rem, 0.82vw, 0.78rem);
  color: var(--texto-suave);
  font-weight: 600;
}

.podio-meta-chip{
  background: #fdf5e3;
  color: #8a6420;
  border: 1px solid #f0dcad;
  border-radius: 999px;
  padding: 2px 10px;
  font-size: clamp(0.55rem, 0.72vw, 0.68rem);
  font-weight: 800;
  letter-spacing: 0.03em;
}

/* Degraus do pódio */
.podio-degrau{
  width: 100%;
  border-radius: 16px 16px 6px 6px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: #ffffff;
  box-shadow: 0 6px 18px rgba(13, 57, 39, 0.14);
}

.lugar-1 .podio-degrau{
  height: clamp(74px, 11vh, 118px);
  background: linear-gradient(180deg, #e5b83b 0%, #c4921c 100%);
  border: 1px solid #f5d678;
}

.lugar-2 .podio-degrau{
  height: clamp(54px, 8vh, 86px);
  background: linear-gradient(180deg, #8fa2ad 0%, #6d808b 100%);
  border: 1px solid #c5d1d8;
}

.lugar-3 .podio-degrau{
  height: clamp(42px, 6.2vh, 66px);
  background: linear-gradient(180deg, #c68652 0%, #9e6334 100%);
  border: 1px solid #e2b086;
}

.podio-degrau-num{
  font-size: clamp(1.2rem, 2vw, 1.85rem);
  font-weight: 900;
  line-height: 1;
}

.podio-degrau-texto{
  font-size: clamp(0.55rem, 0.72vw, 0.68rem);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  opacity: 0.9;
}

/* 4º e 5º colocados abaixo do pódio */
.podio-pelotao{
  position: relative;
  z-index: 2;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: clamp(8px, 1.1vw, 16px);
  max-width: 1180px;
  width: 100%;
  margin: 0 auto;
}

.pelotao-card{
  display: flex;
  align-items: center;
  gap: clamp(10px, 1.1vw, 16px);
  background: rgba(255, 255, 255, 0.94);
  border: 1px solid var(--verde-linha);
  border-radius: 14px;
  padding: clamp(8px, 1vh, 13px) clamp(12px, 1.3vw, 18px);
  box-shadow: var(--sombra);
  min-width: 0;
}

.pelotao-pos{
  flex-shrink: 0;
  width: clamp(32px, 2.8vw, 42px);
  height: clamp(32px, 2.8vw, 42px);
  border-radius: 10px;
  background: var(--verde-claro);
  color: var(--verde);
  display: grid;
  place-items: center;
  font-size: clamp(0.85rem, 1.15vw, 1.05rem);
  font-weight: 900;
}

.pelotao-avatar-wrap{
  flex-shrink: 0;
}

.pelotao-avatar{
  width: clamp(38px, 3.6vw, 50px);
  height: clamp(38px, 3.6vw, 50px);
  border-radius: 50%;
  object-fit: cover;
  border: 2px solid var(--verde-linha);
  background: var(--verde-claro);
  display: flex;
  align-items: center;
  justify-content: center;
}

.pelotao-iniciais{
  font-weight: 800;
  color: var(--verde-medio);
  font-size: clamp(0.8rem, 1vw, 0.95rem);
}

.pelotao-info{
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.pelotao-nome{
  font-size: clamp(0.85rem, 1.15vw, 1.05rem);
  font-weight: 800;
  color: var(--verde);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pelotao-sub{
  font-size: clamp(0.6rem, 0.78vw, 0.74rem);
  color: var(--texto-suave);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pelotao-direita{
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
}

.pelotao-efic{
  font-size: clamp(1.1rem, 1.65vw, 1.5rem);
  font-weight: 900;
  font-variant-numeric: tabular-nums;
}

.pelotao-meta{
  background: #fdf5e3;
  color: #8a6420;
  border-radius: 999px;
  padding: 1px 8px;
  font-size: clamp(0.5rem, 0.66vw, 0.62rem);
  font-weight: 800;
}

/* Animação de emojis e confetes */
.destaque-foguetes,
.destaque-confete{
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
  z-index: 1;
}

.foguete{
  position: absolute;
  bottom: -12%;
  font-size: clamp(1.2rem, 2.2vw, 2rem);
  animation: foguete-subir 5s ease-in infinite;
  opacity: 0;
}

.foguete.f1{ left: 6%; animation-delay: 0.2s; }

.foguete.f2{ left: 20%; animation-delay: 1.8s; }

.foguete.f3{ left: 82%; animation-delay: 2.9s; }

.foguete.f4{ left: 93%; animation-delay: 1.1s; }

.foguete.f5{ left: 48%; animation-delay: 3.7s; }

.destaque-confete i{
  position: absolute;
  bottom: -10px;
  width: 7px;
  height: 11px;
  border-radius: 2px;
  opacity: 0;
  animation: confete-subir 6s linear infinite;
}

.destaque-confete i:nth-child(1){ left: 10%; background: #2e9e63; animation-delay: 0.4s; }

.destaque-confete i:nth-child(2){ left: 26%; background: #d9b26a; animation-delay: 2.1s; }

.destaque-confete i:nth-child(3){ left: 42%; background: #6aa84f; animation-delay: 3.6s; }

.destaque-confete i:nth-child(4){ left: 58%; background: #a8763e; animation-delay: 1.2s; }

.destaque-confete i:nth-child(5){ left: 74%; background: #3f8f7a; animation-delay: 4.4s; }

.destaque-confete i:nth-child(6){ left: 89%; background: #2e9e63; animation-delay: 5.4s; }

.destaque-confete i:nth-child(7){ left: 16%; background: #e5b83b; animation-delay: 2.8s; }

.destaque-confete i:nth-child(8){ left: 68%; background: #e5b83b; animation-delay: 0.9s; }

/* ======================================================================
   DEMAIS COLOCADOS DO RANKING (6º EM DIANTE)
   ====================================================================== */
.grade-prof{
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: repeat(var(--colunas, 3), minmax(0, 1fr));
  grid-auto-rows: minmax(0, 1fr);
  gap: clamp(8px, 1vw, 16px);
  overflow: hidden;
}

.prof-card{
  position: relative;
  display: flex;
  align-items: center;
  gap: clamp(8px, 1vw, 14px);
  background: var(--card);
  border: 1px solid var(--verde-linha);
  border-radius: 14px;
  padding: clamp(9px, 1.1vw, 16px);
  box-shadow: var(--sombra);
  overflow: hidden;
  min-height: 0;
}

.prof-meta{
  background: #f6fbf8;
  border-color: #bfe3ce;
}

.prof-posicao{
  position: absolute;
  top: 8px;
  right: 10px;
  font-size: clamp(0.65rem, 0.9vw, 0.82rem);
  font-weight: 800;
  color: var(--texto-suave);
}

.avatar-wrap{
  position: relative;
  flex-shrink: 0;
}

.avatar-foto{
  width: clamp(44px, 5vw, 74px);
  height: clamp(44px, 5vw, 74px);
  border-radius: 50%;
  object-fit: cover;
  border: 2px solid var(--verde-linha);
  background: var(--verde-claro);
  display: flex;
  align-items: center;
  justify-content: center;
}

.avatar-iniciais{
  font-weight: 800;
  color: var(--verde-medio);
  font-size: clamp(0.85rem, 1.2vw, 1.15rem);
}

.prof-info{
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}

.prof-nome{
  font-size: clamp(0.78rem, 1.1vw, 1.02rem);
  font-weight: 700;
  color: var(--verde);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.prof-efic{
  font-size: clamp(1.05rem, 1.75vw, 1.6rem);
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.prof-nota,
.prof-etapas{
  font-size: clamp(0.56rem, 0.76vw, 0.72rem);
  color: var(--texto-suave);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.prof-selo{
  position: absolute;
  bottom: 6px;
  right: 8px;
  background: #fdf5e3;
  color: #8a6420;
  border-radius: 999px;
  padding: 1px 8px;
  font-size: clamp(0.5rem, 0.68vw, 0.64rem);
  font-weight: 800;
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

@media (prefers-reduced-motion: reduce) {
.slide,
  .foguete,
  .destaque-confete i,
  .podio-medalha-badge,
  .podio-coroa,
  .chip-on .ponto{
    animation: none;
  }
}

@media (max-width: 760px) {
.podio-pelotao{ grid-template-columns: 1fr; }
}


</style>
