<template>
  <section class="landing-root">
    <!-- Cabeçalho: logo, acesso e onda -->
    <header class="site-header">
      <div class="header-inner">
        <router-link to="/" class="brand">
          <img src="/img/logo-branca.jpeg" alt="Linha Tex" class="brand-logo" />
        </router-link>
        <button class="login-btn" @click="$router.push('/login')">Entre</button>
      </div>
    </header>

    <div class="wave-divider" aria-hidden="true">
      <svg viewBox="0 0 1440 90" preserveAspectRatio="none">
        <path fill="#0e3b2a" d="M0,0 H1440 V40 q-72,-30 -144,0 t-144,0 t-144,0 t-144,0 t-144,0 t-144,0 t-144,0 t-144,0 t-144,0 t-144,0 Z" />
      </svg>
    </div>

    <!-- Conteúdo principal -->
    <div class="landing-inner">
      <!-- Texto -->
      <div class="content fade-in-left">
        <h1 class="headline">Gestão inteligente da sua produção têxtil</h1>
        <p class="lead">
          Controle cada etapa, otimize processos e acompanhe os resultados em tempo real.
        </p>
      </div>

      <!-- Celular -->
      <div class="phone-wrap fade-in-right">
        <img src="@/assets/celular3.png" alt="App preview no celular" />
      </div>
    </div>

    <!-- Funcionalidades -->
    <div class="features">
      <h2>Funcionalidades que fazem diferença</h2>
      <div class="features-grid">
        <div class="feature-card">
          <span class="icon">📊</span>
          <h3>Relatórios em tempo real</h3>
          <p>Acompanhe indicadores de produção e desempenho da equipe.</p>
        </div>
        <div class="feature-card">
          <span class="icon">⏱️</span>
          <h3>Controle de etapas</h3>
          <p>Registre e monitore cada fase da produção têxtil.</p>
        </div>
        <div class="feature-card">
          <span class="icon">👥</span>
          <h3>Gestão de equipes</h3>
          <p>Organize os times e calcule tempos médios de execução.</p>
        </div>
        <div class="feature-card">
          <span class="icon">🧾</span>
          <h3>Relatórios avançados</h3>
          <p>Dados completos para otimizar processos e reduzir custos.</p>
        </div>
        <div class="feature-card">
          <span class="icon">🗂️</span>
          <h3>Ordens de produção</h3>
          <p>Cadastre a OP em três etapas, importe por planilha ou PDF e acompanhe o quadro por status.</p>
        </div>
        <div class="feature-card">
          <span class="icon">📶</span>
          <h3>Registro offline</h3>
          <p>Anote a produção mesmo sem internet. Os dados são reenviados quando a conexão volta.</p>
        </div>
      </div>
    </div>

    <!-- Planos -->
    <div class="plans">
      <h2>Nossos Planos</h2>
      <p class="plans-sub">Compare as características de cada plano.</p>

      <div class="plans-table-wrap">
        <table class="plans-table">
          <colgroup>
            <col style="width: 30%" />
            <col /><col /><col />
          </colgroup>
          <thead>
            <tr>
              <th class="feature-head" scope="col">Características</th>
              <th v-for="(plano, i) in planos" :key="i" scope="col" class="plan-head">
                <span class="plan-name">{{ plano.nome }}</span>
                <span class="plan-price">{{ plano.preco }}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(caracteristica, i) in caracteristicas" :key="i">
              <th scope="row">{{ caracteristica.nome }}</th>
              <td v-for="(valor, j) in caracteristica.valores" :key="j">
                {{ celula(valor) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="plans-actions">
        <span></span>
        <button
          v-for="(plano, i) in planos"
          :key="i"
          class="btn-comprar"
          @click="comprarPlano(plano)"
        >
          Comprar {{ plano.nome }}
        </button>
      </div>
    </div>

    <section class="ai-section">
  <div class="ai-container">
    
    <!-- Texto -->
    <div class="ai-content">
      <h2>Inteligência Artificial aplicada à produção têxtil</h2>
      <p class="ai-lead">
        O LinhaTex utiliza inteligência artificial para analisar dados produtivos,
        identificar gargalos, prever atrasos e sugerir melhorias nos processos.
      </p>

      <ul class="ai-list">
        <li>✔️ Análise inteligente de desempenho produtivo</li>
        <li>✔️ Previsão de atrasos e gargalos</li>
        <li>✔️ Otimização automática de processos</li>
        <li>✔️ Decisões baseadas em dados reais</li>
      </ul>
    </div>

    <!-- Imagem -->
    <div class="ai-image">
      <img src="@/assets/imagem1.png" alt="Inteligência artificial aplicada à produção têxtil no LinhaTex">
    </div>

  </div>
</section>
    <section class="seo-text">
      <h2>LinhaTex – Sistema de Gestão da Produção Têxtil</h2>
      <p>
        O LinhaTex é um software especializado em gestão da produção têxtil,
        desenvolvido para confecções, fábricas e indústrias do setor.
        Com o LinhaTex, é possível controlar etapas produtivas, equipes,
        indicadores e relatórios em tempo real.
      </p>
    </section>
    <!-- Camada decorativa: agulha, fio e carretel -->
    <div
      v-if="threadHeight"
      class="thread-layer"
      aria-hidden="true"
      :style="{ top: threadTop + 'px', height: threadHeight + 'px' }"
    >
      <svg :viewBox="`0 0 80 ${threadHeight}`" width="80" :height="threadHeight">
        <defs>
          <linearGradient id="needleGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#8f999e" />
            <stop offset="45%" stop-color="#e3e8ea" />
            <stop offset="60%" stop-color="#c6cdd0" />
            <stop offset="100%" stop-color="#7f898e" />
          </linearGradient>
          <mask id="needleEye" maskUnits="userSpaceOnUse" x="0" y="0" width="80" :height="threadHeight">
            <rect x="0" y="0" width="80" :height="threadHeight" fill="#fff" />
            <ellipse cx="44" cy="96" rx="3.2" ry="11" fill="#000" />
          </mask>
        </defs>

        <path class="thread-line" :d="threadPath" />
        <path
          class="needle"
          d="M38 24 h12 v252 l-6 24 l-6 -24 z"
          fill="url(#needleGrad)"
          mask="url(#needleEye)"
        />

        <g :transform="`translate(0 ${threadHeight - 54})`">
          <rect x="24" y="0" width="40" height="8" rx="4" fill="#9aa3a8" />
          <rect x="30" y="8" width="28" height="38" fill="#56b881" />
          <rect x="30" y="14" width="28" height="2.5" fill="#3f9a63" />
          <rect x="30" y="22" width="28" height="2.5" fill="#3f9a63" />
          <rect x="30" y="30" width="28" height="2.5" fill="#3f9a63" />
          <rect x="30" y="38" width="28" height="2.5" fill="#3f9a63" />
          <rect x="24" y="46" width="40" height="8" rx="4" fill="#9aa3a8" />
        </g>
      </svg>
    </div>

    <AddFooter />
  </section>
</template>

<script>
import { useHead } from '@vueuse/head'
import AddFooter from '@/components/Footer.vue'

export default {
  name: "LandingHome",
  components: { AddFooter },
  setup() {
    useHead({
      title: 'LinhaTex | Gestão Inteligente da Produção Têxtil',
      meta: [
        {
          name: 'description',
          content: 'LinhaTex é um sistema completo para gestão da produção têxtil. Controle etapas, equipes e relatórios em tempo real.'
        },
        {
          name: 'keywords',
          content: 'LinhaTex, gestão têxtil, produção têxtil, sistema de confecção, controle de produção'
        },

        // Open Graph
        { property: 'og:title', content: 'LinhaTex | Gestão da Produção Têxtil' },
        { property: 'og:description', content: 'Controle total da sua produção têxtil com o LinhaTex.' },
        { property: 'og:image', content: 'https://linhatex.com/og-image.png' },
        { property: 'og:type', content: 'website' }
      ]
    })
  },
  data() {
    return {
      planos: [
        { nome: "Essencial", preco: "Sob consulta" },
        { nome: "Profissional", preco: "Sob consulta" },
        { nome: "Sob demanda", preco: "Sob consulta" }
      ],
      threadTop: 0,
      threadHeight: 0,
      caracteristicas: [
        { nome: "Controle de produção", valores: ["", "", ""] },
        { nome: "Gestão de equipes", valores: ["", "", ""] },
        { nome: "Relatórios em tempo real", valores: ["", "", ""] },
        { nome: "Inteligência artificial", valores: ["", "", ""] },
        { nome: "Suporte", valores: ["", "", ""] },
        { nome: "Treinamento da equipe", valores: ["", "", ""] },
        { nome: "Personalização", valores: ["", "", ""] }
      ]
    }
  },
  mounted() {
    this.measureThread()
    this.handleResize = () => this.measureThread()
    window.addEventListener("resize", this.handleResize)
    window.addEventListener("load", this.handleResize)
    if (window.ResizeObserver) {
      this.resizeObserver = new ResizeObserver(() => this.measureThread())
      this.resizeObserver.observe(this.$el)
    }
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => this.measureThread())
    }
  },
  beforeUnmount() {
    window.removeEventListener("resize", this.handleResize)
    window.removeEventListener("load", this.handleResize)
    if (this.resizeObserver) this.resizeObserver.disconnect()
  },
  computed: {
    threadPath() {
      const H = this.threadHeight
      if (!H || H < 420) return ""

      const cx = 44
      const tip = 300
      const endY = H - 62
      const span = endY - tip
      if (span < 160) return `M ${cx} 0 L ${cx} 96 L ${cx} ${tip} L ${cx} ${endY}`

      const loops = Math.max(1, Math.min(3, Math.round(span / 460)))
      const segment = span / (loops + 1)
      let d = `M ${cx} 0 L ${cx} 96 L ${cx} ${tip}`
      let cursor = tip

      for (let i = 1; i <= loops; i++) {
        const ly = tip + segment * i
        const s = i % 2 ? 1 : -1
        d += ` Q ${cx + 22 * s} ${(cursor + ly) / 2} ${cx} ${ly}`
        d += ` C ${cx + 32 * s},${ly - 6} ${cx + 32 * s},${ly - 62} ${cx},${ly - 62}`
        d += ` C ${cx - 32 * s},${ly - 62} ${cx - 32 * s},${ly + 4} ${cx},${ly + 22}`
        cursor = ly + 22
      }

      d += ` Q ${cx - 10} ${(cursor + endY) / 2} ${cx} ${endY}`
      return d
    }
  },
  methods: {
    measureThread() {
      const root = this.$el
      if (!root || !root.querySelector) return
      const features = root.querySelector(".features")
      const aiSection = root.querySelector(".ai-section")
      if (!features || !aiSection) return

      const rootRect = root.getBoundingClientRect()
      const featuresRect = features.getBoundingClientRect()
      const aiRect = aiSection.getBoundingClientRect()

      const top = Math.round(
        featuresRect.top - rootRect.top + featuresRect.height / 2 - 150
      )
      const height = Math.round(aiRect.bottom - rootRect.top - top)

      if (top === this.threadTop && height === this.threadHeight) return
      this.threadTop = top
      this.threadHeight = height
    },
    celula(valor) {
      if (valor === true) return "✓"
      if (valor === false || valor === "" || valor == null) return "—"
      return valor
    },
    comprarPlano(plano) {
      const mensagem = encodeURIComponent(
        `Olá! Quero contratar o plano ${plano.nome} do Linha Tex.`
      )
      window.open(`https://wa.me/5584994280599?text=${mensagem}`, "_blank", "noopener")
    },
    async Login() {
      try {
        await this.$router.push('/login')
      } catch (err) {
        console.error(err)
      }
    }
  }
}
</script>

<style scoped>
.landing-root {
  position: relative;
  --verde-escuro: #0d3927;
  --verde-claro: #145a32;
  --bg: #f6f7f6;
  --card: #ffffff;
}
/* Camada decorativa */
.thread-layer {
  position: absolute;
  left: 16px;
  width: 80px;
  z-index: 1;
  pointer-events: none;
}

.thread-layer svg {
  display: block;
  overflow: visible;
}

.thread-line {
  fill: none;
  stroke: #56b881;
  stroke-width: 3;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.needle {
  filter: drop-shadow(2px 3px 5px rgba(0, 0, 0, 0.3));
}

@media (max-width: 1279px) {
  .thread-layer {
    display: none;
  }
}

.seo-text {
  max-width: 900px;
  margin: 40px auto;
  font-size: 0.95rem;
  color: #333;
}
.ai-section {
  padding: 80px 20px;
  background: #f2f5f3;
}

.ai-container {
  max-width: 1200px;
  margin: 0 auto;
  display: grid;
  grid-template-columns: 1.1fr 0.9fr;
  align-items: center;
  gap: 50px;
}

.ai-content h2 {
  font-size: 2.2rem;
  color: var(--verde-escuro);
  margin-bottom: 15px;
}

.ai-lead {
  font-size: 1.1rem;
  color: #444;
  margin-bottom: 20px;
}

.ai-list {
  list-style: none;
  padding: 0;
  font-size: 1rem;
  color: #333;
}

.ai-list li {
  margin-bottom: 10px;
}

.ai-image img {
  width: 100%;
  display: block;
}
.login-btn {
  background: #fff;
  color: var(--verde-escuro);
  border: none;
  border-radius: 999px;
  padding: 12px 28px;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  transition: all .3s ease;
  box-shadow: 0 8px 24px rgba(13, 57, 39, .25);
}

.login-btn:hover {
  transform: translateY(-2px);
  box-shadow: 0 12px 28px rgba(13, 57, 39, .35);
}

.login-btn:active {
  transform: scale(.98);
}

.login-btn:focus-visible {
  outline: 3px solid rgba(20, 90, 50, .25);
  outline-offset: 3px;
}

@media (max-width: 768px) {
  .login-btn {
    width: 100%;
    max-width: 170px;
    padding: 11px 22px;
    font-size: 14px;
  }
}
/* Cabeçalho */
.site-header {
  position: relative;
  background: #0e3b2a;
  padding: 26px 24px 0;
}

.header-inner {
  max-width: 1200px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.brand {
  display: block;
}

.brand-logo {
  width: 120px;
  height: auto;
  display: block;
}

.wave-divider {
  display: block;
  line-height: 0;
  background: #fff;
}

.wave-divider svg {
  display: block;
  width: 100%;
  height: 56px;
}

/* Mobile */
@media (max-width: 768px) {
  .ai-container {
    grid-template-columns: 1fr;
    text-align: center;
  }

  .ai-list {
    text-align: left;
    display: inline-block;
  }

  .site-header {
    padding: 12px 16px 0;
  }

  .brand-logo {
    width: 84px;
  }

  .wave-divider svg {
    height: 50px;
  }

  .login-btn {
    width: auto;
    max-width: none;
    padding: 10px 22px;
  }
}

.landing-inner {
  position: relative;
  margin-top: 0;
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  gap: 40px;
  padding: 0 20px;
  flex-wrap: wrap;
  z-index: 2;
}

/* Texto */
.content {
  max-width: 540px;
  flex-shrink: 0;
  text-align: left;
}

.headline {
  font-size: 2.9rem;
  font-weight: 800;
  line-height: 1.1;
  color: var(--verde-escuro);
  margin-bottom: 18px;
}

.lead {
  font-size: 1.4rem;
  line-height: 1.55;
  color: #444;
  margin-bottom: 15px;
}

/* Celular */
.phone-wrap {
  position: relative;
  width: 600px;
  max-width: 100%;
  filter: drop-shadow(0 20px 30px rgba(0, 0, 0, 0.25));
}

.phone-wrap img {
  width: 100%;
  display: block;
}

/* Animações */
.fade-in-left {
  animation: fadeInLeft 1s ease forwards;
}

.fade-in-right {
  animation: fadeInRight 1s ease forwards;
}

@keyframes fadeInLeft {
  from {
    opacity: 0;
    transform: translateX(-60px);
  }

  to {
    opacity: 1;
    transform: translateX(0);
  }
}

@keyframes fadeInRight {
  from {
    opacity: 0;
    transform: translateX(60px);
  }

  to {
    opacity: 1;
    transform: translateX(0);
  }
}

/* Funcionalidades */
.features {
  background: var(--verde-claro);
  color: #fff;
  padding: 60px 20px;
  text-align: center;
}

.features h2 {
  font-size: 2rem;
  margin-bottom: 40px;
}

.features-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 30px;
  max-width: 1100px;
  margin: 0 auto;
}

@media (max-width: 900px) {
  .features-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 600px) {
  .features-grid {
    grid-template-columns: 1fr;
  }
}

.feature-card {
  background: white;
  color: #0d3927;
  border-radius: 12px;
  padding: 20px;
}

.icon {
  font-size: 2rem;
  display: block;
  margin-bottom: 10px;
}

/* Planos */
/* Planos */
.plans {
  max-width: 1100px;
  margin: 0 auto;
  padding: 80px 20px;
  text-align: center;
}

.plans h2 {
  font-size: 1.8rem;
  font-weight: 700;
  margin-bottom: 10px;
  color: var(--verde-escuro);
}

.plans-sub {
  color: #666;
  margin-bottom: 30px;
}

.plans-table-wrap {
  overflow-x: auto;
  border-radius: 16px;
  box-shadow: 0 8px 24px rgba(13, 57, 39, 0.12);
}

.plans-table {
  width: 100%;
  min-width: 680px;
  table-layout: fixed;
  border-collapse: collapse;
  background: #fff;
  text-align: left;
}

.plans-table thead th {
  background: var(--verde-escuro);
  color: #fff;
  padding: 20px 16px;
  font-size: 1rem;
  font-weight: 700;
  text-align: center;
  vertical-align: middle;
}

.plans-table thead th.feature-head {
  text-align: left;
  background: #092a1d;
}

.plan-head {
  border-left: 1px solid rgba(255, 255, 255, 0.15);
}

.plan-name {
  display: block;
  font-size: 1.05rem;
  font-weight: 700;
}

.plan-price {
  display: block;
  margin-top: 4px;
  font-size: 0.85rem;
  font-weight: 500;
  color: #bfe3cd;
}

.plans-table tbody th {
  padding: 14px 16px;
  font-weight: 500;
  font-size: 0.95rem;
  color: #333;
  text-align: left;
}

.plans-table tbody td {
  padding: 14px 16px;
  text-align: center;
  font-size: 0.95rem;
  font-weight: 600;
  color: var(--verde-claro);
  border-left: 1px solid #edf1ee;
}

.plans-table tbody tr:nth-child(even) {
  background: #f6f7f6;
}

.plans-table tbody tr + tr th,
.plans-table tbody tr + tr td {
  border-top: 1px solid #edf1ee;
}

.plans-actions {
  display: grid;
  grid-template-columns: 30% 1fr 1fr 1fr;
  margin-top: 18px;
}

.plans-actions .btn-comprar {
  width: calc(100% - 32px);
  margin: 0 16px;
}

.btn-comprar {
  width: 100%;
  padding: 12px 18px;
  background: var(--verde-claro);
  color: #fff;
  border: none;
  border-radius: 10px;
  font-family: inherit;
  font-size: 0.9rem;
  line-height: 1.3;
  font-weight: 700;
  cursor: pointer;
  transition: background 0.2s, transform 0.2s;
}

.btn-comprar:hover {
  background: var(--verde-escuro);
}

.btn-comprar:active {
  transform: scale(0.98);
}

.btn-comprar:focus-visible {
  outline: 3px solid rgba(20, 90, 50, 0.35);
  outline-offset: 2px;
}

@media (max-width: 768px) {
  .plans {
    padding: 50px 16px;
  }

  .plans-actions {
    grid-template-columns: 1fr;
    gap: 10px;
  }

  .plans-actions > span {
    display: none;
  }

  .plans-actions .btn-comprar {
    width: 100%;
    margin: 0;
  }
}

/* Mobile ajustes *//* Mobile ajustes */
@media (max-width: 768px) {
  .landing-inner {
    flex-direction: column;
    margin-top: 20px;
    text-align: center;
    gap: 20px;
  }

  .content {
    text-align: left;
  }

  .headline {
    font-size: 2.3rem;
  }

  .lead {
    font-size: 1.15rem;
  }

  .phone-wrap {
    width: 300px;
    margin: 0 auto;
  }
}
</style>
