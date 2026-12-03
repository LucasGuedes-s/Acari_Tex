<template>
  <div>
    <div>
      <SidebarNav style="z-index: 1" />
    </div>
    <carregandoTela v-if="loading" />
    <main v-else class="content-wrapper flex-grow-1">
      <div class="container-fluid my-4 mt-md-4 mt-3">

        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div>
            <h4 class="mb-0">Produção Geral</h4>
            <small class="text-muted">{{ totalOps }} OPs · {{ totalPecas }} peças</small>
          </div>

          <div class="btn-group" role="group">
            <button type="button" class="btn" :class="visao === 'quadro' ? 'btn-visao-ativa' : 'btn-visao'"
              @click="visao = 'quadro'">
              <i class="bi bi-kanban me-1"></i>Quadro
            </button>
            <button type="button" class="btn" :class="visao === 'lista' ? 'btn-visao-ativa' : 'btn-visao'"
              @click="visao = 'lista'">
              <i class="bi bi-list-check me-1"></i>Lista
            </button>
          </div>
        </div>

        <section class="row justify-content-center text-center">
          <div class="d-block d-md-none col-6 mb-3">
            <DashboardCard icon="bi-kanban" title="Não iniciadas" :subcount="pecasNaoIniciadas.op"
              :count="pecasNaoIniciadas.pecas" class="bg-light-pink" />
          </div>
          <div class="d-block d-md-none col-6 mb-3">
            <DashboardCard icon="bi-graph-up-arrow" title="Em andamento" :subcount="pecasEmProgresso.op"
              :count="pecasEmProgresso.pecas" class="bg-light-blue" />
          </div>
          <div class="d-block d-md-none col-6 mb-3">
            <DashboardCard icon="bi-truck" title="Aguardando coleta" :subcount="pecasColeta.op"
              :count="pecasColeta.pecas" class="bg-green" />
          </div>
          <div class="d-block d-md-none col-6 mb-3">
            <DashboardCard icon="bi-check-circle" title="Concluídas" :subcount="pecasConcluidas.op"
              :count="pecasConcluidas.pecas" class="bg-light-green" />
          </div>

          <DashboardCard class="d-none d-md-block bg-light-pink" icon="bi-kanban" title="Peças não iniciadas"
            :subcount="pecasNaoIniciadas.op" :count="pecasNaoIniciadas.pecas" />
          <DashboardCard class="d-none d-md-block bg-light-blue" icon="bi-graph-up-arrow" title="Em andamento"
            :subcount="pecasEmProgresso.op" :count="pecasEmProgresso.pecas" />
          <DashboardCard class="d-none d-md-block bg-green" icon="bi-truck" title="Aguardando coleta"
            :subcount="pecasColeta.op" :count="pecasColeta.pecas" />
          <DashboardCard class="d-none d-md-block bg-light-green" icon="bi-check-circle" title="Concluídas"
            :subcount="pecasConcluidas.op" :count="pecasConcluidas.pecas" />
        </section>

        <!-- QUADRO -->
        <div v-if="visao === 'quadro'" class="row mt-4 kanban-board">
          <div class="col" v-for="(lista, status) in pecasKanban" :key="status">
            <h5 class="text-center mb-3">{{ traduzStatus(status) }}</h5>

            <draggable class="kanban-column" :list="lista" :group="{ name: 'pecas' }" item-key="id"
              @change="onKanbanChange($event, status)">
              <template #item="{ element }">
                <div class="kanban-item" :class="element.status" @click="abrirOpcoesStatus(element)">
                  <i class="bi bi-box-seam me-2"></i>
                  {{ element.descricao }}
                </div>
              </template>
            </draggable>

            <!-- aviso se tiver mais -->
            <div v-if="status === 'finalizado' && pecas.finalizado.length > 6" class="text-center mt-2">
              <small class="text-muted">+{{ pecas.finalizado.length - 6 }} concluídas</small>
            </div>
          </div>
        </div>

        <!-- LISTA -->
        <div v-else class="mt-4">
          <div class="filtros row mb-3">
            <div class="col-md-6 mb-2">
              <input type="text" class="form-control" placeholder="Buscar OP por descrição..."
                v-model="filtroDescricao" />
            </div>

            <div class="col-md-6 mb-2">
              <select class="form-control" v-model="filtroStatus">
                <option value="">Todos os status</option>
                <option value="nao_iniciado">Não iniciadas</option>
                <option value="em_progresso">Em andamento</option>
                <option value="coleta">Aguardando coleta</option>
                <option value="finalizado">Concluídas</option>
              </select>
            </div>
          </div>

          <div class="table-responsive">
            <table class="table table-hover align-middle">
              <thead>
                <tr>
                  <th>Descrição</th>
                  <th>Status</th>
                  <th>Quantidade</th>
                  <th>Data</th>
                  <th style="width: 260px;">Ações</th>
                </tr>
              </thead>

              <tbody>
                <tr v-for="peca in pecasFiltradas" :key="peca.id_da_op">
                  <td>{{ peca.descricao }}</td>

                  <td>
                    <span class="status-text" :class="'status-' + peca.status">
                      {{ traduzStatus(peca.status) }}
                    </span>
                  </td>

                  <td>{{ peca.quantidade_pecas }}</td>

                  <td>{{ formatarData(peca.data_do_pedido) }}</td>

                  <td class="text-center">
                    <div class="dropdown">
                      <button class="btn-menu" type="button" data-bs-toggle="dropdown">⋮</button>

                      <ul class="dropdown-menu dropdown-menu-end shadow-sm">
                        <li>
                          <button class="dropdown-item" @click="$router.push(`/pecas/${peca.id_da_op}`)">
                            🔍 Detalhar
                          </button>
                        </li>

                        <li>
                          <button class="dropdown-item" @click="abrirDuplicarModal(peca)">
                            📄 Duplicar
                          </button>
                        </li>

                        <li>
                          <hr class="dropdown-divider">
                        </li>

                        <li>
                          <button class="dropdown-item text-danger" @click="deletarPeca(peca.id_da_op)">
                            🗑️ Excluir
                          </button>
                        </li>
                      </ul>
                    </div>
                  </td>
                </tr>

                <tr v-if="!pecasFiltradas.length">
                  <td colspan="5" class="text-center text-muted py-4">Nenhuma OP encontrada.</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </main>
  </div>
</template>

<script>
import SidebarNav from '@/components/Sidebar.vue';
import { useAuthStore } from '@/store/store';
import DashboardCard from '@/components/DashboardCard.vue';
import draggable from 'vuedraggable';
import api from '@/Axios';
import carregandoTela from '@/components/carregandoTela.vue';
import Swal from 'sweetalert2';
import router from '@/router';

export default {
  name: 'ProducaoView',
  components: {
    SidebarNav,
    DashboardCard,
    draggable,
    carregandoTela
  },
  setup() {
    const store = useAuthStore();
    return { store };
  },
  data() {
    return {
      loading: true,
      visao: 'quadro',
      filtroDescricao: '',
      filtroStatus: '',
      pecas: {
        nao_iniciado: [],
        em_progresso: [],
        coleta: [],
        finalizado: [],
      }
    };
  },
  computed: {
    pecasNaoIniciadas() {
      return this.resumoStatus('nao_iniciado');
    },
    pecasEmProgresso() {
      return this.resumoStatus('em_progresso');
    },
    pecasColeta() {
      return this.resumoStatus('coleta');
    },
    pecasConcluidas() {
      return this.resumoStatus('finalizado');
    },
    pecasLista() {
      return Object.keys(this.pecas).flatMap(status =>
        (this.pecas[status] || []).map(peca => ({ ...peca, status }))
      );
    },
    pecasKanban() {
      const out = { ...this.pecas };
      if (Array.isArray(out.finalizado)) {
        out.finalizado = out.finalizado.slice(-6);
      }
      return out;
    },
    pecasFiltradas() {
      const termo = this.filtroDescricao.trim().toLowerCase();
      return this.pecasLista.filter(peca =>
        (!termo || (peca.descricao || '').toLowerCase().includes(termo)) &&
        (!this.filtroStatus || peca.status === this.filtroStatus)
      );
    },
    totalOps() {
      return this.pecasLista.length;
    },
    totalPecas() {
      return this.pecasLista.reduce((sum, item) => sum + (item.quantidade_pecas || 0), 0);
    },
  },
  methods: {

    verificarAutenticacao() {
      const token = this.store.pegar_token;
      const usuario = this.store.pegar_usuario;

      if (!token || !usuario) {
        router.push('/');
      }
    },

    resumoStatus(status) {
      const lista = this.pecas?.[status] || [];
      const totalPecas = lista.reduce((sum, item) => sum + (item.quantidade_pecas || 0), 0);
      return { op: lista.length, pecas: totalPecas };
    },

    traduzStatus(status) {
      const mapa = {
        nao_iniciado: "Não iniciadas",
        em_progresso: "Em andamento",
        coleta: "Aguardando coleta",
        finalizado: "Concluídas",
      };
      return mapa[status] || status;
    },

    formatarData(dataStr) {
      if (!dataStr) return '—';
      const data = new Date(dataStr);
      return Number.isNaN(data.getTime()) ? '—' : data.toLocaleDateString('pt-BR');
    },

    normalizePecas(raw) {
      const keys = ['nao_iniciado', 'em_progresso', 'coleta', 'finalizado'];
      const out = {};
      for (const k of keys) {
        const list = Array.isArray(raw?.[k]) ? raw[k] : [];
        out[k] = list.map(item => ({
          ...item,
          id: item.id ?? item.id_da_op ?? item._id ?? item.codigo,
          status: k,
        }));
      }
      return out;
    },

    async buscarPecas() {
      try {
        this.loading = true;
        const token = this.store.pegar_token;
        const { data } = await api.get("/pecas", {
          headers: { Authorization: `${token}` },
        });
        this.pecas = this.normalizePecas(data.peca);
      } catch (error) {
        console.error("Erro ao buscar os dados:", error);
        Swal.fire({
          icon: 'error',
          title: 'Erro ao carregar',
          text: error.response?.data?.message || error.message || 'Não foi possível carregar as ordens de produção.'
        });
        this.pecas = this.normalizePecas(null);
      } finally {
        this.loading = false;
      }
    },

    async abrirOpcoesStatus(item) {
      const { value: novoStatus } = await Swal.fire({
        title: 'Alterar Status',
        input: 'select',
        inputOptions: {
          nao_iniciado: 'Não iniciadas',
          em_progresso: 'Em andamento',
          coleta: 'Aguardando coleta',
          finalizado: 'Concluídas'
        },
        inputValue: item.status,
        showCancelButton: true,
        confirmButtonText: 'Alterar',
        cancelButtonText: 'Cancelar'
      });

      if (novoStatus && novoStatus !== item.status) {
        try {
          await this.atualizarStatusNoServidor(item.id, novoStatus);
          await this.buscarPecas();
        } catch (error) {
          console.error('Erro ao alterar status por clique:', error);
        }
      }
    },

    async atualizarStatusNoServidor(itemId, novoStatus) {
      const token = this.store.pegar_token;
      const resposta = await api.post(
        `/update/status`,
        { id_da_op: itemId, status: novoStatus },
        { headers: { Authorization: `${token}` } }
      );
      if (resposta.status === 200) {
        Swal.fire({
          toast: true,
          position: 'top-end',
          icon: 'success',
          title: 'Status da peça atualizado!',
          showConfirmButton: false,
          timer: 5000,
          timerProgressBar: true,
        });
      }
    },

    async onKanbanChange(evt, colunaDestino) {
      try {
        if (evt?.added) {
          const movedItem = evt.added.element;
          if (!movedItem) return;

          if (movedItem.status !== colunaDestino) {
            await this.atualizarStatusNoServidor(movedItem.id, colunaDestino);
            movedItem.status = colunaDestino; // atualiza localmente para refletir a cor
          }
        }

      } catch (error) {
        console.error('Erro ao atualizar status:', error);
        this.buscarPecas();
      }
    },

    async deletarPeca(pecaId) {
      const { isConfirmed } = await Swal.fire({
        title: 'Confirmação',
        text: 'Deseja excluir esta peça?',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Sim',
        cancelButtonText: 'Cancelar',
      });

      if (!isConfirmed) return;

      try {
        const token = this.store.pegar_token;
        await api.post(`/deletar/peca/${pecaId}`, {}, {
          headers: { Authorization: `${token}` },
        });

        Swal.fire('Excluído!', 'Sucesso.', 'success');
        this.buscarPecas();
      } catch {
        Swal.fire('Erro', 'Falha ao excluir.', 'error');
      }
    },

    async abrirDuplicarModal(peca) {
      const { value: formValues } = await Swal.fire({
        title: 'Duplicar OP',
        html:
          `<input id="nome" class="swal2-input" placeholder="Novo nome">` +
          `<input id="qtd" type="number" class="swal2-input" placeholder="Quantidade">`,
        showCancelButton: true,
        confirmButtonText: 'Duplicar',
        cancelButtonText: 'Cancelar',
        preConfirm: () => {
          const nome = document.getElementById('nome').value;
          const quantidade = document.getElementById('qtd').value;

          if (!nome || !quantidade) {
            Swal.showValidationMessage('Preencha tudo');
            return false;
          }

          return { nome, quantidade };
        }
      });

      if (formValues) {
        this.duplicarOP(peca, formValues);
      }
    },

    async duplicarOP(peca, dados) {
      const token = this.store.pegar_token;

      try {
        await api.post(`/duplicar/op/${peca.id_da_op}`, {
          descricao: dados.nome,
          quantidade: Number(dados.quantidade)
        }, {
          headers: { Authorization: `${token}` },
        });
        Swal.fire('Sucesso!', 'OP duplicada.', 'success');
        this.buscarPecas();

      } catch {
        Swal.fire('Erro', 'Não foi possível duplicar.', 'error');
      }
    },
  },
  mounted() {
    this.verificarAutenticacao();
    this.buscarPecas();
  },
};
</script>

<style scoped>
label {
  display: flex;
}

.etapa-card {
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.etapa-card:hover {
  transform: translateY(-4px);
  box-shadow: 0 6px 12px rgba(0, 0, 0, 0.1);
}

.btn-outline-primary i,
.btn-outline-danger i {
  font-size: 1rem;
}

.content-wrapper {
  flex-grow: 1;
  padding-left: 200px;
  width: 100%;
}

.row {
  margin-top: 30px;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
}

/* Alternância Quadro / Lista */
.btn-visao,
.btn-visao-ativa {
  border-radius: 8px;
  font-weight: 500;
}

.btn-visao {
  background-color: #ffffff;
  color: #0f172a;
  border: 1px solid #cbd5e1;
}

.btn-visao:hover {
  background-color: #e7f8ef;
  border-color: var(--verde-escuro);
  color: #052e14;
}

.btn-visao-ativa {
  background-color: var(--verde-escuro);
  color: #ffffff;
  border: 1px solid #0d3927;
}

/* KANBAN */
.kanban-board {
  display: flex;
  gap: 1rem;
}

.kanban-column {
  background: #f9f9f9;
  border-radius: 8px;
  min-height: 300px;
  padding: 10px;
  box-shadow: 0px 2px 5px rgba(0, 0, 0, 0.1);
}

.kanban-item {
  border-radius: 6px;
  padding: 10px;
  margin-bottom: 8px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  display: flex;
  align-items: center;
  cursor: grab;
  transition: 0.2s;
  color: #fff;
  font-weight: 500;
}

.kanban-item:hover {
  opacity: 0.9;
  transform: scale(1.02);
}

/* Cores por status */
.kanban-item.nao_iniciado {
  background: #ffb3b3;
  /* rosa claro */
}

.kanban-item.em_progresso {
  background: #4da6ff;
  /* azul */
}

.kanban-item.coleta {
  background: #66cc66;
}

.kanban-item.finalizado {
  background: #66cc99;
}

/* LISTA */
.filtros {
  justify-content: flex-start;
}

.filtros input,
.filtros select {
  padding: 10px;
  border-radius: 8px;
  border: 1px solid #dcdde1;
}

.status-text {
  font-weight: 600;
}

.status-nao_iniciado {
  color: #e74c3c;
}

.status-em_progresso {
  color: #2980b9;
}

.status-coleta {
  color: #f39c12;
}

.status-finalizado {
  color: var(--verde-escuro);
}

tr {
  text-align: -webkit-left;
}

/* BOTÃO 3 PONTINHOS */
.btn-menu {
  background: transparent;
  float: left;
  border: none;
  font-size: 20px;
  cursor: pointer;
  padding: 4px 8px;
  border-radius: 6px;
  transition: background 0.2s;
}

.btn-menu:hover {
  background: #f1f2f6;
}

/* DROPDOWN */
.dropdown-menu {
  border-radius: 10px;
  border: none;
  padding: 8px;
  min-width: 160px;
}

.dropdown-item {
  border-radius: 6px;
  padding: 8px 12px;
  transition: background 0.2s;
  font-size: 14px;
}

.dropdown-item:hover {
  background: #f5f6fa;
}

.dropdown-item.text-danger:hover {
  background: #fdecea;
}

@media (max-width: 768px) {
  .content-wrapper {
    padding-left: 0px;
  }
}

@media (min-width: 768px) and (max-width: 1024px) {
  .content-wrapper {
    padding-left: 0px;
  }

  .user {
    display: none;
  }

  .userinfor {
    display: none;
  }
}
</style>
