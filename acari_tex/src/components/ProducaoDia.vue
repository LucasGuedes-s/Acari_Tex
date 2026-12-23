<template>
  <div class="painel">

    <!-- ═══════════════ CABEÇALHO / INDICADORES PRINCIPAIS ═══════════════ -->
    <header class="hero">
      <div class="hero-top">
        <div class="hero-title-group">
          <h2 class="hero-title">Acompanhamento de Produção</h2>
          <span class="socket-pill" :class="{ conectado: socketConectado }">
            <span class="socket-dot" :class="{ conectado: socketConectado }"></span>
            {{ socketConectado ? 'Ao vivo' : 'Reconectando…' }}
          </span>
        </div>
        <div class="hero-top-actions">
          <button
            v-if="gruposProducaoPorOp.length"
            class="btn-ghost"
            @click="mostrarDetalheOps = !mostrarDetalheOps"
          >
            {{ mostrarDetalheOps ? 'Ocultar OPs' : 'Ver OPs' }} ({{ gruposProducaoPorOp.length }})
          </button>
        </div>
      </div>

      <div v-if="loading" class="hero-metrics skeleton-wrap">
        <div class="sk sk-featured" v-for="n in (isFabrica ? 3 : 2)" :key="'skf'+n"></div>
        <div class="sk sk-compact" v-for="n in 3" :key="'skc'+n"></div>
      </div>

      <div v-else class="hero-metrics">
        <div
          class="metric-featured metric-geral"
          title="Eficiência Geral (OFICIAL) = (Σ peças × tempo aplicado) ÷ (Σ minutos efetivamente trabalhados) × 100. O tempo aplicado de cada lançamento é o MENOR entre o Tempo Ficha da etapa e o Tempo Referência do Profissional naquela OP/etapa/data; se só um dos dois existir, usa-se o que existir (regra SAM). É razão de TOTAIS da turma — nunca média de percentuais."
        >
          <span class="mf-label">
            Eficiência Geral
            <em class="tag-oficial">OFICIAL</em>
          </span>
          <span class="mf-val">
            {{ eficienciaGeralTurma == null ? '—' : formatarEficiencia(eficienciaGeralTurma) }}<small v-if="eficienciaGeralTurma != null">%</small>
          </span>
        </div>

        <div class="metric-featured metric-ficha" title="Capacidade total da ficha técnica ÷ tempo trabalhado × 100">
          <span class="mf-label">Eficiência Ficha</span>
          <span class="mf-val">{{ formatarEficiencia(eficienciaMediaTurma) }}<small>%</small></span>
        </div>

        <div v-if="isFabrica" class="metric-featured metric-referencia" title="Capacidade total pelo Tempo Referência do Profissional ÷ tempo trabalhado × 100">
          <span class="mf-label">Eficiência Referência</span>
          <span class="mf-val">
            {{ eficienciaReferenciaTurmaExibida == null ? '—' : formatarEficiencia(eficienciaReferenciaTurmaExibida) }}<small v-if="eficienciaReferenciaTurmaExibida != null">%</small>
          </span>
        </div>

        <div class="metrics-compact">
          <div class="metric-chip">
            <span class="mc-label">Peças entregues</span>
            <span class="mc-val">{{ totalPecasGeral }}</span>
          </div>
          <div class="metric-chip" title="Somente profissionais com produção registrada na data selecionada">
            <span class="mc-label">Funcionários</span>
            <span class="mc-val">{{ funcionariosComProducao.length }}</span>
          </div>
          <div class="metric-chip" v-if="opsAtivas.length">
            <span class="mc-label">Peça do dia</span>
            <span class="mc-val peca-chip" :title="opsAtivas.map(o => nomeDaOp(o.pecaId)).join(', ')">
              {{ opsAtivas.map(o => nomeDaOp(o.pecaId)).join(', ') }}
            </span>
          </div>
        </div>
      </div>

      <!-- Aviso quando algum profissional não tem Tempo Referência -->
      <div v-if="!loading && isFabrica && temReferenciaIndisponivel" class="ref-aviso">
        Alguns profissionais não têm Tempo Referência cadastrado — a Eficiência Referência aparece como “—” e a Eficiência Geral usa o Tempo Padrão da Etapa nesses casos.
      </div>

      <div v-if="!loading && insights" class="insights-bar">
        <button class="insights-toggle" @click="mostrarInsights = !mostrarInsights">
          <span>✨ Destaques do dia</span>
          <span class="insights-chevron" :class="{ open: mostrarInsights }">›</span>
        </button>
        <transition name="fade-collapse">
          <div v-if="mostrarInsights" class="insights-grid">
            <div class="insight-card" v-if="insights.melhorReferencia">
              <span class="insight-icon">🏆</span>
              <div class="insight-body">
                <span class="insight-label">Melhor eficiência referência</span>
                <span class="insight-val">{{ insights.melhorReferencia.nome }} — {{ formatarEficiencia(insights.melhorReferencia.valor) }}%</span>
              </div>
            </div>
            <div class="insight-card" v-if="insights.maiorProducao">
              <span class="insight-icon">📦</span>
              <div class="insight-body">
                <span class="insight-label">Maior produção</span>
                <span class="insight-val">{{ insights.maiorProducao.nome }} — {{ insights.maiorProducao.valor }} peças</span>
              </div>
            </div>
            <div class="insight-card" v-if="insights.maiorDiferenca">
              <span class="insight-icon">📈</span>
              <div class="insight-body">
                <span class="insight-label">Maior diferença Ficha × Referência</span>
                <span class="insight-val">{{ insights.maiorDiferenca.nome }} — +{{ formatarEficiencia(insights.maiorDiferenca.valor) }}%</span>
              </div>
            </div>
          </div>
        </transition>
      </div>
    </header>

    <!-- ═══════════════ DETALHE POR OP ═══════════════ -->
    <transition name="panel-slide">
      <DetalhePorOp
        v-if="mostrarDetalheOps && gruposProducaoPorOp.length"
        :grupos="gruposProducaoPorOp"
        :is-fabrica="isFabrica"
        :filtro-op-id="filtroOpId"
        :media-ficha="eficienciaMediaPonderadaOps"
        :media-referencia="eficienciaMediaPonderadaOpsReferencia"
        :formulas="formulasMediaPonderadaOps"
        @alternar-filtro="alternarFiltroOp"
      />
    </transition>

    <!-- ═══════════════ FILTROS ═══════════════ -->
    <div class="filtros-row">
      <input class="search-input" v-model="busca" placeholder="Buscar por nome, e-mail ou etapa…" />

      <!-- Três filtros independentes: cada um avalia o PRÓPRIO indicador -->
      <select class="filtro-select filtro-geral" v-model="filtroEficienciaGeral" title="Filtrar pela Eficiência Geral (oficial)">
        <option v-for="o in opcoesFaixa" :key="'fg' + o.valor" :value="o.valor">Geral (oficial): {{ o.rotulo }}</option>
      </select>

      <select class="filtro-select filtro-ficha" v-model="filtroEficienciaFicha" title="Filtrar pela Eficiência Ficha">
        <option v-for="o in opcoesFaixa" :key="'ff' + o.valor" :value="o.valor">Ficha: {{ o.rotulo }}</option>
      </select>

      <select
        v-if="isFabrica"
        class="filtro-select filtro-referencia"
        v-model="filtroEficienciaReferencia"
        title="Filtrar pela Eficiência Referência (exclui quem não tem Tempo Referência)"
      >
        <option v-for="o in opcoesFaixa" :key="'fr' + o.valor" :value="o.valor">Referência: {{ o.rotulo }}</option>
      </select>

      <select v-if="gruposProducaoPorOp.length > 1" class="filtro-select" v-model="filtroOpId" title="Filtrar por OP">
        <option value="todas">Todas as OPs</option>
        <option v-for="op in gruposProducaoPorOp" :key="op.opId" :value="op.opId">{{ op.nome }}</option>
      </select>

      <select class="filtro-select" v-model="ordenarPor" title="Ordenar a lista">
        <option value="ranking">Ordenar: Ranking ({{ rotuloModoRanking }})</option>
        <option value="nome">Ordenar: Nome</option>
        <option value="pecas">Ordenar: Peças</option>
        <option value="geral">Ordenar: Efic. Geral</option>
        <option value="ficha">Ordenar: Efic. Ficha</option>
        <option value="referencia" v-if="isFabrica">Ordenar: Efic. Referência</option>
      </select>

      <div class="sort-toggle" role="tablist" aria-label="Ranking por indicador">
        <button
          class="sort-toggle-btn"
          :class="{ active: modoRankingEfetivo === 'geral' }"
          @click="definirModoOrdenacao('geral')"
        >Ranking Geral</button>
        <button
          class="sort-toggle-btn"
          :class="{ active: modoRankingEfetivo === 'ficha' }"
          @click="definirModoOrdenacao('ficha')"
        >Ranking Ficha</button>
        <button
          v-if="isFabrica"
          class="sort-toggle-btn"
          :class="{ active: modoRankingEfetivo === 'referencia' }"
          @click="definirModoOrdenacao('referencia')"
        >Ranking Referência</button>
      </div>

      <span class="list-count">{{ funcionariosFiltrados.length }} de {{ funcionariosOrdenados.length }}</span>
    </div>

    <!-- ═══════════════ MAIN ═══════════════ -->
    <div class="main-layout" :class="{ 'panel-open': selecionado !== null }">

      <ListaRankingProfissionais
        :funcionarios="funcionariosFiltrados"
        :metricas="mapaMetricas"
        :loading="loading"
        :selecionado="selecionado"
        :is-fabrica="isFabrica"
        :rotulo-modo-ranking="rotuloModoRanking"
        :insights="insights"
        :busca="busca"
        :filtros-eficiencia-ativos="filtrosEficienciaAtivos"
        :filtro-op-id="filtroOpId"
        @selecionar="selecionar"
      />

      <div v-if="selecionado !== null" class="detail-overlay" @click="selecionado = null"></div>

      <!-- PAINEL DETALHE -->
      <transition name="panel-slide">
        <PainelDetalheProfissional
          v-if="selecionado !== null && funcSelecionado && metricasSelecionado"
          :funcionario="funcSelecionado"
          :metricas="metricasSelecionado"
          :posicao="selecionado"
          :rotulo-modo-ranking="rotuloModoRanking"
          :is-fabrica="isFabrica"
          :diferenca="diferencaSelecionada"
          :totais="totaisFuncionarioSelecionado"
          :analise="analiseDetalhe"
          :etapas-por-id="etapasPorId"
          :etapas-finais-por-op="etapasFinaisPorOp"
          :todas-horas="todasHoras"
          :data-selecionada="dataSelecionada"
          @fechar="selecionado = null"
        />
      </transition>
    </div>
  </div>
</template>

<script>
import { io } from 'socket.io-client'
import { useAuthStore } from '@/store/store'
import api from '@/Axios'
import { compartilhar, chaveGet } from '@/utils/requestControl'
import debounce from 'lodash/debounce'
import DetalhePorOp from '@/components/producao/DetalhePorOp.vue'
import ListaRankingProfissionais from '@/components/producao/ListaRankingProfissionais.vue'
import PainelDetalheProfissional from '@/components/producao/PainelDetalheProfissional.vue'
import * as Metricas from '@/composables/useMetricasProducaoDia'
import {
  horaParaMinutos,
  isEtapaFinal,
  calcularTotalLinha,
  calcularPecasFinalizadasFuncionario,
  montarEtapasFinaisPorOp,
  calcularTotaisFuncionarioDia,
  agruparProducaoPorOp,
  resumoConsolidadoOp,
  calcularEficienciaMediaPonderadaOps,
  minutosDisponiveisDia,
} from '@/utils/producaoCompartilhada'

const socket = io('https://linhatex.cloud', { transports: ['websocket'] })

const LOCAL_STORAGE_MINUTOS_KEY = 'apontamento-minutos-turno'
const LS_TEMPO_REF_PREFIXO = 'apontamento_tempo_referencia_escolhido'

function chaveLocalStorageTempoRef(estabelecimento, data, funcionarioId, opId, etapaId) {
  return `${LS_TEMPO_REF_PREFIXO}::${estabelecimento}::${data}::${funcionarioId}::${opId || 'sem-op'}::${etapaId}`
}

function lerTempoRefLocalStorage(chaveLS) {
  try {
    const bruto = localStorage.getItem(chaveLS)
    return bruto ? JSON.parse(bruto) : null
  } catch {
    return null
  }
}

const valido = Metricas.valido

const esperar = (ms) => new Promise(r => setTimeout(r, ms))

export default {
  name: 'PainelProfissionais',

  components: {
    DetalhePorOp,
    ListaRankingProfissionais,
    PainelDetalheProfissional,
  },

  props: {
    // O Dashboard envia a data como string ("2026-10-12"); consumidores internos
    // também aceitam o objeto { data }. Aceitamos os dois formatos.
    filtro: { type: [String, Object], default: '' },
  },

  setup() {
    return { store: useAuthStore() }
  },

  data() {
    return {
      modoOrdenacao: this.carregarModoOrdenacao(),
      mostrarDetalheOps: true,
      loading: true,
      socketConectado: false,
      busca: '',
      selecionado: null,

      // Três filtros de eficiência INDEPENDENTES (cada um avalia o seu indicador)
      filtroEficienciaGeral: 'todos',
      filtroEficienciaFicha: 'todos',
      filtroEficienciaReferencia: 'todos',
      opcoesFaixa: [
        { valor: 'todos', rotulo: 'todas' },
        { valor: 'acima100', rotulo: 'acima de 100%' },
        { valor: 'entre80100', rotulo: 'entre 80% e 100%' },
        { valor: 'abaixo80', rotulo: 'abaixo de 80%' },
      ],

      filtroOpId: 'todas',
      ordenarPor: 'ranking',
      mostrarInsights: false,

      opsAtivas: [],
      funcionariosDia: [],
      pecas: [],
      tipoProducao: null,

      etapasPorId: new Map(),

      dataCarregada: null,
      ultimaBuscaId: 0,
      carregandoMeta: false,
    }
  },

  computed: {
    // ── DATA SELECIONADA ────────────────────────────────
    // O prop `filtro` chega do Dashboard como string ("2026-10-12"), mas os
    // consumidores internos também aceitam o objeto { data }. Normalizando em
    // um único ponto, TODOS os cálculos e consultas desta tela (minutos
    // disponíveis do dia, escolha do Tempo Referência por data, restauração
    // das escolhas salvas) usam a data realmente selecionada — antes,
    // `this.filtro?.data` era undefined quando o prop era string e a data era
    // ignorada (caía em "hoje"/registro mais recente).
    dataSelecionada() {
      if (typeof this.filtro === 'string') return this.filtro || null
      return this.filtro?.data ?? null
    },

    tempoDisponivelDia() {
      return this.obterMinutosTrabalhoDia(this.dataSelecionada)
    },

    // ── TIPO DE PRODUÇÃO ──────────────────────────────────
    // Não depende mais de a busca ter terminado com sucesso: lê direto do
    // usuário logado e só usa o valor vindo do servidor como complemento.
    // Normaliza acento/caixa/espaços ("Fábrica", "FABRICA ", etc.).
    isFabrica() {
      const bruto = this.tipoProducao || this.store.pegar_usuario?.tipo_de_producao || ''
      const t = String(bruto)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase()
      return t.includes('fabrica')
    },

    todasHoras() {
      const horasSet = new Set()
      for (const func of this.funcionariosDia) {
        for (const linha of func.linhas || []) {
          for (const hora of Object.keys(linha.registros || {})) horasSet.add(hora)
        }
      }
      return [...horasSet].sort((a, b) => horaParaMinutos(a) - horaParaMinutos(b))
    },

    // ══════════════════════════════════════════════════════════════════
    // MÉTRICAS (FONTE ÚNICA DOS TRÊS INDICADORES)
    // ══════════════════════════════════════════════════════════════════
    // Para cada profissional: { geral, ficha, referencia, origem, totais }.
    // Lista, filtros, ranking, ordenação e detalhamento leem SEMPRE daqui
    // (nada é recalculado por fora, então não existe um segundo número para
    // a mesma eficiência na tela).
    //
    // CADEIA DA EFICIÊNCIA GERAL (a que leva a tag OFICIAL):
    //   1. `executarBuscaMetaDia` monta `funcionariosDia[].linhas[]` (etapa ×
    //      OP) com `registros[hora] = { quantidade, tempoProduzido }` e o
    //      Tempo Ficha da etapa em `linha.tempoPadrao`.
    //   2. `calcularMetricasFuncionario` percorre esses registros e acumula
    //      peças × tempo aplicado (numerador) e minutos trabalhados
    //      (denominador), resolvendo o tempo aplicado linha a linha em
    //      `resolverTempoOficialLinha`.
    //   3. `eficienciaGeralTurma` soma os acumulados de todos os profissionais
    //      com produção e divide uma única vez — razão de totais.
    mapaMetricas() {
      return Metricas.mapaMetricas(this)
    },

    // 'referencia' só existe em estabelecimento de fábrica.
    modoRankingEfetivo() {
      return Metricas.modoRankingEfetivo(this)
    },

    rotuloModoRanking() {
      return Metricas.rotuloModoRanking(this.modoRankingEfetivo)
    },

    // O ranking (posição/medalha) segue o indicador selecionado no toggle.
    funcionariosOrdenados() {
      return Metricas.funcionariosOrdenados(this)
    },

    filtrosEficienciaAtivos() {
      return Metricas.filtrosEficienciaAtivos(this)
    },

    funcionariosFiltrados() {
      return Metricas.funcionariosFiltrados(this)
    },

    funcSelecionado() {
      return this.selecionado !== null ? this.funcionariosOrdenados[this.selecionado] : null
    },

    metricasSelecionado() {
      return this.funcSelecionado ? this.metricasFuncionario(this.funcSelecionado) : null
    },

    diferencaSelecionada() {
      return this.funcSelecionado ? this.calcularDiferencaEficiencia(this.funcSelecionado) : null
    },

    // Auditoria do funcionário selecionado (valores oficiais do módulo
    // compartilhado, sem substituir a referência pela ficha).
    totaisFuncionarioSelecionado() {
      if (!this.funcSelecionado) return null
      return calcularTotaisFuncionarioDia(this.funcSelecionado, this.etapasPorId, null, this.dataSelecionada) || null
    },

    funcionariosComProducao() {
      return Metricas.funcionariosComProducao(this)
    },

    eficienciaMediaTurma() {
      return this.eficienciaMediaPonderadaOps
    },
    eficienciaMediaTurmaReferencia() {
      return this.eficienciaMediaPonderadaOpsReferencia
    },

    // ── TURMA ─────────────────────────────────────────────
    // EFICIÊNCIA GERAL DA TURMA (número grande com a tag OFICIAL).
    //
    //   Geral da turma (%) =
    //       Σ (peças × tempo aplicado) de TODOS os profissionais × 100
    //       ─────────────────────────────────────────────────────────
    //              Σ (minutos efetivamente trabalhados)
    //
    // Por que SOMAR os acumulados em vez de tirar a média das eficiências
    // individuais: quem trabalhou 500 min precisa pesar 10× mais que quem
    // trabalhou 50 min. A média das eficiências daria o mesmo peso aos dois e
    // permitiria que um lançamento pequeno com 900% distorcesse o resultado.
    // Somando numeradores e denominadores, cada minuto trabalhado entra uma
    // única vez e o resultado é idêntico ao que sairia de um único acumulador
    // gigante da turma.
    //
    // QUEM ENTRA: profissionais com produção no dia e com a Geral disponível
    // (todas as etapas com produção têm tempo resolvido). Uma etapa sem Tempo
    // Ficha e sem Tempo Referência torna a Geral daquele profissional
    // indefinida — nesse caso ele fica FORA do numerador E do denominador, em
    // vez de ser contado com um tempo inventado (isso distorceria a turma).
    // Nenhum profissional é contado duas vezes: a lista é percorrida uma vez.
    eficienciaGeralTurma() {
      return Metricas.eficienciaGeralTurma(this)
    },

    // A média de referência da turma só é exibida se existir Tempo Referência
    // real em ao menos um profissional (sem mascarar a ficha como referência).
    eficienciaReferenciaTurmaExibida() {
      return Metricas.eficienciaReferenciaTurmaExibida(this)
    },

    gruposOpBrutos() {
      return agruparProducaoPorOp(this.funcionariosDia, this.etapasPorId, this.dataSelecionada).filter(g => g.producao > 0)
    },

    etapasDistintasPorOp() {
      const mapa = new Map()
      for (const funcionario of this.funcionariosDia || []) {
        for (const linha of funcionario.linhas || []) {
          if (!linha?.opId || !calcularTotalLinha(linha, funcionario)) continue
          if (!mapa.has(linha.opId)) mapa.set(linha.opId, new Set())
          mapa.get(linha.opId).add(linha.descricao || linha.etapaId || '—')
        }
      }
      return mapa
    },

    // Resumo por OP. Se a referência da OP não pôde ser resolvida (tempo
    // total de referência ou eficiência zerados), cai para a ficha e marca
    // `refFallback` para a tela sinalizar com "*".
    gruposProducaoPorOp() {
      return this.gruposOpBrutos
        .map(g => {
          const resumo = resumoConsolidadoOp(g)
          const opAtiva = this.opsAtivas.find(o => o.pecaId === g.opId)
          const refFallback =
            !valido(resumo.eficienciaReferencia) || !valido(resumo.tempoReferenciaTotal)

          return {
            ...resumo,
            ...(refFallback && valido(resumo.eficienciaFicha)
              ? {
                  eficienciaReferencia: resumo.eficienciaFicha,
                  tempoReferenciaTotal: resumo.tempoPadraoTotal,
                }
              : {}),
            refFallback: refFallback && valido(resumo.eficienciaFicha),
            nome: this.nomeDaOp(g.opId),
            metaConfigurada: opAtiva?.metaDia ?? null,
            multiplasEtapas: (this.etapasDistintasPorOp.get(g.opId)?.size || 0) > 1,
          }
        })
        .sort((a, b) => b.producao - a.producao)
    },

    eficienciaMediaPonderadaOps() {
      return calcularEficienciaMediaPonderadaOps(this.gruposOpBrutos, false)
    },

    // Fórmula REAL exibida abaixo das médias: capacidade total ÷ tempo total.
    // A média é ponderada pelo tempo trabalhado de cada OP (metodologia do
    // Linha Tex: nunca média de percentuais), por isso o resultado não é a
    // média simples das eficiências dos cards de OP.
    formulasMediaPonderadaOps() {
      const grupos = this.gruposOpBrutos.filter(g => g?.tempoTrabalhadoRegistrado > 0)
      if (!grupos.length) {
        return { ficha: 'sem tempo trabalhado registrado no período', referencia: 'sem tempo trabalhado registrado no período' }
      }

      const tempo = grupos.reduce((s, g) => s + g.tempoTrabalhadoRegistrado, 0)
      const capFicha = grupos.reduce((s, g) => s + g.tempoProduzidoFicha, 0)
      const refCompleta = grupos.every(g => g.tempoProduzidoReferencia != null)
      const capRef = refCompleta
        ? grupos.reduce((s, g) => s + g.tempoProduzidoReferencia, 0)
        : null

      const fmt = (n) => this.formatarDecimal(n)
      return {
        ficha: `(Σ capacidade ${fmt(capFicha)} min) ÷ (Σ tempo trabalhado ${fmt(tempo)} min) × 100`,
        referencia:
          capRef == null
            ? 'indisponível — há OP com produção sem Tempo Referência'
            : `(Σ capacidade ${fmt(capRef)} min) ÷ (Σ tempo trabalhado ${fmt(tempo)} min) × 100`,
      }
    },

    // Média de referência SEMPRE na base de Tempo Referência. Se alguma OP
    // tiver produção sem referência, o módulo devolve null e a tela mostra
    // "—" — nunca a ficha no lugar (isso reproduziria a Eficiência Ficha).
    eficienciaMediaPonderadaOpsReferencia() {
      const v = calcularEficienciaMediaPonderadaOps(this.gruposOpBrutos, true)
      return valido(v) ? v : null
    },

    temReferenciaIndisponivel() {
      return this.funcionariosComProducao.some(f => this.referenciaIndisponivelFuncionario(f))
    },

    // Etapa final de CADA OP (última do fluxo que casa com isEtapaFinal),
    // igual aos relatórios. Usada para contar "Peças entregues" de verdade.
    etapasFinaisPorOp() {
      return montarEtapasFinaisPorOp(this.pecas)
    },

    totalPecasGeral() {
      return this.funcionariosComProducao.reduce(
        (soma, f) => soma + this.calcularTotalFinalizadoFuncionario(f),
        0
      )
    },

    insights() {
      return Metricas.insights(this)
    },

    // ── RESUMO COMPARTILHADO COM O DASHBOARD ─────────────
    // Enviado ao pai (DashboardView) de forma reativa para alimentar os
    // gráficos de meta SEM nova requisição: usa as mesmas fontes oficiais
    // deste componente (metas reais das OPs do dia + peças finalizadas).
    resumoDiaProducao() {
      const meta = (this.opsAtivas || []).reduce(
        (soma, op) => soma + (Number(op.metaDia) || 0),
        0
      )
      return {
        data: this.dataSelecionada,
        meta,
        producao: this.totalPecasGeral,
        profissionais: this.funcionariosComProducao.length,
        ops: (this.gruposProducaoPorOp || []).map(op => ({
          opId: op.opId,
          nome: op.nome,
          meta: op.metaConfigurada,
          producao: op.producao,
        })),
      }
    },

    // ── DETALHAMENTO DO PROFISSIONAL SELECIONADO ──────────
    // Só LÊ as métricas e funções oficiais; nada é recalculado por fora.
    analiseDetalhe() {
      const func = this.funcSelecionado
      const m = this.metricasSelecionado
      if (!func || !m || !m.producao) return null

      const tempoTrab = m.tempoRegistrado
      if (!valido(tempoTrab)) return null
      const producao = m.producao
      const t = m.totais

      // tempo por peça = tempo total ÷ peças (média ponderada pelas etapas)
      const porPeca = (total) => (total == null ? null : total / producao)
      // capacidade teórica = tempoTrabalhado ÷ tempoPorPeça (sem arredondar antes)
      const capDe = (tempoPeca) => (tempoPeca == null ? null : tempoTrab / tempoPeca)
      // eficiência comparativa (mesma base da oficial): tempo total ÷ trabalhado × 100
      const eficDe = (total) => (total == null ? null : (total / tempoTrab) * 100)

      const tPadrao = porPeca(t.padrao)
      const tFicha = porPeca(t.ficha)
      const tRef = this.isFabrica ? porPeca(t.ref) : null
      const tUsado = porPeca(t.usado)

      const linhaPadrao = {
        chave: 'padrao', rotulo: 'Tempo Padrão da Etapa', cenario: 'comparativo',
        tempo: tPadrao, capacidade: capDe(tPadrao), eficiencia: eficDe(t.padrao), destaque: false,
      }
      const linhaFicha = {
        chave: 'ficha', rotulo: 'Tempo Ficha', cenario: 'Eficiência Ficha',
        tempo: tFicha, capacidade: capDe(tFicha), eficiencia: m.ficha, destaque: false,
      }
      const linhaRef = this.isFabrica
        ? {
            chave: 'ref', rotulo: 'Tempo Referência Profissional', cenario: 'Eficiência Referência',
            tempo: tRef, capacidade: capDe(tRef), eficiencia: m.referencia, destaque: false,
          }
        : null
      const linhaGeral = {
        chave: 'efetivo', rotulo: 'Tempo Efetivamente Utilizado', cenario: 'Eficiência Geral — oficial',
        tempo: tUsado, capacidade: capDe(tUsado), eficiencia: m.geral, destaque: true,
      }

      const referencias = [linhaPadrao, linhaFicha]
      if (linhaRef) referencias.push(linhaRef)
      referencias.push(linhaGeral)

      // Explicação dinâmica (baseada nas escolhas reais por etapa)
      const escolhas = m.linhas
      const nRef = escolhas.filter(l => l.origem === 'referencia').length
      const nPad = escolhas.filter(l => l.origem === 'padrao').length
      const nSem = escolhas.filter(l => l.origem === null).length
      let explicacao
      if (!escolhas.length) {
        explicacao = 'Dados insuficientes para determinar o cenário da Eficiência Geral.'
      } else if (escolhas.length === 1) {
        explicacao = escolhas[0].motivo
      } else {
        const partes = []
        if (nRef) partes.push(`${nRef} etapa(s) usaram o Tempo Referência do Profissional (por ser menor que o Tempo Ficha)`)
        if (nPad) partes.push(`${nPad} etapa(s) usaram o Tempo Padrão da Etapa`)
        if (nSem) partes.push(`${nSem} etapa(s) não tinham tempo disponível`)
        explicacao = `A Eficiência Geral escolhe o tempo etapa a etapa: ${partes.join('; ')}. O motivo de cada etapa está detalhado abaixo.`
      }

      let aviso = null
      if (m.geral == null) {
        aviso = 'Há etapas com produção sem tempo disponível; a Eficiência Geral ficou indisponível em vez de usar um valor inventado.'
      }

      // Impacto Ficha × Referência (só com os dois tempos completos)
      let impacto = null
      if (this.isFabrica && tFicha != null && tRef != null) {
        const capFicha = capDe(tFicha)
        const capRef = capDe(tRef)
        impacto = {
          tempoFicha: tFicha,
          tempoRef: tRef,
          difMin: tRef - tFicha,
          varPct: ((tRef - tFicha) / tFicha) * 100,
          capFicha,
          capRef,
          impactoPecas: capRef - capFicha,
        }
      }

      const grafico = [
        { chave: 'g-padrao', rotulo: 'Tempo Padrão da Etapa (capacidade)', valor: linhaPadrao.capacidade, tipo: 'teorica' },
        { chave: 'g-ficha', rotulo: 'Tempo Ficha (capacidade)', valor: linhaFicha.capacidade, tipo: 'teorica' },
      ]
      if (linhaRef) {
        grafico.push({ chave: 'g-ref', rotulo: 'Tempo Referência (capacidade)', valor: linhaRef.capacidade, tipo: 'teorica' })
      }
      grafico.push({ chave: 'g-geral', rotulo: 'Tempo Efetivo — Geral oficial (capacidade)', valor: linhaGeral.capacidade, tipo: 'oficial' })
      grafico.push({ chave: 'g-real', rotulo: 'Produção real', valor: producao, tipo: 'real' })

      return {
        producao,
        tempoTrabalhado: tempoTrab,
        origem: m.origem,
        geral: linhaGeral,
        ficha: linhaFicha,
        referenciaProf: linhaRef,
        multiplasEtapas: escolhas.length > 1,
        referencias,
        escolhas,
        explicacao,
        aviso,
        impacto,
        grafico,
      }
    },
  },

  watch: {
    // Compartilha o resumo do dia com o Dashboard (gráficos de meta):
    // dispara sempre que os dados do dia mudam, sem requisição adicional.
    resumoDiaProducao: {
      deep: true,
      handler(novo) {
        this.$emit('resumo-dia', novo)
      },
    },
    filtro: {
      deep: true,
      handler() {
        this.buscarMetaDia()
      },
    },
  },

  async mounted() {
    this.iniciarSocket()
    await this.aguardarConexaoSocket()
    await this.garantirEtapas()
    await this.buscarMetaDia()

    // Retentativa a cada 30s: se a busca anterior ainda estiver em andamento,
    // buscarMetaDia compartilha a mesma promise (nada é disparado 2x).
    this._intervaloRetentativa = setInterval(() => {
      if (socket.connected) this.buscarMetaDia()
    }, 30000)
  },

  beforeUnmount() {
    clearInterval(this._intervaloRetentativa)
    // Informa o pai que o resumo do dia não está mais disponível.
    this.$emit('resumo-dia', null)
    // Remove SOMENTE os handlers desta instância. Antes havia socket.off() +
    // socket.disconnect(): isso apagava os listeners e derrubava a conexão
    // compartilhada com a DashboardView, quebrando o tempo real da tela pai
    // toda vez que o v-if deste componente desmontasse.
    this.removerHandlersSocket()
    this._metaEmAndamento = null
  },

  methods: {
    obterMinutosTrabalhoDia(dataFiltro) {
      try {
        const salvo = localStorage.getItem(LOCAL_STORAGE_MINUTOS_KEY)
        if (salvo && !isNaN(Number(salvo))) return Number(salvo)
      } catch { /* ignora falha de storage */ }
      return minutosDisponiveisDia(dataFiltro)
    },

    // ══════════════════════════════════════════════════════════════════
    // TEMPO APLICADO DE UMA LINHA (etapa × OP de UM profissional)
    // ══════════════════════════════════════════════════════════════════
    // Esta é a única decisão de tempo da Eficiência Geral. Unidade: minutos
    // por peça (o mesmo do Tempo Ficha, portanto comparável diretamente).
    //
    // TEMPOS ENVOLVIDOS:
    //   • tFicha → Tempo Ficha da ETAPA (`producao_etapa.tempo_padrao`), o
    //              mesmo que a Eficiência Ficha usa (resolverTempoPadrao).
    //   • tRef   → Tempo Referência DESTE profissional para esta etapa/OP,
    //              escolhido pela data da tela (resolverTempoReferenciaComOrigem
    //              → manual → OP/etapa/data → mesma etapa em outra OP).
    //              Nunca pega o tempo de outro profissional.
    //
    // REGRA (SAM — fonte única: utils/calculosProducao.resolverSam, a mesma
    // dos relatórios oficiais, que rodam com `usarMenorTempo: true`):
    //   1. se os dois existem → usa o MENOR (o padrão mais rápido que a peça
    //      já tem comprovado);
    //   2. se só um existe  → usa o que existe (antes, referência sem ficha
    //      era descartada e a Geral inteira ficava "—");
    //   3. se nenhum existe → indefinido (null), nunca um valor inventado.
    //
    // Detalhe: usando um tempo MENOR por peça, a capacidade gerada é menor e o
    // percentual cai. É o comportamento correto da fórmula (a peça "vale"
    // menos minutos quando o padrão é mais rápido) e é o que os relatórios
    // oficiais fazem.
    resolverTempoOficialLinha(func, linha, quantidade) {
      return Metricas.resolverTempoOficialLinha(this, func, linha, quantidade)
    },

    /**
     * Tempo Referência da linha com as referências filtradas pela OP.
     *
     * A lista da etapa vem com as referências de TODAS as OPs. Sem o filtro,
     * a produção de uma OP pegava a referência mais recente de outra OP —
     * valor que nunca valeu para esta peça. O relatório já filtra assim.
     */
    resolverTempoRefDaLinha(func, linha) {
      return Metricas.resolverTempoRefDaLinha(this, func, linha)
    },

    // Explicação textual da escolha feita em resolverTempoOficialLinha —
    // é o que aparece etapa a etapa no painel de detalhes (auditoria).
    motivoEscolhaOficial(dados) {
      return Metricas.motivoEscolhaOficial(dados)
    },

    // ══════════════════════════════════════════════════════════════════
    // EFICIÊNCIA GERAL (OFICIAL) DE UM PROFISSIONAL — MEMÓRIA DE CÁLCULO
    // ══════════════════════════════════════════════════════════════════
    // FÓRMULA
    //
    //   Eficiência Geral (%) =
    //       Σ (peças do lançamento × tempo aplicado do lançamento) × 100
    //       ───────────────────────────────────────────────────────────
    //                    Σ (minutos efetivamente trabalhados)
    //
    //   tempo aplicado = MENOR entre Tempo Ficha da etapa e Tempo Referência
    //                    do profissional naquela etapa/OP/data (regra SAM);
    //                    se só um dos dois existir, usa-se o que existir.
    //                    → resolverTempoOficialLinha()
    //
    // DADOS UTILIZADOS (montados em executarBuscaMetaDia, já normalizados)
    //   • peças ......... linha.registros[hora].quantidade
    //   • minutos ....... linha.registros[hora].tempoProduzido
    //                     (minutos daquela hora; no máximo 60 por hora/pessoa)
    //   • Tempo Ficha ... linha.tempoPadrao (producao_etapa.tempo_padrao),
    //                     com fallback para o cadastro da etapa
    //   • Tempo Ref. .... resolverTempoReferenciaComOrigem(func, linha, …, data)
    //   • ausência ...... horas bloqueadas por ausência são descartadas dos
    //                     DOIS lados (peças e minutos), pela mesma função
    //
    // ETAPAS DO CÁLCULO
    //   1. Para cada linha (etapa × OP) do profissional, varre os registros de
    //      hora em hora e acumula, no MESMO laço, as peças e os minutos. Isso
    //      garante que numerador e denominador cubram exatamente os mesmos
    //      lançamentos — o erro clássico aqui é somar o tempo de um lugar e a
    //      produção de outro, o que infla o percentual.
    //   2. Resolve o tempo aplicado da linha e acumula `peças × tempo` em
    //      quatro acumuladores INDEPENDENTES: padrão, ficha, referência e o
    //      usado pela Geral. Nenhum indicador é derivado do outro.
    //   3. Divide o acumulado usado pela soma dos minutos. Se alguma linha com
    //      produção ficou sem tempo resolvido, a Geral fica INDISPONÍVEL
    //      (null → "—") em vez de completar com um tempo inventado.
    //   4. Arredonda só no fim (2 casas), para o número exibido bater com a
    //      fórmula mostrada no painel de detalhes.
    //
    // POR QUE RAZÃO DE TOTAIS (e nunca média de percentuais)
    //   Eficiência é razão, não média. Somando peças × tempo e minutos de
    //   todas as etapas, cada lançamento pesa exatamente o tempo que consumiu;
    //   uma média de percentuais daria o mesmo peso a 10 min e a 500 min. É a
    //   mesma metodologia dos relatórios oficiais do backend
    //   (backend/utils/producaoCalculos.js → montarEficienciasPorCriterio), em
    //   que a Geral também é o consolidado do tempo aplicado.
    calcularMetricasFuncionario(func) {
      return Metricas.calcularMetricasFuncionario(this, func)
    },

    metricasFuncionario(func) {
      return Metricas.metricasFuncionario(this, func)
    },

    // Valor numérico para ordenar; indisponível vai para o fim da lista.
    valorMetrica(func, modo) {
      return Metricas.valorMetrica(this, func, modo)
    },

    passaFaixaEficiencia(valor, faixa) {
      return Metricas.passaFaixaEficiencia(valor, faixa)
    },

    referenciaIndisponivelFuncionario(func) {
      return Metricas.referenciaIndisponivelFuncionario(this, func)
    },

    // Diferença Referência − Ficha; null se algum dos dois não existir.
    calcularDiferencaEficiencia(func) {
      return Metricas.calcularDiferencaEficiencia(this, func)
    },

    // ── ORDENAÇÃO ─────────────────────────────────────────
    definirModoOrdenacao(modo) {
      return Metricas.definirModoOrdenacao(this, modo)
    },

    carregarModoOrdenacao() {
      return Metricas.carregarModoOrdenacao()
    },

    alternarFiltroOp(opId) {
      this.filtroOpId = this.filtroOpId === opId ? 'todas' : opId
    },

    // ── SOCKET ────────────────────────────────────────────
    // O socket é compartilhado com outros componentes (cache do socket.io-client),
    // então cada handler é nomeado e apenas ele é removido — nunca um socket.off()
    // genérico, que apagaria os listeners das demais telas.
    iniciarSocket() {
      this.removerHandlersSocket()

      const cnpj = this.store.pegar_usuario?.cnpj

      this._aoConectar = () => {
        this.socketConectado = true
        // Reconexão: eventos podem ter sido perdidos → força uma busca nova.
        if (this._jaConectouUmaVez) this.buscarMetaDia({ forcar: true })
        this._jaConectouUmaVez = true
      }
      this._aoDesconectar = () => { this.socketConectado = false }

      socket.on('connect', this._aoConectar)
      socket.on('disconnect', this._aoDesconectar)
      if (cnpj) {
        this._eventoAtualizacao = `nova_atualizacao_${cnpj}`
        this._aoAtualizar = () => this.onAtualizacaoRemota()
        socket.on(this._eventoAtualizacao, this._aoAtualizar)
      }

      if (!socket.connected) socket.connect()
      else this.socketConectado = true
    },

    removerHandlersSocket() {
      if (this._aoConectar) socket.off('connect', this._aoConectar)
      if (this._aoDesconectar) socket.off('disconnect', this._aoDesconectar)
      if (this._aoAtualizar && this._eventoAtualizacao) {
        socket.off(this._eventoAtualizacao, this._aoAtualizar)
      }
      this._aoConectar = null
      this._aoDesconectar = null
      this._aoAtualizar = null
    },

    // Rajada de eventos Socket.IO vira UMA busca (debounce agrupa), e `forcar`
    // descarta uma busca em andamento — ela é anterior ao evento.
    onAtualizacaoRemota: debounce(function () {
      this.buscarMetaDia({ forcar: true })
    }, 800),

    aguardarConexaoSocket(timeoutMs = 5000) {
      if (socket.connected) {
        this.socketConectado = true
        return Promise.resolve()
      }
      return new Promise(resolve => {
        const timeout = setTimeout(() => {
          socket.off('connect', onConnect)
          resolve()
        }, timeoutMs)
        const onConnect = () => { clearTimeout(timeout); resolve() }
        socket.once('connect', onConnect)
      })
    },

    emitirComAck(evento, payload, timeoutMs = 8000) {
      return new Promise((resolve, reject) => {
        let finalizado = false
        const timeout = setTimeout(() => {
          if (finalizado) return
          finalizado = true
          reject(new Error('Tempo esgotado aguardando confirmação do servidor.'))
        }, timeoutMs)

        socket.emit(evento, payload, (resposta) => {
          if (finalizado) return
          finalizado = true
          clearTimeout(timeout)
          resolve(resposta)
        })
      })
    },

    // ── PEÇAS / ETAPAS (base do tempo de referência) ──────
    // O tempo de referência de cada profissional vem das etapas das peças.
    // Se esse carregamento falha (servidor "dormindo" no Render, rede, etc.)
    // ou chega depois do cálculo, a referência some. Por isso:
    //  - tentamos até 3 vezes com espera crescente;
    //  - uma única promise compartilhada evita corrida entre chamadas;
    //  - aceitamos qualquer lista de peças devolvida (não só em_progresso).
    garantirEtapas() {
      if (this.etapasPorId.size) return Promise.resolve()
      if (!this._promessaEtapas) {
        this._promessaEtapas = this.carregarPecas().finally(() => { this._promessaEtapas = null })
      }
      return this._promessaEtapas
    },

    async carregarPecas() {
      for (let tentativa = 1; tentativa <= 3; tentativa++) {
        try {
          // Mesma URL/parâmetros do GET /pecas da DashboardView: se ela já
          // estiver buscando, compartilhamos a MESMA requisição em andamento.
          const res = await compartilhar(chaveGet('/pecas'), () =>
            api.get('/pecas', {
              headers: { Authorization: this.store.pegar_token },
            })
          )

          const grupos = res.data?.peca || {}
          const todas = []
          const vistos = new Set()
          for (const lista of Object.values(grupos)) {
            if (!Array.isArray(lista)) continue
            for (const p of lista) {
              const chave = p?.id_da_op ?? p
              if (vistos.has(chave)) continue
              vistos.add(chave)
              todas.push(p)
            }
          }

          const indice = new Map()
          for (const peca of todas) {
            for (const etapa of (peca.etapas || [])) {
              const idFuncao = etapa.id_da_funcao || etapa.etapa?.id_da_funcao
              if (!idFuncao) continue
              if (!indice.has(idFuncao)) indice.set(idFuncao, [])
              indice.get(idFuncao).push(etapa)
            }
          }

          this.pecas = todas
          this.etapasPorId = indice
          this._ultimoCarregamentoPecas = Date.now()
          if (indice.size) return
        } catch (err) {
          console.error('Falha ao carregar peças (tentativa ' + tentativa + ')', err)
        }
        await esperar(1500 * tentativa)
      }
    },

    nomeDaOp(pecaId) {
      const opAtiva = this.opsAtivas.find(o => o.pecaId === pecaId)
      if (opAtiva?.descricao) return String(opAtiva.descricao)

      const peca = this.pecas.find(p => p.id_da_op === pecaId)
      return String(peca?.descricao || peca?.descricaoPeca || pecaId)
    },

    // ── BUSCAR META ───────────────────────────────────────
    // Ponto único de entrada da busca. Várias origens disparam a mesma consulta
    // quase ao mesmo tempo (mounted, watch do filtro, intervalo de 30s, reconnect
    // e eventos Socket.IO): com os MESMOS parâmetros todas compartilham a mesma
    // promise; parâmetros diferentes (filtro trocou) liberam uma nova consulta.
    buscarMetaDia({ forcar = false } = {}) {
      const chave = `meta-dia|${this.store.pegar_usuario?.cnpj || ''}|${JSON.stringify(this.filtro ?? null)}`
      const atual = this._metaEmAndamento

      if (atual && atual.chave === chave && !atual.obsoleta && !forcar) {
        return atual.promessa
      }
      // A anterior (outro filtro, ou anterior ao evento de socket) não pode ser
      // reaproveitada: marcada como obsoleta, a próxima chamada busca de novo.
      if (atual) atual.obsoleta = true

      const entrada = { chave, obsoleta: false, promessa: null }
      entrada.promessa = this.executarBuscaMetaDia().finally(() => {
        if (this._metaEmAndamento === entrada) this._metaEmAndamento = null
      })
      this._metaEmAndamento = entrada
      return entrada.promessa
    },

    // Corpo da busca. O guarda `ultimaBuscaId` garante que a resposta de um
    // filtro antigo nunca sobrescreva a do filtro mais recente.
    async executarBuscaMetaDia() {
      await this.aguardarConexaoSocket()
      // Nunca calcula eficiência sem o índice de etapas.
      await this.garantirEtapas()

      const dataDaRequisicao = this.filtro
      this.ultimaBuscaId = (this.ultimaBuscaId || 0) + 1
      const buscaId = this.ultimaBuscaId
      this.carregandoMeta = true
      this.loading = this.dataCarregada === null

      try {
        const response = await this.emitirComAck('buscar-meta-dia', {
          estabelecimento: this.filtro.estabelecimento ?? this.store.pegar_usuario.cnpj,
          data: this.dataSelecionada,
        })
        if (buscaId !== this.ultimaBuscaId) return
        this.carregandoMeta = false
        this.loading = false
        if (!response?.sucesso) return

        const meta = response.metaDia

        // O tipo de produção é definido ANTES de qualquer retorno antecipado.
        const usuario = this.store.pegar_usuario
        this.tipoProducao =
          usuario?.tipo_de_producao ||
          meta?.Estabelecimento?.tipo_de_producao ||
          meta?.tipo_de_producao ||
          this.tipoProducao ||
          null

        if (!meta) {
          this.opsAtivas = []
          this.funcionariosDia = []
          this.dataCarregada = dataDaRequisicao
          return
        }

        // Se alguma OP do dia não está no índice de peças (OP nova), recarrega
        // uma vez (no máximo a cada 30s) para ter os tempos de referência dela.
        const opDesconhecida = (meta.pecas || []).some(
          p => p?.id_da_op != null && !this.pecas.some(x => x.id_da_op === p.id_da_op)
        )
        if (opDesconhecida && Date.now() - (this._ultimoCarregamentoPecas || 0) > 30000) {
          await this.carregarPecas()
          if (buscaId !== this.ultimaBuscaId) return
        }

        this.opsAtivas = (meta.pecas || []).map(p => ({
          pecaId: p.id_da_op,
          metaDia: p.meta || 0,
          tempoPadrao: p.peca?.tempo_padrao || 0,
          status: p.peca?.status,
          descricao: p.peca?.descricao,
        }))

        const pecasPorOpId = new Map()
        for (const p of meta.pecas || []) {
          if (p?.id_da_op != null) pecasPorOpId.set(p.id_da_op, p)
        }

        const novosFuncionarios = []

        for (const metaFunc of meta.funcionarios || []) {
          const linhas = []

          for (const producao of metaFunc.producoes || []) {
            const etapaId = producao.id_da_funcao
            const opId = producao.id_da_op || null

            const pecaDaOp = opId != null ? pecasPorOpId.get(opId) : null
            const tempoPadraoPeca = Number(pecaDaOp?.peca?.tempo_padrao || 0)

            let linha = linhas.find(l => l.etapaId === etapaId && l.opId === opId)
            if (!linha) {
              linha = {
                id: `${metaFunc.funcionarioId}-${etapaId}-${opId || 'sem-op'}`,
                tipo: linhas.length === 0 ? 'principal' : 'extra',
                etapaId,
                descricao: producao.producao_etapa?.descricao || '',
                tempoPadrao: producao.producao_etapa?.tempo_padrao || 0,
                opId,
                opDescricao: pecaDaOp?.peca?.descricao || '',
                tempoPadraoPeca,
                modoTempo: 'padrao',
                referenciaSelecionadaId: null,
                registros: {},
              }
              linhas.push(linha)
            }

            const hora = producao.hora_registro
            if (!hora) continue

            // Dois apontamentos da mesma etapa/OP na MESMA hora se SOMAM.
            // Antes o segundo sobrescrevia o primeiro: as peças e os minutos
            // do primeiro desapareciam do painel (o relatório soma os dois).
            const anterior = linha.registros[hora]
            linha.registros[hora] = {
              quantidade: (anterior?.quantidade || 0) + (producao.quantidade_pecas || 0),
              tempoProduzido: (anterior?.tempoProduzido || 0) + (producao.tempo_produzido || (producao.hora_registro === '16:54' ? 84 : 60)),
            }
          }

          novosFuncionarios.push({
            email: metaFunc.funcionarioId,
            nome: metaFunc.funcionario?.nome || metaFunc.funcionarioId,
            foto: metaFunc.funcionario?.foto || null,
            ausencia: metaFunc.ausencia || null,
            linhas,
          })
        }

        // Restaura as escolhas de tempo ANTES de publicar os dados no estado
        // reativo. Antes, a restauração alterava objetos depois da atribuição,
        // o que em Vue 3 não dispara recálculo e podia deixar a tela com o
        // modo antigo.
        this.restaurarModoTempoReferencia(novosFuncionarios)

        this.funcionariosDia = novosFuncionarios
        this.dataCarregada = dataDaRequisicao
      } catch (err) {
        console.error(err)
        this.carregandoMeta = false
        this.loading = false
      }
    },

    restaurarModoTempoReferencia(funcionarios) {
      const estabelecimento = this.store.pegar_usuario?.cnpj || ''
      const data = this.dataSelecionada
      if (!estabelecimento || !data) return

      for (const func of funcionarios || []) {
        for (const linha of func.linhas || []) {
          if (!linha.etapaId) continue
          const chaveLS = chaveLocalStorageTempoRef(estabelecimento, data, func.email, linha.opId, linha.etapaId)
          const escolha = lerTempoRefLocalStorage(chaveLS)
          if (escolha && (escolha.modoTempo === 'padrao' || escolha.referenciaSelecionadaId)) {
            linha.modoTempo = escolha.modoTempo
            linha.referenciaSelecionadaId = escolha.referenciaSelecionadaId || null
          }
        }
      }
    },

    isEtapaFinal(linha) {
      return isEtapaFinal(linha)
    },

    // ── TOTAIS ────────────────────────────────────────────
    calcularTotalLinha(linha) {
      return calcularTotalLinha(linha, this.funcSelecionado)
    },

    calcularTotalFuncionario(func) {
      if (!Array.isArray(func?.linhas)) return 0
      return func.linhas.reduce((soma, linha) => soma + calcularTotalLinha(linha, func), 0)
    },

    calcularTotalFinalizadoFuncionario(func) {
      return calcularPecasFinalizadasFuncionario(func, this.etapasFinaisPorOp)
    },

    temProducao(func) {
      return this.calcularTotalFuncionario(func) > 0
    },

    // ── EFICIÊNCIA POR ETAPA (aba "Etapas") ───────────────
    // Tempo exibido na aba Etapas: base de REFERÊNCIA (sem a regra do menor
    // tempo). Sem referência cadastrada, cai para o tempo padrão — e a tela
    // sinaliza com "(usando ficha)", como já fazia.
    // ── POR HORA ──────────────────────────────────────────
    // ── HELPERS DE UI ─────────────────────────────────────
    // Faixas legadas (OPs, etapas, por hora): >= 90 verde · >= 60 amarelo.
    clsEfic(pct) { return Metricas.clsEfic(pct) },

    // Faixas das TRÊS eficiências (só visuais): > 75 verde · > 60 amarelo · <= 60 vermelho.
    // Calculada individualmente para cada valor; indisponível fica neutro.
    clsEficPrincipal(pct) { return Metricas.clsEficPrincipal(pct) },

    legendaEfic(pct) { return Metricas.legendaEfic(pct) },

    formatarEficiencia(valor) { return Metricas.formatarEficiencia(valor) },

    formatarDecimal(valor) { return Metricas.formatarDecimal(valor) },

    formatarOrigem(origem) { return Metricas.formatarOrigem(origem) },

    // Origem do tempo da Eficiência Geral. `curto` para a coluna da lista.
    rotuloOrigem(origem, curto = false) { return Metricas.rotuloOrigem(origem, curto) },

    selecionar(idx) {
      this.selecionado = this.selecionado === idx ? null : idx
    },

    initials(nome) { return Metricas.initials(nome) },

    onImgError(e) { e.target.style.display = 'none' },

    // Tolerante ao formato de retorno de resolverTempoReferenciaComOrigem.
    extrairTempoRef(r) {
      if (r == null) return null
      if (typeof r === 'number') return Metricas.numValido(r)
      return Metricas.numValido(r.tempoRef ?? r.tempo ?? r.tempoReferencia ?? r.valor)
    },

    fmtPct(v) { return Metricas.fmtPct(v) },

    larguraBarra(v) { return Metricas.larguraBarra(v) },

    fmtTempo(v) { return Metricas.fmtTempo(v) },

    fmtMin(v) { return Metricas.fmtMin(v) },

    // Totais vindos do módulo compartilhado: sem valor válido = indisponível.
    fmtTempoTotal(v) { return Metricas.fmtTempoTotal(v) },

    fmtDif(v) { return Metricas.fmtDif(v) },

    fmtPecas(n) { return Metricas.fmtPecas(n) },

    fmtSinal(n, casas) { return Metricas.fmtSinal(n, casas) },

    // ── GRÁFICO ───────────────────────────────────────────
    rankIcon(i) { return Metricas.rankIcon(i) },
  },
}
</script>

<style scoped>
.ref-aviso {
  margin-top: 12px;
  padding: 8px 12px;
  font-size: 12px;
  color: var(--a700);
  background: var(--a100);
  border-radius: var(--rs);
}

.painel {
  --g900: #052e16;
  --g800: #14532d;
  --g700: #166534;
  --g600: #16a34a;
  --g200: #bbf7d0;
  --g100: #dcfce7;
  --g50:  #f0fdf4;

  --a700: #92400e;
  --a600: #d97706;
  --a100: #fef3c7;

  --r700: #991b1b;
  --r600: #dc2626;
  --r100: #fee2e2;

  --ink:  #0d1512;
  --ink2: #2d3f39;
  --ink3: #6b7f79;
  --line: #e3e8e6;
  --surf: #f6f8f7;
  --bg:   #ffffff;

  --rc: 10px;
  --rp: 999px;
  --rs: 6px;

  font-size: 14px;
  line-height: 1.5;
  border-radius: 10px;
  background: var(--bg);
  color: var(--ink);
  width: 100%;
  box-sizing: border-box;
  padding: 0;
}

/* ══════════════ HERO / CABEÇALHO ══════════════ */
.hero {
  padding: 20px 24px 16px;
  border-bottom: 1px solid var(--line);
  background: var(--bg);
}

.hero-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}

.hero-title-group {
  display: flex;
  align-items: center;
  gap: 12px;
}

.hero-title {
  font-size: 17px;
  font-weight: 700;
  color: var(--ink);
  margin: 0;
  letter-spacing: -.01em;
}

.socket-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--ink3);
  background: var(--surf);
  border: 1px solid var(--line);
  border-radius: var(--rp);
  padding: 3px 10px 3px 8px;
}

.socket-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--r600);
  flex-shrink: 0;
  transition: background .3s;
}

.socket-dot.conectado { background: var(--g600); }
.socket-pill.conectado { color: var(--g700); }

.btn-ghost {
  height: 32px;
  padding: 0 14px;
  border-radius: var(--rp);
  border: 1px solid var(--line);
  background: var(--surf);
  color: var(--ink2);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background .12s, border-color .12s;
  font-family: inherit;
}
.btn-ghost:hover { background: var(--line); }

/* Grade principal de indicadores: eficiências em destaque + compactos */
.hero-metrics {
  display: grid;
  grid-template-columns: repeat(2, minmax(160px, 1fr)) 1fr;
  gap: 12px;
  align-items: stretch;
}

.metric-featured {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 4px;
  background: var(--g800);
  border-radius: var(--rc);
  padding: 16px 20px;
  min-height: 84px;
}

.metric-featured.solo { grid-column: span 2; }

.mf-label {
  font-size: 11.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: .09em;
  color: var(--g200);
}

.mf-origem {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: .05em;
  color: var(--g100);
}

.mf-val {
  font-size: 32px;
  font-weight: 700;
  color: #fff;
  letter-spacing: -.03em;
  line-height: 1;
}
.mf-val small { font-size: 17px; font-weight: 600; opacity: .8; }

.metrics-compact {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  gap: 10px;
}

.metric-chip {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 3px;
  background: var(--surf);
  border: 1px solid var(--line);
  border-radius: var(--rc);
  padding: 10px 16px;
}

.mc-label {
  font-size: 10.5px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: .08em;
  color: var(--ink3);
}

.mc-val {
  font-size: 18px;
  font-weight: 600;
  color: var(--ink);
  letter-spacing: -.02em;
}

.peca-chip {
  font-size: 13px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ── Insights ── */
.insights-bar { margin-top: 14px; }

.insights-toggle {
  display: flex;
  align-items: center;
  gap: 6px;
  background: none;
  border: none;
  color: var(--ink2);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  padding: 4px 0;
  font-family: inherit;
}

.insights-chevron {
  display: inline-block;
  transition: transform .15s ease;
  color: var(--ink3);
}
.insights-chevron.open { transform: rotate(90deg); }

.insights-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 10px;
  margin-top: 10px;
}

.insight-card {
  display: flex;
  align-items: center;
  gap: 10px;
  background: var(--surf);
  border: 1px solid var(--line);
  border-radius: var(--rc);
  padding: 10px 14px;
}

.insight-icon { font-size: 18px; line-height: 1; }

.insight-body { display: flex; flex-direction: column; gap: 1px; min-width: 0; }

.insight-label {
  font-size: 10.5px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: .06em;
  color: var(--ink3);
}

.insight-val {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.fade-collapse-enter-active, .fade-collapse-leave-active {
  transition: opacity .15s ease, max-height .2s ease;
  overflow: hidden;
}
.fade-collapse-enter-from, .fade-collapse-leave-to {
  opacity: 0;
  max-height: 0;
}
.fade-collapse-enter-to, .fade-collapse-leave-from {
  opacity: 1;
  max-height: 200px;
}

/* ══════════════ DETALHE POR OP ══════════════ */
.ops-detalhe {
  padding: 16px 24px;
  border-bottom: 1px solid var(--line);
  background: var(--surf);
}

.ops-detalhe-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 12px;
}

.op-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  text-align: left;
  background: var(--bg);
  border: 1px solid var(--line);
  border-radius: var(--rc);
  padding: 14px 16px;
  cursor: pointer;
  font-family: inherit;
  transition: border-color .12s, box-shadow .12s, transform .1s;
}

.op-card:hover { border-color: var(--g600); }
.op-card:active { transform: scale(.995); }
.op-card.ativa {
  border-color: var(--g600);
  box-shadow: 0 0 0 2px var(--g100);
}

.op-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.op-card-nome {
  font-size: 14.5px;
  font-weight: 700;
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.op-detalhe-tag {
  font-size: 9.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: .05em;
  color: var(--a700);
  background: var(--a100);
  border-radius: var(--rp);
  padding: 2px 7px;
  white-space: nowrap;
  flex-shrink: 0;
}

.op-card-numeros {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px 14px;
}

.op-num { display: flex; flex-direction: column; gap: 1px; }

.op-num-val {
  font-size: 16px;
  font-weight: 700;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}
.op-num-val small { font-size: 11px; font-weight: 600; color: var(--ink3); margin-left: 2px; }

.op-num-label {
  font-size: 10px;
  font-weight: 600;
  color: var(--ink3);
  text-transform: uppercase;
  letter-spacing: .04em;
}

.op-card-eficiencias {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.op-card-formulas {
  border-top: 1px dashed var(--line);
  padding-top: 8px;
  margin-top: -2px;
}

.op-card-formulas summary {
  font-size: 10.5px;
  font-weight: 600;
  color: var(--ink3);
  cursor: pointer;
  list-style: none;
}
.op-card-formulas summary::-webkit-details-marker { display: none; }
.op-card-formulas summary:hover { color: var(--ink2); }

.op-detalhe-formula {
  display: flex;
  align-items: center;
  gap: 6px;
  font-family: monospace;
  font-size: 11px;
  color: var(--ink3);
  flex-wrap: wrap;
  margin-top: 6px;
}

.formula-expr { color: var(--ink3); }
.formula-result { font-weight: 700; }
.formula-result.verde    { color: var(--g700); }
.formula-result.amarelo  { color: var(--a600); }
.formula-result.vermelho { color: var(--r600); }

/* Resumo das médias — dois cards lado a lado */
.resumo-medias {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
  margin-top: 14px;
}
.resumo-medias.single { grid-template-columns: 1fr; }

.resumo-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
  background: var(--bg);
  border: 1px solid var(--line);
  border-radius: var(--rc);
  padding: 14px 16px;
}

.resumo-icon { font-size: 16px; margin-bottom: 2px; }

.resumo-label {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--ink3);
}

.resumo-valor {
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -.02em;
}
.resumo-valor.verde    { color: var(--g700); }
.resumo-valor.amarelo  { color: var(--a600); }
.resumo-valor.vermelho { color: var(--r600); }

.resumo-formula {
  font-family: monospace;
  font-size: 10.5px;
  color: var(--ink3);
  word-break: break-all;
  margin-top: 2px;
}

/* ══════════════ FILTROS ══════════════ */
.filtros-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 14px 24px;
  border-bottom: 1px solid var(--line);
}

.search-input {
  font-size: 13px;
  padding: 6px 12px;
  border: 1px solid var(--line);
  border-radius: var(--rp);
  background: var(--surf);
  color: var(--ink);
  width: 220px;
  transition: border-color .15s;
  font-family: inherit;
}
.search-input:focus { outline: none; border-color: var(--g600); }

.filtro-select {
  font-size: 12.5px;
  font-weight: 500;
  padding: 6px 10px;
  border: 1px solid var(--line);
  border-radius: var(--rp);
  background: var(--surf);
  color: var(--ink2);
  font-family: inherit;
  cursor: pointer;
}
.filtro-select:focus { outline: none; border-color: var(--g600); }

.sort-toggle {
  display: flex;
  border: 1px solid var(--line);
  border-radius: var(--rp);
  padding: 2px;
  background: var(--surf);
  flex-shrink: 0;
}

.sort-toggle-btn {
  font-size: 12px;
  font-weight: 600;
  padding: 4px 12px;
  border: none;
  border-radius: var(--rp);
  background: transparent;
  color: var(--ink3);
  cursor: pointer;
  transition: background .12s, color .12s;
  font-family: inherit;
}
.sort-toggle-btn:hover { color: var(--ink); }
.sort-toggle-btn.active { background: var(--g800); color: #fff; }

.list-count {
  font-size: 12.5px;
  color: var(--ink3);
  white-space: nowrap;
  margin-left: auto;
}

/* ══════════════ LAYOUT PRINCIPAL ══════════════ */
.main-layout {
  display: grid;
  grid-template-columns: 1fr;
  min-height: 0;
  position: relative;
}

.main-layout.panel-open {
  grid-template-columns: 1fr 440px;
}

.grid-area {
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
}

.list-header {
  display: grid;
  align-items: center;
  padding: 8px 24px;
  border-bottom: 1px solid var(--line);
  background: var(--surf);
  position: sticky;
  top: 0;
  z-index: 1;
}

.lh-name {
  font-size: 11px;
  font-weight: 700;
  text-align: left;
  text-transform: uppercase;
  letter-spacing: .08em;
  color: var(--ink3);
}

.lh-col {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: .08em;
  color: var(--ink3);
  text-align: right;
}

.list-body {
  overflow-y: auto;
  max-height: calc(100vh - 320px);
}

.list-row {
  display: grid;
  grid-template-columns: 1fr 72px 110px 18px;
  align-items: center;
  padding: 10px 24px;
  border-bottom: 1px solid var(--line);
  cursor: pointer;
  transition: background .12s;
}

.list-row:hover { background: var(--surf); }

.list-row.selected {
  background: var(--g50);
  box-shadow: inset 3px 0 0 var(--g600);
}

.list-row.sem-producao { opacity: .55; }

.lr-chevron {
  color: var(--ink3);
  font-size: 16px;
  text-align: right;
  transition: transform .12s, color .12s;
}
.list-row:hover .lr-chevron { color: var(--g700); transform: translateX(2px); }
.list-row.selected .lr-chevron { color: var(--g700); }

.lr-name {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.lr-pos {
  font-size: 12px;
  font-weight: 600;
  color: var(--ink3);
  width: 24px;
  text-align: center;
  flex-shrink: 0;
  line-height: 1;
}
.lr-pos.medal { font-size: 18px; }

.lr-avatar-wrap { position: relative; flex-shrink: 0; }

.lr-avatar {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  object-fit: cover;
  border: 1.5px solid var(--line);
  display: block;
}

.lr-avatar-fb {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: var(--g100);
  color: var(--g800);
  font-size: 11px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.lr-dot {
  position: absolute;
  bottom: 0;
  right: 0;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  border: 1.5px solid var(--bg);
}
.lr-dot.verde    { background: var(--g600); }
.lr-dot.amarelo  { background: var(--a600); }
.lr-dot.vermelho { background: var(--r600); }

.lr-info {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.lr-nome {
  font-size: 14px;
  font-weight: 500;
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  display: flex;
  align-items: center;
  gap: 4px;
}

.mini-tag { font-size: 11px; }

.lr-sub {
  font-size: 11.5px;
  color: var(--ink3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.lr-col {
  text-align: right;
  font-size: 14px;
  color: var(--ink2);
}

.lr-col-badge {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
}

.lr-origem {
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: .05em;
  color: var(--ink3);
  white-space: nowrap;
}

.mono { font-variant-numeric: tabular-nums; }

.list-empty {
  padding: 36px 24px;
  text-align: center;
  color: var(--ink3);
  font-size: 14px;
}

/* ── SKELETON ── */
.sk {
  background: linear-gradient(90deg, var(--surf) 25%, var(--line) 37%, var(--surf) 63%);
  background-size: 400% 100%;
  animation: sk-shimmer 1.4s ease infinite;
  border-radius: var(--rc);
}
@keyframes sk-shimmer {
  0% { background-position: 100% 50%; }
  100% { background-position: 0 50%; }
}
.skeleton-wrap { grid-template-columns: repeat(2, minmax(160px, 1fr)) 1fr; }
.sk-featured { min-height: 84px; grid-column: span 2; }
.sk-compact { min-height: 84px; }
.skeleton-row { gap: 10px; }
.sk-avatar { width: 34px; height: 34px; border-radius: 50%; flex-shrink: 0; }
.sk-line { height: 14px; }
.sk-badge { width: 48px; height: 20px; border-radius: var(--rp); }

/* ══════════════ BADGES ══════════════ */
.badge {
  display: inline-flex;
  align-items: center;
  padding: 3px 10px;
  border-radius: var(--rp);
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
}
.badge.verde    { background: var(--g100); color: var(--g800); }
.badge.amarelo  { background: var(--a100); color: var(--a700); }
.badge.vermelho { background: var(--r100); color: var(--r700); }
.badge.sm  { font-size: 12px; padding: 2px 8px; }
.badge.lg  { font-size: 13px; padding: 4px 12px; }
.badge.xlg { font-size: 15px; padding: 5px 16px; }

.tag-final {
  display: inline-block;
  font-size: 9px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: .08em;
  background: var(--g100);
  color: var(--g800);
  border-radius: var(--rp);
  padding: 1px 6px;
  margin-left: 5px;
  vertical-align: middle;
}

/* ══════════════ PAINEL LATERAL ══════════════ */
.detail-overlay { display: none; }

.detail-panel {
  border-left: 1px solid var(--line);
  background: var(--bg);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  max-height: calc(100vh - 320px);
}

.dp-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 13px 18px;
  border-bottom: 1px solid var(--line);
  position: sticky;
  top: 0;
  background: var(--bg);
  z-index: 2;
}

.dp-topbar-title {
  font-size: 12.5px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: .09em;
  color: var(--ink3);
}

.dp-close {
  background: var(--surf);
  border: 1px solid var(--line);
  border-radius: 50%;
  width: 28px;
  height: 28px;
  font-size: 12px;
  color: var(--ink3);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background .1s;
}
.dp-close:hover { background: var(--line); color: var(--ink); }

.dp-profile {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 18px;
  border-bottom: 1px solid var(--line);
}

.dp-avatar-wrap { position: relative; flex-shrink: 0; }

.dp-avatar {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  object-fit: cover;
  border: 2px solid var(--line);
  display: block;
}

.dp-avatar-fb {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  background: var(--g100);
  color: var(--g800);
  font-size: 18px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.dp-dot {
  position: absolute;
  bottom: 2px;
  right: 2px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 2px solid var(--bg);
}
.dp-dot.verde    { background: var(--g600); }
.dp-dot.amarelo  { background: var(--a600); }
.dp-dot.vermelho { background: var(--r600); }

.dp-profile-info { flex: 1; min-width: 0; }

.dp-nome {
  font-size: 16px;
  font-weight: 600;
  color: var(--ink);
  margin: 0 0 2px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.dp-email {
  font-size: 12px;
  color: var(--ink3);
  margin: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.dp-eff-card-label {
  font-size: 10.5px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: .06em;
  color: var(--ink3);
}

.dp-eff-bar-track {
  height: 5px;
  background: var(--line);
  border-radius: var(--rp);
  overflow: hidden;
}
.dp-eff-bar-fill {
  height: 100%;
  border-radius: var(--rp);
  transition: width .5s ease;
}
.dp-eff-bar-fill.verde    { background: var(--g600); }
.dp-eff-bar-fill.amarelo  { background: var(--a600); }
.dp-eff-bar-fill.vermelho { background: var(--r600); }

.dp-mini-stats {
  display: flex;
  padding: 12px 18px;
  border-bottom: 1px solid var(--line);
  gap: 8px;
}
.dp-mini-stat {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
  text-align: center;
}
.dp-stat-label {
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: .06em;
  color: var(--ink3);
}
.dp-stat-val {
  font-size: 16px;
  font-weight: 700;
  color: var(--ink);
}
.dp-stat-val.verde { color: var(--g700); }
.dp-stat-val.vermelho { color: var(--r600); }

/* Auditoria de tempos utilizados */
.dp-auditoria {
  margin: 14px 18px;
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: var(--rc);
  background: var(--surf);
}
.dp-auditoria-titulo {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: .07em;
  color: var(--ink3);
  margin-bottom: 10px;
}
.dp-auditoria-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  gap: 10px;
  margin-bottom: 8px;
}
.dp-auditoria-item { display: flex; flex-direction: column; gap: 2px; }
.dp-auditoria-label { font-size: 10.5px; color: var(--ink3); font-weight: 600; }
.dp-auditoria-val {
  font-size: 15px;
  font-weight: 600;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}

.dp-auditoria-formula-wrap summary {
  font-size: 11px;
  font-weight: 600;
  color: var(--ink3);
  cursor: pointer;
  list-style: none;
  padding-top: 8px;
  border-top: 1px dashed var(--line);
}
.dp-auditoria-formula-wrap summary::-webkit-details-marker { display: none; }
.dp-auditoria-formula-wrap summary:hover { color: var(--ink2); }
.dp-auditoria-formula {
  font-size: 12.5px;
  color: var(--ink2);
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-top: 8px;
}
.dp-auditoria-formula strong { color: var(--ink); }

.dp-ref-detalhes {
  padding-top: 10px;
  border-top: 1px dashed var(--line);
  margin-top: 10px;
}
.dp-ref-detalhes-titulo {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: .06em;
  color: var(--ink3);
  margin-bottom: 6px;
}
.dp-ref-detalhes-linha {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 0;
  gap: 8px;
}
.dp-ref-etapa {
  font-size: 12px;
  color: var(--ink2);
  font-weight: 500;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dp-ref-valor {
  font-size: 12px;
  color: var(--ink);
  font-weight: 600;
  font-family: monospace;
  white-space: nowrap;
  display: flex;
  align-items: center;
  gap: 4px;
}
.dp-ref-op-tag {
  font-size: 9px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: .04em;
  color: var(--ink3);
  background: var(--line);
  border-radius: var(--rp);
  padding: 1px 5px;
  margin-left: 4px;
}
.dp-ref-sem { color: var(--ink3); font-weight: 400; }
.dp-ref-origem { font-size: 10px; font-weight: 500; color: var(--ink3); font-family: inherit; }
.dp-ref-origem.manual { color: var(--g700); }
.dp-ref-origem.peca { color: #2563eb; }
.dp-ref-origem.ultimo_registrado { color: var(--a600); }

.dp-ref-origem-inline { font-size: 10px; font-weight: 500; font-style: normal; color: var(--ink3); }
.dp-ref-origem-inline.manual { color: var(--g700); }
.dp-ref-origem-inline.peca { color: #2563eb; }
.dp-ref-origem-inline.ultimo_registrado { color: var(--a600); }

.dp-tabs {
  display: flex;
  border-bottom: 1px solid var(--line);
  padding: 0 18px;
}
.dp-tab {
  font-size: 13.5px;
  font-weight: 500;
  color: var(--ink3);
  background: none;
  border: none;
  border-bottom: 2px solid transparent;
  padding: 10px 16px;
  cursor: pointer;
  transition: color .12s, border-color .12s;
  margin-bottom: -1px;
  font-family: inherit;
}
.dp-tab:hover { color: var(--ink); }
.dp-tab.active { color: var(--g700); border-bottom-color: var(--g600); font-weight: 600; }

.dp-content { padding: 16px 18px; flex: 1; }

.dp-etapa { padding: 12px 0; border-bottom: 1px solid var(--line); }
.dp-etapa:last-child { border-bottom: none; }
.dp-etapa-top { display: flex; align-items: center; justify-content: space-between; margin-bottom: 7px; gap: 8px; }
.dp-etapa-nome {
  font-size: 14px;
  font-weight: 500;
  color: var(--ink);
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dp-etapa-bar-track { height: 5px; background: var(--line); border-radius: var(--rp); overflow: hidden; margin-bottom: 6px; }
.dp-etapa-bar-fill { height: 100%; border-radius: var(--rp); transition: width .4s ease; }
.dp-etapa-bar-fill.verde    { background: var(--g600); }
.dp-etapa-bar-fill.amarelo  { background: var(--a600); }
.dp-etapa-bar-fill.vermelho { background: var(--r600); }
.dp-etapa-bottom { display: flex; justify-content: space-between; }
.small { font-size: 12px; color: var(--ink3); }

/* POR HORA */
.dp-hora-bloco { border: 1px solid var(--line); border-radius: var(--rs); overflow: hidden; margin-bottom: 12px; }
.dp-hora-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  background: var(--surf);
}
.dp-hora-head-left { display: flex; align-items: center; gap: 7px; }
.dp-hora-clock { font-size: 14px; line-height: 1; }
.dp-hora-label { font-size: 14px; font-weight: 700; color: var(--ink); }
.dp-hora-total-pecas { font-size: 12.5px; font-weight: 600; color: var(--ink2); }

.dp-hora-eff-summary {
  display: flex;
  gap: 12px;
  padding: 0 14px 8px;
  background: var(--surf);
  font-size: 12px;
  font-weight: 700;
}
.dp-hora-eff-summary .verde    { color: var(--g700); }
.dp-hora-eff-summary .amarelo  { color: var(--a600); }
.dp-hora-eff-summary .vermelho { color: var(--r600); }

.dp-hora-eff-row { padding: 0 14px 10px; background: var(--surf); border-bottom: 1px solid var(--line); }
.dp-hora-eff-bar-track { height: 4px; background: var(--line); border-radius: var(--rp); overflow: hidden; margin-bottom: 6px; }
.dp-hora-eff-bar-track:last-child { margin-bottom: 0; }
.dp-hora-eff-bar-fill { height: 100%; border-radius: var(--rp); transition: width .4s ease; }
.dp-hora-eff-bar-fill.verde    { background: var(--g600); }
.dp-hora-eff-bar-fill.amarelo  { background: var(--a600); }
.dp-hora-eff-bar-fill.vermelho { background: var(--r600); }

.dp-hora-etapas-list { display: flex; flex-direction: column; }
.dp-hora-etapa-item { padding: 10px 14px; border-top: 1px solid var(--line); display: flex; flex-direction: column; gap: 6px; }
.dp-hora-etapa-item-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.dp-hora-etapa-nome { font-weight: 500; color: var(--ink2); font-size: 13.5px; }
.dp-hora-etapa-item-badges { display: flex; gap: 6px; }

.dp-empty { text-align: center; color: var(--ink3); font-size: 14px; padding: 28px 0; }

/* ══════════════ EFICIÊNCIA ÚNICA + DETALHAMENTO ══════════════ */
.dp-eff-principal {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px 18px;
  border-bottom: 1px solid var(--line);
}
.dp-eff-principal-val { font-size: 34px; font-weight: 700; letter-spacing: -.03em; line-height: 1; }
.dp-eff-principal-val small { font-size: 18px; opacity: .8; }
.dp-eff-principal-val.verde    { color: var(--g700); }
.dp-eff-principal-val.amarelo  { color: var(--a600); }
.dp-eff-principal-val.vermelho { color: var(--r600); }

.dp-eff-origem {
  display: block;
  margin-top: 6px;
  font-size: 13px;
  font-weight: 600;
  font-style: normal;
  letter-spacing: .01em;
  color: var(--ink3);
}

.btn-detalhes {
  align-self: flex-start;
  height: 32px;
  padding: 0 16px;
  border-radius: var(--rp);
  border: 1px solid var(--g600);
  background: var(--g50);
  color: var(--g800);
  font-size: 12.5px;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
}
.btn-detalhes:hover { background: var(--g100); }

.dp-analise { padding: 14px 18px; border-bottom: 1px solid var(--line); background: var(--surf); }

.an-titulo {
  margin: 18px 0 8px;
  font-size: 11.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: .08em;
  color: var(--ink3);
}
.an-titulo:first-child { margin-top: 0; }

.an-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 10px; }
.an-card {
  display: flex; flex-direction: column; gap: 3px;
  background: var(--bg); border: 1px solid var(--line);
  border-radius: var(--rc); padding: 10px 12px;
}
.an-card-label { font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: .06em; color: var(--ink3); }
.an-card-val { font-size: 17px; font-weight: 700; color: var(--ink); font-variant-numeric: tabular-nums; }
.an-card-val small { font-size: 11px; font-weight: 600; color: var(--ink3); }
.an-card-val.verde    { color: var(--g700); }
.an-card-val.amarelo  { color: var(--a600); }
.an-card-val.vermelho { color: var(--r600); }

.an-card-sub {
  font-size: 11px;
  font-weight: 600;
  color: var(--ink3);
}

.an-nota { margin: 8px 0 0; font-size: 11.5px; color: var(--ink3); }

.an-tabela-wrap { overflow-x: auto; background: var(--bg); border: 1px solid var(--line); border-radius: var(--rc); }
.an-tabela { width: 100%; border-collapse: collapse; font-size: 12px; }
.an-tabela th, .an-tabela td { padding: 7px 8px; border-bottom: 1px solid var(--line); text-align: left; }
.an-tabela th { font-size: 10px; text-transform: uppercase; letter-spacing: .05em; color: var(--ink3); }
.an-tabela .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.an-tabela tr:last-child td { border-bottom: none; }
.an-tabela tr.an-indisp td { color: var(--ink3); }
.an-tabela tr.an-destaque td { background: var(--g100); font-weight: 700; color: var(--g900); }

.an-explica { background: var(--bg); border: 1px solid var(--line); border-radius: var(--rc); padding: 10px 12px; font-size: 13px; color: var(--ink2); }
.an-explica p { margin: 0; }
.an-aviso { margin-top: 8px !important; color: var(--a700); background: var(--a100); border-radius: var(--rs); padding: 6px 8px; font-size: 12px; }

.an-lista { list-style: none; margin: 0; padding: 0; background: var(--bg); border: 1px solid var(--line); border-radius: var(--rc); overflow: hidden; }
.an-lista li { display: flex; justify-content: space-between; gap: 8px; padding: 7px 12px; border-bottom: 1px solid var(--line); font-size: 13px; color: var(--ink2); }
.an-lista li:last-child { border-bottom: none; }
.an-lista li strong { font-variant-numeric: tabular-nums; color: var(--ink); white-space: nowrap; }
.an-lista li.an-destaque { background: var(--g100); font-weight: 700; }
.an-lista li.real strong { color: var(--g700); }
.an-tag { font-style: normal; font-size: 9px; font-weight: 700; text-transform: uppercase; background: var(--g600); color: #fff; border-radius: var(--rp); padding: 1px 6px; margin-left: 4px; }

.an-legenda { display: flex; gap: 12px; margin-bottom: 6px; font-size: 11.5px; color: var(--ink2); }
.an-leg::before { content: ''; display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 5px; vertical-align: middle; }
.an-leg.teorica::before { background: #9db8b0; }
.an-leg.real::before { background: #16a34a; }
.an-chart { position: relative; height: 220px; background: var(--bg); border: 1px solid var(--line); border-radius: var(--rc); padding: 8px; margin-bottom: 8px; }

/* TRANSIÇÃO */
.panel-slide-enter-active,
.panel-slide-leave-active { transition: opacity .18s ease, transform .2s ease; }
.panel-slide-enter-from,
.panel-slide-leave-to { opacity: 0; transform: translateX(16px); }

/* RESPONSIVO */
@media (max-width: 900px) {
  .main-layout.panel-open { grid-template-columns: 1fr; }

  .detail-overlay {
    display: block;
    position: fixed;
    inset: 0;
    background: rgba(13, 21, 18, .35);
    z-index: 20;
  }

  .detail-panel {
    position: fixed;
    top: 0;
    right: 0;
    bottom: 0;
    width: min(420px, 92vw);
    max-height: 100vh;
    z-index: 21;
    box-shadow: -8px 0 24px rgba(0,0,0,.12);
  }

  .hero-metrics { grid-template-columns: 1fr 1fr; }
  .metric-featured { grid-column: span 1; }
  .metrics-compact { grid-column: span 2; }
}

@media (max-width: 560px) {
  .hero { padding: 14px 16px 12px; }
  .hero-metrics { grid-template-columns: 1fr; }
  .metrics-compact { grid-column: auto; }
  .filtros-row { padding: 12px 16px; }
  .search-input { width: 100%; }
  .list-header, .list-row { padding: 8px 16px; }
  .resumo-medias { grid-template-columns: 1fr; }
}
/* ═══════════════════════════════════════════════════════════
   ACRÉSCIMOS — três indicadores (Geral OFICIAL · Ficha · Referência)
   Colar no FINAL do <style scoped> (depois dos @media existentes),
   pois alguns blocos sobrescrevem regras anteriores.
   ═══════════════════════════════════════════════════════════ */

/* ── Selo OFICIAL (reutilizado em hero, lista, painel e tabelas) ── */
.tag-oficial {
  display: inline-block;
  font-style: normal;
  font-size: 9px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: .08em;
  line-height: 1.4;
  color: #fff;
  background: var(--g600);
  border-radius: var(--rp);
  padding: 1px 6px;
  margin-left: 4px;
  vertical-align: middle;
}

/* ── Estado neutro (indisponível) ── */
.badge.neutro { background: var(--surf); color: var(--ink3); border: 1px solid var(--line); }
.lr-dot.neutro,
.dp-dot.neutro { background: var(--line); }
.dp-eff-bar-fill.neutro { background: var(--line); }
.dp-eff-card-val.neutro,
.an-card-val.neutro { color: var(--ink3); }

/* ══════════════ HERO: três cards de eficiência ══════════════ */
.hero-metrics {
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
}
.hero-metrics .metrics-compact { grid-column: 1 / -1; }

.skeleton-wrap { grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); }
.sk-featured { grid-column: span 1; }

/* Geral = destaque; Ficha e Referência = secundárias, claramente distintas */
.metric-geral {
  background: var(--g800);
  box-shadow: 0 0 0 2px var(--g600) inset;
}
.metric-geral .tag-oficial { background: var(--g200); color: var(--g900); }

.metric-ficha,
.metric-referencia {
  background: var(--surf);
  border: 1px solid var(--line);
}
.metric-ficha .mf-label,
.metric-referencia .mf-label { color: var(--ink3); }
.metric-ficha .mf-val,
.metric-referencia .mf-val { color: var(--ink); }


.lh-col { padding-left: 6px; }

.lh-geral { color: var(--g700); }

.lr-geral,
.lr-ficha,
.lr-referencia { padding-left: 6px; }

/* Coluna oficial com leve realce, sem competir com as outras */
.lr-geral {
  align-self: stretch;
  justify-content: center;
  border-radius: var(--rs);
  padding: 4px 8px;
}
.list-row.selected .lr-geral { background: var(--g100); }

/* ══════════════ PAINEL: três cards de eficiência ══════════════ */
.dp-eff-cards {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  padding: 14px 18px 8px;
}
.dp-eff-cards.single { grid-template-columns: repeat(2, 1fr); }

.dp-eff-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  background: var(--surf);
  border: 1px solid var(--line);
  border-radius: var(--rc);
  padding: 12px 14px;
}
.dp-eff-card.oficial {
  background: var(--g50);
  border-color: var(--g600);
  box-shadow: 0 0 0 1px var(--g600) inset;
}

.dp-eff-card-val {
  font-size: 24px;
  font-weight: 700;
  letter-spacing: -.02em;
  line-height: 1.1;
}
.dp-eff-card-val.verde    { color: var(--g700); }
.dp-eff-card-val.amarelo  { color: var(--a600); }
.dp-eff-card-val.vermelho { color: var(--r600); }

.dp-eff-card-sub {
  font-size: 10.5px;
  font-weight: 600;
  color: var(--ink3);
  line-height: 1.3;
}

.dp-eff-acoes {
  padding: 4px 18px 14px;
  border-bottom: 1px solid var(--line);
}

/* ══════════════ DETALHAMENTO ══════════════ */
.an-card-oficial {
  border-color: var(--g600);
  background: var(--g50);
}

.an-cenario {
  display: block;
  font-size: 9.5px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: .05em;
  color: var(--ink3);
  margin-top: 1px;
}
.an-tabela tr.an-destaque .an-cenario { color: var(--g700); }

/* Escolha do tempo, etapa por etapa */
.an-etapas {
  list-style: none;
  margin: 10px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.an-etapa-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  background: var(--bg);
  border: 1px solid var(--line);
  border-radius: var(--rc);
  padding: 10px 12px;
}
.an-etapa-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.an-etapa-nome {
  font-size: 13px;
  font-weight: 600;
  color: var(--ink);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.an-etapa-origem {
  flex-shrink: 0;
  font-size: 9.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: .05em;
  border-radius: var(--rp);
  padding: 2px 8px;
  background: var(--line);
  color: var(--ink3);
}
.an-etapa-origem.referencia { background: var(--g100); color: var(--g800); }
.an-etapa-origem.padrao     { background: var(--a100); color: var(--a700); }
.an-etapa-origem.indisp     { background: var(--r100); color: var(--r700); }

.an-etapa-tempos { color: var(--ink2); }
.an-etapa-motivo { line-height: 1.4; }

/* Lista do comparativo de produção: capacidade da Geral oficial */
.an-lista li.oficial { background: #eff6ff; }
.an-lista li.oficial strong { color: #2563eb; }

/* Legenda do gráfico */
.an-legenda { flex-wrap: wrap; }
.an-leg.oficial::before { background: #2563eb; }

/* ══════════════ RESPONSIVO (acréscimos) ══════════════ */
@media (max-width: 900px) {
  .dp-eff-cards { grid-template-columns: repeat(3, 1fr); }
  .hero-metrics .metric-featured { grid-column: auto; }
  .hero-metrics .metrics-compact { grid-column: 1 / -1; }
}

@media (max-width: 560px) {
  .dp-eff-cards,
  .dp-eff-cards.single { grid-template-columns: 1fr; }

  .lr-origem { display: none; }
  .lr-geral { padding: 2px 4px; }
}
</style>