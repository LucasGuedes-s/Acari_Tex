<template>
  <div class="login-page">
    <div class="login-card">
      <!-- Coluna esquerda: formulário -->
      <div class="login-left">
        <router-link to="/" class="brand" aria-label="LinhaTex — página inicial">
          <img src="/img/Logo.png" alt="LinhaTex" class="brand-logo" />
        </router-link>

        <div class="form-center">
          <form class="login-form" @submit.prevent="getlogin">
            <h2 class="title">Bem-vindo de volta</h2>
            <p class="subtitle">Entre com seu e-mail e senha para acessar sua conta.</p>

            <div class="form-group">
              <label for="username">E-mail</label>
              <input
                type="text"
                id="username"
                v-model="email"
                autocomplete="username"
                placeholder="voce@suaconfeccao.com.br"
              />
            </div>

            <div class="form-group">
              <label for="password">Senha</label>
              <div class="input-senha">
                <input
                  :type="mostrarSenha ? 'text' : 'password'"
                  id="password"
                  v-model="password"
                  autocomplete="current-password"
                  placeholder="Digite sua senha"
                />
                <button
                  type="button"
                  class="toggle-senha"
                  :aria-label="mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'"
                  @click="mostrarSenha = !mostrarSenha"
                >
                  <i class="bi" :class="mostrarSenha ? 'bi-eye-slash' : 'bi-eye'" aria-hidden="true"></i>
                </button>
              </div>
            </div>

            <div class="form-links">
              <router-link to="/solicitar/alterar-senha" class="link-esqueceu">Esqueceu sua senha?</router-link>
            </div>

            <button type="submit" class="btn-login">Entrar</button>
          </form>
        </div>

        <div class="login-foot">
          <span>© 2027 Linha Tex — Todos os direitos reservados.</span>
          <router-link to="/" class="foot-link">Voltar ao site</router-link>
        </div>
      </div>

      <!-- Coluna direita: destaque -->
      <div class="login-right">
        <div class="right-glow right-glow-a" aria-hidden="true"></div>
        <div class="right-glow right-glow-b" aria-hidden="true"></div>

        <div class="right-content">
          <span class="badge">LinhaTex</span>
          <h1 class="right-title">
            Gestão inteligente da sua <span class="hl">produção têxtil</span>.
          </h1>
          <p class="right-lead">
            Acompanhe as etapas, equipes e resultados da sua fábrica em tempo real.
          </p>

          <div class="demo-wrap" aria-hidden="true">
            <div class="demo-card">
              <div class="demo-top">
                <span class="demo-title">Painel de produção</span>
                <span class="demo-live">Ao vivo</span>
              </div>

              <div class="demo-metrics">
                <div class="metric">
                  <small>Eficiência geral</small>
                  <strong>64,77%</strong>
                  <span class="metric-up">+6,4 p.p.</span>
                </div>
                <div class="metric">
                  <small>Peças produzidas</small>
                  <strong>6.248</strong>
                  <span class="metric-up">hoje</span>
                </div>
                <div class="metric">
                  <small>Etapas ativas</small>
                  <strong>14</strong>
                  <span class="metric-up">em andamento</span>
                </div>
              </div>

              <div class="demo-chart">
                <div class="chart-head">
                  <span>Produção por etapa</span>
                  <span class="chart-period">Semana</span>
                </div>
                <div class="chart-bars">
                  <span style="--h: 46%"></span>
                  <span style="--h: 68%"></span>
                  <span style="--h: 58%"></span>
                  <span style="--h: 92%"></span>
                  <span style="--h: 74%"></span>
                  <span style="--h: 84%"></span>
                  <span style="--h: 62%"></span>
                </div>
              </div>
            </div>

            <div class="demo-float">
              <span class="float-title">Meta do dia</span>
              <strong>82%</strong>
              <div class="float-bar"><i></i></div>
              <span class="float-sub">Faltam 18% para bater a meta</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import router from "@/router";
import AlertaConfirmacao from "@/services/alertaConfirmacao";
import { useAuthStore } from "@/store/store.js";
import api from "@/Axios";

export default {
  name: "TelaLogin",
  data() {
    return {
      email: "",
      password: "",
      mostrarSenha: false,
    };
  },

  mounted() {
    const store = useAuthStore();
    store.logout();
    return store;
  },
  methods: {
    async getlogin() {
      try {
        const response = await api.post("/user/login", {
          usuario: {
            email: this.email,
            senha: this.password,
          },
        });

        const authStore = useAuthStore();
        authStore.setToken(response.data.token);
        authStore.setUsuario(response.data.usuario);
        router.push("/Dashboard");
      } catch (error) {
        console.error(error);
        AlertaConfirmacao.fire({
          icon: "error",
          title: "E-mail ou senha incorretos",
          timer: 4000,
        });
      }
    },
  },
};
</script>

<style scoped>
.login-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  box-sizing: border-box;
  background: #bfe3cd;
  position: relative;
  overflow: hidden;
  --verde-escuro: #0d3927;
  --verde-medio: #145a32;
  --verde-claro: #1c5a3a;
  --lilas: #e5defc;
  --creme: #f3efe6;
  --lima: #dcf58c;
}

.login-card {
  width: 100%;
  max-width: 1240px;
  min-height: min(780px, calc(100vh - 48px));
  display: grid;
  grid-template-columns: 1fr 1.05fr;
  background: #fff;
  border-radius: 26px;
  box-shadow: 0 24px 60px rgba(13, 57, 39, 0.16);
  overflow: hidden;
  text-align: left;
  animation: fadeIn 0.5s ease-in-out;
}

/* ---------- Coluna esquerda ---------- */
.login-left {
  display: flex;
  flex-direction: column;
  padding: 36px 40px 28px;
  box-sizing: border-box;
  background: #fff;
}

.brand {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  text-decoration: none;
}

.brand-logo {
  height: 46px;
  width: auto;
  display: block;
}

.form-center {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 0;
}

.login-form {
  width: 100%;
  max-width: 400px;
}

.title {
  font-size: 30px;
  font-weight: 800;
  line-height: 1.15;
  color: var(--verde-escuro);
  margin: 0 0 8px;
  text-align: center;
  letter-spacing: -0.01em;
}

.subtitle {
  font-size: 14px;
  line-height: 1.5;
  color: #60706a;
  margin: 0 0 28px;
  text-align: center;
}

.form-group {
  margin-bottom: 18px;
}

.form-group label {
  display: block;
  margin-bottom: 7px;
  font-size: 14px;
  font-weight: 600;
  color: #1f3329;
}

.form-group input {
  width: 100%;
  box-sizing: border-box;
  padding: 13px 14px;
  font-family: inherit;
  font-size: 15px;
  color: #1f3329;
  background: #fbfcfa;
  border: 1px solid #d5e0d8;
  border-radius: 10px;
  outline: none;
  transition: border-color 0.2s, box-shadow 0.2s, background 0.2s;
}

.form-group input::placeholder {
  color: #9aa8a0;
}

.form-group input:focus {
  background: #fff;
  border-color: var(--verde-medio);
  box-shadow: 0 0 0 3px rgba(20, 90, 50, 0.12);
}

.input-senha {
  position: relative;
}

.input-senha input {
  padding-right: 46px;
}

.toggle-senha {
  position: absolute;
  top: 50%;
  right: 8px;
  transform: translateY(-50%);
  width: 34px;
  height: 34px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #60706a;
  font-size: 17px;
  cursor: pointer;
  transition: color 0.2s, background 0.2s;
}

.toggle-senha:hover {
  color: var(--verde-medio);
  background: #eef5f0;
}

.toggle-senha:focus-visible {
  outline: 2px solid rgba(20, 90, 50, 0.4);
  outline-offset: 2px;
}

.form-links {
  display: flex;
  justify-content: flex-end;
  margin: -4px 0 20px;
}

.link-esqueceu {
  font-size: 14px;
  font-weight: 600;
  color: var(--verde-medio);
  text-decoration: none;
}

.link-esqueceu:hover {
  color: var(--verde-escuro);
  text-decoration: underline;
}

.btn-login {
  width: 100%;
  padding: 15px;
  background: var(--verde-medio);
  color: #fff;
  border: none;
  border-radius: 999px;
  cursor: pointer;
  font-family: inherit;
  font-weight: 700;
  font-size: 16px;
  box-shadow: 0 10px 24px rgba(13, 57, 39, 0.22);
  transition: background 0.2s, transform 0.2s, box-shadow 0.2s;
}

.btn-login:hover {
  background: var(--verde-escuro);
  transform: translateY(-2px);
  box-shadow: 0 14px 28px rgba(13, 57, 39, 0.3);
}

.btn-login:active {
  transform: scale(0.98);
}

.btn-login:focus-visible {
  outline: 3px solid rgba(20, 90, 50, 0.35);
  outline-offset: 3px;
}

.login-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  font-size: 12.5px;
  color: #7d8c85;
}

.foot-link {
  color: var(--verde-medio);
  font-weight: 600;
  text-decoration: none;
}

.foot-link:hover {
  color: var(--verde-escuro);
  text-decoration: underline;
}

/* ---------- Coluna direita ---------- */
.login-right {
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  margin: 12px 12px 12px 0;
  border-radius: 20px;
  background: #0e3b2a;
  color: #fff;
  padding: 48px 44px;
  box-sizing: border-box;
}

.right-glow {
  position: absolute;
  border-radius: 50%;
  pointer-events: none;
}

.right-glow-a {
  width: 520px;
  height: 520px;
  top: -220px;
  right: -160px;
  background: radial-gradient(circle, rgba(220, 245, 140, 0.22), rgba(220, 245, 140, 0) 68%);
}

.right-glow-b {
  width: 560px;
  height: 560px;
  bottom: -260px;
  left: -200px;
  background: radial-gradient(circle, rgba(229, 222, 252, 0.18), rgba(229, 222, 252, 0) 68%);
}

.right-content {
  position: relative;
  z-index: 1;
  width: 100%;
}

.badge {
  display: inline-block;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--verde-medio);
  background: var(--lima);
  border-radius: 999px;
  padding: 6px 14px;
  margin-bottom: 16px;
}

.right-title {
  font-size: clamp(1.7rem, 2.6vw, 2.35rem);
  font-weight: 800;
  line-height: 1.18;
  margin: 0 0 14px;
  letter-spacing: -0.01em;
}

.hl {
  display: inline-block;
  padding: 0 0.25em;
  border-radius: 8px;
  background: var(--lima);
  color: var(--verde-escuro);
  line-height: 1.2;
}

.right-lead {
  font-size: 0.98rem;
  line-height: 1.55;
  color: rgba(255, 255, 255, 0.8);
  margin: 0 0 30px;
  max-width: 420px;
}

/* Mock do painel */
.demo-wrap {
  position: relative;
  max-width: 440px;
  padding-bottom: 34px;
}

.demo-card {
  background: #fff;
  color: var(--verde-escuro);
  border-radius: 18px;
  padding: 18px;
  box-shadow: 0 22px 40px rgba(0, 0, 0, 0.28);
}

.demo-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}

.demo-title {
  font-size: 0.86rem;
  font-weight: 700;
}

.demo-live {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.7rem;
  font-weight: 600;
  color: var(--verde-medio);
}

.demo-live::before {
  content: "";
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #1f9d55;
}

.demo-metrics {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  margin-bottom: 12px;
}

.metric {
  background: var(--creme);
  border-radius: 10px;
  padding: 10px 8px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.metric small {
  font-size: 0.64rem;
  line-height: 1.25;
  color: #6a7a70;
}

.metric strong {
  font-size: 1rem;
  font-weight: 800;
}

.metric-up {
  font-size: 0.62rem;
  font-weight: 700;
  color: #1b7a43;
}

.demo-chart {
  background: #f7faf5;
  border: 1px solid #e3ece5;
  border-radius: 12px;
  padding: 12px 12px 10px;
}

.chart-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.74rem;
  font-weight: 700;
  margin-bottom: 10px;
}

.chart-period {
  font-size: 0.64rem;
  font-weight: 600;
  color: #6a7a70;
  background: #fff;
  border: 1px solid #dbe7df;
  border-radius: 999px;
  padding: 2px 8px;
}

.chart-bars {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  height: 86px;
}

.chart-bars span {
  flex: 1;
  height: var(--h);
  border-radius: 6px 6px 3px 3px;
  background: linear-gradient(180deg, #1f9d55, #145a32);
  opacity: 0.9;
}

.chart-bars span:nth-child(even) {
  background: linear-gradient(180deg, #b9a7ec, #8f78d6);
}

.demo-float {
  position: absolute;
  right: -12px;
  bottom: 0;
  width: 190px;
  background: #fff;
  color: var(--verde-escuro);
  border-radius: 14px;
  padding: 12px 14px;
  box-shadow: 0 18px 34px rgba(0, 0, 0, 0.26);
  display: flex;
  flex-direction: column;
  gap: 4px;
  transform: rotate(-1.5deg);
}

.float-title {
  font-size: 0.68rem;
  font-weight: 600;
  color: #6a7a70;
}

.demo-float strong {
  font-size: 1.35rem;
  font-weight: 800;
  line-height: 1;
}

.float-bar {
  height: 7px;
  border-radius: 999px;
  background: #eef2ec;
  overflow: hidden;
  margin: 4px 0 2px;
}

.float-bar i {
  display: block;
  width: 82%;
  height: 100%;
  border-radius: 999px;
  background: var(--lima);
  box-shadow: inset 0 0 0 1px rgba(13, 57, 39, 0.12);
}

.float-sub {
  font-size: 0.62rem;
  color: #6a7a70;
}

/* Animação */
@keyframes fadeIn {
  from {
    opacity: 0;
    transform: translateY(16px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

/* Responsivo */
@media (max-width: 1024px) {
  .login-card {
    grid-template-columns: 1fr;
    max-width: 560px;
    min-height: 0;
  }

  .login-right {
    display: none;
  }

  .login-left {
    padding: 32px 28px 24px;
  }
}

@media (max-width: 480px) {
  .login-page {
    padding: 12px;
  }

  .login-card {
    border-radius: 20px;
  }

  .login-left {
    padding: 24px 20px 20px;
  }

  .brand-logo {
    height: 38px;
  }

  .title {
    font-size: 24px;
  }

  .form-center {
    padding: 20px 0;
  }

  .login-foot {
    justify-content: center;
    text-align: center;
  }
}
</style>
