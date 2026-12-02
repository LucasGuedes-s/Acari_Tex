import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '../views/HomeView.vue'
import { useAuthStore } from '@/store/store'

const routes = [
  {
    path: '/',
    name: 'home',
    component: HomeView,
    meta: {
      title: 'Linha Tex'
    }
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    component: () => import('@/views/NotFound.vue')
  },
  {
    path: '/login',
    name: 'login',
    // route level code-splitting
    // this generates a separate chunk (about.[hash].js) for this route
    // which is lazy-loaded when the route is visited.
    component: () => import(/* webpackChunkName: "about" */ '../views/Login.vue'),
    meta: {
      title: 'Linha Tex'
    }
  },
  {
    path: '/dashboard',
    name: 'dashboard',
    // route level code-splitting
    // this generates a separate chunk (about.[hash].js) for this route
    // which is lazy-loaded when the route is visited.
    component: () => import(/* webpackChunkName: "about" */ '../views/DashboardView.vue'),
    meta: {
      title: 'Linha Tex'
    }
  },
  {
    path: '/adicionar-peca',
    name: 'Adicionar Peca',
    // route level code-splitting
    // this generates a separate chunk (about.[hash].js) for this route
    // which is lazy-loaded when the route is visited.
    component: () => import(/* webpackChunkName: "about" */ '../views/AdicionarPecaView.vue'),
    meta: {
      title: 'Linha Tex'
    }
  },
  {
    path: '/adicionar-profissional',
    name: 'Adicionar funcionario',
    // route level code-splitting
    // this generates a separate chunk (about.[hash].js) for this route
    // which is lazy-loaded when the route is visited.
    component: () => import(/* webpackChunkName: "about" */ '../views/AdicionarFuncionario.vue'),
    meta: {
      title: 'Linha Tex'
    }
  },
  {
    path: '/Producao',
    name: 'Estoque de tecidos',
    // route level code-splitting
    // this generates a separate chunk (about.[hash].js) for this route
    // which is lazy-loaded when the route is visited.
    component: () => import(/* webpackChunkName: "about" */ '../views/ProducaoView.vue'),
    meta: {
      title: 'Linha Tex'
    }
  },
  {
    path: '/producao-funcionarios',
    name: 'ProducaoFuncionarios',
    // route level code-splitting
    // this generates a separate chunk (about.[hash].js) for this route
    // which is lazy-loaded when the route is visited.
    component: () => import(/* webpackChunkName: "about" */ '../views/RegistroDeProducao.vue'),
  },
  {
    path: '/novo-funcionario/:cnpj', props: true, meta: { title: 'Cadastro de Funcionário' },
    name: 'Novo Funcionário',
    // route level code-splitting
    // this generates a separate chunk (about.[hash].js) for this route
    // which is lazy-loaded when the route is visited.
    component: () => import(/* webpackChunkName: "about" */ '../views/Funcionarioporempresa.vue'),
  },
  {
    path: '/slides-producao',
    name: 'Slides Produção',
    component: () => import(/* webpackChunkName: "about" */ '../views/SlidesProducaoView.vue'),
    meta: {
      title: 'Linha Tex'
    }
  },
  {
    path: '/etapas',
    name: 'etapas',
    // route level code-splitting
    // this generates a separate chunk (about.[hash].js) for this route
    // which is lazy-loaded when the route is visited.
    component: () => import(/* webpackChunkName: "about" */ '../views/EtapasEmpresaView.vue'),
    meta: {
      title: 'Linha Tex'
    }
  },
  {
    path: '/duvidas',
    name: 'duvidas',
    // route level code-splitting
    // this generates a separate chunk (about.[hash].js) for this route
    // which is lazy-loaded when the route is visited.
    component: () => import(/* webpackChunkName: "about" */ '../views/FaqDuvidas.vue'),
    meta: {
      title: 'Linha Tex'
    }
  },
  {
    path: '/solicitar/alterar-senha',
    name: 'alterarSenhaUser',
    props: true,
    // route level code-splitting
    // this generates a separate chunk (about.[hash].js) for this route
    // which is lazy-loaded when the route is visited.
    component: () => import(/* webpackChunkName: "about" */ '../views/AlterarSenha.vue'),
    meta: {
      title: 'Linha Tex'
    }
  },
  {
    path: '/alterar-senha',
    name: 'alterarSenha',
    props: true,
    // route level code-splitting
    // this generates a separate chunk (about.[hash].js) for this route
    // which is lazy-loaded when the route is visited.
    component: () => import(/* webpackChunkName: "about" */ '../views/AlterarSenhaView.vue'),
    meta: {
      title: 'Linha Tex'
    }
  },
  {
    path: '/MinhaEquipe',
    name: 'Minha equipe',
    // route level code-splitting
    // this generates a separate chunk (about.[hash].js) for this route
    // which is lazy-loaded when the route is visited.
    component: () => import(/* webpackChunkName: "about" */ '../views/EquipeView.vue'),
    meta: {
      title: 'Linha Tex'
    }
  },
  {
    path: '/equipe/profissional/:id',
    name: 'analiseProfissional',
    // route level code-splitting
    // this generates a separate chunk (about.[hash].js) for this route
    // which is lazy-loaded when the route is visited.
    props: true,
    component: () => import(/* webpackChunkName: "analiseProfissional" */ '../views/AnaliseProfissionalView.vue'),
    meta: {
      title: 'Linha Tex'
    }
  },
  {
    path: '/relatorios',
    name: 'Relatórios',
    // route level code-splitting
    // this generates a separate chunk (about.[hash].js) for this route
    // which is lazy-loaded when the route is visited.
    component: () => import(/* webpackChunkName: "about" */ '../views/RelatoriosView.vue'),
    meta: {
      title: 'Linha Tex'
    }
  },
  {
    path: '/ordens-producao',
    name: 'Ordens de Produção',
    component: () => import('../views/OrdensProducaoView.vue'),
    meta: {
      title: 'Linha Tex'
    }
  },
  {
    path: '/inteligencia-produtiva',
    name: 'Inteligência Produtiva',
    // route level code-splitting
    // this generates a separate chunk (inteligenciaProdutiva.[hash].js)
    component: () => import(/* webpackChunkName: "inteligenciaProdutiva" */ '../views/InteligenciaProdutivaView.vue'),
    meta: {
      title: 'Linha Tex'
    }
  },
  {
    path: '/pecas/:id',
    name: 'Estatísticas',
    // route level code-splitting
    // this generates a separate chunk (about.[hash].js) for this route
    // which is lazy-loaded when the route is visited.
    component: () => import(/* webpackChunkName: "about" */ '../views/EstatisticaPorPecaView.vue'),
    meta: {
      title: 'Linha Tex'
    }
  },
  {
    path: '/nao-autorizado',
    name: 'NaoAutorizado',
    // route level code-splitting
    // this generates a separate chunk (about.[hash].js) for this route
    // which is lazy-loaded when the route is visited.
    component: () => import(/* webpackChunkName: "about" */ '../views/NaoAutorizado.vue'),
    meta: {
      title: 'Linha Tex'
    }
  },
  {
    path: '/minha-equipe',
    name: 'minhaEquipe',
    // route level code-splitting
    // this generates a separate chunk (about.[hash].js) for this route
    // which is lazy-loaded when the route is visited.
    component: () => import(/* webpackChunkName: "about" */ '../views/MinhaEquipeview.vue'),
    meta: {
      title: 'Linha Tex'
    }
  },
  {
    path: '/financeiro',
    name: 'financeiro',
    // route level code-splitting
    // this generates a separate chunk (about.[hash].js) for this route
    // which is lazy-loaded when the route is visited.
    component: () => import(/* webpackChunkName: "about" */ '../views/FinanceiroFabricaView.vue')

  },
    {
    path: '/eficiencia',
    name: 'eficiencia',
    // route level code-splitting
    // this generates a separate chunk (about.[hash].js) for this route
    // which is lazy-loaded when the route is visited.
    component: () => import(/* webpackChunkName: "about" */ '../views/ChatBootView.vue')

  },
  {
    path: '/tempo-producao/:emailFuncionario',
    name: 'tempoProducao',
    // route level code-splitting
    // this generates a separate chunk (about.[hash].js) for this route
    // which is lazy-loaded when the route is visited.
    component: () => import(/* webpackChunkName: "about" */ '../views/TempodeProducao.vue'),
    meta: {
      title: 'Linha Tex'
    }
  },
    {
    path: '/configuracoes',
    name: 'configuracoes-empresa',
    // route level code-splitting
    // this generates a separate chunk (about.[hash].js) for this route
    // which is lazy-loaded when the route is visited.
    component: () => import(/* webpackChunkName: "about" */ '../views/ConfiguracoesEmpresaView.vue'),
    meta: {
      title: 'Linha Tex'
    }
  },
  {
    path: '/cyclecount',
    name: 'cyclecount',
    // route level code-splitting
    // this generates a separate chunk (about.[hash].js) for this route
    // which is lazy-loaded when the route is visited.
    component: () => import(/* webpackChunkName: "cyclecount" */ '../views/CycleCount.vue'),
    meta: {
      title: 'Linha Tex'
    }
  },
  {
    path: '/admin',
    name: 'admin',
    component: () => import('../views/AdminView.vue'),
    meta: {
      title: 'Linha Tex',
      requiresSuperAdmin: true
    },
  },
  {
    path: '/comercial',
    name: 'comercial',
    component: () => import('../views/ComercialView.vue'),
    meta: {
      title: 'Comercial',
      requiresComercial: true
    }
  },
]

const router = createRouter({
  history: createWebHistory(process.env.BASE_URL),
  routes
})

const ROTAS_PUBLICAS = ['/', '/login', '/duvidas', '/solicitar/alterar-senha', '/alterar-senha', '/nao-autorizado'];

router.beforeEach((to) => {
  const authStore = useAuthStore();

  // Garante que o estado persistido seja reidratado e validado quanto à expiração
  if (!authStore.token && localStorage.getItem('token')) {
    authStore.carregarDadosPersistidos();
  }

  const ehRotaPublica = ROTAS_PUBLICAS.includes(to.path) || to.path.startsWith('/novo-funcionario/');

  if (!ehRotaPublica && authStore.naoautenticado) {
    return '/login';
  }

  if (!to.meta.requiresSuperAdmin && !to.meta.requiresComercial) {
    return true;
  }

  const u = authStore.pegar_usuario;

  if (to.meta.requiresSuperAdmin) {
    return u?.superAdmin ? true : '/nao-autorizado';
  }

  if (to.meta.requiresComercial) {
    return (u?.comercial || u?.superAdmin)
      ? true
      : '/nao-autorizado';
  }
});

export default router;