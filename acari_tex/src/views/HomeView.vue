<template>
  <section class="landing-root">
    <!-- Cabeçalho: logo, links e acesso -->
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

      <!-- Notebook -->
      <div class="laptop-wrap fade-in-right">
        <div class="laptop-shadow" aria-hidden="true"></div>
        <div class="laptop-stage">
          <div class="laptop-lid">
            <div class="laptop-screen">
              <span class="laptop-cam" aria-hidden="true"></span>
              <img src="@/assets/notebook-dashboard.png" alt="Painel de acompanhamento de produção no notebook" />
            </div>
          </div>
          <div class="laptop-deck">
            <div class="laptop-keys" aria-hidden="true">
              <i v-for="n in 75" :key="n"></i>
            </div>
            <div class="laptop-pad" aria-hidden="true"></div>
            <div class="laptop-lip" aria-hidden="true"></div>
          </div>
        </div>
      </div>
    </div>

    <!-- Funcionalidades -->
    <div class="features" id="funcionalidades" data-reveal="fade">
      <h2>Funcionalidades que fazem a diferença</h2>
      <p class="features-sub">Veja o que o LinhaTex faz no dia a dia da sua fábrica.</p>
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
            <div class="feature-head">
              <span class="icon"><i :class="f.icon" aria-hidden="true"></i></span>
              <h3>{{ f.title }}</h3>
            </div>
            <p>{{ f.desc }}</p>
            <ul class="feature-more">
              <li v-for="(item, j) in f.more" :key="j">{{ item }}</li>
            </ul>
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
        <a class="plans-cta" href="#agendar">Testar grátis por 30 dias</a>
        <a class="plans-cta-whats" :href="linkWhatsapp" target="_blank" rel="noopener">
          Falar no WhatsApp
        </a>
      </div>
    </div>

    <section class="ai-section" id="inteligencia" data-reveal="fade">
      <div class="ai-container">
        <!-- Texto -->
        <div class="ai-content">
          <span class="ai-eyebrow">Tela Inteligência Prod. · menu lateral</span>
          <h2>Inteligência Artificial que mostra quem mover, para qual etapa e por quê</h2>
          <p class="ai-lead">
            O LinhaTex cruza a eficiência de cada profissional com a produção e a meta de cada etapa.
            O resultado aparece na tela <strong>Inteligência Prod.</strong>: uma recomendação de
            realocação com nível de confiança, impacto estimado e simulação de antes × depois.
          </p>

          <ol class="ai-steps">
            <li>
              <strong>Escolha o período e a etapa de destino</strong> — ou deixe “Automática”, para o
              sistema priorizar a etapa com maior necessidade de intervenção — e clique em
              “Analisar realocação”.
            </li>
            <li>
              <strong>Veja a etapa prioritária:</strong> eficiência atual, lacuna em pontos percentuais,
              peças pendentes e a classificação de cada etapa analisada.
            </li>
            <li>
              <strong>Receba a recomendação:</strong> profissional de origem → etapa de destino, duração,
              nível de confiança e ganho estimado em pontos percentuais na eficiência geral.
            </li>
            <li>
              <strong>Compare o antes × depois</strong> na tabela e no gráfico e clique em
              “Confirmar realocação” para registrar a decisão.
            </li>
          </ol>

          <p class="ai-note">
            <strong>Exemplo de previsão:</strong> fora do horário de expediente, a análise considera o
            próximo período de funcionamento (dia, abertura e fechamento, com o intervalo já descontado)
            e avisa que nenhuma produção é presumida fora dos horários da fábrica.
          </p>
        </div>

        <!-- Exemplo da saída da tela -->
        <div class="ai-demo">
          <div class="ai-demo-top">
            <span class="ai-demo-tag">Exemplo · tela Inteligência Prod.</span>
            <span class="ai-demo-dot">Resultado da análise</span>
          </div>
          <div class="ai-demo-metrics">
            <div>
              <small>Eficiência geral atual</small>
              <strong>64,77%</strong>
            </div>
            <div>
              <small>Eficiência estimada</small>
              <strong class="up">71,20%</strong>
            </div>
            <div>
              <small>Diferença estimada</small>
              <strong class="up">+6,4 p.p.</strong>
            </div>
          </div>
          <div class="ai-demo-rec">
            <span class="ai-demo-selo">Recomendação</span>
            <p class="ai-demo-move">
              <strong>Ana Souza</strong><span class="ai-demo-arrow">→</span><strong>Acabamento</strong>
            </p>
            <p class="ai-demo-sub">Saindo de Costura · por 60 min</p>
            <div class="ai-demo-badges">
              <span>Confiança alta</span>
              <span class="pos">+6,4 p.p. na eficiência geral</span>
            </div>
            <p class="ai-demo-why">
              Justificativa: eficiência histórica do profissional na etapa de destino e meta pendente
              nessa etapa.
            </p>
          </div>
          <p class="ai-demo-foot">Valores ilustrativos, no formato exibido pela tela real.</p>
        </div>
      </div>
    </section>

    <!-- Depoimentos -->
    <section class="testimonials" id="depoimentos" data-reveal="fade">
      <h2>Quem já usa o LinhaTex</h2>
      <p class="section-sub">Confecções que trocaram o caderno e a planilha por números ao vivo.</p>
      <div class="testimonials-grid">
        <article v-for="(d, i) in depoimentos" :key="i" class="testimonial-card">
          <div class="testimonial-photo">
            <img :src="d.foto" :alt="`Foto da confecção ${d.nome}`" loading="lazy" />
          </div>
          <div class="testimonial-body">
            <p class="testimonial-metric">
              <strong>{{ d.numero }}</strong>
              <span>{{ d.metricaLabel }}</span>
            </p>
            <p class="testimonial-text">“{{ d.texto }}”</p>
            <p class="testimonial-who">
              <strong>{{ d.nome }}</strong>
              <span>{{ d.local }}</span>
            </p>
          </div>
        </article>
      </div>
      <p class="testimonials-note">
        Conteúdo de exemplo: nomes, fotos e resultados ilustrativos. Substitua pelos depoimentos reais das confecções clientes.
      </p>
    </section>

    <!-- FAQ -->
    <section class="faq" id="faq" data-reveal="fade">
      <h2>Perguntas frequentes</h2>
      <p class="section-sub">O que as confecções mais perguntam antes de começar.</p>
      <div class="faq-list">
        <details v-for="(item, i) in faqs" :key="i" class="faq-item">
          <summary>{{ item.q }}</summary>
          <p>{{ item.a }}</p>
        </details>
      </div>
    </section>

    <!-- CTA e captura de leads -->
    <section class="lead-section" id="agendar" data-reveal="fade">
      <div class="lead-grid">
        <div class="lead-copy">
          <span class="lead-eyebrow">Teste grátis por 30 dias</span>
          <h2>Teste o LinhaTex grátis por 30 dias com onboarding guiado</h2>
          <p>
            Preencha os dados ao lado e fale com o suporte pelo WhatsApp para ativar o teste.
            Você recebe onboarding guiado, passo a passo, e um relatório inicial da sua produção de graça.
          </p>
          <ul class="lead-list">
            <li><i class="bi bi-check-lg" aria-hidden="true"></i>30 dias grátis para testar com a sua equipe</li>
            <li><i class="bi bi-check-lg" aria-hidden="true"></i>Onboarding guiado, do primeiro cadastro ao primeiro painel</li>
            <li><i class="bi bi-check-lg" aria-hidden="true"></i>Relatório inicial da sua produção de graça</li>
            <li><i class="bi bi-check-lg" aria-hidden="true"></i>Sem instalar nada e sem compromisso</li>
          </ul>
        </div>

        <form class="lead-form" novalidate @submit.prevent="enviarLead">
          <h3>Começar teste grátis</h3>
          <div class="lead-field">
            <label for="lead-nome">Nome</label>
            <input id="lead-nome" v-model="lead.nome" type="text" name="nome" autocomplete="name" placeholder="Seu nome" required />
          </div>
          <div class="lead-field">
            <label for="lead-email">E-mail</label>
            <input id="lead-email" v-model="lead.email" type="email" name="email" autocomplete="email" placeholder="voce@suaconfeccao.com.br" required />
          </div>
          <div class="lead-row">
            <div class="lead-field">
              <label for="lead-whats">WhatsApp</label>
              <input id="lead-whats" v-model="lead.whatsapp" type="tel" name="whatsapp" autocomplete="tel" placeholder="(84) 99999-0000" required />
            </div>
            <div class="lead-field">
              <label for="lead-equipe">Tamanho da equipe</label>
              <select id="lead-equipe" v-model="lead.equipe" name="equipe" required>
                <option value="" disabled>Selecione</option>
                <option v-for="op in equipeOpcoes" :key="op" :value="op">{{ op }}</option>
              </select>
            </div>
          </div>
          <p v-if="leadErro" class="lead-erro" role="alert">{{ leadErro }}</p>
          <p v-if="leadEnviado" class="lead-ok" role="status">
            Abrimos o WhatsApp com os seus dados preenchidos. Se a janela não abrir, use o botão abaixo.
          </p>
          <button type="submit" class="lead-submit">Começar teste grátis de 30 dias</button>
          <a class="lead-whats" :href="linkWhatsappTeste" target="_blank" rel="noopener">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/></svg>
            Prefiro falar agora no WhatsApp
          </a>
          <p class="lead-privacy">Usamos seus dados apenas para entrar em contato sobre o teste grátis.</p>
        </form>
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
import depoimento1 from '@/assets/depoimento-1.jpg'
import depoimento2 from '@/assets/depoimento-2.jpg'
import depoimento3 from '@/assets/depoimento-3.jpg'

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
        { icon: "bi bi-bar-chart-line", title: "Relatórios e indicadores ao vivo", desc: "Acompanhe a produção em tempo real e gere relatórios em PDF do período.", more: ["PDFs por parte ou relatório completo com 14 partes", "Qualquer período: diário, semanal, mensal ou personalizado", "Apontamento do dia em PDF e Excel"] },
        { icon: "bi bi-stopwatch", title: "Controle de etapas", desc: "Registre e monitore cada fase da produção têxtil.", more: ["Etapas com tempo padrão, grupos e importação por planilha", "Cronoanálise para medir e atualizar o tempo de referência", "OPs vinculadas a cada etapa, do corte à expedição"] },
        { icon: "bi bi-people", title: "Gestão de equipes", desc: "Organize os times e calcule tempos médios de execução.", more: ["Cadastro com função, outras funções, foto e permissão de acesso", "Busca por nome e edição do cadastro", "Tempos médios e eficiência por pessoa e por etapa"] },
        { icon: "bi bi-kanban", title: "Ordens de produção", desc: "Cadastre a OP em três etapas, importe por planilha ou PDF e acompanhe o quadro por status.", more: ["OP em três passos ou importada por planilha Excel ou PDF (até 8 MB)", "Quadro de Produção em visão Quadro ou Lista, com filtro por status"] },
        { icon: "bi bi-wifi-off", title: "Registro offline", desc: "Anote a produção mesmo sem internet. Os dados são reenviados quando a conexão volta.", more: ["Apontamento por hora com atalhos Dia todo, Manhã e Tarde", "Indicador Offline e contagem de campos pendentes", "Fila enviada sozinha quando a conexão volta"] }
      ],
      activeIndex: 0,
      autoTimer: null,
      paused: false,
      planos: [
        { nome: "Essencial", preco: "Sob consulta" },
        { nome: "Profissional", preco: "Sob consulta" },
        { nome: "Sob demanda", preco: "Sob consulta" }
      ],
      depoimentos: [
        {
          nome: "Confecção Estrela do Vale",
          local: "Corte e costura · exemplo ilustrativo",
          foto: depoimento1,
          numero: "18%",
          metricaLabel: "menos tempo de corte",
          texto: "Antes o corte só aparecia no fim do dia. Com o apontamento por hora e o painel ao vivo, ajustamos a fila e reduzimos 18% do tempo de corte."
        },
        {
          nome: "Facção Nova Costura",
          local: "Facção de costura · exemplo ilustrativo",
          foto: depoimento2,
          numero: "+6,4 p.p.",
          metricaLabel: "na eficiência geral",
          texto: "A tela Inteligência Prod. mostrou uma realocação que a gente não enxergava a olho nu. Confirmamos a troca de etapa e a eficiência geral subiu."
        },
        {
          nome: "Confecção Bela Trama",
          local: "Costura e acabamento · exemplo ilustrativo",
          foto: depoimento3,
          numero: "0",
          metricaLabel: "lançamentos perdidos sem internet",
          texto: "A internet da fábrica oscila, mas o apontamento não para. Os lançamentos ficam na fila e entram sozinhos quando a conexão volta."
        }
      ],
      faqs: [
        {
          q: "Integra com planilha?",
          a: "Sim. Dá para cadastrar a OP importando uma planilha Excel (.xlsx) ou o PDF do pedido (arquivo de texto de até 8 MB), e também importar etapas e tempos de referência por planilha. A OP, as etapas e os tempos são criados de uma vez — confira a planilha antes de enviar, pois a importação não abre tela de conferência."
        },
        {
          q: "Funciona offline?",
          a: "Sim, no registro de produção. Sem conexão, o apontamento continua com o indicador Offline e mostra os campos pendentes; os lançamentos ficam guardados no próprio dispositivo e são reenviados quando a internet volta."
        },
        {
          q: "Quantos usuários posso ter?",
          a: "Cada profissional pode ter o próprio acesso para registrar a produção, e os recursos disponíveis dependem do plano contratado. Como os planos são definidos sob consulta, fale com o suporte pelo WhatsApp para dimensionar a quantidade de usuários da sua equipe."
        },
        {
          q: "Preciso instalar algum programa?",
          a: "Não. O LinhaTex funciona no navegador, em computador, tablet e celular. Em celulares Android e no Chrome do computador também é possível instalar como atalho (PWA), sem passar por loja de aplicativos."
        },
        {
          q: "Como funcionam os relatórios?",
          a: "Os relatórios são gerados na página Relatórios, em PDF, e podem incluir qualquer período: diário, semanal, quinzenal, mensal ou um intervalo personalizado. Você gera PDFs separados por parte — resumo executivo, comparação das eficiências, evolução diária, desempenho dos profissionais, análise por etapa e das OPs — ou o relatório completo com as 14 partes. O apontamento do dia também sai em PDF e Excel."
        },
        {
          q: "A inteligência artificial decide pela minha fábrica?",
          a: "Não. A tela Inteligência Prod. analisa a produção e o histórico de eficiência, aponta a etapa prioritária e recomenda uma realocação com nível de confiança e impacto estimado. A decisão é sua: nada é alterado sem você clicar em “Confirmar realocação”."
        },
        {
          q: "Como funciona o teste grátis de 30 dias?",
          a: "São 30 dias grátis com onboarding guiado e um relatório inicial da sua produção sem custo. Preencha o formulário de contato e fale com o suporte pelo WhatsApp para ativar o teste."
        }
      ],
      equipeOpcoes: [
        "1 a 5 pessoas",
        "6 a 15 pessoas",
        "16 a 30 pessoas",
        "31 a 60 pessoas",
        "Mais de 60 pessoas"
      ],
      lead: { nome: "", email: "", whatsapp: "", equipe: "" },
      leadErro: "",
      leadEnviado: false,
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
      return this.whatsappUrl("Olá! Quero saber mais sobre os planos do LinhaTex.")
    },
    linkWhatsappTeste() {
      return this.whatsappUrl("Olá! Quero começar o teste grátis de 30 dias do LinhaTex.")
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
    enviarLead() {
      this.leadErro = "";
      const nome = this.lead.nome.trim();
      const email = this.lead.email.trim();
      const whatsapp = this.lead.whatsapp.trim();
      if (!nome || !email || !whatsapp || !this.lead.equipe) {
        this.leadErro = "Preencha nome, e-mail, WhatsApp e o tamanho da equipe.";
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        this.leadErro = "Informe um e-mail válido.";
        return;
      }
      if (whatsapp.replace(/\D/g, "").length < 10) {
        this.leadErro = "Informe um WhatsApp com DDD.";
        return;
      }
      const texto =
        "Olá! Quero começar o teste grátis de 30 dias do LinhaTex.\n" +
        `Nome: ${nome}\n` +
        `E-mail: ${email}\n` +
        `WhatsApp: ${whatsapp}\n` +
        `Tamanho da equipe: ${this.lead.equipe}`;
      const url = this.whatsappUrl(texto);
      window.open(url, "_blank", "noopener");
      this.leadEnviado = true;
    },
    whatsappUrl(texto) {
      return `https://wa.me/5584994280599?text=${encodeURIComponent(texto)}`;
    },
    celula(valor) {
      if (valor === true) return "✓"
      if (valor === false || valor === "" || valor == null) return "—"
      return valor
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

.features,
.ai-section,
.lead-section {
  width: calc(100% - 48px);
  max-width: 1240px;
  padding: 56px 40px;
  background: #f2f5f3;
  border-radius: 24px;
  box-shadow: 0 18px 40px rgba(13, 57, 39, 0.14);
}

.ai-section {
  margin: 32px auto 56px;
}

.ai-container {
  max-width: 1200px;
  margin: 0 auto;
  display: grid;
  grid-template-columns: 1fr 0.95fr;
  align-items: center;
  gap: 48px;
}

.ai-content {
  text-align: left;
}

.ai-eyebrow,
.lead-eyebrow {
  display: inline-block;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #145a32;
  background: #dcebe1;
  border-radius: 999px;
  padding: 6px 14px;
  margin-bottom: 14px;
}

.ai-content h2 {
  font-size: 2.05rem;
  line-height: 1.2;
  color: var(--verde-escuro);
  margin-bottom: 15px;
  text-align: left;
}

.ai-lead {
  font-size: 1rem;
  line-height: 1.6;
  color: #3c463f;
  margin-bottom: 20px;
  text-align: left;
}

.ai-steps {
  list-style: none;
  counter-reset: ai-step;
  padding: 0;
  margin: 0 0 18px;
}

.ai-steps li {
  counter-increment: ai-step;
  position: relative;
  padding-left: 38px;
  margin-bottom: 10px;
  font-size: 0.93rem;
  line-height: 1.55;
  color: #2f3b34;
  text-align: left;
}

.ai-steps li::before {
  content: counter(ai-step);
  position: absolute;
  left: 0;
  top: 1px;
  width: 25px;
  height: 25px;
  border-radius: 50%;
  background: #145a32;
  color: #fff;
  font-size: 0.8rem;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.ai-note {
  font-size: 0.88rem;
  line-height: 1.55;
  color: #33423a;
  background: #e3ede7;
  border-left: 4px solid #145a32;
  border-radius: 0 10px 10px 0;
  padding: 12px 14px;
  margin: 0;
  text-align: left;
}

.ai-demo {
  background: #fff;
  border: 1px solid #e0e9e3;
  border-radius: 16px;
  padding: 18px;
  box-shadow: 0 14px 34px rgba(13, 57, 39, 0.14);
  text-align: left;
}

.ai-demo-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}

.ai-demo-tag {
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #6a7a70;
}

.ai-demo-dot {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.72rem;
  font-weight: 600;
  color: #145a32;
}

.ai-demo-dot::before {
  content: '';
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #1f9d55;
}

.ai-demo-metrics {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  margin-bottom: 12px;
}

.ai-demo-metrics div {
  background: #f4f7f5;
  border-radius: 9px;
  padding: 10px 8px;
  text-align: center;
}

.ai-demo-metrics small {
  display: block;
  font-size: 0.68rem;
  line-height: 1.3;
  color: #6a7a70;
  margin-bottom: 4px;
}

.ai-demo-metrics strong {
  font-size: 1.05rem;
  color: #0d3927;
}

.ai-demo-metrics .up {
  color: #1b7a43;
}

.ai-demo-rec {
  background: #f8fbf9;
  border: 1px solid #dbe7df;
  border-radius: 12px;
  padding: 14px;
}

.ai-demo-selo {
  display: inline-block;
  font-size: 0.66rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #fff;
  background: #145a32;
  border-radius: 999px;
  padding: 3px 10px;
  margin-bottom: 8px;
}

.ai-demo-move {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 1.02rem;
  color: #0d3927;
  margin: 0 0 2px;
}

.ai-demo-arrow {
  color: #145a32;
  font-weight: 700;
}

.ai-demo-sub {
  font-size: 0.82rem;
  color: #5d6e64;
  margin: 0 0 10px;
}

.ai-demo-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 10px;
}

.ai-demo-badges span {
  font-size: 0.72rem;
  font-weight: 600;
  border-radius: 999px;
  padding: 4px 9px;
  background: #e6f0ea;
  color: #145a32;
}

.ai-demo-badges .pos {
  background: #e4f5ea;
  color: #1b7a43;
}

.ai-demo-why {
  font-size: 0.8rem;
  line-height: 1.5;
  color: #3f4d45;
  margin: 0;
}

.ai-demo-foot {
  font-size: 0.68rem;
  color: #8a988f;
  text-align: center;
  margin: 10px 0 0;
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
#inteligencia,
#depoimentos,
#faq,
#agendar,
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
    margin: 24px auto 40px;
    padding: 40px 20px;
  }

  .ai-container {
    grid-template-columns: 1fr;
    gap: 28px;
  }

  .ai-content h2 {
    font-size: 1.6rem;
  }

  .ai-demo {
    padding: 14px;
  }

  .ai-demo-metrics {
    gap: 6px;
  }

  .site-header {
    padding: 12px 16px 0;
  }

  .header-inner {
    flex-wrap: nowrap;
    gap: 8px;
  }

  .header-nav {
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
    padding: 10px 22px;
    font-size: 14px;
  }
}

.landing-inner {
  position: relative;
  width: calc(100% - 48px);
  max-width: 1240px;
  min-height: calc(100vh - 140px);
  box-sizing: border-box;
  margin: 12px auto 0;
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  gap: 40px;
  padding: 20px 36px;
  flex-wrap: wrap;
  border-radius: 24px;
  z-index: 2;
}

/* Texto */
.content {
  position: relative;
  top: -36px;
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

/* Notebook */
.laptop-wrap {
  position: relative;
  width: 560px;
  max-width: 100%;
  flex: 0 1 560px;
  height: 500px;
  perspective: 1700px;
  perspective-origin: 50% 40%;
}

.laptop-shadow {
  position: absolute;
  left: 8%;
  right: 0;
  bottom: 10px;
  height: 50px;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.5);
  filter: blur(22px);
  transform: rotate(4deg);
}

.laptop-stage {
  position: absolute;
  top: 0;
  left: 16px;
  width: 560px;
  height: 400px;
  transform-style: preserve-3d;
  transform: scale(0.86) rotateX(-24deg) rotateY(-22deg) rotateZ(6deg);
  transform-origin: 50% 50%;
}

.laptop-lid {
  position: absolute;
  left: 0;
  top: 36px;
  width: 100%;
  height: 294px;
  transform-origin: 50% 100%;
  transform: rotateX(10deg);
  transform-style: preserve-3d;
}

.laptop-screen {
  position: relative;
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  padding: 15px 14px 17px;
  background: linear-gradient(180deg, #1b1f22 0%, #0e1113 100%);
  border-radius: 16px 16px 5px 5px;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 0 0 1px rgba(0, 0, 0, 0.6);
}

.laptop-cam {
  position: absolute;
  top: 5px;
  left: 50%;
  width: 5px;
  height: 5px;
  margin-left: -2.5px;
  border-radius: 50%;
  background: #2c3a3a;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.12);
}

.laptop-screen img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: fill;
  border-radius: 2px;
  background: #fff;
}

.laptop-deck {
  position: absolute;
  left: 0;
  top: 330px;
  width: 100%;
  height: 300px;
  box-sizing: border-box;
  padding: 26px 30px 0;
  background: linear-gradient(180deg, #e3e6e8 0%, #cfd3d6 32%, #b7bcc0 100%);
  border-radius: 5px 5px 22px 22px;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.75), inset 0 -3px 5px rgba(0, 0, 0, 0.22);
  transform-origin: 50% 0%;
  transform: rotateX(85deg);
  transform-style: preserve-3d;
}

.laptop-deck::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 12px;
  border-radius: 5px 5px 0 0;
  background: linear-gradient(180deg, #2a2e31, #14171a);
}

.laptop-keys {
  display: grid;
  grid-template-columns: repeat(15, 1fr);
  gap: 4px;
  margin: 6px 12px 0;
  padding: 14px 10px 10px;
  background: linear-gradient(180deg, #a9aeb2, #9aa0a4);
  border-radius: 6px;
  box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.35);
}

.laptop-keys i {
  display: block;
  height: 14px;
  border-radius: 2px;
  background: linear-gradient(180deg, #2b3033 0%, #15181a 100%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 1px 0 rgba(0, 0, 0, 0.4);
}

.laptop-pad {
  width: 36%;
  height: 80px;
  margin: 16px auto 0;
  border-radius: 7px;
  background: linear-gradient(180deg, #d3d7da, #c3c8cb);
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.22), 0 0 0 1px rgba(0, 0, 0, 0.12);
}

.laptop-lip {
  position: absolute;
  left: 50%;
  bottom: 0;
  width: 20%;
  height: 7px;
  margin-left: -10%;
  border-radius: 6px 6px 0 0;
  background: linear-gradient(180deg, rgba(0, 0, 0, 0.22), rgba(0, 0, 0, 0.06));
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
  margin: 32px auto 0;
  color: var(--verde-escuro);
  text-align: center;
}

.features h2 {
  font-size: 2rem;
  color: var(--verde-escuro);
  margin-bottom: 10px;
}

.features-sub {
  color: #666;
  margin-bottom: 30px;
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
  align-items: stretch;
  gap: 24px;
  padding: 4px 2px 12px;
}

.feature-card {
  background: #fff;
  color: var(--verde-escuro);
  border: 1px solid #e0e9e3;
  border-radius: 16px;
  padding: 18px;
  box-shadow: 0 10px 24px rgba(13, 57, 39, 0.08);
  flex: 0 0 280px;
  height: 302px;
  overflow: hidden;
  scroll-snap-align: start;
  transition: transform 0.2s ease, box-shadow 0.2s ease, flex-basis 0.2s ease;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.feature-head {
  display: flex;
  align-items: center;
  gap: 10px;
}

.feature-card .icon {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 42px;
  height: 42px;
  border-radius: 12px;
  background: #dcebe1;
  color: var(--verde-claro);
  font-size: 1.35rem;
  line-height: 1;
}

.feature-card h3 {
  font-size: 1.15rem;
  line-height: 1.25;
  margin: 0;
  text-align: left;
}

.feature-card p {
  font-size: 0.95rem;
  line-height: 1.45;
  color: #3c463f;
  margin: 0;
}

.feature-more {
  margin: 0;
  padding: 8px 0 0 18px;
  font-size: 0.85rem;
  color: #3f4d45;
  line-height: 1.45;
  border-top: 1px solid #e4ece6;
  visibility: hidden;
  opacity: 0;
  transition: opacity 0.2s ease;
}

.feature-more li + li {
  margin-top: 3px;
}

@media (hover: hover) and (min-width: 769px) {
  .feature-card:hover {
    box-shadow: 0 14px 30px rgba(13, 57, 39, 0.16);
    flex-basis: 500px;
  }

  .feature-card:hover .feature-more {
    visibility: visible;
    opacity: 1;
  }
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
  background: rgba(13, 57, 39, 0.22);
  cursor: pointer;
  padding: 0;
}

.carousel-dot.active {
  background: var(--verde-claro);
}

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
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 32px;
}

.plans-cta-whats {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 15px 28px;
  border: 2px solid var(--verde-claro);
  border-radius: 999px;
  color: var(--verde-claro);
  font-size: 1rem;
  font-weight: 700;
  line-height: 1.3;
  text-decoration: none;
  transition: background 0.2s, color 0.2s;
}

.plans-cta-whats:hover {
  background: var(--verde-claro);
  color: #fff;
}

.plans-cta-whats:focus-visible {
  outline: 3px solid rgba(20, 90, 50, 0.35);
  outline-offset: 3px;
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

  .plans-cta,
  .plans-cta-whats {
    width: 100%;
    max-width: 340px;
    padding: 14px 20px;
    font-size: 0.95rem;
    text-align: center;
  }
}

/* Depoimentos */
.testimonials {
  width: calc(100% - 48px);
  max-width: 1240px;
  margin: 44px auto 0;
  text-align: center;
}

.testimonials h2,
.faq h2 {
  font-size: 2rem;
  color: #fff;
  margin-bottom: 8px;
}

.section-sub {
  color: rgba(255, 255, 255, 0.75);
  font-size: 1rem;
  margin-bottom: 28px;
}

.testimonials-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 20px;
  text-align: left;
}

.testimonial-card {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: #fff;
  color: #0d3927;
  border-radius: 18px;
  box-shadow: 0 14px 32px rgba(0, 0, 0, 0.18);
}

.testimonial-photo {
  aspect-ratio: 16 / 9;
  overflow: hidden;
  background: #dce7e0;
}

.testimonial-photo img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.testimonial-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  flex: 1;
  padding: 18px 20px 20px;
}

.testimonial-metric {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0;
  color: #145a32;
}

.testimonial-metric strong {
  font-size: 1.9rem;
  font-weight: 800;
  line-height: 1;
}

.testimonial-metric span {
  font-size: 0.86rem;
  font-weight: 600;
  color: #3f5a4b;
}

.testimonial-text {
  flex: 1;
  margin: 0;
  font-size: 0.95rem;
  line-height: 1.55;
  color: #2f3b34;
}

.testimonial-who {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0;
}

.testimonial-who strong {
  font-size: 0.9rem;
  color: #0d3927;
}

.testimonial-who span {
  font-size: 0.78rem;
  color: #6a7a70;
}

.testimonials-note {
  margin-top: 14px;
  font-size: 0.75rem;
  color: rgba(255, 255, 255, 0.55);
}

/* FAQ */
.faq {
  width: calc(100% - 48px);
  max-width: 1000px;
  margin: 44px auto 0;
  text-align: center;
}

.faq-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  text-align: left;
}

.faq-item {
  overflow: hidden;
  background: #fff;
  color: #0d3927;
  border-radius: 14px;
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.14);
}

.faq-item summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  list-style: none;
  cursor: pointer;
  padding: 18px 22px;
  font-size: 1rem;
  font-weight: 700;
}

.faq-item summary::-webkit-details-marker {
  display: none;
}

.faq-item summary::after {
  content: '+';
  flex-shrink: 0;
  font-size: 1.4rem;
  font-weight: 500;
  line-height: 1;
  color: #145a32;
}

.faq-item[open] summary {
  color: #145a32;
}

.faq-item[open] summary::after {
  content: '−';
}

.faq-item p {
  margin: 0;
  padding: 0 22px 20px;
  font-size: 0.93rem;
  line-height: 1.6;
  color: #3f4d45;
}

/* CTA e captura de leads */
.lead-section {
  margin: 44px auto 56px;
}

.lead-grid {
  max-width: 1120px;
  margin: 0 auto;
  display: grid;
  grid-template-columns: 1.05fr 0.95fr;
  gap: 44px;
  align-items: center;
}

.lead-copy {
  text-align: left;
}

.lead-copy h2 {
  font-size: 1.9rem;
  line-height: 1.2;
  color: var(--verde-escuro);
  margin-bottom: 14px;
  text-align: left;
}

.lead-copy p {
  font-size: 1rem;
  line-height: 1.6;
  color: #3c463f;
  margin-bottom: 16px;
}

.lead-list {
  display: grid;
  gap: 8px;
  list-style: none;
  padding: 0;
  margin: 0;
  font-size: 0.93rem;
  color: #2f3b34;
}

.lead-list li {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.lead-list i {
  flex-shrink: 0;
  color: var(--verde-claro);
  font-size: 1.05em;
  line-height: 1.5;
}

.lead-form {
  background: #fff;
  border: 1px solid #e0e9e3;
  border-radius: 18px;
  padding: 24px;
  box-shadow: 0 14px 34px rgba(13, 57, 39, 0.14);
  text-align: left;
}

.lead-form h3 {
  font-size: 1.15rem;
  color: var(--verde-escuro);
  margin-bottom: 14px;
}

.lead-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin-bottom: 12px;
}

.lead-field label {
  font-size: 0.8rem;
  font-weight: 600;
  color: #3f4d45;
}

.lead-field input,
.lead-field select {
  width: 100%;
  box-sizing: border-box;
  border: 1px solid #cfdcd4;
  border-radius: 10px;
  padding: 11px 12px;
  font-family: inherit;
  font-size: 0.93rem;
  color: #0d3927;
  background: #fbfdfc;
  outline: none;
  transition: border-color 0.2s, box-shadow 0.2s;
}

.lead-field input:focus,
.lead-field select:focus {
  border-color: #145a32;
  box-shadow: 0 0 0 3px rgba(20, 90, 50, 0.14);
}

.lead-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.lead-erro {
  margin: 0 0 10px;
  font-size: 0.84rem;
  color: #b42318;
}

.lead-ok {
  margin: 0 0 10px;
  padding: 10px 12px;
  border-radius: 10px;
  background: #e4f5ea;
  color: #1b7a43;
  font-size: 0.84rem;
  line-height: 1.45;
}

.lead-submit {
  width: 100%;
  border: none;
  border-radius: 999px;
  padding: 14px 22px;
  background: #145a32;
  color: #fff;
  font-family: inherit;
  font-size: 1rem;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 10px 22px rgba(13, 57, 39, 0.22);
  transition: background 0.2s, transform 0.2s;
}

.lead-submit:hover {
  background: #0d3927;
  transform: translateY(-2px);
}

.lead-whats {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  box-sizing: border-box;
  margin-top: 10px;
  padding: 11px 20px;
  border: 2px solid #145a32;
  border-radius: 999px;
  color: #145a32;
  font-size: 0.93rem;
  font-weight: 700;
  text-decoration: none;
  transition: background 0.2s, color 0.2s;
}

.lead-whats:hover {
  background: #145a32;
  color: #fff;
}

.lead-whats svg {
  flex-shrink: 0;
}

.lead-privacy {
  margin: 12px 0 0;
  font-size: 0.74rem;
  line-height: 1.45;
  color: #6a7a70;
  text-align: center;
}

@media (max-width: 900px) {
  .testimonials-grid {
    grid-template-columns: 1fr;
    max-width: 520px;
    margin: 0 auto;
  }

  .lead-grid {
    grid-template-columns: 1fr;
    gap: 28px;
  }
}

@media (max-width: 768px) {
  .testimonials,
  .faq {
    width: calc(100% - 32px);
  }

  .testimonials h2,
  .faq h2 {
    font-size: 1.6rem;
  }

  .features,
  .ai-section,
  .lead-section {
    width: calc(100% - 32px);
    padding: 36px 18px;
    border-radius: 18px;
  }

  .features {
    padding: 40px 18px;
  }

  .ai-section {
    padding: 40px 20px;
  }

  .lead-section {
    margin: 32px auto 40px;
  }

  .lead-copy h2 {
    font-size: 1.5rem;
  }

  .lead-form {
    padding: 18px;
  }

  .lead-row {
    grid-template-columns: 1fr;
    gap: 0;
  }
}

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
    min-height: calc(100vh - 120px);
    flex-direction: column;
    margin-top: 20px;
    padding: 28px 18px;
    border-radius: 18px;
    text-align: center;
    gap: 20px;
  }

  .features {
    margin-top: 24px;
    padding: 40px 18px;
    border-radius: 18px;
  }

  .feature-card {
    flex: 0 0 85%;
    height: auto;
    overflow: visible;
  }

  .feature-more {
    visibility: visible;
    opacity: 1;
  }
  .content {
    top: -12px;
    text-align: left;
  }

  .headline {
    font-size: 2.3rem;
  }

  .lead {
    font-size: 1.15rem;
  }

  .laptop-wrap {
    width: 100%;
    max-width: 340px;
    height: 295px;
    flex: 0 1 auto;
    margin: 0 auto;
  }

  .laptop-stage {
    top: 10px;
    left: 58px;
    transform-origin: 0 0;
    transform: scale(0.46) rotateX(-24deg) rotateY(-22deg) rotateZ(6deg);
  }
}
</style>
