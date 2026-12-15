<template>
  <section class="landing-root">
    <!-- Cabeçalho: logo, acesso e onda -->
    <header class="site-header" id="inicio">
      <div class="header-inner">
        <router-link to="/" class="brand">
          <img src="/img/logo-branca.jpeg" alt="Linha Tex" class="brand-logo" />
        </router-link>
        <nav class="header-nav" aria-label="Navegação da página">
          <a href="#inicio">Início</a>
          <a href="#funcionalidades">Funcionalidades</a>
          <a href="#planos">Planos</a>
          <a href="#contato">Contato</a>
        </nav>
        <button class="login-btn" @click="$router.push('/login')">Entre</button>
      </div>
    </header>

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
    <div class="features" id="funcionalidades" data-reveal="fade">
      <h2>Funcionalidades que fazem diferença</h2>
      <div
        class="features-carousel"
        ref="carousel"
        @mouseenter="pauseAuto"
        @mouseleave="resumeAuto"
        @scroll="onScroll"
      >
        <div class="carousel-track">
          <article
            v-for="(f, i) in features"
            :key="i"
            class="feature-card"
            data-reveal
          >
            <span class="icon">{{ f.icon }}</span>
            <h3>{{ f.title }}</h3>
            <p>{{ f.desc }}</p>
            <div class="feature-more">{{ f.more }}</div>
          </article>
        </div>
      </div>
      <div class="carousel-dots">
        <button
          v-for="(f, i) in features"
          :key="i"
          type="button"
          class="carousel-dot"
          :class="{ active: i === activeIndex }"
          :aria-label="`Ir para ${f.title}`"
          @click="goTo(i)"
        />
      </div>
    </div>

    <!-- Planos -->
    <div class="plans" id="planos" data-reveal>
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

      <div class="plans-cta-wrap">
        <a class="plans-cta" :href="linkWhatsapp" target="_blank" rel="noopener">
          Descubra o melhor plano para você!
        </a>
      </div>
    </div>

    <section class="ai-section" data-reveal="fade">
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
    <!-- Camada decorativa: agulha, fio e carretel -->
    <div
      v-if="threadHeight"
      class="thread-layer"
      aria-hidden="true"
      :style="{ top: threadTop + 'px', height: threadHeight + 'px' }"
    >
      <svg :viewBox="`0 0 80 ${threadHeight}`" width="80" :height="threadHeight">
        <defs>
          <filter id="needleBlur" x="-60%" y="-400%" width="220%" height="900%">
            <feGaussianBlur stdDeviation="2.2" />
          </filter>
          <linearGradient id="needleGrad" gradientUnits="userSpaceOnUse" x1="23" y1="0" x2="33" y2="0">
            <stop offset="0%" stop-color="#2f3a40" />
            <stop offset="7%" stop-color="#7d8a90" />
            <stop offset="17%" stop-color="#eef5f7" />
            <stop offset="25%" stop-color="#ffffff" />
            <stop offset="40%" stop-color="#b9c4c9" />
            <stop offset="55%" stop-color="#8f9ba1" />
            <stop offset="70%" stop-color="#cfd8db" />
            <stop offset="83%" stop-color="#f4fafb" />
            <stop offset="93%" stop-color="#9aa6ac" />
            <stop offset="100%" stop-color="#39444a" />
          </linearGradient>
          <mask id="needleEye" maskUnits="userSpaceOnUse" x="-20" y="0" width="120" :height="threadHeight">
            <rect x="-20" y="0" width="120" :height="threadHeight" fill="#fff" />
            <ellipse cx="28" cy="62" rx="3" ry="22" fill="#000" />
          </mask>

                    <!-- Fio: escurece na saída do furo e clareia devagar -->
          <linearGradient id="seamFade" gradientUnits="userSpaceOnUse" x1="0" y1="78" x2="0" y2="94">
            <stop offset="0%" stop-color="#fff" />
            <stop offset="100%" stop-color="#000" />
          </linearGradient>
          <mask id="seamMask" maskUnits="userSpaceOnUse" x="0" y="70" width="60" height="32">
            <rect x="0" y="70" width="60" height="32" fill="url(#seamFade)" />
          </mask>

          <!-- Sombra do fio no carretel: clareia na junção para não dar mancha -->
          <linearGradient id="spoolSeamFade" gradientUnits="userSpaceOnUse" x1="0" y1="5" x2="0" y2="13">
            <stop offset="0%" stop-color="#000" />
            <stop offset="100%" stop-color="#fff" />
          </linearGradient>
          <mask id="spoolSeamMask" maskUnits="userSpaceOnUse" x="0" y="0" width="60" height="40">
            <rect x="0" y="0" width="60" height="40" fill="url(#spoolSeamFade)" />
          </mask>

          <!-- Fio: entra suave no topo da camada -->
          <linearGradient id="threadFadeGrad" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="34">
            <stop offset="0%" stop-color="#000" />
            <stop offset="100%" stop-color="#fff" />
          </linearGradient>
          <mask id="threadFade" maskUnits="userSpaceOnUse" x="-30" y="0" width="140" :height="threadHeight">
            <rect x="-30" y="0" width="140" :height="threadHeight" fill="url(#threadFadeGrad)" />
          </mask>

          <!-- Carretel: gradientes do fio, do aro e do sombreado -->
          <linearGradient id="spoolThread" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#c9d2c2" />
            <stop offset="12%" stop-color="#f4f8ee" />
            <stop offset="42%" stop-color="#ffffff" />
            <stop offset="76%" stop-color="#edf3e6" />
            <stop offset="100%" stop-color="#aeb9a4" />
          </linearGradient>
          <linearGradient id="spoolShade" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="rgba(28,38,24,0.32)" />
            <stop offset="15%" stop-color="rgba(28,38,24,0.05)" />
            <stop offset="55%" stop-color="rgba(28,38,24,0)" />
            <stop offset="86%" stop-color="rgba(28,38,24,0.07)" />
            <stop offset="100%" stop-color="rgba(28,38,24,0.36)" />
          </linearGradient>
          <linearGradient id="spoolRim" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#f4f8c9" />
            <stop offset="38%" stop-color="#dfe884" />
            <stop offset="76%" stop-color="#c2ce55" />
            <stop offset="100%" stop-color="#97a63a" />
          </linearGradient>

          <!-- Modelo do carretel em pé (usado também deitado) -->
          <g id="spoolUnit">
            <!-- base: parede lateral (espessura do aro) -->
            <path
              d="M 6.5 76 A 25.5 7.5 0 0 0 57.5 76 V 81.5 A 25.5 7.5 0 0 1 6.5 81.5 Z"
              fill="url(#spoolRim)"
              stroke="rgba(120,130,50,0.5)"
              stroke-width="0.5"
            />
            <!-- base: face superior -->
            <ellipse cx="32" cy="76" rx="25.5" ry="7.5" fill="url(#spoolRim)" stroke="rgba(120,130,50,0.45)" stroke-width="0.5" />
            <path
              d="M 12 12 V 76 A 20 7 0 0 0 52 76 V 12 Z"
              fill="url(#spoolThread)"
              stroke="rgba(120,132,112,0.4)"
              stroke-width="0.5"
            />
            <g stroke="rgba(146,158,136,0.55)" stroke-width="0.6" fill="none" stroke-linecap="round">
              <path v-for="wy in spoolWinds" :key="wy" :d="`M 12.2 ${wy} Q 32 ${wy + 5.5} 51.8 ${wy}`" />
            </g>
            <path d="M 12 12 V 76 A 20 7 0 0 0 52 76 V 12 Z" fill="url(#spoolShade)" />
            <!-- brilho na borda da base -->
            <path
              d="M 6.5 76 A 25.5 7.5 0 0 0 57.5 76"
              fill="none"
              stroke="rgba(255,255,255,0.35)"
              stroke-width="0.8"
            />
            <ellipse cx="32" cy="12" rx="25.5" ry="7.5" fill="url(#spoolRim)" stroke="rgba(120,130,50,0.5)" stroke-width="0.5" />
            <ellipse cx="32" cy="12" rx="19.5" ry="5" fill="#f8faf1" />
            <ellipse cx="32" cy="12" rx="15" ry="3.9" fill="#ffffff" stroke="rgba(186,194,176,0.9)" stroke-width="0.6" />
            <ellipse cx="32" cy="12" rx="6.5" ry="1.7" fill="none" stroke="#2b5aa6" stroke-width="0.9" opacity="0.8" />
            <ellipse cx="32" cy="12" rx="2.2" ry="0.7" fill="#2b5aa6" opacity="0.85" />
            <ellipse cx="32" cy="12" rx="11" ry="0.5" fill="#2b5aa6" opacity="0.35" />
          </g>
        </defs>

        <g transform="translate(12 0)">
        <!-- fio pelo lado de trás: desce atrás do metal e entra no furo -->
        <path
          class="thread-line thread-thin"
          d="M 24 0 C 34 12 16 26 24 40 L 25.3 56 L 25.5 78"
          mask="url(#threadFade)"
        />

        <!-- Agulha em 3D, levemente inclinada -->
        <g transform="rotate(-6 28 90)">
          <!-- corpo: parte que fica acima do fundo -->
          <path
            class="needle"
            d="M 23 32 a 5 5 0 0 1 10 0 V 196 L 23 196 Z"
            fill="url(#needleGrad)"
            mask="url(#needleEye)"
          />
          <!-- brilhos do metal (sem cobrir o furo) -->
          <g mask="url(#needleEye)">
            <path d="M 25.3 44 V 190" fill="none" stroke="rgba(255,255,255,0.6)" stroke-width="2.2" stroke-linecap="butt" opacity="0.55" />
            <path d="M 31.3 48 V 192" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="0.8" stroke-linecap="butt" />
            <path d="M 27.9 60 V 196" fill="none" stroke="rgba(0,0,0,0.12)" stroke-width="1.6" stroke-linecap="butt" />
          </g>
          <!-- contorno para dar acabamento -->
          <path
            d="M 23 32 a 5 5 0 0 1 10 0 V 196 L 23 196 Z"
            fill="none"
            stroke="rgba(34,42,46,0.45)"
            stroke-width="0.6"
          />
          <!-- sombra onde a agulha entra no fundo -->
          <ellipse cx="26" cy="198" rx="13" ry="4.5" fill="rgba(0,0,0,0.34)" filter="url(#needleBlur)" />
          <ellipse cx="27" cy="197" rx="7" ry="2.4" fill="rgba(0,0,0,0.45)" filter="url(#needleBlur)" />
          <!-- ponta: reaparece do outro lado do fundo -->
          <ellipse cx="28" cy="217" rx="10" ry="3.2" fill="rgba(0,0,0,0.3)" filter="url(#needleBlur)" />
          <path d="M 24.8 216 L 28 302 L 31.2 216 Z" fill="url(#needleGrad)" />
          <path d="M 27.4 221 L 28 296" fill="none" stroke="rgba(255,255,255,0.5)" stroke-width="1" stroke-linecap="butt" />
          <path d="M 24.8 216 L 28 302 L 31.2 216 Z" fill="none" stroke="rgba(34,42,46,0.45)" stroke-width="0.5" />
          <!-- furo da agulha: borda e sombra interna -->
          <ellipse cx="28" cy="62" rx="3" ry="22" fill="none" stroke="rgba(45,54,58,0.65)" stroke-width="0.9" />
                      <ellipse cx="28" cy="63" rx="2.3" ry="18" fill="rgba(8,18,14,0.26)" />
        </g>

        <!-- fio saindo do furo para a frente da agulha -->
        <path class="thread-line thread-thin" :d="threadPath" />
        <!-- sombra na saída do furo, para a cor não dar salto -->
        <path
          d="M 25.5 78 V 90"
          fill="none"
          stroke="rgba(8, 18, 14, 0.28)"
          stroke-width="1.7"
          stroke-linecap="butt"
          mask="url(#seamMask)"
        />

        <!-- Carretéis no fim da linha, na transição para o rodapé -->
        <g :transform="`translate(-2 ${threadHeight - 8})`">
          <!-- sombra do carretel de trás -->
          <g transform="translate(24 -6) rotate(-2 32 72) scale(0.88)">
            <ellipse cx="30" cy="90" rx="27" ry="5.5" fill="rgba(0,0,0,0.32)" filter="url(#needleBlur)" />
          </g>
          <!-- carretel de trás -->
          <use href="#spoolUnit" transform="translate(24 -6) rotate(-2 32 72) scale(0.88)" />
                    <!-- sombra do carretel da frente -->
          <ellipse cx="30" cy="88" rx="27" ry="5" fill="rgba(0,0,0,0.32)" filter="url(#needleBlur)" />
          <!-- carretel da frente, onde o fio termina -->
          <use href="#spoolUnit" />
          <!-- fim do fio: uma volta no corpo do carretel (emenda contínua com o fio principal) -->
          <path
            :d="spoolWrapPath"
            fill="none"
            stroke="rgba(30,40,26,0.18)"
            stroke-width="3.2"
            stroke-linecap="round"
            filter="url(#needleBlur)"
          />
          <path
            class="thread-line thread-thin"
            :d="spoolWrapPath"
          />
                    <!-- sombra do carretel deitado (no chão, não na base) -->
          <ellipse cx="46" cy="106" rx="30" ry="4.5" fill="rgba(0,0,0,0.28)" filter="url(#needleBlur)" />
          <!-- carretel deitado, na frente -->
          <use href="#spoolUnit" transform="translate(48 82) rotate(88) translate(-32 -42)" />
        </g>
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
      features: [
        { icon: "📊", title: "Relatórios em tempo real", desc: "Acompanhe indicadores de produção e desempenho da equipe.", more: "Visualize gráficos e métricas atualizados em tempo real para tomar decisões rápidas." },
        { icon: "⏱️", title: "Controle de etapas", desc: "Registre e monitore cada fase da produção têxtil.", more: "Acompanhe o andamento de cada etapa, do corte à expedição, em um só lugar." },
        { icon: "👥", title: "Gestão de equipes", desc: "Organize os times e calcule tempos médios de execução.", more: "Distribua tarefas e meça a produtividade de cada colaborador." },
        { icon: "🧾", title: "Relatórios avançados", desc: "Dados completos para otimizar processos e reduzir custos.", more: "Exporte relatórios detalhados e identifique gargalos de produção." },
        { icon: "🗂️", title: "Ordens de produção", desc: "Cadastre a OP em três etapas, importe por planilha ou PDF e acompanhe o quadro por status.", more: "Centralize o cadastro e o acompanhamento de todas as ordens de produção." },
        { icon: "📶", title: "Registro offline", desc: "Anote a produção mesmo sem internet. Os dados são reenviados quando a conexão volta.", more: "Trabalhe sem conexão e sincronize automaticamente ao reconectar." }
      ],
      activeIndex: 0,
      autoTimer: null,
      paused: false,
      planos: [
        { nome: "Essencial", preco: "Sob consulta" },
        { nome: "Profissional", preco: "Sob consulta" },
        { nome: "Sob demanda", preco: "Sob consulta" }
      ],
      threadTop: 0,
      threadHeight: 0,
      spoolWinds: [16, 19.5, 23, 26.5, 30, 33.5, 37, 40.5, 44, 47.5, 51, 54.5, 58, 61.5, 65, 68.5, 72],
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
    this.setupReveal()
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
    this.$nextTick(() => this.startAuto())
  },
  beforeUnmount() {
    window.removeEventListener("resize", this.handleResize)
    window.removeEventListener("load", this.handleResize)
    if (this.resizeObserver) this.resizeObserver.disconnect()
    if (this.revealObserver) this.revealObserver.disconnect()
    this.stopAuto()
  },
  computed: {
    linkWhatsapp() {
      const mensagem = encodeURIComponent(
        "Olá! Quero descobrir o melhor plano do Linha Tex para mim."
      )
      return `https://wa.me/5584994280599?text=${mensagem}`
    },
    threadInfo() {
      const H = this.threadHeight
      if (!H || H < 460) return { d: "", endX: 0, endY: 0, tanX: 0, tanY: 1 }

      const startY = 78
      const endY = H + 2
      const span = endY - startY
      const waves = Math.max(3, Math.min(7, Math.round(span / 360)))

      // amostras da curva: seno com amplitude e fase que variam devagar
      const pts = [[25.5, startY]]
      const steps = 90

      for (let i = 1; i <= steps; i++) {
        const t = i / steps
        const y = startY + span * t
        const amp = 10 + 6 * Math.sin(t * 3.1 + 0.4)
        let x = 23 + amp * Math.sin(t * Math.PI * 2 * waves + 1.6 * Math.sin(t * 4 + 0.8))
        // o fio sai reto do furo e só depois ganha as ondas
        const along = (y - startY - 14) / 34
        const out = Math.min(1, Math.max(0, along))
        x = 25.5 + (x - 25.5) * out
        // no trecho final o fio encontra o carretel
        if (t > 0.93) x += (31 - x) * ((t - 0.93) / 0.07)
        pts.push([x, y])
      }

      // Catmull-Rom convertido em curvas de Bézier
      const f = (n) => Number(n.toFixed(1))
      let d = `M ${f(pts[0][0])} ${f(pts[0][1])}`

      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i - 1] || pts[i]
        const p1 = pts[i]
        const p2 = pts[i + 1]
        const p3 = pts[i + 2] || p2
        const c1x = p1[0] + (p2[0] - p0[0]) / 6
        const c1y = p1[1] + (p2[1] - p0[1]) / 6
        const c2x = p2[0] - (p3[0] - p1[0]) / 6
        const c2y = p2[1] - (p3[1] - p1[1]) / 6
        d += ` C ${f(c1x)} ${f(c1y)} ${f(c2x)} ${f(c2y)} ${f(p2[0])} ${f(p2[1])}`
      }

      const last = pts[pts.length - 1]
      const prev = pts[pts.length - 2]
      return { d, endX: last[0], endY: last[1], tanX: last[0] - prev[0], tanY: last[1] - prev[1] }
    },
    threadPath() {
      return this.threadInfo.d
    },
    spoolWrapPath() {
      const info = this.threadInfo
      if (!info.d) return ""
      const H = this.threadHeight
      // ponto de emenda no espaço do carretel: fim do fio principal convertido
      const seamX = info.endX + 2
      const seamY = info.endY - (H - 8)
      const tanLen = Math.hypot(info.tanX, info.tanY) || 1
      const ctrlLen = 7
      const c1x = seamX + (info.tanX / tanLen) * ctrlLen
      const c1y = seamY + (info.tanY / tanLen) * ctrlLen
      const f = (n) => Number(n.toFixed(1))
      return (
        `M ${f(seamX)} ${f(seamY)} ` +
        `C ${f(c1x)} ${f(c1y)} ${f(30.5)} ${f(25)} ${f(24.5)} ${f(31.5)} ` +
        `C ${f(20)} ${f(36)} ${f(15.5)} ${f(38.4)} ${f(11.6)} ${f(39.6)}`
      )
    }
  },
  methods: {
    // blocos aparecem conforme entram na tela
    setupReveal() {
      const root = this.$el
      if (!root || !root.querySelectorAll) return
      if (!("IntersectionObserver" in window)) return
      if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return

      const items = Array.from(root.querySelectorAll("[data-reveal]"))
      if (!items.length) return

      root.classList.add("reveal-root")

      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return
            entry.target.classList.add("reveal-in")
            io.unobserve(entry.target)
          })
        },
        { threshold: 0, rootMargin: "0px 0px -10% 0px" }
      )

      items.forEach((el) => io.observe(el))
      this.revealObserver = io
    },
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
    startAuto() {
      this.stopAuto()
      this.autoTimer = setInterval(() => {
        if (this.paused) return
        this.activeIndex = (this.activeIndex + 1) % this.features.length
        this.scrollToActive()
      }, 3500)
    },
    stopAuto() {
      if (this.autoTimer) {
        clearInterval(this.autoTimer)
        this.autoTimer = null
      }
    },
    pauseAuto() {
      this.paused = true
    },
    resumeAuto() {
      this.paused = false
    },
    goTo(i) {
      this.activeIndex = i
      this.scrollToActive()
    },
    scrollToActive() {
      const c = this.$refs.carousel
      if (!c) return
      const cards = c.querySelectorAll('.feature-card')
      const card = cards[this.activeIndex]
      if (!card) return
      const cRect = c.getBoundingClientRect()
      const cardRect = card.getBoundingClientRect()
      const target = c.scrollLeft + (cardRect.left - cRect.left)
      c.scrollTo({ left: target, behavior: 'smooth' })
    },
    onScroll() {
      const c = this.$refs.carousel
      if (!c) return
      const cards = Array.from(c.querySelectorAll('.feature-card'))
      if (!cards.length) return
      let nearest = 0
      let min = Infinity
      cards.forEach((card, i) => {
        // compare by card center relative to viewport
        const cardRect = card.getBoundingClientRect()
        const cRect = c.getBoundingClientRect()
        const center = cardRect.left + cardRect.width / 2 - cRect.left
        const dist = Math.abs(center - cRect.width / 2)
        if (dist < min) {
          min = dist
          nearest = i
        }
      })
      this.activeIndex = nearest
    },
    celula(valor) {
      if (valor === true) return "✓"
      if (valor === false || valor === "" || valor == null) return "—"
      return valor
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
  background: #0e3b2a;
  --verde-escuro: #0d3927;
  --verde-claro: #145a32;
  --bg: #f6f7f6;
  --card: #ffffff;
}
/* Camada decorativa */
.thread-layer {
  position: absolute;
  /* centralizado na margem verde entre a borda da página e os blocos */
  left: max(0px, calc(25% - 356px));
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
  stroke: #f7faf4;
  stroke-width: 2.6;
  stroke-linecap: round;
  stroke-linejoin: round;
  filter: drop-shadow(0 0.8px 1px rgba(0, 0, 0, 0.5));
}

.thread-thin {
  stroke-width: 1.6;
}

.needle {
  filter: drop-shadow(3px 4px 6px rgba(0, 0, 0, 0.35));
}

@media (max-width: 1439px) {
  .thread-layer {
    display: none;
  }
}

.ai-section {
  width: calc(100% - 48px);
  max-width: 1240px;
  margin: 32px auto 56px;
  padding: 64px 40px;
  background: #f2f5f3;
  border-radius: 24px;
  box-shadow: 0 18px 40px rgba(13, 57, 39, 0.14);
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
  padding: 16px 24px 0;
}

.header-inner {
  max-width: 1200px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.header-nav {
  display: flex;
  align-items: center;
  gap: 28px;
  margin-left: auto;
  margin-right: 28px;
}

.header-nav a {
  color: #d7e6dc;
  text-decoration: none;
  font-size: 15px;
  font-weight: 500;
  transition: color 0.2s;
}

.header-nav a:hover,
.header-nav a:focus-visible {
  color: #fff;
}

:global(html) {
  scroll-behavior: smooth;
}

#funcionalidades,
#planos,
#contato {
  scroll-margin-top: 24px;
}

.brand {
  display: block;
}

.brand-logo {
  width: 120px;
  height: auto;
  display: block;
}


/* Mobile */
@media (max-width: 768px) {
  .ai-section {
    width: calc(100% - 32px);
    margin: 24px auto 40px;
    padding: 40px 20px;
    border-radius: 18px;
  }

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

  .header-inner {
    flex-wrap: nowrap;
    gap: 8px;
  }

  .header-nav {
    order: 0;
    width: auto;
    flex: 1;
    justify-content: flex-end;
    gap: 12px;
    margin: 0;
  }

  .header-nav a {
    font-size: 13px;
  }

  .brand-logo {
    width: 84px;
  }

  .login-btn {
    width: auto;
    max-width: none;
    padding: 10px 22px;
  }
}

.landing-inner {
  position: relative;
  width: calc(100% - 48px);
  max-width: 1240px;
    margin: 12px auto 0;
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  gap: 40px;
  padding: 20px 36px;
  flex-wrap: wrap;
  background: transparent;
  border-radius: 24px;
  box-shadow: none;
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
  color: #fff;
  margin-bottom: 18px;
}

.lead {
  font-size: 1.4rem;
  line-height: 1.55;
  color: rgba(255, 255, 255, 0.88);
  margin-bottom: 15px;
}

/* Celular */
.phone-wrap {
  position: relative;
  width: 520px;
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
  width: calc(100% - 48px);
  max-width: 1240px;
  margin: 32px auto 0;
  background: var(--verde-claro);
  color: #fff;
  padding: 56px 40px;
  border-radius: 24px;
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.22);
  text-align: center;
}

.features h2 {
  font-size: 2rem;
  margin-bottom: 40px;
}

.features-carousel {
  max-width: 1100px;
  margin: 0 auto;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  scrollbar-width: none;
  -ms-overflow-style: none;
  padding-bottom: 8px;
}

.features-carousel::-webkit-scrollbar {
  display: none;
}

.carousel-track {
  display: flex;
  gap: 24px;
  padding: 4px 2px 12px;
}

.feature-card {
  background: white;
  color: #0d3927;
  border-radius: 12px;
  padding: 20px;
  flex: 0 0 280px;
  scroll-snap-align: start;
  transition: transform 0.2s ease, box-shadow 0.2s ease, flex-basis 0.2s ease;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.feature-card:hover {
  transform: translateY(-4px);
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.12);
  flex-basis: 320px;
}

.feature-more {
  font-size: 0.9rem;
  color: #2d4a3a;
  line-height: 1.45;
  padding-top: 6px;
  border-top: 1px solid #e4ece6;
  display: none;
}

.feature-card:hover .feature-more {
  display: block;
}

.carousel-dots {
  display: flex;
  justify-content: center;
  gap: 8px;
  margin-top: 16px;
}

.carousel-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  border: none;
  background: rgba(255, 255, 255, 0.4);
  cursor: pointer;
  padding: 0;
}

.carousel-dot.active {
  background: #fff;
}

.feature-toggle {
  margin-top: auto;
  align-self: flex-start;
  background: var(--verde-claro);
  color: #fff;
  border: none;
  border-radius: 999px;
  padding: 6px 14px;
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
}

.carousel-controls {
  display: flex;
  justify-content: center;
  gap: 12px;
  margin-top: 16px;
}

.carousel-btn {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: none;
  background: #fff;
  color: var(--verde-escuro);
  font-size: 1.4rem;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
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
  width: calc(100% - 48px);
  max-width: 1240px;
  margin: 32px auto 0;
  padding: 56px 40px;
  background: #fff;
  border-radius: 24px;
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.22);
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

.plans-cta-wrap {
  display: flex;
  justify-content: center;
  margin-top: 32px;
}

.plans-cta {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 15px 34px;
  background: var(--verde-claro);
  color: #fff;
  border-radius: 999px;
  font-size: 1rem;
  font-weight: 700;
  line-height: 1.3;
  text-decoration: none;
  box-shadow: 0 10px 24px rgba(13, 57, 39, 0.2);
  transition: background 0.2s, transform 0.2s, box-shadow 0.2s;
}

.plans-cta:hover {
  background: var(--verde-escuro);
  transform: translateY(-2px);
  box-shadow: 0 14px 28px rgba(13, 57, 39, 0.3);
}

.plans-cta:active {
  transform: scale(0.98);
}

.plans-cta:focus-visible {
  outline: 3px solid rgba(20, 90, 50, 0.35);
  outline-offset: 3px;
}

@media (max-width: 768px) {
  .plans {
    width: calc(100% - 32px);
    margin-top: 24px;
    padding: 40px 18px;
    border-radius: 18px;
  }

  .plans-cta {
    width: 100%;
    max-width: 340px;
    padding: 14px 20px;
    font-size: 0.95rem;
    text-align: center;
  }
}

/* Mobile ajustes *//* Mobile ajustes */
/* Blocos que aparecem conforme a rolagem */
.reveal-root [data-reveal] {
  opacity: 0;
  transform: translateY(26px);
  transition: opacity 0.7s ease, transform 0.7s cubic-bezier(0.22, 0.61, 0.36, 1);
}

.reveal-root [data-reveal="fade"] {
  transform: none;
}

.reveal-root [data-reveal].reveal-in {
  opacity: 1;
  transform: none;
}

.reveal-root .features-grid .feature-card:nth-child(2),
.reveal-root .features-grid .feature-card:nth-child(5) {
  transition-delay: 0.07s;
}

.reveal-root .features-grid .feature-card:nth-child(3),
.reveal-root .features-grid .feature-card:nth-child(6) {
  transition-delay: 0.14s;
}

@media (prefers-reduced-motion: reduce) {
  .reveal-root [data-reveal] {
    opacity: 1;
    transform: none;
    transition: none;
  }
}

@media (max-width: 768px) {
  .landing-inner {
    width: calc(100% - 32px);
    flex-direction: column;
    margin-top: 20px;
    padding: 28px 18px;
    border-radius: 18px;
    text-align: center;
    gap: 20px;
  }

  .features {
    width: calc(100% - 32px);
    margin-top: 24px;
    padding: 40px 18px;
    border-radius: 18px;
  }

  .feature-card {
    flex: 0 0 85%;
  }

  .feature-more {
    display: block;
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
