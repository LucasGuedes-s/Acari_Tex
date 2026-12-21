<template>
  <footer class="footer" id="contato">
    <div class="footer-container">
      <!-- Links -->
      <div class="footer-links">
        <h3>Links Rápidos</h3>
        <ul>
          <li><a href="#inicio">Início</a></li>
          <li><a href="#funcionalidades">Recursos</a></li>
          <li><a href="#planos">Planos</a></li>
          <li><a href="#inteligencia">Inteligência Artificial</a></li>
          <li><a href="#faq">Perguntas frequentes</a></li>
          <li><a href="#agendar">Teste grátis</a></li>
          <li><a href="#contato">Contato</a></li>
        </ul>
      </div>

      <!-- Contato -->
      <div class="footer-contact">
        <h3>Contato</h3>
        <p><a href="mailto:linhatex.suporte@gmail.com" class="contact-link"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg> linhatex.suporte@gmail.com</a></p>
        <p><a href="https://wa.me/5584994280599?text=Ol%C3%A1!%20Quero%20falar%20com%20o%20suporte%20do%20LinhaTex." class="contact-link" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/></svg> (84) 99428-0599</a></p>
      </div>

      <!-- Redes sociais -->
      <div class="footer-social">
        <h3>Siga-nos</h3>
        <div class="icons">
          <a href="https://www.instagram.com/linha.tex?igsh=MWdmM2VhdGZscTJicg%3D%3D&utm_source=qr" aria-label="Instagram"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg></a>
        </div>
      </div>

      <!-- Parceiros -->
      <div class="footer-partners">
        <h3>Parceiros</h3>
        <div class="partner-logos">
          <img src="/img/logo-centelha.png" alt="Centelha" class="partner-logo partner-logo-centelha" />
          <img src="/img/logo-inovativa.png" alt="Inovativa" class="partner-logo partner-logo-inovativa" />
        </div>
      </div>
    </div>

    <div class="footer-about">
      <h2>LinhaTex – Sistema de Gestão da Produção Têxtil</h2>
      <p>
        O LinhaTex é um software especializado em gestão da produção têxtil,
        desenvolvido para confecções, fábricas e indústrias do setor.
        Com o LinhaTex, é possível controlar etapas produtivas, equipes,
        indicadores e relatórios em tempo real.
      </p>
      <p class="footer-cnpj">62.912.102/0001-30</p>
    </div>

    <div class="footer-bottom">
      <p>© 2027 Linha Tex — Todos os direitos reservados.</p>
    </div>
  </footer>
</template>

<script>
export default {
  name: "FooterLanding",
};
</script>

<style scoped>
.footer {
  background: #0e3b2a;
  color: #fff;
  padding: 20px;
}

.footer-container {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 30px;
  max-width: 1200px;
  margin: 0 auto;
  align-items: start;
}

@media (max-width: 900px) {
  .footer-container {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (max-width: 520px) {
  .footer-container {
    grid-template-columns: 1fr;
  }
}

/* Links */
.footer-links h3,
.footer-contact h3,
.footer-social h3,
.footer-partners h3 {
  font-size: 1.2rem;
  margin-bottom: 12px;
  display: flex;
}
.footer-links ul {
  list-style: none;
  padding: 0;
  margin: 0;
}
.footer-links ul li {
  margin: 6px 0;
}
.footer-links ul li a {
  color: #ddd;
  text-decoration: none;
  transition: color 0.3s;
  display: flex;
}
.footer-links ul li a:hover {
  color: var(--verde-claro);
}

/* Contato */
.footer-contact p {
  margin: 6px 0;
  font-size: 0.95rem;
  display: flex;
}
.footer-contact .contact-link {
  color: #ddd;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  transition: color 0.3s;
}
.footer-contact .contact-link:hover {
  color: var(--verde-claro);
}

/* Redes sociais */
.footer-social .icons {
  display: flex;
  gap: 12px;
}
.footer-social .icons a {
  background: var(--verde-claro);
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  color: white;
  font-size: 1.2rem;
  text-decoration: none;
  transition: transform 0.3s, background 0.3s;
}
.footer-social .icons a:hover {
  transform: scale(1.1);
  background: #0f4d2a;
}

/* Parceiros */
.footer-partners .partner-logos {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 16px;
}
.footer-partners .partner-logo {
  display: block;
  width: auto;
  object-fit: contain;
  filter: drop-shadow(0 0 0.7px rgba(255, 255, 255, 0.9));
}
.footer-partners .partner-logo-inovativa {
  height: 28px;
}
.footer-partners .partner-logo-centelha {
  height: 80px;
}

/* Sobre */
.footer-about {
  max-width: 1200px;
  margin: 36px auto 10px;
  padding-top: 28px;
  border-top: 1px solid rgba(255, 255, 255, 0.15);
  text-align: center;
  font-size: 1rem;
  color: #fff;
}
.footer-about h2 {
  font-size: 1.15rem;
  margin-bottom: 8px;
}
.footer-about p {
  font-size: 0.9rem;
  line-height: 1.6;
  color: #d5ded8;
  max-width: 900px;
  margin: 0 auto;
}
.footer-about .footer-cnpj {
  font-size: 0.85rem;
  color: #b9c8bf;
  margin-top: 14px;
}

/* Bottom */
.footer-bottom {
  text-align: center;
  padding-top: 20px;
  border-top: 1px solid rgba(255, 255, 255, 0.2);
  margin-top: 20px;
}
.footer-bottom p {
  font-size: 0.85rem;
  color: #ccc;
}
</style>
