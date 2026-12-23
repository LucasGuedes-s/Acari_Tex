import { defineStore } from 'pinia';
import router from '@/router';
import AlertaConfirmacao from '@/services/alertaConfirmacao';

let expiracaoTimerId = null;

/**
 * Extrai o timestamp de expiração (em milissegundos) do payload do JWT.
 */
function obterExpiracaoMs(token) {
  if (!token) return null;
  try {
    const tokenLimpo = token.replace(/^Bearer\s+/i, '');
    const payloadBase64 = tokenLimpo.split('.')[1];
    if (!payloadBase64) return null;

    // Converte Base64URL para Base64 padrão
    const base64 = payloadBase64.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );

    const { exp } = JSON.parse(jsonPayload);
    return exp ? exp * 1000 : null;
  } catch (e) {
    return null;
  }
}

export const useAuthStore = defineStore('auth', {
  state: () => ({
    token: null,
    usuario: null,
  }),
  actions: {
    agendarExpiracao(token) {
      if (expiracaoTimerId) {
        clearTimeout(expiracaoTimerId);
        expiracaoTimerId = null;
      }

      const expMs = obterExpiracaoMs(token);
      if (!expMs) return;

      const tempoRestante = expMs - Date.now();

      if (tempoRestante <= 0) {
        this.expirarSessaoImediatamente();
        return;
      }

      // Garante que não ultrapasse o limite máximo de 32 bits do setTimeout (~24.8 dias)
      const delay = Math.min(tempoRestante, 2147483647);

      expiracaoTimerId = setTimeout(() => {
        this.expirarSessaoImediatamente();
      }, delay);
    },

    expirarSessaoImediatamente() {
      const estavaLogado = Boolean(this.token || localStorage.getItem('token'));
      this.clearAuthData();

      if (router.currentRoute.value.path !== '/login') {
        router.push('/login');
        if (estavaLogado) {
          AlertaConfirmacao.fire({
            toast: true,
            position: 'top-end',
            icon: 'info',
            title: 'Sua sessão expirou. Faça login novamente.',
            showConfirmButton: false,
            timer: 4000,
          });
        }
      }
    },

    setToken(token) {
      this.token = token;
      localStorage.setItem('token', token);
      this.agendarExpiracao(token);
    },

    setUsuario(usuario) {
      this.usuario = usuario;
      localStorage.setItem('usuario', JSON.stringify(usuario));
    },

    carregarDadosPersistidos() {
      const tokenPersistido = localStorage.getItem('token');
      const usuarioPersistido = localStorage.getItem('usuario');

      if (tokenPersistido) {
        const expMs = obterExpiracaoMs(tokenPersistido);
        if (expMs && expMs <= Date.now()) {
          // Token já virou o dia enquanto a aba estava fechada
          this.clearAuthData();
          return;
        }
        this.token = tokenPersistido;
        this.agendarExpiracao(tokenPersistido);
      }

      if (usuarioPersistido && this.token) {
        this.usuario = JSON.parse(usuarioPersistido);
      }
    },

    clearAuthData() {
      if (expiracaoTimerId) {
        clearTimeout(expiracaoTimerId);
        expiracaoTimerId = null;
      }
      this.usuario = null;
      this.token = null;
      localStorage.removeItem('token');
      localStorage.removeItem('usuario');
    },

    logout() {
      this.clearAuthData();
      if (router.currentRoute.value.path !== '/login') {
        router.push('/login');
      }
    },
  },
  getters: {
    naoautenticado(state) {
      return state.token === null;
    },
    pegar_token(state) {
      return state.token;
    },
    pegar_usuario(state) {
      return state.usuario;
    },
  },
});