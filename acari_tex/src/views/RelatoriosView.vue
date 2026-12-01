<template>
    <div class="detalhes-pecas-page">
        <SidebarNav />
        <carregandoTela v-if="loading" />

        <main v-else class="content-wrapper flex-grow-1">
            <div class="container-fluid py-4">

                <TituloSubtitulo titulo="Relatórios de Produção"
                    subtitulo="Central de emissão de relatórios gerenciais, operacionais e acompanhamento de OPs" />

                <!-- CENTRAL DE RELATÓRIOS -->
                <div class="central-relatorios card border-0 shadow-sm mb-4">
                    <div class="card-body">
                        <h6 class="fw-bold text-uppercase text-muted mb-3" style="font-size: 12px; letter-spacing: 0.5px;">
                            Emissão de Relatórios (PDF)
                        </h6>
                        <div class="row g-2">
                            <div class="col-md-4">
                                <button class="btn btn-relatorio-principal w-100 h-100 text-start p-3"
                                    @click="emitirRelatorioCompleto" type="button">
                                    <div class="fw-bold mb-1">📊 Relatório Executivo de Produção</div>
                                    <small class="d-block opacity-75">
                                        Completo (8 seções): gráficos, metas, OPs, etapas, profissionais e auditoria.
                                    </small>
                                </button>
                            </div>

                            <div class="col-md-4">
                                <button class="btn btn-relatorio-secundario w-100 h-100 text-start p-3"
                                    @click="exportarPDFDashboard" type="button">
                                    <div class="fw-bold mb-1">📋 Relatório de OPs Selecionadas</div>
                                    <small class="d-block text-muted">
                                        Selecione o status e escolha ordens de produção específicas para exportar.
                                    </small>
                                </button>
                            </div>

                            <div class="col-md-4">
                                <button class="btn btn-relatorio-secundario w-100 h-100 text-start p-3"
                                    @click="gerarPDF" type="button">
                                    <div class="fw-bold mb-1">📄 Resumo Geral de OPs por Status</div>
                                    <small class="d-block text-muted">
                                        Listagem consolidada de todas as ordens agrupadas por situação atual.
                                    </small>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- FILTROS DA TABELA -->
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

                <!-- TABELA -->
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
                                        <button class="btn-menu" type="button" data-bs-toggle="dropdown">
                                            ⋮
                                        </button>

                                        <ul class="dropdown-menu dropdown-menu-end shadow-sm">
                                            <li>
                                                <button class="dropdown-item"
                                                    @click="$router.push(`/pecas/${peca.id_da_op}`)">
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
                                                <button class="dropdown-item text-danger"
                                                    @click="deletarPeca(peca.id_da_op)">
                                                    🗑️ Excluir
                                                </button>
                                            </li>
                                        </ul>
                                    </div>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>

            </div>
        </main>
    </div>
</template>

<script>
import SidebarNav from '@/components/Sidebar.vue';
import { useAuthStore } from '@/store/store';
import TituloSubtitulo from '@/components/TituloSubtitulo.vue';
import api from '@/Axios';
import Swal from 'sweetalert2';
import carregandoTela from '@/components/carregandoTela.vue';
import { gerarPDF } from '@/utils/functions/GerarPDF';
import { gerarPdfOPs } from '@/utils/functions/PDFDashboard';
import router from '@/router';
import { toValue } from 'vue';

export default {
    name: 'DetalhesPecas',

    components: {
        SidebarNav,
        TituloSubtitulo,
        carregandoTela
    },

    setup() {
        const store = useAuthStore();
        const usuario = store.pegar_usuario;
        return { store, usuario };
    },

    data() {
        return {
            loading: true,
            pecas: {},
            filtroDescricao: '',
            filtroStatus: '',
        };
    },

    computed: {
        pecasFiltradas() {
            const todasPecas = Object.keys(this.pecas).flatMap(status =>
                (this.pecas[status] || []).map(peca => ({ ...peca, status }))
            );

            return todasPecas.filter(peca =>
                (!this.filtroDescricao || peca.descricao.toLowerCase().includes(this.filtroDescricao.toLowerCase())) &&
                (!this.filtroStatus || peca.status === this.filtroStatus)
            );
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

        traduzStatus(status) {
            const mapa = {
                nao_iniciado: 'Não iniciadas',
                em_progresso: 'Em andamento',
                coleta: 'Aguardando coleta',
                finalizado: 'Concluídas',
            };
            return mapa[status] || status;
        },

        formatarData(dataStr) {
            return new Date(dataStr).toLocaleDateString('pt-BR');
        },

        // 1. Relatório Executivo Completo (8 seções - Backend)
        async emitirRelatorioCompleto() {
            const hoje = new Date().toISOString().slice(0, 10);
            const primeiroDiaMes = `${hoje.slice(0, 8)}01`;

            const { value: filtros } = await Swal.fire({
                title: 'Emitir Relatório Executivo (PDF)',
                html: `
                    <div style="text-align:left; font-size:14px;">
                        <label class="form-label fw-bold">Tipo de Período</label>
                        <select id="swal-tipo" class="swal2-input" style="width:100%; margin:4px 0 12px 0;">
                            <option value="mensal">Mensal</option>
                            <option value="quinzenal">Quinzenal</option>
                            <option value="semanal">Semanal</option>
                            <option value="diario">Diário</option>
                            <option value="personalizado">Personalizado</option>
                        </select>

                        <div id="grupo-datas" style="display:none;">
                            <label class="form-label fw-bold">Data Inicial</label>
                            <input id="swal-data-ini" type="date" class="swal2-input" style="width:100%; margin:4px 0 10px 0;" value="${primeiroDiaMes}">
                            <div id="wrap-data-fim">
                                <label class="form-label fw-bold">Data Final</label>
                                <input id="swal-data-fim" type="date" class="swal2-input" style="width:100%; margin:4px 0 10px 0;" value="${hoje}">
                            </div>
                        </div>

                        <div id="grupo-mes-ano">
                            <label class="form-label fw-bold">Mês / Ano</label>
                            <div style="display:flex; gap:8px;">
                                <input id="swal-mes" type="number" min="1" max="12" class="swal2-input" style="width:50%; margin:4px 0;" value="${new Date().getMonth() + 1}">
                                <input id="swal-ano" type="number" min="2020" max="2100" class="swal2-input" style="width:50%; margin:4px 0;" value="${new Date().getFullYear()}">
                            </div>
                            <div id="wrap-quinzena" style="display:none; margin-top:10px;">
                                <label class="form-label fw-bold">Quinzena</label>
                                <select id="swal-quinzena" class="swal2-input" style="width:100%; margin:4px 0;">
                                    <option value="1">1ª Quinzena (01 a 15)</option>
                                    <option value="2">2ª Quinzena (16 ao fim do mês)</option>
                                </select>
                            </div>
                        </div>
                    </div>
                `,
                didOpen: () => {
                    const tipoEl = document.getElementById('swal-tipo');
                    const grupoDatas = document.getElementById('grupo-datas');
                    const wrapDataFim = document.getElementById('wrap-data-fim');
                    const grupoMesAno = document.getElementById('grupo-mes-ano');
                    const wrapQuinzena = document.getElementById('wrap-quinzena');

                    const atualizarCampos = () => {
                        const t = tipoEl.value;
                        grupoDatas.style.display = ['diario', 'semanal', 'personalizado'].includes(t) ? 'block' : 'none';
                        wrapDataFim.style.display = t === 'diario' ? 'none' : 'block';
                        grupoMesAno.style.display = ['mensal', 'quinzenal'].includes(t) ? 'block' : 'none';
                        wrapQuinzena.style.display = t === 'quinzenal' ? 'block' : 'none';
                    };

                    tipoEl.addEventListener('change', atualizarCampos);
                    atualizarCampos();
                },
                showCancelButton: true,
                confirmButtonColor: '#0d3927',
                confirmButtonText: 'Gerar Relatório',
                cancelButtonText: 'Cancelar',
                preConfirm: () => {
                    const tipo = document.getElementById('swal-tipo').value;
                    const params = { tipo };

                    if (['diario', 'semanal', 'personalizado'].includes(tipo)) {
                        params.dataInicial = document.getElementById('swal-data-ini').value;
                        if (!params.dataInicial) {
                            Swal.showValidationMessage('Informe a data inicial.');
                            return false;
                        }
                        if (tipo !== 'diario') {
                            params.dataFinal = document.getElementById('swal-data-fim').value;
                            if (!params.dataFinal) {
                                Swal.showValidationMessage('Informe a data final.');
                                return false;
                            }
                        }
                    } else {
                        params.mes = document.getElementById('swal-mes').value;
                        params.ano = document.getElementById('swal-ano').value;
                        if (tipo === 'quinzenal') {
                            params.quinzena = document.getElementById('swal-quinzena').value;
                        }
                    }
                    return params;
                },
            });

            if (!filtros) return;

            try {
                Swal.fire({
                    title: 'Gerando relatório completo...',
                    text: 'Aguarde enquanto consolidamos os dados e gráficos.',
                    allowOutsideClick: false,
                    didOpen: () => Swal.showLoading(),
                });

                const token = this.store.pegar_token;
                const response = await api.get('/relatorios/producao', {
                    params: filtros,
                    responseType: 'blob',
                    headers: { Authorization: `${token}` },
                });

                const blob = new Blob([response.data], { type: 'application/pdf' });
                const url = window.URL.createObjectURL(blob);
                window.open(url, '_blank');
                Swal.close();
            } catch (error) {
                let mensagem = 'Não foi possível gerar o relatório em PDF.';
                if (error.response?.data instanceof Blob) {
                    try {
                        const texto = await error.response.data.text();
                        mensagem = JSON.parse(texto).message || mensagem;
                    } catch (parseErr) {
                        console.warn('Falha ao ler mensagem de erro do Blob:', parseErr);
                    }
                } else if (error.response?.data?.message) {
                    mensagem = error.response.data.message;
                }

                Swal.fire({
                    icon: 'warning',
                    title: 'Aviso',
                    text: mensagem,
                });
            }
        },

        // 2. Relatório de OPs Selecionadas (vindo do Dashboard)
        async exportarPDFDashboard() {
            const statusOptions = {
                em_progresso: 'Em progresso',
                finalizado: 'Finalizadas',
                coleta: 'Em coleta',
                nao_iniciado: 'Não iniciadas',
            };

            const { value: status } = await Swal.fire({
                title: 'Selecionar status das peças',
                input: 'select',
                inputOptions: statusOptions,
                inputPlaceholder: 'Selecione o status',
                showCancelButton: true,
                confirmButtonColor: '#0d3927',
                cancelButtonText: 'Cancelar',
                confirmButtonText: 'Continuar',
            });

            if (!status) return;

            const pecas = this.pecas[status] || [];

            if (!pecas.length) {
                Swal.fire('Nenhuma peça encontrada', '', 'info');
                return;
            }

            const html = pecas
                .map(
                    peca => `
                        <div style="text-align:left;margin-bottom:8px">
                            <label>
                                <input type="checkbox" value="${peca.id_da_op}" class="swal-peca">
                                <strong>${peca.descricao}</strong>
                                <small style="display:block;color:#666">
                                    OP #${peca.id_da_op} · ${peca.quantidade_pecas} peças
                                </small>
                            </label>
                        </div>
                    `
                )
                .join('');

            const { isConfirmed } = await Swal.fire({
                title: 'Selecionar peças para o PDF',
                html,
                width: 600,
                confirmButtonColor: '#0d3927',
                confirmButtonText: 'Gerar PDF',
                showCancelButton: true,
                cancelButtonText: 'Cancelar',
                preConfirm: () => {
                    const selecionadas = [
                        ...document.querySelectorAll('.swal-peca:checked'),
                    ].map(el => Number(el.value));

                    if (!selecionadas.length) {
                        Swal.showValidationMessage('Selecione ao menos uma peça');
                    }

                    return selecionadas;
                },
            });

            if (!isConfirmed) return;

            const idsSelecionados = [
                ...document.querySelectorAll('.swal-peca:checked'),
            ].map(el => Number(el.value));

            const pecasSelecionadas = pecas.filter(peca =>
                idsSelecionados.includes(peca.id_da_op)
            );

            gerarPdfOPs(pecasSelecionadas);
        },

        // 3. Relatório Geral Agrupado por Status
        async gerarPDF() {
            const pecasPuras = toValue(this.pecas);
            await gerarPDF(pecasPuras, 'Relatório de produção');
        },

        async fetchPecas() {
            this.loading = true;

            try {
                const token = this.store.pegar_token;

                const { data } = await api.get('/pecas', {
                    headers: {
                        Authorization: `${token}`,
                    },
                });

                this.pecas = data.peca || {};

            } catch (error) {
                console.error('Erro ao carregar peças:', error);

                Swal.fire({
                    icon: 'error',
                    title: 'Erro ao carregar',
                    text: error.response?.data?.message ||
                        error.message ||
                        'Não foi possível carregar os relatórios de produção.'
                });

                this.pecas = {};

            } finally {
                this.loading = false;
            }
        },

        async deletarPeca(pecaId) {
            Swal.fire({
                title: 'Confirmação',
                text: 'Deseja excluir esta peça?',
                icon: 'warning',
                showCancelButton: true,
                confirmButtonText: 'Sim',
                cancelButtonText: 'Cancelar',
            }).then((result) => {
                if (result.isConfirmed) {
                    this.confirmarDelecao(pecaId);
                }
            });
        },

        async confirmarDelecao(pecaId) {
            const token = this.store.pegar_token;

            try {
                await api.post(`/deletar/peca/${pecaId}`, {}, {
                    headers: { Authorization: `${token}` },
                });

                Swal.fire('Excluído!', 'Sucesso.', 'success');
                this.fetchPecas();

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
                this.fetchPecas();

            } catch {
                Swal.fire('Erro', 'Não foi possível duplicar.', 'error');
            }
        },
    },

    mounted() {
        this.verificarAutenticacao();
        this.fetchPecas();
    },
};
</script>

<style scoped>
.content-wrapper {
    flex-grow: 1;
    padding-left: 200px;
}

/* CENTRAL DE RELATÓRIOS */
.central-relatorios {
    background-color: #ffffff;
    border-radius: 12px;
}

.btn-relatorio-principal {
    background-color: #14532d;
    color: #ffffff;
    border: 1px solid #0d3927;
    border-radius: 10px;
    transition: all 0.2s ease;
}

.btn-relatorio-principal:hover {
    background-color: #0d3927;
    color: #ffffff;
    transform: translateY(-2px);
}

.btn-relatorio-secundario {
    background-color: #f8fafc;
    color: #0f172a;
    border: 1px solid #cbd5e1;
    border-radius: 10px;
    transition: all 0.2s ease;
}

.btn-relatorio-secundario:hover {
    background-color: #e7f8ef;
    border-color: #14532d;
    color: #052e14;
    transform: translateY(-2px);
}

/* FILTROS */
.filtros input,
.filtros select {
    padding: 10px;
    border-radius: 8px;
    border: 1px solid #dcdde1;
}

/* STATUS */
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

/* BOTÕES */
.btn {
    border-radius: 8px;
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

/* RESPONSIVO */
@media (max-width: 768px) {
    .content-wrapper {
        padding-left: 0;
    }
}
</style>