<template>
  <div>
    <!-- Navbar (hamburguer + user) -->
    <nav class="mobile-navbar d-flex justify-content-between align-items-center p-2">
      <button class="btn btn-outline-secondary" @click="isMinimized = !isMinimized">
        <i class="bi bi-list"></i>
      </button>
      <NavBarUser class="ms-2" />
    </nav>

    <!-- Sidebar -->
    <div v-if="usuario" :class="['sidebar', { minimized: isMinimized, 'mobile-open': isMinimized }]">
      <div class="menu">
        <div @click="irPara()">
          <img class="icon-logo"
            :src="require('@/assets/Logo.png')"
            :class="{ 'logo-minimized': isMinimized }"
            alt="Logo">
        </div>

        <div class="list-group">
          <div class="list-group-item" @click="toggleSidebar">
            <router-link to="/dashboard" class="d-flex align-items-center text-reset" exact-active-class="ativo">
              <i class="bi bi-house-up icon"></i>
              <span>Dashboard</span>
            </router-link>
          </div>
          <div class="list-group-item" @click="toggleSidebar">
            <router-link to="/MinhaEquipe" class="d-flex align-items-center text-reset" exact-active-class="ativo">
              <i class="bi bi-people icon"></i>
              <span>Funcionários</span>
            </router-link>
          </div>
          <!-- <div class="list-group-item" @click="toggleSidebar">
            <router-link to="/eficiencia" class="d-flex align-items-center text-reset" exact-active-class="ativo">
              <i class="bi bi-robot icon"></i>
              <span>Chatbot</span>
            </router-link>
          </div> -->
          <div class="list-group-item" @click="toggleSidebar">
            <router-link to="/producao-funcionarios" class="d-flex align-items-center text-reset" exact-active-class="ativo">
              <i class="bi bi-clipboard2-plus icon"></i>
              <span>Registrar Prod.</span>
            </router-link>
          </div>
          <div class="list-group-item" @click="toggleSidebar">
            <router-link to="/Producao" class="d-flex align-items-center text-reset" exact-active-class="ativo">
              <i class="bi bi-bar-chart icon"></i>
              <span>Produção geral</span>
            </router-link>
          </div>
          <div class="list-group-item" @click="toggleSidebar">
            <router-link to="/adicionar-peca" class="d-flex align-items-center text-reset" exact-active-class="ativo">
              <i class="bi bi-plus-circle icon"></i>
              <span>Adicionar OP</span>
            </router-link>
          </div>

          <div class="list-group-item" @click="toggleSidebar">
              <router-link
                  to="/ordens-producao"
                  class="d-flex align-items-center text-reset"
                  exact-active-class="ativo"
              >
                  <i class="bi bi-list-check icon"></i>
                  <span>Ordens de Produção</span>
              </router-link>
          </div>

          <div class="list-group-item" @click="toggleSidebar">
            <router-link to="/etapas" class="d-flex align-items-center text-reset" exact-active-class="ativo">
              <i class="bi bi-grid-1x2 icon"></i>
              <span>Etapas</span>
            </router-link>
          </div>

          <!-- <div class="list-group-item" @click="toggleSidebar">
            <router-link to="/cyclecount" class="d-flex align-items-center text-reset" exact-active-class="ativo">
              <i class="bi bi-camera-video icon"></i>
              <span>CycleCount</span>
            </router-link>
          </div> -->

          <!-- <div class="list-group-item" @click="toggleSidebar" v-if="usuario.permissoes === 1 && usuario.funcoes === 'Administrador'">
            <router-link to="/financeiro" class="d-flex align-items-center text-reset" exact-active-class="ativo">
              <i class="bi bi-cash-coin icon"></i>
              <span>Financeiro</span>
            </router-link>
          </div> -->

          <div class="list-group-item" @click="toggleSidebar">
            <router-link to="/relatorios" class="d-flex align-items-center text-reset" exact-active-class="ativo">
              <i class="bi bi-clipboard-data icon"></i>
              <span>Relatórios</span>
            </router-link>
          </div>

          <!-- <div class="list-group-item" @click="toggleSidebar">
            <router-link to="/inteligencia-produtiva" class="d-flex align-items-center text-reset" exact-active-class="ativo">
              <i class="bi bi-lightbulb icon"></i>
              <span>Inteligência Prod.</span>
            </router-link>
          </div> -->

          <div class="list-group-item" @click="toggleSidebar">
            <router-link to="/duvidas" class="d-flex align-items-center text-reset" exact-active-class="ativo">
              <i class="bi bi-question-circle icon"></i>
              <span>Dúvidas</span>
            </router-link>
          </div>

          <div class="list-group-item" v-if="usuario.permissoes === 1 && usuario.funcoes === 'Administrador'" @click="toggleSidebar">
            <router-link to="/configuracoes" class="d-flex align-items-center text-reset" exact-active-class="ativo">
              <i class="bi bi-gear icon"></i>
              <span>Configurações</span>
            </router-link>
          </div>

          <div class="list-group-item" v-if="usuario.superAdmin" @click="toggleSidebar">
            <router-link to="/admin" class="d-flex align-items-center text-reset" exact-active-class="ativo">
              <i class="bi bi-gear icon"></i>
              <span>Controle Interno</span>
            </router-link>
          </div>

          <div
            class="list-group-item"
            v-if="usuario.comercial || usuario.superAdmin"
            @click="toggleSidebar"
          >
            <router-link
              to="/comercial"
              class="d-flex align-items-center text-reset"
              exact-active-class="ativo"
            >
              <i class="bi bi-briefcase icon"></i>
              <span>Comercial</span>
            </router-link>
          </div>
        </div>
      </div>

      <!-- Sair sempre fixo no rodapé, fora do fluxo dos itens principais -->
      <div class="list-group menu-footer">
        <div class="list-group-item" @click="toggleSidebar">
          <router-link to="/login" class="d-flex align-items-center text-reset" exact-active-class="ativo">
            <i class="bi bi-box-arrow-left icon"></i>
            <span>Sair</span>
          </router-link>
        </div>
      </div>
    </div>
    <NotificacoesProd />
    <!-- Overlay mobile/tablet -->
    <div v-if="isMinimized" class="overlay" @click="isMinimized = false"></div>
  </div>
</template>

<script>
import router from '@/router';
import NavBarUser from './NavBarUser.vue';
import NotificacoesProd from './NotificacoesProd.vue';
import { useAuthStore } from '@/store/store';
export default {
  name: 'Sidebar-menu',
  data() {
    return {
      isMinimized: false,
    };
  },
  setup() {
    const store = useAuthStore();
    const usuario = store.pegar_usuario;
    return { store, usuario };
  },
  components: {
    NavBarUser,
    NotificacoesProd
  },
  methods: {
    toggleSidebar() {
      if (window.innerWidth <= 992) { // agora também pega tablet
        this.isMinimized = !this.isMinimized;
      }
    },
    irPara(){
      router.push('/dashboard')
    },
    verificarAutenticacao() {
      const token = this.store.pegar_token;
      const usuario = this.store.pegar_usuario;

      if (!token || !usuario || usuario.permissoes === null) {
        console.warn('Usuário não autenticado. Redirecionando...');
        router.push('/'); // redireciona para login
      }
    },
  },
  mounted() {
    this.verificarAutenticacao();
  }
};
</script>
<style scoped>
.ativo {
  background-color: #f2f4f7;
  color: #2b2b2b !important;
  border-left: 4px solid var(--verde-escuro);
  font-weight: 500;
  border-radius: 0 8px 8px 0;
  padding-left: 10px;
}

.ativo i {
  color: var(--verde-escuro) !important;
}

.icon-logo {
  margin-top: 20px;
  margin-bottom: 20px;
  padding: 5px;
  width: 150px;
}

.sidebar {
  position: fixed;
  left: 0;
  top: 0;
  bottom: 0;
  background-color: #ffffff;
  width: 200px;
  display: flex;
  flex-direction: column;
  transition: width 0.3s;
  /* Bordas arredondadas apenas do lado direito, já que o sidebar
     ocupa 100% da altura da tela e fica colado na borda esquerda */
  border-top-right-radius: 16px;
  border-bottom-right-radius: 16px;
  box-shadow: 2px 0 14px rgba(0, 0, 0, 0.06);
  overflow: hidden;
}

.btn {
  background-color: var(--verde-escuro);
}

.minimized {
  width: 80px;
}

.logo-minimized {
  width: 80px;
}

.icon {
  font-size: 1.5em;
  margin-right: 10px;
}

/* Área rolável com os itens principais do menu */
.menu {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
}

/* Bloco fixo do "Sair", sempre empurrado para o rodapé */
.menu-footer {
  margin-top: auto;
  padding-bottom: 12px;
}

.sidebar .list-group-item {
  padding: 10px 20px;
  border: none;
  margin-left: 10px;
  color: #616161;
  cursor: pointer;
  border-radius: 8px 0 0 8px;
  transition: background-color 0.25s ease, color 0.25s ease;
}

.sidebar .list-group-item:hover {
  color: rgb(41, 41, 41);
  background-color: #f7f8fa;
}

a {
  text-decoration: none;
}

.mobile-navbar {
  display: none;
  background-color: #fff;
  border-bottom: 1px solid #ddd;
  z-index: 1100;
}

.overlay {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: rgba(0, 0, 0, 0.3);
  z-index: 900;
}
/* 📱 + 📟 Celular e Tablet */
@media screen and (max-width: 1025px) {
  .mobile-navbar {
    display: flex;
  }

  .sidebar {
    position: fixed;
    top: 0;
    left: -250px;
    width: 250px;
    height: 100%;
    transition: all 0.3s;
    z-index: 1001;
  }

  .mobile-open {
    left: 0;
  }

  .icon-logo {
    display: flex;
    margin-left: 15px;
    width: 150px;
  }

  .overlay {
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(0, 0, 0, 0.3);
    z-index: 1000;
  }
}

@media screen and (min-width: 993px) {
  .mobile-navbar {
    display: none !important;
  }

  .sidebar {
    left: 0 !important;
    width: 200px;
    position: fixed;
  }
}

</style>