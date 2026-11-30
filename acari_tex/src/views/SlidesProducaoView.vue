<!--
  SlidesProducaoView.vue
  ======================================================================
  Painel industrial de produção — apresentação automática em slides para
  TV/monitor de fábrica do Linha Tex.
-->

<template>
  <div class="painel">
    <!-- ══════════════ CARREGANDO ══════════════ -->
    <div v-if="carregando" class="estado">
      <img src="@/assets/Logofundo.png" class="estado-logo" alt="Linha Tex" />
      <p>Carregando produção...</p>
    </div>

    <!-- ══════════════ ERRO ══════════════ -->
    <div v-else-if="erro" class="estado">
      <img src="@/assets/Logofundo.png" class="estado-logo" alt="Linha Tex" />
      <p>Não foi possível carregar o painel.</p>
      <small>{{ erro }}</small>
    </div>

    <!-- ══════════════ SEM DADOS ══════════════ -->
    <div v-else-if="vazio" class="estado">
      <img src="@/assets/Logofundo.png" class="estado-logo grande" alt="Linha Tex" />
      <h1>Nenhuma produção registrada em {{ dataLabel }}</h1>
      <p>Assim que houver apontamentos, o painel é atualizado automaticamente.</p>
    </div>

    <!-- ══════════════ PAINEL ══════════════ -->
    <template v-else>
      <header class="topo">
        <div class="marca">
          <img src="@/assets/Logofundo.png" class="marca-logo" alt="Linha Tex" />
          <div class="marca-texto">
            <span class="marca-nome">{{ nomeEstabelecimento }}</span>
            <span class="marca-sub">Painel de Produção</span>
          </div>
        </div>

        <div class="topo-centro">
          <span class="relogio">{{ horaAtual }}</span>
          <span class="topo-data">{{ dataLabel }}</span>
        </div>

        <div class="topo-status">
          <div class="chip" :class="socketConectado ? 'chip-on' : 'chip-off'">
            <span class="ponto"></span>
            {{ socketConectado ? 'Ao vivo' : 'Offline' }}
          </div>
          <span class="topo-atualizado">Atualizado {{ atualizadoHa }}</span>
        </div>
      </header>

      <main class="palco">
        <section v-if="paginaAtual" :key="paginaAtual.id" class="slide">
          <!-- ══════════ 1. RESUMO DO DIA ══════════ -->
          <template v-if="paginaAtual.chave === 'resumo'">
            <div class="slide-cabecalho">
              <div>
                <h2 class="slide-titulo">Resumo da produção</h2>
                <p class="slide-sub">
                  {{ formatarNumero(resumo.etapasComProducao) }} etapas com produção ·
                  {{ formatarNumero(resumo.profissionais) }} profissionais ·
                  {{ formatarNumero(resumo.ops) }} OP(s)
                </p>
              </div>
              <span class="selo">{{ formatarNumero(resumo.registros) }} apontamentos válidos</span>
            </div>

            <div class="destaques">
              <article class="kpi kpi-principal kpi-final">
                <span class="kpi-rotulo">Peças finalizadas</span>
                <strong v-if="finalizacao.disponivel" class="kpi-valor">
                  {{ formatarNumero(finalizacao.pecas) }}
                </strong>
                <strong v-else class="kpi-valor kpi-indisponivel">—</strong>
                <span class="kpi-nota">{{ notaFinalizadas }}</span>
              </article>

              <article class="kpi">
                <span class="kpi-rotulo">Peças processadas</span>
                <strong class="kpi-valor">{{ formatarNumero(resumo.pecasApontadas) }}</strong>
                <span class="kpi-nota">soma das etapas — não é peça finalizada</span>
              </article>

              <article class="kpi">
                <span class="kpi-rotulo">Etapas com produção</span>
                <strong class="kpi-valor">{{ formatarNumero(resumo.etapasComProducao) }}</strong>
                <span class="kpi-nota">de {{ formatarNumero(resumo.etapasCadastradas) }} cadastradas</span>
              </article>

              <article class="kpi">
                <span class="kpi-rotulo">Profissionais</span>
                <strong class="kpi-valor">{{ formatarNumero(resumo.profissionais) }}</strong>
                <span class="kpi-nota">{{ resumo.profissionaisNaMeta || 0 }} na meta da hora</span>
              </article>

              <article class="kpi kpi-efic" :class="`faixa-${faixa(resumo.eficienciaGeral)}`">
                <span class="kpi-rotulo">Eficiência geral</span>
                <strong class="kpi-valor">{{ formatarPercentual(resumo.eficienciaGeral) }}</strong>
                <span class="kpi-nota">Σ peças × SAM ÷ tempo trabalhado</span>
              </article>
            </div>

            <div class="faixa-info">
              <div class="info">
                <span class="info-rotulo">Etapa final</span>
                <strong class="info-valor info-etapa-final">{{ textoEtapaFinal }}</strong>
                <span class="info-nota">
                  {{ finalizacao.disponivel ? 'única etapa que conta peça pronta' : 'não identificada nas OPs do dia' }}
                </span>
              </div>
              <div class="info">
                <span class="info-rotulo">Jornada do dia</span>
                <strong class="info-valor">{{ jornadaFormatada }}</strong>
                <span class="info-nota">limite por pessoa</span>
              </div>
              <div class="info">
                <span class="info-rotulo">Tempo médio por pessoa</span>
                <strong class="info-valor">{{ formatarHoras(resumo.tempoMedioPorPessoa) }}</strong>
                <span class="info-nota">{{ formatarNumero(resumo.profissionais) }} pessoas no dia</span>
              </div>
              <div class="info">
                <span class="info-rotulo">Meta do dia</span>
                <strong class="info-valor">{{ metaDoDia > 0 ? formatarNumero(metaDoDia) : '—' }}</strong>
                <span class="info-nota">peças finalizadas</span>
              </div>
              <div class="info">
                <span class="info-rotulo">% da meta</span>
                <strong class="info-valor">{{ percentualMeta }}</strong>
              </div>
            </div>
          </template>

          <!-- SLIDE: META DE PRODUÇÃO DO DIA -->
          <template v-else-if="paginaAtual.chave === 'meta'">
            <div class="slide-cabecalho">
              <div>
                <h2 class="slide-titulo">Meta de produção do dia</h2>
                <p class="slide-sub">
                  Acompanhamento das peças finalizadas em relação à referência diária
                </p>
              </div>

              <span class="selo selo-meta">
                {{ referenciaMetaSlide.origem }}
              </span>
            </div>

            <div class="meta-slide">
              <div class="meta-slide-numeros">
                <div>
                  <span class="meta-slide-rotulo">Produção finalizada</span>
                  <strong class="meta-slide-producao">
                    {{ formatarNumero(finalizacao.pecas) }}
                  </strong>
                  <span class="meta-slide-unidade">peças</span>
                </div>

                <div class="meta-slide-percentual">
                  <strong>
                    {{ referenciaMetaSlide.valor
                      ? percentualAtingimentoSlide + '%'
                      : '—' }}
                  </strong>
                  <span>da meta</span>
                </div>
              </div>

              
              <!-- Barra de progresso: aparece quando existe meta ou média histórica -->
              <div v-if="referenciaMetaSlide.valor > 0" class="meta-slide-progresso">
                <div class="meta-slide-barra">
                  <div
                    class="meta-slide-preenchimento"
                    :style="{
                      width: `${Math.min(100, Math.max(0, percentualAtingimentoSlide))}%`
                    }"
                  ></div>
                </div>
              </div>

              <!-- Mensagem somente quando não existe referência -->
              <div v-else class="meta-slide-sem-referencia">
                Não há meta cadastrada nem histórico de produção suficiente.
              </div>

              <div class="meta-slide-rodape">
                <div>
                  <span>Referência (100%)</span>
                  <strong>
                    {{ referenciaMetaSlide.valor
                      ? formatarNumero(referenciaMetaSlide.valor) + ' peças'
                      : 'Não disponível' }}
                  </strong>
                </div>

                <div>
                  <span>Falta para atingir</span>
                  <strong>
                    {{ referenciaMetaSlide.valor
                      ? formatarNumero(Math.max(
                          0,
                          referenciaMetaSlide.valor - finalizacao.pecas
                        )) + ' peças'
                      : '—' }}
                  </strong>
                </div>
              </div>

              <p
                v-if="percentualAtingimentoSlide > 100"
                class="meta-slide-superada"
              >
                Meta superada! A produção ultrapassou a referência diária.
              </p>
            </div>
          </template>

          <!-- ══════════ 2. PRODUÇÃO POR ETAPA ══════════ -->
          <template v-else-if="paginaAtual.chave === 'etapa'">
            <div class="slide-cabecalho">
              <div>
                <h2 class="slide-titulo">Produção por etapa</h2>
                <p class="slide-sub">
                  Somente etapas com produção registrada hoje · {{ paginaAtual.rotuloLinhas }}
                </p>
              </div>

              <span class="selo">
                {{ paginaAtual.itens.length === 1
                  ? `etapa ${paginaAtual.indiceInicio} de ${paginaAtual.totalEtapas}`
                  : `página ${paginaAtual.paginaIndice} de ${paginaAtual.totalPaginas}` }}
              </span>
            </div>

            <div
              class="grade-etapas"
              :class="{ 'grade-etapas-unica': paginaAtual.itens.length === 1 }"
              :style="{ '--colunas': paginaAtual.colunas }"
            >
              <article
                v-for="etapa in paginaAtual.itens"
                :key="etapa.idEtapa ?? etapa.etapa"
                class="etapa-card"
                :class="`borda-${faixa(etapa.eficiencia)}`"
              >
                <header class="etapa-card-topo">
                  <div class="etapa-card-identidade">
                    <span class="etapa-card-rotulo">Etapa</span>
                    <h3 class="etapa-card-nome">{{ etapa.etapa }}</h3>
                  </div>

                  <span
                    class="etapa-card-badge"
                    :class="`badge-${faixa(etapa.eficiencia)}`"
                  >
                    {{ percentualOuTraco(etapa.eficiencia) }}
                  </span>
                </header>

                <div class="etapa-card-metricas">
                  <div class="etapa-metrica-bloco">
                    <span class="etapa-metrica-rotulo">Peças processadas</span>
                    <strong class="etapa-metrica-valor">
                      {{ formatarNumero(etapa.producao) }}
                    </strong>
                  </div>

                  <div class="etapa-metrica-bloco">
                    <span class="etapa-metrica-rotulo">Eficiência</span>
                    <strong
                      class="etapa-metrica-valor"
                      :class="`faixa-${faixa(etapa.eficiencia)}`"
                    >
                      {{ percentualOuTraco(etapa.eficiencia) }}
                    </strong>
                  </div>
                </div>

                <div class="etapa-card-progresso">
                  <div class="barra barra-grande">
                    <div
                      class="barra-preenchida"
                      :class="`fill-${faixa(etapa.eficiencia)}`"
                      :style="{ width: `${Math.min(100, Math.max(0, Number(etapa.eficiencia) || 0))}%` }"
                    ></div>
                  </div>
                </div>
              </article>
            </div>
          </template>

          <!-- ══════════ 4. PÓDIO & RANKING DE PROFISSIONAIS ══════════ -->
          <template v-else-if="paginaAtual.chave === 'ranking'">
            <div class="slide-cabecalho">
              <div>
                <h2 class="slide-titulo">
                  {{ paginaAtual.isPodio ? 'Pódio e ranking do dia' : 'Ranking de profissionais' }}
                </h2>
                <p class="slide-sub">
                  Ordenado por eficiência (ficha ou referência, o menor) · meta da hora =
                  {{ resumo.metaHora || 100 }}% · {{ paginaAtual.rotuloLinhas }}
                </p>
              </div>
              <span v-if="destaques.quantidadeNaMeta" class="selo selo-meta">
                🎉 {{ destaques.quantidadeNaMeta }} bateram a meta
              </span>
              <span v-else class="selo selo-meta">🏆 Top profissionais</span>
            </div>

            <!-- PÁGINA PRINCIPAL DO PÓDIO (TOP 3 + 4º E 5º ABAIXO) -->
            <template v-if="paginaAtual.isPodio">
              <div v-if="podioTop3.length" class="podio-palco-wrap">
                <!-- Animação de foguetes e confetes da página de destaque -->
                <span class="destaque-foguetes" aria-hidden="true">
                  <i class="foguete f1">🚀</i>
                  <i class="foguete f2">🚀</i>
                  <i class="foguete f3">🚀</i>
                  <i class="foguete f4">✨</i>
                  <i class="foguete f5">🏆</i>
                </span>
                <span class="destaque-confete" aria-hidden="true">
                  <i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i>
                </span>

                <!-- PÓDIO TOP 3 (Ordem visual: 2º - 1º - 3º) -->
                <div class="podio-etapas">
                  <article
                    v-for="p in podioOrdenadoVisual"
                    :key="p.email"
                    class="podio-coluna"
                    :class="`lugar-${p.posicao}`"
                  >
                    <div class="podio-pessoa">
                      <div class="podio-avatar-box">
                        <span v-if="p.posicao === 1" class="podio-coroa" aria-hidden="true">👑</span>
                        <img
                          v-if="p.foto"
                          :src="p.foto"
                          class="podio-avatar"
                          :alt="p.nome"
                        />
                        <span v-else class="podio-avatar podio-avatar-iniciais">
                          {{ iniciais(p.nome) }}
                        </span>
                        <span class="podio-medalha-badge">{{ medalha(p.posicao) }}</span>
                      </div>

                      <h3 class="podio-nome" :title="p.nome">{{ p.nome }}</h3>
                      <span class="podio-etapa-tag">{{ resumoEtapas(p) }}</span>

                      <strong class="podio-efic" :class="`faixa-${faixa(p.eficiencia)}`">
                        {{ formatarPercentual(p.eficiencia) }}
                      </strong>

                      <span class="podio-subdados">
                        {{ formatarNumero(p.producao) }} peças · {{ formatarHoras(p.tempoNoDia) }}
                      </span>

                      <span v-if="p.bateuMeta" class="podio-meta-chip">
                        META 1h 🎉
                      </span>
                    </div>

                    <div class="podio-degrau">
                      <span class="podio-degrau-num">{{ p.posicao }}º</span>
                      <span class="podio-degrau-texto">lugar</span>
                    </div>
                  </article>
                </div>

                <!-- 4º E 5º LUGARES ABAIXO DO PÓDIO -->
                <div v-if="quartoEQuinto.length" class="podio-pelotao">
                  <article
                    v-for="p in quartoEQuinto"
                    :key="p.email"
                    class="pelotao-card"
                    :class="{ 'prof-meta': p.bateuMeta }"
                  >
                    <span class="pelotao-pos">{{ p.posicao }}º</span>

                    <div class="pelotao-avatar-wrap">
                      <img
                        v-if="p.foto"
                        :src="p.foto"
                        class="pelotao-avatar"
                        :alt="p.nome"
                      />
                      <span v-else class="pelotao-avatar pelotao-iniciais">
                        {{ iniciais(p.nome) }}
                      </span>
                    </div>

                    <div class="pelotao-info">
                      <span class="pelotao-nome">{{ p.nome }}</span>
                      <span class="pelotao-sub">
                        {{ formatarNumero(p.producao) }} peças · {{ formatarHoras(p.tempoNoDia) }} · {{ resumoEtapas(p) }}
                      </span>
                    </div>

                    <div class="pelotao-direita">
                      <strong class="pelotao-efic" :class="`faixa-${faixa(p.eficiencia)}`">
                        {{ formatarPercentual(p.eficiencia) }}
                      </strong>
                      <span v-if="p.bateuMeta" class="pelotao-meta">META 1h 🎉</span>
                    </div>
                  </article>
                </div>
              </div>

              <div v-else class="estado-interno">
                <p>Nenhum profissional com produção válida neste dia.</p>
                <small>O pódio aparece quando houver apontamento com tempo calculado.</small>
              </div>
            </template>

            <!-- DEMAIS COLOCADOS (6º EM DIANTE, SE HOUVER) -->
            <div v-else class="grade-prof" :style="{ '--colunas': paginaAtual.colunas }">
              <article
                v-for="p in paginaAtual.itens"
                :key="p.email"
                class="prof-card"
                :class="{ 'prof-meta': p.bateuMeta }"
              >
                <div class="prof-posicao">{{ p.posicao }}º</div>

                <div class="avatar-wrap">
                  <img v-if="p.foto" :src="p.foto" class="avatar-foto" :alt="p.nome" />
                  <span v-else class="avatar-foto avatar-iniciais">{{ iniciais(p.nome) }}</span>
                </div>

                <div class="prof-info">
                  <span class="prof-nome">{{ p.nome }}</span>
                  <strong class="prof-efic" :class="`faixa-${faixa(p.eficiencia)}`">
                    {{ formatarPercentual(p.eficiencia) }}
                  </strong>
                  <span class="prof-nota">
                    {{ formatarNumero(p.producao) }} peças · {{ formatarHoras(p.tempoNoDia) }}
                  </span>
                  <span class="prof-etapas">{{ resumoEtapas(p) }}</span>
                </div>

                <span v-if="p.bateuMeta" class="prof-selo">META 1h 🎉</span>
              </article>
            </div>
          </template>

          <!-- ══════════ 6. ORDENS DE PRODUÇÃO ══════════ -->
          <template v-else-if="paginaAtual.chave === 'ops'">
            <div class="slide-cabecalho">
              <div>
                <h2 class="slide-titulo">Ordens de produção</h2>
                <p class="slide-sub">
                  Peça concluída = somente a etapa final da OP ·
                  {{ formatarNumero(resumo.pecasConcluidas) }} concluídas de
                  {{ formatarNumero(resumo.pecasApontadas) }} apontadas ·
                  {{ paginaAtual.rotuloLinhas }}
                </p>
              </div>
              <span class="selo">{{ porOp.length }} OP(s) no dia</span>
            </div>

            <div class="grade-ops" :style="{ '--colunas': paginaAtual.colunas }">
              <article
                v-for="op in paginaAtual.itens"
                :key="op.idOp"
                class="op-card"
                :class="`op-${op.situacao}`"
              >
                <header class="op-topo">
                  <div class="op-identidade">
                    <span class="op-numero">OP {{ op.idOp }}</span>
                    <span class="op-descricao">{{ op.descricao }}</span>
                  </div>
                  <span class="op-selo" :class="`op-selo-${op.situacao}`">
                    {{ rotuloSituacao(op.situacao) }}
                  </span>
                </header>

                <div class="op-progresso">
                  <div class="op-percentual" :class="`faixa-${faixa(op.percentualMeta)}`">
                    {{ percentualOuTraco(op.percentualMeta) }}
                  </div>
                  <div class="op-barra-area">
                    <span class="op-barra-nota">
                      {{ formatarNumero(op.producaoConcluida) }} de
                      {{ formatarNumero(op.meta) }} concluídas
                    </span>
                  </div>
                </div>

                <div class="op-dados">
                  <span v-if="op.quantidadePecas">
                    <em>{{ formatarNumero(op.quantidadePecas) }}</em> previstas
                  </span>
                  <span><em>{{ formatarNumero(op.producao) }}</em> apontadas</span>
                  <span><em>{{ op.profissionais }}</em> prof.</span>
                  <span><em>{{ op.etapas }}</em> etapas</span>
                  <span v-if="op.dataEntrega" class="op-entrega">
                    entrega {{ formatarData(op.dataEntrega) }}
                  </span>
                </div>

                <ul v-if="op.listaEtapas.length" class="op-etapas">
                  <li
                    v-for="etapaOp in op.listaEtapas.slice(0, 5)"
                    :key="etapaOp.etapa"
                    :class="{ 'op-etapa-final': etapaOp.final }"
                  >
                    <span class="op-etapa-nome">
                      <i v-if="etapaOp.final" aria-hidden="true">✔</i>{{ etapaOp.etapa }}
                    </span>
                    <span class="op-etapa-qtd">{{ formatarNumero(etapaOp.producao) }}</span>
                    <span class="op-etapa-efic">{{ percentualOuTraco(etapaOp.eficiencia) }}</span>
                  </li>
                  <li v-if="op.listaEtapas.length > 5" class="op-etapa-mais">
                    +{{ op.listaEtapas.length - 5 }} etapa(s)
                  </li>
                </ul>
              </article>
            </div>
          </template>

          <!-- ══════════ 7. ETAPAS CADASTRADAS SEM PRODUÇÃO HOJE ══════════ -->
          <template v-else-if="paginaAtual.chave === 'ociosas'">
            <div class="slide-cabecalho">
              <div>
                <h2 class="slide-titulo">Etapas cadastradas sem produção hoje</h2>
                <p class="slide-sub">
                  Fazem parte do cadastro do estabelecimento e continuam acompanhadas,
                  com zero peças no dia
                </p>
              </div>
              <span class="selo">{{ paginaAtual.itens.length }} etapa(s) · 0 peças</span>
            </div>

            <div class="chips-area">
              <span
                v-for="etapa in paginaAtual.itens"
                :key="etapa.idEtapa ?? etapa.etapa"
                class="chip-etapa"
              >
                <span class="chip-etapa-nome">{{ etapa.etapa }}</span>
                <span class="chip-etapa-zero">0</span>
              </span>
            </div>
          </template>

          <!-- ══════════ DESEMPENHO E RANKING POR GRUPO ══════════ -->
          <template v-else-if="paginaAtual.chave === 'grupos'">
            <div class="slide-cabecalho">
              <div>
                <h2 class="slide-titulo">Desempenho por Ordem de Produção</h2>
                <p class="slide-sub">
                  Os três profissionais com melhor eficiência em cada Ordem de Produção
                </p>
              </div>
              <span class="selo">{{ formatarNumero(grupos.length) }} grupos</span>
            </div>

            <div v-if="grupos.length" class="grupos-grade">
              <article v-for="grupo in grupos" :key="grupo.idOp" class="grupo-card">
                <div class="grupo-topo">
                  <div>
                    <span class="grupo-legenda">ORDEM DE PRODUÇÃO</span>
                    <h3 class="grupo-nome">{{ grupo.nome }}</h3>
                    <span class="grupo-legenda">
                      {{ grupo.etapaFinal }}
                    </span>
                  </div>

                  <span class="grupo-pecas">
                    {{ formatarNumero(grupo.producao) }}
                    <small>peças finalizadas</small>
                  </span>
                </div>

                <div class="grupo-eficiencia" :class="`faixa-${faixa(grupo.eficienciaFicha)}`">
                  <strong>{{ formatarPercentual(grupo.eficienciaFicha) }}</strong>
                  <span>Eficiência da OP</span>
                </div>

                <div class="grupo-podio-titulo">TOP 3 PROFISSIONAIS — EFICIÊNCIA POR ORDEM DE PRODUÇÃO</div>
                <div v-if="grupo.ranking.length" class="grupo-podio">
                  <div
                    v-for="p in grupo.ranking"
                    :key="p.email"
                    class="grupo-podio-item"
                    :class="`grupo-podio-${p.posicao}`"
                  >
                    <span class="grupo-medalha">{{ medalha(p.posicao) }}</span>
                    <span class="grupo-pessoa-avatar">
                      <img v-if="p.foto" :src="p.foto" :alt="p.nome" />
                      <span v-else>{{ iniciais(p.nome) }}</span>
                    </span>
                    <span class="grupo-pessoa-nome">{{ p.nome }}</span>
                    <strong :class="`faixa-${faixa(p.eficiencia)}`">{{ formatarPercentual(p.eficiencia) }}</strong>
                  </div>
                </div>
                <p v-else class="grupo-sem-ranking">Sem produção com tempo válido para ranking.</p>
                <div class="grupo-rodape">{{ formatarNumero(grupo.etapas) }} etapa(s) · {{ formatarNumero(grupo.profissionais) }} profissional(is) na OP</div>
              </article>
            </div>
            <div v-else class="grupo-vazio">Nenhuma OP cadastrada para a produção.</div>

            <div class="grupo-geral">
              <div>
                <span>EFICIÊNCIA GERAL DA TURMA</span>
                <small>Eficiência Geral (oficial), igual ao dashboard</small>
              </div>
              <strong :class="`faixa-${faixa(eficienciaGeralTurma)}`">{{ formatarPercentual(eficienciaGeralTurma) }}</strong>
            </div>
          </template>

          <template v-else>
            <div class="slide-cabecalho">
              <div>
                <h2 class="slide-titulo">Eficiência da fábrica</h2>
                <p class="slide-sub">
                  Três critérios sobre o mesmo tempo trabalhado — nunca média de percentuais
                </p>
              </div>
              <span class="selo">{{ formatarNumero(resumo.etapasComProducao) }} etapas com produção</span>
            </div>

            <div class="criterios">
              <article class="criterio">
                <span class="criterio-rotulo">Tempo padrão</span>
                <strong class="criterio-valor" :class="`faixa-${faixa(resumo.eficienciaTempoPadrao)}`">
                  {{ formatarPercentual(resumo.eficienciaTempoPadrao) }}
                </strong>
                <span class="criterio-nota">Σ peças × padrão da etapa</span>
              </article>

              <article class="criterio">
                <span class="criterio-rotulo">Tempo de referência</span>
                <strong class="criterio-valor" :class="`faixa-${faixa(resumo.eficienciaTempoReferencia)}`">
                  {{ formatarPercentual(resumo.eficienciaTempoReferencia) }}
                </strong>
                <span class="criterio-nota">Σ peças × referência do profissional</span>
              </article>

              <article class="criterio criterio-principal">
                <span class="criterio-rotulo">Tempo aplicado (geral)</span>
                <strong class="criterio-valor" :class="`faixa-${faixa(resumo.eficienciaGeral)}`">
                  {{ formatarPercentual(resumo.eficienciaGeral) }}
                </strong>
                <span class="criterio-nota">menor tempo válido entre os dois</span>
              </article>
            </div>

            <div class="faixa-info efic-info">
              <div class="info">
                <span class="info-rotulo">Tempo necessário</span>
                <strong class="info-valor">{{ formatarHoras(resumo.tempoReferencia) }}</strong>
                <span class="info-nota">Σ peças × SAM</span>
              </div>
              <div class="info">
                <span class="info-rotulo">Tempo trabalhado</span>
                <strong class="info-valor">{{ formatarHoras(resumo.tempoTrabalhado) }}</strong>
                <span class="info-nota">{{ formatarNumero(resumo.profissionais) }} profissionais</span>
              </div>
              <div class="info">
                <span class="info-rotulo">Peças processadas</span>
                <strong class="info-valor">{{ formatarNumero(resumo.pecasApontadas) }}</strong>
                <span class="info-nota">soma de todas as etapas</span>
              </div>
              <div class="info">
                <span class="info-rotulo">Cobertura de referência</span>
                <strong class="info-valor">{{ formatarPercentual(resumo.referenciaCobertura) }}</strong>
                <span class="info-nota">do volume com referência medida</span>
              </div>
            </div>
          </template>
        </section>
      </main>

      <!-- ══════════════ CONTROLES ══════════════ -->
      <footer class="rodape">
        <div class="controles">
          <button class="botao" type="button" title="Slide anterior" @click="slideAnterior">‹</button>
          <button class="botao" type="button" :title="pausado ? 'Retomar' : 'Pausar'" @click="alternarPausa">
            {{ pausado ? '▶' : '❚❚' }}
          </button>
          <button class="botao" type="button" title="Próximo slide" @click="proximoSlide">›</button>
          <button
            class="botao"
            type="button"
            title="Configurações dos slides"
            @click="abrirConfiguracoes"
          >
            ⚙
          </button>
        </div>

        <div class="indicadores">
          <button
            v-for="(p, i) in paginas"
            :key="p.id"
            type="button"
            class="indicador"
            :class="{ ativo: slideAtual === i }"
            :title="p.titulo"
            @click="irParaSlide(i)"
          ></button>
        </div>

        <span class="rodape-info">
          {{ slideAtual + 1 }}/{{ paginas.length }} · {{ pausado ? 'pausado' : 'automático' }}
        </span>
      </footer>

      <!-- MODAL DE PERSONALIZAÇÃO -->
      <div
        v-if="modalConfiguracoes"
        class="modal-config-overlay"
        @click.self="fecharConfiguracoes"
      >
        <section
          class="modal-config"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-config-slides"
        >
          <header class="modal-config-cabecalho">
            <div>
              <h2 id="titulo-config-slides">Personalizar apresentação</h2>
              <p>Escolha quais informações serão exibidas e ajuste o tempo dos slides.</p>
            </div>
            <button
              type="button"
              class="modal-config-fechar"
              aria-label="Fechar configurações"
              @click="fecharConfiguracoes"
            >
              ×
            </button>
          </header>

          <div class="modal-config-conteudo" v-if="configuracoesRascunho">
            <div class="config-grupo">
              <h3>Tempo e quantidade por página</h3>

              <label class="config-campo">
                <span>Duração de cada slide (segundos)</span>
                <input
                  v-model.number="configuracoesRascunho.duracaoSlide"
                  type="number"
                  min="5"
                  max="300"
                />
              </label>

              <label class="config-campo">
                <span>Profissionais por página (6º+)</span>
                <input
                  v-model.number="configuracoesRascunho.profissionaisPorPagina"
                  type="number"
                  min="1"
                  max="20"
                />
              </label>

              <label class="config-campo">
                <span>Etapas por página</span>
                <input
                  v-model.number="configuracoesRascunho.etapasPorPagina"
                  type="number"
                  min="1"
                  max="20"
                />
              </label>
            </div>

            <div class="config-grupo">
              <h3>Slides exibidos</h3>
              <p class="config-ajuda">Desmarque os conteúdos que não devem aparecer na apresentação.</p>

              <label class="config-opcao">
                <input type="checkbox" v-model="configuracoesRascunho.slides.resumo" />
                <span>Resumo da produção</span>
              </label>
              <label class="config-opcao">
                <input type="checkbox" v-model="configuracoesRascunho.slides.meta" />
                <span>Meta de produção diária</span>
              </label>
              <label class="config-opcao">
                <input type="checkbox" v-model="configuracoesRascunho.slides.etapa" />
                <span>Produção por etapa</span>
              </label>
              <label class="config-opcao">
                <input type="checkbox" v-model="configuracoesRascunho.slides.ranking" />
                <span>Pódio e ranking de profissionais</span>
              </label>
              <label class="config-opcao">
                <input type="checkbox" v-model="configuracoesRascunho.slides.grupos" />
                <span>Desempenho por ordem de produção</span>
              </label>
            </div>

            <p v-if="erroConfiguracoes" class="config-erro" role="alert">
              {{ erroConfiguracoes }}
            </p>
          </div>

          <footer class="modal-config-acoes">
            <button type="button" class="config-botao config-botao-secundario" @click="fecharConfiguracoes">
              Cancelar
            </button>
            <button type="button" class="config-botao config-botao-principal" @click="salvarConfiguracoes">
              Salvar configurações
            </button>
          </footer>
        </section>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { io } from 'socket.io-client'
import api from '@/Axios'
import ProducaoDia from '@/components/ProducaoDia.vue'
import { useAuthStore } from '@/store/store'
import { agruparProducaoPorOp, resumoConsolidadoOp } from '@/utils/producaoCompartilhada'

const socket = io('https://acari-tex.onrender.com')

/* ================= PRODUÇÃO DIA (usado exclusivamente para o ranking por OP) ================= */
const eficienciaProducaoDiaPorEmail = ref(new Map())
const etapasPorId = ref(new Map())
const eficienciaPorOpEProfissional = ref(new Map())
const funcionariosProducaoDia = ref([])
const ehFabrica = ref(false)
const validoNum = n => Number.isFinite(Number(n)) && Number(n) > 0

function sincronizarEficienciasDoProducaoDia(funcionariosDia = []) {
  const isFabrica = String(useAuthStore().pegar_usuario?.tipo_de_producao || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .includes('fabrica')

  const contextoProducaoDia = {
    dataSelecionada: obterDataLocalISO(),
    isFabrica,
    etapasPorId: etapasPorId.value,
    calcularTotalFuncionario: ProducaoDia.methods.calcularTotalFuncionario,
    resolverTempoOficialLinha: ProducaoDia.methods.resolverTempoOficialLinha,
    motivoEscolhaOficial: ProducaoDia.methods.motivoEscolhaOficial,
    extrairTempoRef: ProducaoDia.methods.extrairTempoRef,
    formatarDecimal: ProducaoDia.methods.formatarDecimal,
  }

  function calcularEficienciaPorOp(funcionariosDia, contextoBase) {
    const mapaPorOp = new Map()

    for (const func of funcionariosDia) {
      if (!func?.email) continue
      const opsDaPessoa = new Set((func.linhas || []).map(l => String(l.opId ?? 'sem-op')))

      for (const opId of opsDaPessoa) {
        // Cópia profunda: nada do cálculo por OP toca nos dados do pódio.
        const recorte = JSON.parse(
          JSON.stringify({
            ...func,
            linhas: func.linhas.filter(l => String(l.opId ?? 'sem-op') === opId),
          })
        )
        const m = ProducaoDia.methods.calcularMetricasFuncionario.call({ ...contextoBase }, recorte)
        if (m) mapaPorOp.set(`${opId}::${func.email}`, m)
      }
    }

    return mapaPorOp
  }

    // 1) Por OP (isolado, em cópias) — só alimenta o slide "Desempenho por OP"
    eficienciaPorOpEProfissional.value = calcularEficienciaPorOp(funcionariosDia, contextoProducaoDia)

    // 2) Pódio — exatamente o cálculo original, por último
    const mapa = new Map()
    for (const func of funcionariosDia) {
      const metricas = ProducaoDia.methods.calcularMetricasFuncionario.call(contextoProducaoDia, func)
      if (func?.email && metricas) {
        mapa.set(func.email, {
          geral: metricas.geral,
          ficha: metricas.ficha,
          referencia: metricas.referencia,
          producao: metricas.producao,
          tempoRegistrado: metricas.tempoRegistrado,
          totais: metricas.totais,
        })
      }
    }

    ehFabrica.value = isFabrica
    funcionariosProducaoDia.value = funcionariosDia
    eficienciaProducaoDiaPorEmail.value = mapa
}

async function carregarDadosProducaoDia() {
  try {
    const token = useAuthStore().pegar_token
    const cnpj = useAuthStore().pegar_usuario?.cnpj
    const hoje = obterDataLocalISO()

    if (!etapasPorId.value.size) {
      const resPecas = await api.get('/pecas', {
        headers: { Authorization: token },
      })
      const grupos = resPecas.data?.peca || {}
      const indice = new Map()
      for (const lista of Object.values(grupos)) {
        if (!Array.isArray(lista)) continue
        for (const peca of lista) {
          for (const etapa of peca.etapas || []) {
            const idFuncao = etapa.id_da_funcao || etapa.etapa?.id_da_funcao
            if (!idFuncao) continue
            if (!indice.has(idFuncao)) indice.set(idFuncao, [])
            indice.get(idFuncao).push(etapa)
          }
        }
      }
      etapasPorId.value = indice
    }

    const resposta = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timeout buscar-meta-dia')), 8000)
      socket.emit('buscar-meta-dia', { estabelecimento: cnpj, data: hoje }, (res) => {
        clearTimeout(timer)
        resolve(res)
      })
    })

    if (!resposta?.sucesso || !resposta.metaDia) return

    const funcionariosMontados = (resposta.metaDia.funcionarios || []).map(metaFunc => {
      const linhas = []
      for (const producao of metaFunc.producoes || []) {
        const etapaId = producao.id_da_funcao
        const opId = producao.id_da_op || null
        let linha = linhas.find(l => l.etapaId === etapaId && l.opId === opId)
        if (!linha) {
          linha = {
            id: `${metaFunc.funcionarioId}-${etapaId}-${opId || 'sem-op'}`,
            etapaId,
            descricao: producao.producao_etapa?.descricao || '',
            tempoPadrao: producao.producao_etapa?.tempo_padrao || 0,
            opId,
            modoTempo: 'padrao',
            referenciaSelecionadaId: null,
            registros: {},
          }
          linhas.push(linha)
        }
        if (producao.hora_registro) {
          linha.registros[producao.hora_registro] = {
            quantidade: producao.quantidade_pecas || 0,
            tempoProduzido: producao.tempo_produzido || 60,
          }
        }
      }

      return {
        email: metaFunc.funcionarioId,
        nome: metaFunc.funcionario?.nome || metaFunc.funcionarioId,
        foto: metaFunc.funcionario?.foto || null,
        ausencia: metaFunc.ausencia || null,
        linhas,
      }
    })

    for (const func of funcionariosMontados) {
      for (const linha of func.linhas) {
        if (!linha.etapaId) continue
        const chaveLS = `apontamento_tempo_referencia_escolhido::${cnpj}::${hoje}::${func.email}::${linha.opId || 'sem-op'}::${linha.etapaId}`
        try {
          const bruto = localStorage.getItem(chaveLS)
          const escolha = bruto ? JSON.parse(bruto) : null
          if (escolha && (escolha.modoTempo === 'padrao' || escolha.referenciaSelecionadaId)) {
            linha.modoTempo = escolha.modoTempo
            linha.referenciaSelecionadaId = escolha.referenciaSelecionadaId || null
          }
        } catch { /* ignora erro de parse */ }
      }
    }

    sincronizarEficienciasDoProducaoDia(funcionariosMontados)
  } catch (err) {
    console.error('Erro ao sincronizar eficiências do ProducaoDia:', err)
  }
}

/* ================= CONFIGURAÇÃO ================= */
const configuracoes = ref({
  duracaoSlide: 14,
  etapasPorPagina: 1,
  profissionaisPorPagina: 6,
  opsPorPagina: 4,

  slides: {
    resumo: true,
    etapa: true,
    ranking: true,
    grupos: true,
    meta: true
  }
})

const modalConfiguracoes = ref(false)
const configuracoesRascunho = ref(null)
const erroConfiguracoes = ref('')

const INTERVALO_ATUALIZACAO_MS = 2 * 60 * 1000

/* ================= ESTADO ================= */
const carregando = ref(true)
const erro = ref(null)
const painel = ref(null)
const metaDiariaGlobal = ref(null)
const ultimaAtualizacao = ref(null)
const socketConectado = ref(false)
const mediaProducao = ref(null)

const slideAtual = ref(0)
const pausado = ref(false)
const agora = ref(new Date())

/* ================= DADOS DERIVADOS ================= */
const vazio = computed(() => !painel.value || painel.value.vazio)
const dataLabel = computed(() => painel.value?.dataLabel || 'hoje')
const nomeEstabelecimento = computed(() => painel.value?.estabelecimento?.nome || 'Linha Tex')
const resumo = computed(() => painel.value?.resumo || {})
const porEtapa = computed(() => painel.value?.porEtapa || [])
const porOp = computed(() => painel.value?.porOp || [])
const profissionais = computed(() => painel.value?.profissionais || [])
const destaques = computed(
  () => painel.value?.destaques || { maiorEficiencia: null, naMeta: [], quantidadeNaMeta: 0 }
)

const eficienciaGeralTurma = computed(() => {
  const valor = resumo.value?.eficienciaGeral

  return valor != null && Number.isFinite(Number(valor))
    ? Number(valor)
    : null
})

/** Eficiência Ficha/Referência por OP — mesma fonte dos cards de OP do dashboard */
const eficienciasOpDashboard = computed(() => {
  const mapa = new Map()
  if (!funcionariosProducaoDia.value.length || !etapasPorId.value.size) return mapa

  const brutos = agruparProducaoPorOp(
    funcionariosProducaoDia.value,
    etapasPorId.value,
    obterDataLocalISO()
  ).filter(g => g.producao > 0)

  for (const g of brutos) {
    const r = resumoConsolidadoOp(g)
    const refFallback = !validoNum(r.eficienciaReferencia) || !validoNum(r.tempoReferenciaTotal)
    mapa.set(String(g.opId), {
      eficienciaFicha: r.eficienciaFicha,
      eficienciaReferencia:
        refFallback && validoNum(r.eficienciaFicha) ? r.eficienciaFicha : r.eficienciaReferencia,
      refFallback: refFallback && validoNum(r.eficienciaFicha),
    })
  }
  return mapa
})

/** Ranking por OP atualizado com a eficiência do ProducaoDia */
const grupos = computed(() => {
  const eficienciasOp = eficienciasOpDashboard.value

  return porOp.value
    .map(op => {
      const rankingAtualizado = funcionariosProducaoDia.value.length
        ? funcionariosProducaoDia.value
            .map(func => {
              const m = eficienciaPorOpEProfissional.value.get(`${String(op.idOp)}::${func.email}`)
              const eficiencia = Number(m?.geral)
              if (!m || !Number.isFinite(eficiencia) || eficiencia <= 0) return null
              return {
                email: func.email,
                nome: func.nome,
                foto: func.foto,
                producao: Number(m.producao) || 0,
                eficiencia,
              }
            })
            .filter(Boolean)
            .sort(
              (a, b) =>
                b.eficiencia - a.eficiencia ||
                b.producao - a.producao ||
                String(a.nome).localeCompare(String(b.nome), 'pt-BR')
            )
            .slice(0, 3)
            .map((p, idx) => ({ ...p, posicao: idx + 1 }))
        : (op.rankingProfissionais || []).slice(0, 3)   // fallback enquanto o ProducaoDia não carregou

      return {
        idOp: op.idOp,
        nome: op.descricao || `OP ${op.idOp}`,
        producao: Number(op.producaoConcluida) || 0,
        etapaFinal: op.etapaFinal || 'Etapa final',
        etapas: Number(op.etapas) || 0,
        profissionais: Number(op.profissionais) || 0,
        eficienciaFicha: eficienciasOp.get(String(op.idOp))?.eficienciaFicha ?? null,
        eficienciaReferencia: eficienciasOp.get(String(op.idOp))?.eficienciaReferencia ?? null,
        refFallback: eficienciasOp.get(String(op.idOp))?.refFallback ?? false,
        ranking: rankingAtualizado,
      }
    })
    .sort(
      (a, b) =>
        b.producao - a.producao ||
        String(a.nome).localeCompare(String(b.nome), 'pt-BR')
    )
})

const etapasComProducao = computed(() => porEtapa.value.filter(e => Number(e.producao) > 0))

const finalizacao = computed(
  () =>
    painel.value?.finalizacao || {
      disponivel: true,
      pecas: Number(resumo.value.pecasConcluidas) || 0,
      configurada: painel.value?.estabelecimento?.etapaFinalConfigurada || null,
      etapasFinais: [],
    }
)

const textoEtapaFinal = computed(() => {
  const nomes = (finalizacao.value.etapasFinais || []).map(e => e.etapa)
  if (nomes.length) return nomes.join(' · ')
  return finalizacao.value.configurada || 'não identificada'
})

const notaFinalizadas = computed(() => {
  if (!finalizacao.value.disponivel) {
    return 'indisponível: nenhuma etapa final identificada nas OPs do dia'
  }
  if (Number(finalizacao.value.pecas) > 0) return `etapa final: ${textoEtapaFinal.value}`
  return `sem peça na etapa final (${textoEtapaFinal.value}) até agora`
})

/** Lista ordenada de profissionais com produção válida (1º, 2º, 3º, 4º, 5º...) */
const profissionaisOrdenados = computed(() => {
  const mapa = eficienciaProducaoDiaPorEmail.value

  return profissionais.value
    .filter(p => Number(p.producao) > 0)
    .map(p => {
      const metricas = mapa.get(p.email)
      return {
        ...p,
        eficiencia:
          metricas?.geral != null ? Number(metricas.geral) : Number(p.eficiencia || 0),
      }
    })
    .sort(
      (a, b) =>
        b.eficiencia - a.eficiencia ||
        Number(b.producao || 0) - Number(a.producao || 0)
    )
    .map((p, idx) => ({
      ...p,
      posicao: idx + 1,
    }))
})

/** Top 3 do pódio */
const podioTop3 = computed(() => profissionaisOrdenados.value.slice(0, 3))

/** Ordem visual do pódio clássico: 2º à esquerda, 1º no centro, 3º à direita */
const podioOrdenadoVisual = computed(() => {
  const top = podioTop3.value
  if (top.length <= 1) return top
  if (top.length === 2) return [top[1], top[0]]
  return [top[1], top[0], top[2]]
})

/** 4º e 5º colocados exibidos logo abaixo do pódio */
const quartoEQuinto = computed(() => profissionaisOrdenados.value.slice(3, 5))

/** Demais colocados (6º em diante, caso haja mais de 5 profissionais) */
const rankingRestante = computed(() => profissionaisOrdenados.value.slice(5))

/* ================= NAVEGAÇÃO / PAGINAÇÃO ================= */
function paginar(lista, tamanho) {
  if (!lista.length) return [[]]
  const quantidadePorPagina = Math.max(1, Math.floor(Number(tamanho) || 1))
  const saida = []
  for (let i = 0; i < lista.length; i += quantidadePorPagina) {
    saida.push(lista.slice(i, i + tamanho))
  }
  return saida
}

function rotuloFaixa(inicio, quantidade, total) {
  if (!total) return 'sem registros'
  if (total <= quantidade) return `${total} no total`
  return `${inicio + 1}–${inicio + quantidade} de ${total}`
}

function paginasDasEtapas() {
  const lista = etapasComProducao.value
  if (!lista.length) return []

  const porPagina = configuracoes.value.etapasPorPagina
  const gruposPaginados = paginar(lista, porPagina)

  return gruposPaginados.map((itens, i, todas) => {
    const inicio = i * porPagina
    return {
      id: `etapa-${i}`,
      chave: 'etapa',
      titulo: itens.length === 1 ? `Etapa ${itens[0].etapa}` : `Produção por etapa (${i + 1}/${todas.length})`,
      itens,
      colunas: itens.length === 1 ? 1 : Math.min(3, Math.max(2, itens.length)),
      indiceInicio: inicio + 1,
      totalEtapas: lista.length,
      paginaIndice: i + 1,
      totalPaginas: todas.length,
      rotuloLinhas: rotuloFaixa(inicio, itens.length, lista.length),
    }
  })
}

function clonarConfiguracoes(valor) {
  return JSON.parse(JSON.stringify(valor))
}

function abrirConfiguracoes() {
  configuracoesRascunho.value = clonarConfiguracoes(configuracoes.value)
  erroConfiguracoes.value = ''
  modalConfiguracoes.value = true
}

function fecharConfiguracoes() {
  modalConfiguracoes.value = false
  configuracoesRascunho.value = null
  erroConfiguracoes.value = ''
}

function salvarConfiguracoes() {
  const rascunho = configuracoesRascunho.value
  if (!rascunho) return

  const algumSlideAtivo = Object.values(rascunho.slides || {}).some(Boolean)
  if (!algumSlideAtivo) {
    erroConfiguracoes.value = 'Ative pelo menos um tipo de slide.'
    return
  }

  const novasConfiguracoes = {
    duracaoSlide: Math.min(300, Math.max(5, Math.round(Number(rascunho.duracaoSlide) || 14))),
    etapasPorPagina: Math.min(20, Math.max(1, Math.round(Number(rascunho.etapasPorPagina) || 1))),
    profissionaisPorPagina: Math.min(20, Math.max(1, Math.round(Number(rascunho.profissionaisPorPagina) || 6))),
    opsPorPagina: Math.min(20, Math.max(1, Math.round(Number(rascunho.opsPorPagina) || 4))),
    slides: {
      resumo: rascunho.slides.resumo !== false,
      meta: rascunho.slides.meta !== false,
      etapa: rascunho.slides.etapa !== false,
      ranking: rascunho.slides.ranking !== false,
      grupos: rascunho.slides.grupos !== false,
    },
  }

  try {
    const idSlideAtual = paginas.value[slideAtual.value]?.id
    localStorage.setItem('slidesProducaoConfiguracoes', JSON.stringify(novasConfiguracoes))

    configuracoes.value = novasConfiguracoes

    const novoIndice = paginas.value.findIndex(pagina => pagina.id === idSlideAtual)
    slideAtual.value = novoIndice >= 0
      ? novoIndice
      : Math.min(slideAtual.value, Math.max(0, paginas.value.length - 1))

    reiniciarContador()
    modalConfiguracoes.value = false
    configuracoesRascunho.value = null
    erroConfiguracoes.value = ''
  } catch (error) {
    console.error('Erro ao salvar configurações:', error)
    erroConfiguracoes.value = 'Não foi possível salvar as configurações neste navegador.'
  }
}

function carregarConfiguracoes() {
  try {
    const salvas = localStorage.getItem('slidesProducaoConfiguracoes')
    if (!salvas) return

    const dados = JSON.parse(salvas)
    const slidesSalvos = dados.slides || {}
    const rankingAtivo =
      slidesSalvos.ranking !== undefined || slidesSalvos.destaque !== undefined
        ? slidesSalvos.ranking !== false || slidesSalvos.destaque !== false
        : true

    configuracoes.value = {
      ...configuracoes.value,
      ...dados,
      duracaoSlide: Math.min(300, Math.max(5, Math.round(Number(dados.duracaoSlide) || 14))),
      etapasPorPagina: Math.min(20, Math.max(1, Math.round(Number(dados.etapasPorPagina) || 1))),
      profissionaisPorPagina: Math.min(20, Math.max(1, Math.round(Number(dados.profissionaisPorPagina) || 6))),
      opsPorPagina: Math.min(20, Math.max(1, Math.round(Number(dados.opsPorPagina) || 4))),
      slides: {
        ...configuracoes.value.slides,
        ...slidesSalvos,
        ranking: rankingAtivo,
      },
    }

    if (!Object.values(configuracoes.value.slides).some(Boolean)) {
      configuracoes.value.slides.resumo = true
    }
  } catch (error) {
    console.error('Não foi possível carregar as configurações salvas:', error)
    localStorage.removeItem('slidesProducaoConfiguracoes')
  }
}

const paginas = computed(() => {
  const lista = [{ id: 'resumo', chave: 'resumo', titulo: 'Resumo do dia' }]

  lista.push({ id: 'meta', chave: 'meta', titulo: 'Meta de produção do dia' })

  lista.push(...paginasDasEtapas())

  // Slide unificado: Pódio (Top 3) + 4º e 5º colocados
  lista.push({
    id: 'ranking-podio',
    chave: 'ranking',
    isPodio: true,
    titulo: 'Pódio e ranking de profissionais',
    rotuloLinhas:
      profissionaisOrdenados.value.length > 5
        ? `top 5 de ${profissionaisOrdenados.value.length} profissionais`
        : `${profissionaisOrdenados.value.length} profissional(is) no dia`,
  })

  // Páginas adicionais apenas se houver 6º lugar em diante
  if (rankingRestante.value.length) {
    paginar(rankingRestante.value, configuracoes.value.profissionaisPorPagina).forEach((itens, i) => {
      if (!itens.length) return
      const inicioPosicao = 6 + i * configuracoes.value.profissionaisPorPagina
      const fimPosicao = inicioPosicao + itens.length - 1
      lista.push({
        id: `ranking-${i}`,
        chave: 'ranking',
        isPodio: false,
        titulo: 'Ranking de profissionais',
        itens,
        colunas: Math.min(3, Math.max(1, itens.length)),
        rotuloLinhas: `${inicioPosicao}º ao ${fimPosicao}º lugar`,
      })
    })
  }

  if (grupos.value.length) {
    lista.push({ id: 'grupos', chave: 'grupos', titulo: 'Desempenho por grupo' })
  }

  return lista.filter(pagina =>
    configuracoes.value.slides[pagina.chave] !== false
  )
})

const paginaAtual = computed(() => paginas.value[slideAtual.value] || paginas.value[0] || null)

const metaDoDia = computed(() => {
  const doPainel = Number(resumo.value.metaTotal || 0)
  if (doPainel > 0) return doPainel
  return Number(metaDiariaGlobal.value?.meta_diaria || 0)
})

const percentualMetaBarra = computed(() => {
  const meta = metaDoDia.value
  if (!meta) return 0
  return Math.min(100, Math.round(((Number(resumo.value.pecasConcluidas) || 0) / meta) * 100))
})

const percentualMeta = computed(() => {
  if (!metaDoDia.value) return '—'
  return `${percentualMetaBarra.value}%`
})

const jornadaFormatada = computed(() => formatarHoras(resumo.value.jornadaMinutos))

/* ================= RELÓGIO / STATUS ================= */
const horaAtual = computed(() =>
  agora.value.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
)

const atualizadoHa = computed(() => {
  if (!ultimaAtualizacao.value) return '—'
  const segundos = Math.floor((agora.value - ultimaAtualizacao.value) / 1000)
  if (segundos < 10) return 'agora'
  if (segundos < 60) return `há ${segundos}s`
  const minutos = Math.floor(segundos / 60)
  return `há ${minutos} min`
})

const referenciaMetaSlide = computed(() => {
  const metaCadastrada = Number(
    metaDiariaGlobal.value?.meta_diaria || 0
  )

  if (metaCadastrada > 0) {
    return {
      valor: metaCadastrada,
      origem: 'Meta diária cadastrada',
    }
  }

  if (mediaProducao.value > 0) {
    return {
      valor: mediaProducao.value,
      origem: 'Média dos últimos 7 dias com produção',
    }
  }

  return {
    valor: 0,
    origem: 'Sem meta ou histórico disponível',
  }
})

const percentualAtingimentoSlide = computed(() => {
  const referencia = referenciaMetaSlide.value.valor

  if (!referencia) return 0

  const producao = Number(finalizacao.value.pecas || 0)

  return Math.round((producao / referencia) * 100)
})

/* ================= FORMATAÇÃO ================= */
function formatarNumero(valor) {
  return Number(valor || 0).toLocaleString('pt-BR')
}

function formatarPercentual(valor) {
  if (valor === null || valor === undefined) return '—'
  const n = Number(valor)
  if (!Number.isFinite(n)) return '—'
  return `${n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
}

function formatarHoras(minutos) {
  const total = Math.round(Number(minutos) || 0)
  if (!total) return '0h'
  const h = Math.floor(total / 60)
  const m = total % 60
  if (!h) return `${m}min`
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`
}

function percentualOuTraco(valor) {
  const n = Number(valor)
  if (!Number.isFinite(n) || n <= 0) return '—'
  return formatarPercentual(n)
}

function formatarData(iso) {
  const texto = String(iso || '')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return '—'
  return `${texto.slice(8, 10)}/${texto.slice(5, 7)}`
}

function rotuloSituacao(situacao) {
  if (situacao === 'concluida') return 'Concluída'
  if (situacao === 'atrasada') return 'Atrasada'
  return 'Em andamento'
}

const MEDALHAS = ['🥇', '🥈', '🥉']

function medalha(posicao) {
  return MEDALHAS[Number(posicao) - 1] || ''
}

function iniciais(nome) {
  const partes = String(nome || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (!partes.length) return '?'
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase()
  return `${partes[0][0]}${partes[partes.length - 1][0]}`.toUpperCase()
}

function resumoEtapas(p) {
  const lista = p?.etapas || []
  if (!lista.length) return 'sem etapa registrada'
  const primeira = lista[0]
  if (lista.length === 1) return `${primeira.etapa} · ${formatarNumero(primeira.quantidade)}`
  return `${primeira.etapa} +${lista.length - 1} etapa(s)`
}

function faixa(valor) {
  if (valor === null || valor === undefined) return 'neutra'
  const n = Number(valor)
  if (!Number.isFinite(n) || n <= 0) return 'neutra'
  if (n >= 85) return 'alta'
  if (n >= 65) return 'media'
  return 'baixa'
}

/* ================= NAVEGAÇÃO ================= */
let decorrido = 0

function reiniciarContador() {
  decorrido = 0
}

function irParaSlide(indice) {
  const total = paginas.value.length
  if (!total) return
  slideAtual.value = ((indice % total) + total) % total
  reiniciarContador()
}

function proximoSlide() {
  irParaSlide(slideAtual.value + 1)
}

function slideAnterior() {
  irParaSlide(slideAtual.value - 1)
}

function alternarPausa() {
  pausado.value = !pausado.value
  reiniciarContador()
}

/* ================= DADOS ================= */
function obterDataLocalISO(data = new Date()) {
  const ano = data.getFullYear()
  const mes = String(data.getMonth() + 1).padStart(2, '0')
  const dia = String(data.getDate()).padStart(2, '0')

  return `${ano}-${mes}-${dia}`
}

async function carregarMediaProducao() {
  try {
    const token = useAuthStore().pegar_token

    const resposta = await api.get('/dashboard/producao-evolucao', {
      params: { dias: 8 },
      headers: { Authorization: token },
    })

    const hoje = obterDataLocalISO()

    const historico = (resposta.data?.evolucao || [])
      .filter(item => {
        const data = String(item.data).slice(0, 10)
        return data < hoje && Number(item.quantidadePecas) > 0
      })
      .slice(-7)

    if (!historico.length) {
      mediaProducao.value = null
      return
    }

    const total = historico.reduce(
      (soma, item) => soma + Number(item.quantidadePecas),
      0
    )

    mediaProducao.value = Math.round(total / historico.length)
  } catch (error) {
    console.error('Erro ao calcular média de produção:', error)
    mediaProducao.value = null
  }
}

async function carregarPainel({ silencioso = false } = {}) {
  try {
    if (!silencioso) carregando.value = true
    erro.value = null

    const token = useAuthStore().pegar_token
    const resposta = await api.get('/producao/painel', {
      headers: { Authorization: token },
    })

    painel.value = resposta.data
    ultimaAtualizacao.value = new Date()
    carregando.value = false

    if (slideAtual.value >= paginas.value.length) slideAtual.value = 0

    await Promise.all([
      carregarMetaGlobal(),
      carregarMediaProducao(),
      carregarDadosProducaoDia(),
    ])
  } catch (err) {
    if (!silencioso || !painel.value) {
      erro.value = err?.response?.data?.mensagem || err.message || 'Erro ao carregar dados.'
    }
    console.error('Erro ao carregar painel de produção:', err)
  } finally {
    carregando.value = false
  }
}

async function carregarMetaGlobal() {
  try {
    const token = useAuthStore().pegar_token
    const resposta = await api.get('/meta-diaria', { headers: { Authorization: token } })
    metaDiariaGlobal.value = resposta.data?.metaDiaria || null
  } catch (err) {
    metaDiariaGlobal.value = null
  }
}

/* ================= CICLO DE VIDA ================= */
let timerRelogio = null
let timerSlides = null
let timerAtualizacao = null

function aoTeclar(evento) {
  if (evento.key === 'ArrowRight') proximoSlide()
  else if (evento.key === 'ArrowLeft') slideAnterior()
  else if (evento.key === ' ') {
    evento.preventDefault()
    alternarPausa()
  }
}

onMounted(() => {
  carregarPainel()
  carregarConfiguracoes()

  timerRelogio = setInterval(() => {
    agora.value = new Date()
  }, 1000)

  timerSlides = setInterval(() => {
    if (pausado.value || vazio.value || !paginas.value.length) return

    decorrido += 1
    if (decorrido >= configuracoes.value.duracaoSlide) {
      decorrido = 0
      proximoSlide()
    }
  }, 1000)

  timerAtualizacao = setInterval(() => {
    if (!document.hidden) carregarPainel({ silencioso: true })
  }, INTERVALO_ATUALIZACAO_MS)

  const cnpj = useAuthStore().pegar_usuario?.cnpj

  socket.on('connect', () => {
    socketConectado.value = true
    carregarDadosProducaoDia()
  })
  socket.on('disconnect', () => (socketConectado.value = false))
  socket.on(`nova_atualizacao_${cnpj}`, () => carregarPainel({ silencioso: true }))

  window.addEventListener('keydown', aoTeclar)
})

onUnmounted(() => {
  clearInterval(timerRelogio)
  clearInterval(timerSlides)
  clearInterval(timerAtualizacao)

  window.removeEventListener('keydown', aoTeclar)

  socket.off('connect')
  socket.off('disconnect')
  socket.disconnect()
})
</script>

<style scoped>
/* ======================================================================
   TOKENS — painel claro, verde institucional Linha Tex
   ====================================================================== */
.painel {
  --verde: #0d3927;
  --verde-medio: #145a32;
  --verde-escuro: #164b33;
  --verde-claro: #eaf4ee;
  --verde-linha: #d7e6dd;
  --fundo: #f7faf8;
  --card: #ffffff;
  --texto: #12291d;
  --texto-suave: #5b7a68;
  --alerta: #b3261e;
  --atencao: #a8763e;
  --sombra: 0 1px 2px rgba(13, 57, 39, 0.06), 0 6px 18px rgba(13, 57, 39, 0.05);

  display: flex;
  flex-direction: column;
  height: 100vh;
  overflow: hidden;
  background: var(--fundo);
  color: var(--texto);
  font-family: 'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif;
}

/* ======================================================================
   ESTADOS
   ====================================================================== */
.estado {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  text-align: center;
  padding: 2rem;
}

.estado-logo {
  width: 140px;
  opacity: 0.9;
}

.estado-logo.grande {
  width: 200px;
}

.estado h1 {
  font-size: clamp(1.2rem, 2vw, 1.8rem);
  color: var(--verde);
  margin: 0;
}

.estado p {
  margin: 0;
  color: var(--texto-suave);
  font-size: clamp(0.9rem, 1.1vw, 1.1rem);
}

.estado small {
  color: var(--texto-suave);
  font-size: 0.75rem;
}

.estado-interno {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  text-align: center;
  color: var(--texto-suave);
}

.estado-interno p {
  margin: 0;
  font-size: clamp(1rem, 1.4vw, 1.3rem);
  font-weight: 600;
  color: var(--verde);
}

.estado-interno small {
  font-size: 0.85rem;
}

/* ======================================================================
   TOPO
   ====================================================================== */
.topo {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: clamp(8px, 1.1vh, 16px) clamp(16px, 1.8vw, 30px);
  background: var(--card);
  border-bottom: 1px solid var(--verde-linha);
}

.marca {
  display: flex;
  align-items: center;
  gap: 0.7rem;
}

.marca-logo {
  height: clamp(30px, 4vh, 46px);
  width: auto;
}

.marca-texto {
  display: flex;
  flex-direction: column;
  line-height: 1.1;
}

.marca-nome {
  font-size: clamp(0.9rem, 1.25vw, 1.2rem);
  font-weight: 800;
  color: var(--verde);
}

.marca-sub {
  font-size: clamp(0.6rem, 0.8vw, 0.78rem);
  color: var(--texto-suave);
  letter-spacing: 0.06em;
  text-transform: uppercase;
  font-weight: 600;
}

.topo-centro {
  display: flex;
  flex-direction: column;
  align-items: center;
  line-height: 1.05;
}

.relogio {
  font-size: clamp(1.3rem, 2.2vw, 2rem);
  font-weight: 800;
  color: var(--verde);
  font-variant-numeric: tabular-nums;
}

.topo-data {
  font-size: clamp(0.6rem, 0.85vw, 0.8rem);
  color: var(--texto-suave);
  text-transform: capitalize;
}

.topo-status {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: clamp(0.6rem, 0.8vw, 0.75rem);
  font-weight: 700;
  background: var(--verde-claro);
  color: var(--verde-medio);
}

.chip-off {
  background: #f1f3f1;
  color: var(--texto-suave);
}

.ponto {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
}

.chip-on .ponto {
  animation: pulso 1.6s ease-in-out infinite;
}

.topo-atualizado {
  font-size: clamp(0.55rem, 0.75vw, 0.72rem);
  color: var(--texto-suave);
}

/* ======================================================================
   PALCO / SLIDE
   ====================================================================== */
.palco {
  flex: 1;
  min-height: 0;
  padding: clamp(12px, 1.6vh, 22px) clamp(16px, 1.8vw, 30px) 0;
  display: flex;
}

.slide {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: clamp(8px, 1.2vh, 16px);
  animation: entrar 0.45s ease;
}

.slide-cabecalho {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
}

.slide-titulo {
  margin: 0;
  font-size: clamp(1.1rem, 1.75vw, 1.6rem);
  color: var(--verde);
  font-weight: 800;
  letter-spacing: -0.01em;
}

.slide-sub {
  margin: 2px 0 0;
  font-size: clamp(0.7rem, 0.92vw, 0.88rem);
  color: var(--texto-suave);
}

.selo {
  flex-shrink: 0;
  padding: 6px 12px;
  border-radius: 999px;
  background: var(--verde-claro);
  color: var(--verde-medio);
  font-size: clamp(0.65rem, 0.85vw, 0.8rem);
  font-weight: 700;
  white-space: nowrap;
}

.selo-meta {
  background: #fdf5e3;
  color: #8a6420;
}

/* ======================================================================
   SLIDE 1 — KPIs
   ====================================================================== */
.destaques {
  display: grid;
  grid-template-columns: 1.35fr repeat(4, minmax(0, 1fr));
  gap: clamp(8px, 1vw, 16px);
}

.kpi {
  background: var(--card);
  border: 1px solid var(--verde-linha);
  border-left: 4px solid var(--verde-medio);
  border-radius: 14px;
  padding: clamp(10px, 1.3vw, 18px);
  display: flex;
  flex-direction: column;
  gap: 2px;
  box-shadow: var(--sombra);
}

.kpi-principal {
  border-left-width: 5px;
}

.kpi-final {
  background: linear-gradient(150deg, #ffffff 0%, #eef7f1 100%);
}

.kpi-indisponivel {
  color: var(--texto-suave);
}

.kpi-rotulo {
  font-size: clamp(0.62rem, 0.85vw, 0.8rem);
  color: var(--texto-suave);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.kpi-valor {
  font-size: clamp(1.6rem, 2.9vw, 2.8rem);
  font-weight: 800;
  color: var(--verde);
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.kpi-nota {
  font-size: clamp(0.6rem, 0.8vw, 0.76rem);
  color: var(--texto-suave);
}

.faixa-info {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: clamp(8px, 1vw, 14px);
  flex: 1;
  min-height: 0;
  align-content: start;
}

.info {
  background: var(--card);
  border: 1px solid var(--verde-linha);
  border-radius: 14px;
  padding: clamp(9px, 1.1vw, 16px);
  display: flex;
  flex-direction: column;
  gap: 3px;
  box-shadow: var(--sombra);
}

.info-rotulo {
  font-size: clamp(0.6rem, 0.8vw, 0.76rem);
  color: var(--texto-suave);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.03em;
}

.info-valor {
  font-size: clamp(1.05rem, 1.7vw, 1.6rem);
  font-weight: 800;
  color: var(--verde);
  font-variant-numeric: tabular-nums;
}

.info-nota {
  font-size: clamp(0.55rem, 0.75vw, 0.7rem);
  color: var(--texto-suave);
}

.info-etapa-final {
  font-size: clamp(0.95rem, 1.35vw, 1.25rem);
  line-height: 1.15;
  overflow-wrap: break-word;
}

/* SLIDE DE META DIÁRIA */

.meta-slide-progresso {
  width: 100%;
  margin: 20px 0 30px;
}

.meta-slide-barra {
  width: 100%;
  height: 38px;
  overflow: hidden;
  border-radius: 50px;
  background: #e8efea;
  border: 1px solid var(--verde-linha);
}

.meta-slide-preenchimento {
  height: 100%;
  min-width: 0;
  background: linear-gradient(90deg, #145a32, #39a96b);
  border-radius: 50px;
  transition: width 0.8s ease;
}

.meta-slide {
  width: 100%;
  max-width: 1250px;
  margin: 55px auto 0;
  padding: 35px;
  background: var(--card);
  border: 1px solid var(--verde-linha);
  border-radius: 24px;
  box-shadow: 0 8px 30px rgba(13, 57, 39, 0.06);
}

.meta-slide-numeros {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 30px;
  margin-bottom: 35px;
}

.meta-slide-rotulo,
.meta-slide-unidade,
.meta-slide-percentual span {
  display: block;
  color: var(--texto-suave);
}

.meta-slide-producao {
  display: block;
  font-size: clamp(48px, 7vw, 90px);
  color: var(--texto);
  line-height: 1.1;
}

.meta-slide-percentual {
  text-align: right;
}

.meta-slide-percentual strong {
  display: block;
  font-size: clamp(48px, 7vw, 90px);
  line-height: 1.1;
  color: var(--verde-medio);
}

.meta-slide-preenchimento {
  height: 100%;
  background: linear-gradient(90deg, #145a32, #39a96b);
  border-radius: 50px;
  transition: width 0.8s ease;
}

.meta-slide-rodape {
  display: flex;
  justify-content: space-between;
  gap: 25px;
  margin-top: 25px;
}

.meta-slide-rodape div {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.meta-slide-rodape span {
  color: var(--texto-suave);
}

.meta-slide-rodape strong {
  font-size: 24px;
  color: var(--texto);
}

.meta-slide-superada {
  margin-top: 25px;
  color: var(--verde-medio);
  font-weight: 700;
  text-align: center;
}

.meta-slide-sem-referencia {
  padding: 20px;
  text-align: center;
  color: var(--texto-suave);
  background: #f1f4f2;
  border-radius: 12px;
}

/* ======================================================================
   BARRAS / CORES DE FAIXA
   ====================================================================== */
.barra {
  height: 8px;
  border-radius: 999px;
  background: #e8efea;
  overflow: hidden;
  margin-top: 2px;
}

.barra-grande {
  height: 14px;
}

.barra-preenchida {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--verde-medio), #3f8f7a);
  transition: width 0.6s ease;
}

.fill-alta { background: linear-gradient(90deg, #145a32, #2e9e63); }
.fill-media { background: linear-gradient(90deg, #a8763e, #c9a06a); }
.fill-baixa { background: linear-gradient(90deg, #b3261e, #d05a4e); }
.fill-neutra { background: #c3d3c9; }

.faixa-alta { color: #145a32; }
.faixa-media { color: #a8763e; }
.faixa-baixa { color: #b3261e; }
.faixa-neutra { color: var(--texto-suave); }

.kpi-efic.faixa-alta { border-left-color: #2e9e63; }
.kpi-efic.faixa-media { border-left-color: #c9a06a; }
.kpi-efic.faixa-baixa { border-left-color: #d05a4e; }
.kpi-efic.faixa-neutra { border-left-color: #c3d3c9; }

/* ======================================================================
   SLIDE 2 — PRODUÇÃO POR ETAPA
   ====================================================================== */
.grade-etapas {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: repeat(var(--colunas, 3), minmax(0, 1fr));
  grid-auto-rows: minmax(0, 1fr);
  gap: clamp(10px, 1.2vw, 18px);
  overflow: hidden;
}

.grade-etapas-unica {
  grid-template-columns: 1fr;
}

.etapa-card {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: clamp(10px, 1.2vh, 18px);
  background: var(--card);
  border: 1px solid var(--verde-linha);
  border-top: 5px solid var(--verde-medio);
  border-radius: 18px;
  padding: clamp(14px, 1.6vw, 24px);
  box-shadow: var(--sombra);
  min-height: 0;
  overflow: hidden;
}

.etapa-card.borda-alta { border-top-color: #2e9e63; }
.etapa-card.borda-media { border-top-color: #c9a06a; }
.etapa-card.borda-baixa { border-top-color: #d05a4e; }
.etapa-card.borda-neutra { border-top-color: #c3d3c9; }

.etapa-card-topo {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: clamp(8px, 1vh, 14px);
  border-bottom: 1px solid var(--verde-linha);
}

.etapa-card-identidade {
  min-width: 0;
  flex: 1;
}

.etapa-card-rotulo {
  display: block;
  font-size: clamp(0.6rem, 0.8vw, 0.78rem);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--texto-suave);
}

.etapa-card-nome {
  margin: 3px 0 0;
  font-size: clamp(1.1rem, 1.8vw, 1.65rem);
  font-weight: 800;
  line-height: 1.15;
  color: var(--verde);
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.grade-etapas-unica .etapa-card {
  padding: clamp(22px, 2.8vw, 40px);
}

.grade-etapas-unica .etapa-card-nome {
  font-size: clamp(2rem, 3.8vw, 3.6rem);
  -webkit-line-clamp: 3;
}

.etapa-card-badge {
  flex-shrink: 0;
  padding: 5px 12px;
  border-radius: 999px;
  font-size: clamp(0.75rem, 1vw, 0.95rem);
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  background: var(--verde-claro);
  color: var(--verde-medio);
}

.etapa-card-badge.badge-alta { background: #e6f5ed; color: #145a32; }
.etapa-card-badge.badge-media { background: #fbf3e6; color: #8a6420; }
.etapa-card-badge.badge-baixa { background: #fdeceb; color: #b3261e; }
.etapa-card-badge.badge-neutra { background: #f1f4f2; color: var(--texto-suave); }

.etapa-card-metricas {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: clamp(10px, 1.2vw, 18px);
}

.etapa-metrica-bloco {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: clamp(10px, 1.1vw, 16px);
  border-radius: 14px;
  background: #f7faf8;
  border: 1px solid var(--verde-linha);
}

.etapa-metrica-rotulo {
  font-size: clamp(0.6rem, 0.82vw, 0.8rem);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--texto-suave);
}

.etapa-metrica-valor {
  font-size: clamp(1.5rem, 2.6vw, 2.5rem);
  font-weight: 800;
  line-height: 1.05;
  color: var(--verde);
  font-variant-numeric: tabular-nums;
}

.grade-etapas-unica .etapa-metrica-valor {
  font-size: clamp(2.8rem, 5.2vw, 4.8rem);
}

.etapa-card-progresso {
  margin-top: auto;
}

/* ======================================================================
   SLIDE UNIFICADO — PÓDIO (TOP 3) + 4º E 5º LUGARES
   ====================================================================== */
.podio-palco-wrap {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: clamp(10px, 1.3vh, 18px);
  padding: clamp(12px, 1.5vh, 22px) clamp(14px, 1.8vw, 28px);
  border-radius: 20px;
  background: linear-gradient(155deg, #ffffff 0%, #eff7f2 58%, #e4f2e9 100%);
  border: 1px solid #cfe4d9;
  overflow: hidden;
}

.podio-etapas {
  position: relative;
  z-index: 2;
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  align-items: end;
  gap: clamp(10px, 1.4vw, 24px);
  max-width: 1180px;
  width: 100%;
  margin: 0 auto;
}

.podio-coluna {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  min-width: 0;
  height: 100%;
}

.podio-pessoa {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: clamp(2px, 0.45vh, 6px);
  padding: 0 6px clamp(8px, 1vh, 14px);
  width: 100%;
  min-width: 0;
}

.podio-avatar-box {
  position: relative;
  margin-bottom: 4px;
}

.podio-coroa {
  position: absolute;
  top: -22px;
  left: 50%;
  transform: translateX(-50%);
  font-size: clamp(1.3rem, 2.1vw, 1.9rem);
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.16));
  animation: medalha-pop 2.2s ease-in-out infinite;
  z-index: 2;
}

.podio-avatar {
  width: clamp(64px, 6.8vw, 96px);
  height: clamp(64px, 6.8vw, 96px);
  border-radius: 50%;
  object-fit: cover;
  border: 4px solid #ffffff;
  box-shadow: 0 6px 18px rgba(13, 57, 39, 0.16);
  background: var(--verde-claro);
  display: flex;
  align-items: center;
  justify-content: center;
}

.lugar-1 .podio-avatar {
  width: clamp(82px, 8.6vw, 122px);
  height: clamp(82px, 8.6vw, 122px);
  border-width: 5px;
  border-color: #f3d266;
  box-shadow: 0 8px 26px rgba(212, 165, 32, 0.32);
}

.lugar-2 .podio-avatar {
  border-color: #cfd8dc;
}

.lugar-3 .podio-avatar {
  border-color: #deb487;
}

.podio-avatar-iniciais {
  font-size: clamp(1.2rem, 1.9vw, 1.75rem);
  font-weight: 800;
  color: var(--verde-medio);
}

.lugar-1 .podio-avatar-iniciais {
  font-size: clamp(1.5rem, 2.3vw, 2.1rem);
}

.podio-medalha-badge {
  position: absolute;
  bottom: -4px;
  right: -6px;
  font-size: clamp(1.25rem, 1.9vw, 1.75rem);
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.2));
  animation: medalha-pop 2.6s ease-in-out infinite;
}

.podio-nome {
  margin: 0;
  font-size: clamp(0.95rem, 1.35vw, 1.3rem);
  font-weight: 800;
  color: var(--verde);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lugar-1 .podio-nome {
  font-size: clamp(1.15rem, 1.65vw, 1.55rem);
}

.podio-etapa-tag {
  font-size: clamp(0.62rem, 0.8vw, 0.76rem);
  color: var(--texto-suave);
  font-weight: 600;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.podio-efic {
  font-size: clamp(1.45rem, 2.4vw, 2.2rem);
  font-weight: 900;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.lugar-1 .podio-efic {
  font-size: clamp(1.85rem, 3.1vw, 2.85rem);
}

.podio-subdados {
  font-size: clamp(0.62rem, 0.82vw, 0.78rem);
  color: var(--texto-suave);
  font-weight: 600;
}

.podio-meta-chip {
  background: #fdf5e3;
  color: #8a6420;
  border: 1px solid #f0dcad;
  border-radius: 999px;
  padding: 2px 10px;
  font-size: clamp(0.55rem, 0.72vw, 0.68rem);
  font-weight: 800;
  letter-spacing: 0.03em;
}

/* Degraus do pódio */
.podio-degrau {
  width: 100%;
  border-radius: 16px 16px 6px 6px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: #ffffff;
  box-shadow: 0 6px 18px rgba(13, 57, 39, 0.14);
}

.lugar-1 .podio-degrau {
  height: clamp(74px, 11vh, 118px);
  background: linear-gradient(180deg, #e5b83b 0%, #c4921c 100%);
  border: 1px solid #f5d678;
}

.lugar-2 .podio-degrau {
  height: clamp(54px, 8vh, 86px);
  background: linear-gradient(180deg, #8fa2ad 0%, #6d808b 100%);
  border: 1px solid #c5d1d8;
}

.lugar-3 .podio-degrau {
  height: clamp(42px, 6.2vh, 66px);
  background: linear-gradient(180deg, #c68652 0%, #9e6334 100%);
  border: 1px solid #e2b086;
}

.podio-degrau-num {
  font-size: clamp(1.2rem, 2vw, 1.85rem);
  font-weight: 900;
  line-height: 1;
}

.podio-degrau-texto {
  font-size: clamp(0.55rem, 0.72vw, 0.68rem);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  opacity: 0.9;
}

/* 4º e 5º colocados abaixo do pódio */
.podio-pelotao {
  position: relative;
  z-index: 2;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: clamp(8px, 1.1vw, 16px);
  max-width: 1180px;
  width: 100%;
  margin: 0 auto;
}

.pelotao-card {
  display: flex;
  align-items: center;
  gap: clamp(10px, 1.1vw, 16px);
  background: rgba(255, 255, 255, 0.94);
  border: 1px solid var(--verde-linha);
  border-radius: 14px;
  padding: clamp(8px, 1vh, 13px) clamp(12px, 1.3vw, 18px);
  box-shadow: var(--sombra);
  min-width: 0;
}

.pelotao-pos {
  flex-shrink: 0;
  width: clamp(32px, 2.8vw, 42px);
  height: clamp(32px, 2.8vw, 42px);
  border-radius: 10px;
  background: var(--verde-claro);
  color: var(--verde);
  display: grid;
  place-items: center;
  font-size: clamp(0.85rem, 1.15vw, 1.05rem);
  font-weight: 900;
}

.pelotao-avatar-wrap {
  flex-shrink: 0;
}

.pelotao-avatar {
  width: clamp(38px, 3.6vw, 50px);
  height: clamp(38px, 3.6vw, 50px);
  border-radius: 50%;
  object-fit: cover;
  border: 2px solid var(--verde-linha);
  background: var(--verde-claro);
  display: flex;
  align-items: center;
  justify-content: center;
}

.pelotao-iniciais {
  font-weight: 800;
  color: var(--verde-medio);
  font-size: clamp(0.8rem, 1vw, 0.95rem);
}

.pelotao-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.pelotao-nome {
  font-size: clamp(0.85rem, 1.15vw, 1.05rem);
  font-weight: 800;
  color: var(--verde);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pelotao-sub {
  font-size: clamp(0.6rem, 0.78vw, 0.74rem);
  color: var(--texto-suave);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pelotao-direita {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
}

.pelotao-efic {
  font-size: clamp(1.1rem, 1.65vw, 1.5rem);
  font-weight: 900;
  font-variant-numeric: tabular-nums;
}

.pelotao-meta {
  background: #fdf5e3;
  color: #8a6420;
  border-radius: 999px;
  padding: 1px 8px;
  font-size: clamp(0.5rem, 0.66vw, 0.62rem);
  font-weight: 800;
}

/* Animação de emojis e confetes */
.destaque-foguetes,
.destaque-confete {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
  z-index: 1;
}

.foguete {
  position: absolute;
  bottom: -12%;
  font-size: clamp(1.2rem, 2.2vw, 2rem);
  animation: foguete-subir 5s ease-in infinite;
  opacity: 0;
}

.foguete.f1 { left: 6%; animation-delay: 0.2s; }
.foguete.f2 { left: 20%; animation-delay: 1.8s; }
.foguete.f3 { left: 82%; animation-delay: 2.9s; }
.foguete.f4 { left: 93%; animation-delay: 1.1s; }
.foguete.f5 { left: 48%; animation-delay: 3.7s; }

.destaque-confete i {
  position: absolute;
  bottom: -10px;
  width: 7px;
  height: 11px;
  border-radius: 2px;
  opacity: 0;
  animation: confete-subir 6s linear infinite;
}

.destaque-confete i:nth-child(1) { left: 10%; background: #2e9e63; animation-delay: 0.4s; }
.destaque-confete i:nth-child(2) { left: 26%; background: #d9b26a; animation-delay: 2.1s; }
.destaque-confete i:nth-child(3) { left: 42%; background: #6aa84f; animation-delay: 3.6s; }
.destaque-confete i:nth-child(4) { left: 58%; background: #a8763e; animation-delay: 1.2s; }
.destaque-confete i:nth-child(5) { left: 74%; background: #3f8f7a; animation-delay: 4.4s; }
.destaque-confete i:nth-child(6) { left: 89%; background: #2e9e63; animation-delay: 5.4s; }
.destaque-confete i:nth-child(7) { left: 16%; background: #e5b83b; animation-delay: 2.8s; }
.destaque-confete i:nth-child(8) { left: 68%; background: #e5b83b; animation-delay: 0.9s; }

/* ======================================================================
   DEMAIS COLOCADOS DO RANKING (6º EM DIANTE)
   ====================================================================== */
.grade-prof {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: repeat(var(--colunas, 3), minmax(0, 1fr));
  grid-auto-rows: minmax(0, 1fr);
  gap: clamp(8px, 1vw, 16px);
  overflow: hidden;
}

.prof-card {
  position: relative;
  display: flex;
  align-items: center;
  gap: clamp(8px, 1vw, 14px);
  background: var(--card);
  border: 1px solid var(--verde-linha);
  border-radius: 14px;
  padding: clamp(9px, 1.1vw, 16px);
  box-shadow: var(--sombra);
  overflow: hidden;
  min-height: 0;
}

.prof-meta {
  background: #f6fbf8;
  border-color: #bfe3ce;
}

.prof-posicao {
  position: absolute;
  top: 8px;
  right: 10px;
  font-size: clamp(0.65rem, 0.9vw, 0.82rem);
  font-weight: 800;
  color: var(--texto-suave);
}

.avatar-wrap {
  position: relative;
  flex-shrink: 0;
}

.avatar-foto {
  width: clamp(44px, 5vw, 74px);
  height: clamp(44px, 5vw, 74px);
  border-radius: 50%;
  object-fit: cover;
  border: 2px solid var(--verde-linha);
  background: var(--verde-claro);
  display: flex;
  align-items: center;
  justify-content: center;
}

.avatar-iniciais {
  font-weight: 800;
  color: var(--verde-medio);
  font-size: clamp(0.85rem, 1.2vw, 1.15rem);
}

.prof-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}

.prof-nome {
  font-size: clamp(0.78rem, 1.1vw, 1.02rem);
  font-weight: 700;
  color: var(--verde);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.prof-efic {
  font-size: clamp(1.05rem, 1.75vw, 1.6rem);
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.prof-nota,
.prof-etapas {
  font-size: clamp(0.56rem, 0.76vw, 0.72rem);
  color: var(--texto-suave);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.prof-selo {
  position: absolute;
  bottom: 6px;
  right: 8px;
  background: #fdf5e3;
  color: #8a6420;
  border-radius: 999px;
  padding: 1px 8px;
  font-size: clamp(0.5rem, 0.68vw, 0.64rem);
  font-weight: 800;
}

/* ======================================================================
   SLIDE 6 — ORDENS DE PRODUÇÃO
   ====================================================================== */
.grade-ops {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: repeat(var(--colunas, 2), minmax(0, 1fr));
  grid-auto-rows: minmax(0, 1fr);
  gap: clamp(8px, 1vw, 16px);
  overflow: hidden;
}

.op-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: clamp(5px, 0.7vh, 9px);
  background: var(--card);
  border: 1px solid var(--verde-linha);
  border-left: 5px solid var(--verde-medio);
  border-radius: 14px;
  padding: clamp(8px, 1vw, 14px);
  box-shadow: var(--sombra);
  min-height: 0;
  overflow: hidden;
}

.op-concluida { border-left-color: #2e9e63; }
.op-atrasada { border-left-color: #b3261e; }
.op-andamento { border-left-color: #a8763e; }

.op-topo {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.op-identidade {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.op-numero {
  font-size: clamp(0.72rem, 1vw, 0.92rem);
  font-weight: 800;
  color: var(--verde-medio);
  letter-spacing: 0.02em;
}

.op-descricao {
  font-size: clamp(0.82rem, 1.15vw, 1.08rem);
  font-weight: 700;
  color: var(--verde);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.op-selo {
  flex-shrink: 0;
  padding: 2px 10px;
  border-radius: 999px;
  font-size: clamp(0.52rem, 0.72vw, 0.68rem);
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  background: #f7f0e4;
  color: #8a6420;
}

.op-selo-concluida { background: var(--verde-claro); color: var(--verde-medio); }
.op-selo-atrasada { background: #fdeceb; color: var(--alerta); }

.op-progresso {
  display: flex;
  align-items: center;
  gap: clamp(8px, 1vw, 14px);
}

.op-percentual {
  font-size: clamp(1.3rem, 2.2vw, 2rem);
  font-weight: 800;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  min-width: 3.4em;
}

.op-barra-area {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.op-barra-nota {
  font-size: clamp(0.56rem, 0.76vw, 0.72rem);
  color: var(--texto-suave);
  font-weight: 600;
}

.op-dados {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 12px;
  font-size: clamp(0.56rem, 0.78vw, 0.74rem);
  color: var(--texto-suave);
}

.op-dados em {
  font-style: normal;
  font-weight: 800;
  color: var(--verde);
}

.op-entrega {
  font-weight: 700;
  color: var(--atencao);
}

.op-atrasada .op-entrega {
  color: var(--alerta);
}

.op-etapas {
  flex: 1;
  min-height: 0;
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  align-content: start;
  gap: 2px clamp(8px, 1vw, 18px);
  overflow: hidden;
}

.op-etapas li {
  display: grid;
  grid-template-columns: 1fr auto auto;
  gap: 8px;
  align-items: baseline;
  padding: 2px 6px;
  border-radius: 8px;
  font-size: clamp(0.56rem, 0.78vw, 0.74rem);
  color: var(--texto-suave);
}

.op-etapa-final {
  background: var(--verde-claro);
  color: var(--verde-medio);
  font-weight: 700;
}

.op-etapa-nome {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.op-etapa-nome i {
  font-style: normal;
  margin-right: 4px;
  color: #2e9e63;
}

.op-etapa-qtd {
  font-weight: 800;
  color: var(--verde);
  font-variant-numeric: tabular-nums;
}

.op-etapa-efic {
  min-width: 3.6em;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.op-etapa-mais {
  font-size: clamp(0.52rem, 0.7vw, 0.66rem);
  color: var(--texto-suave);
  justify-items: center;
}

/* ======================================================================
   SLIDE 7 — ETAPAS SEM PRODUÇÃO (chips com zero)
   ====================================================================== */
.chips-area {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  display: flex;
  flex-wrap: wrap;
  align-content: flex-start;
  gap: clamp(5px, 0.7vw, 10px);
  background: var(--card);
  border: 1px solid var(--verde-linha);
  border-radius: 16px;
  padding: clamp(10px, 1.2vw, 18px);
  box-shadow: var(--sombra);
}

.chip-etapa {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  background: #f7faf8;
  border: 1px solid var(--verde-linha);
  border-radius: 999px;
  padding: clamp(3px, 0.4vw, 6px) clamp(9px, 1vw, 14px);
  max-width: 100%;
}

.chip-etapa-nome {
  font-size: clamp(0.6rem, 0.85vw, 0.82rem);
  font-weight: 600;
  color: var(--verde);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chip-etapa-zero {
  font-size: clamp(0.58rem, 0.78vw, 0.74rem);
  font-weight: 800;
  color: #b9c9c0;
  font-variant-numeric: tabular-nums;
}

/* ======================================================================
   SLIDE 8 — EFICIÊNCIA DA FÁBRICA
   ====================================================================== */
.criterios {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: clamp(8px, 1vw, 16px);
}

.criterio {
  background: var(--card);
  border: 1px solid var(--verde-linha);
  border-left: 4px solid var(--verde-linha);
  border-radius: 14px;
  padding: clamp(8px, 1vw, 14px);
  display: flex;
  flex-direction: column;
  gap: 2px;
  box-shadow: var(--sombra);
}

.criterio-principal {
  border-left-color: var(--verde-medio);
}

.criterio-rotulo {
  font-size: clamp(0.6rem, 0.8vw, 0.76rem);
  color: var(--texto-suave);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.03em;
}

.criterio-valor {
  font-size: clamp(1.3rem, 2.2vw, 2.1rem);
  font-weight: 800;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.criterio-nota {
  font-size: clamp(0.54rem, 0.72vw, 0.68rem);
  color: var(--texto-suave);
}

.efic-info {
  flex: 1;
  min-height: 0;
  align-content: start;
}

/* ======================================================================
   RODAPÉ / CONTROLES
   ====================================================================== */
.rodape {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: clamp(6px, 0.9vh, 12px) clamp(16px, 1.8vw, 30px);
  background: var(--card);
  border-top: 1px solid var(--verde-linha);
}

.controles {
  display: flex;
  gap: 6px;
}

.botao {
  width: clamp(28px, 2.4vw, 38px);
  height: clamp(26px, 2.2vw, 34px);
  border-radius: 9px;
  border: 1px solid var(--verde-linha);
  background: var(--card);
  color: var(--verde-medio);
  font-size: clamp(0.7rem, 0.95vw, 0.9rem);
  font-weight: 800;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}

.botao:hover {
  background: var(--verde-claro);
}

.indicadores {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
  justify-content: center;
}

.indicador {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  border: none;
  padding: 0;
  background: #cddcd3;
  cursor: pointer;
  transition: transform 0.2s ease, background 0.2s ease;
}

.indicador.ativo {
  background: var(--verde-medio);
  transform: scale(1.4);
}

.rodape-info {
  font-size: clamp(0.55rem, 0.75vw, 0.72rem);
  color: var(--texto-suave);
  font-weight: 600;
  white-space: nowrap;
}

/* ======================================================================
   MODAL DE CONFIGURAÇÕES
   ====================================================================== */
.modal-config-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(7, 25, 16, 0.58);
  backdrop-filter: blur(3px);
}

.modal-config {
  width: min(620px, 100%);
  max-height: min(88vh, 760px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--verde-linha);
  border-radius: 18px;
  background: var(--card);
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.24);
}

.modal-config-cabecalho {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 22px 24px 16px;
  border-bottom: 1px solid var(--verde-linha);
}

.modal-config-cabecalho h2 {
  margin: 0;
  color: var(--verde);
  font-size: 1.2rem;
  font-weight: 800;
}

.modal-config-cabecalho p,
.config-ajuda {
  margin: 5px 0 0;
  color: var(--texto-suave);
  font-size: 0.82rem;
}

.modal-config-fechar {
  width: 32px;
  height: 32px;
  flex: 0 0 auto;
  border: 0;
  border-radius: 8px;
  background: var(--verde-claro);
  color: var(--verde);
  font-size: 1.4rem;
  line-height: 1;
  cursor: pointer;
}

.modal-config-conteudo {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 22px;
  overflow-y: auto;
  padding: 20px 24px;
}

.config-grupo {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.config-grupo h3 {
  margin: 0;
  color: var(--verde);
  font-size: 0.9rem;
  font-weight: 800;
}

.config-campo {
  display: flex;
  flex-direction: column;
  gap: 6px;
  color: var(--texto);
  font-size: 0.8rem;
  font-weight: 600;
}

.config-campo input {
  width: 100%;
  min-height: 38px;
  padding: 7px 10px;
  border: 1px solid var(--verde-linha);
  border-radius: 8px;
  background: #fff;
  color: var(--texto);
  font: inherit;
}

.config-opcao {
  display: flex;
  align-items: center;
  gap: 9px;
  color: var(--texto);
  font-size: 0.82rem;
  cursor: pointer;
}

.config-opcao input {
  width: 16px;
  height: 16px;
  accent-color: var(--verde-medio);
}

.config-erro {
  grid-column: 1 / -1;
  margin: 0;
  color: var(--alerta);
  font-size: 0.82rem;
  font-weight: 700;
}

.modal-config-acoes {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding: 15px 24px 20px;
  border-top: 1px solid var(--verde-linha);
}

.config-botao {
  min-height: 38px;
  padding: 8px 14px;
  border: 1px solid transparent;
  border-radius: 9px;
  font-size: 0.82rem;
  font-weight: 700;
  cursor: pointer;
}

.config-botao-secundario {
  border-color: var(--verde-linha);
  background: #fff;
  color: var(--verde);
}

.config-botao-principal {
  background: var(--verde-medio);
  color: #fff;
}

.config-botao-principal:hover {
  background: var(--verde);
}

@media (max-width: 620px) {
  .modal-config-conteudo {
    grid-template-columns: 1fr;
  }

  .modal-config-cabecalho,
  .modal-config-conteudo {
    padding-left: 18px;
    padding-right: 18px;
  }

  .modal-config-acoes {
    padding-left: 18px;
    padding-right: 18px;
  }
}

/* ======================================================================
   UTILITÁRIOS / ANIMAÇÕES
   ====================================================================== */
.vazio-linha {
  margin: 0;
  padding: 8px;
  text-align: center;
  font-size: clamp(0.62rem, 0.85vw, 0.8rem);
  color: var(--texto-suave);
}

@keyframes entrar {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
}

@keyframes pulso {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.35; }
}

@keyframes medalha-pop {
  0%, 100% { transform: scale(1) rotate(-4deg); }
  50% { transform: scale(1.12) rotate(4deg); }
}

@keyframes foguete-subir {
  0% { transform: translateY(0) rotate(8deg) scale(0.9); opacity: 0; }
  10% { opacity: 1; }
  70% { opacity: 1; }
  100% { transform: translateY(-115vh) rotate(8deg) scale(1.15); opacity: 0; }
}

@keyframes confete-subir {
  0% { transform: translateY(0) rotate(0deg); opacity: 0; }
  10% { opacity: 1; }
  85% { opacity: 1; }
  100% { transform: translateY(-105vh) rotate(320deg); opacity: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .slide,
  .foguete,
  .destaque-confete i,
  .podio-medalha-badge,
  .podio-coroa,
  .chip-on .ponto {
    animation: none;
  }
}

/* ======================================================================
   SLIDE — DESEMPENHO POR GRUPO
   ====================================================================== */
.grupos-grade {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));
  gap: clamp(10px, 1.1vw, 18px);
  align-content: start;
  max-height: calc(100% - 112px);
  overflow: auto;
  padding: 2px 3px 8px;
}
.grupo-card {
  min-width: 0;
  padding: clamp(12px, 1.2vw, 18px);
  border: 1px solid var(--verde-linha);
  border-top: 5px solid var(--verde-medio);
  border-radius: 16px;
  background: var(--card);
  box-shadow: var(--sombra);
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.grupo-topo { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.grupo-legenda, .grupo-podio-titulo { color: var(--texto-suave); font-size: .65rem; font-weight: 800; letter-spacing: .12em; }
.grupo-nome { margin: 2px 0 0; color: var(--texto); font-size: clamp(1rem, 1.5vw, 1.35rem); font-weight: 850; }
.grupo-pecas { color: var(--verde); font-size: clamp(1.35rem, 2.2vw, 2rem); font-weight: 900; white-space: nowrap; }
.grupo-pecas small { color: var(--texto-suave); font-size: .65rem; font-weight: 700; }
.grupo-eficiencia { display: flex; align-items: baseline; gap: 9px; }
.grupo-eficiencia strong { font-size: clamp(1.8rem, 3vw, 2.8rem); line-height: 1; font-weight: 900; font-variant-numeric: tabular-nums; }
.grupo-eficiencia span { color: var(--texto-suave); font-size: .72rem; font-weight: 700; }
.grupo-podio-titulo { margin-top: 3px; }
.grupo-podio { display: flex; flex-direction: column; gap: 6px; }
.grupo-podio-item { display: grid; grid-template-columns: 26px 30px minmax(0, 1fr) auto; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 10px; background: rgba(236, 245, 239, .72); }
.grupo-podio-1 { background: rgba(246, 224, 164, .38); }
.grupo-podio-2 { background: rgba(218, 226, 231, .45); }
.grupo-podio-3 { background: rgba(232, 203, 177, .34); }
.grupo-medalha { font-size: 1.1rem; text-align: center; }
.grupo-pessoa-avatar { width: 29px; height: 29px; overflow: hidden; display: grid; place-items: center; border-radius: 50%; background: var(--verde-claro); color: var(--verde); font-size: .68rem; font-weight: 800; }
.grupo-pessoa-avatar img { width: 100%; height: 100%; object-fit: cover; }
.grupo-pessoa-nome { overflow: hidden; color: var(--texto); font-size: .78rem; font-weight: 750; text-overflow: ellipsis; white-space: nowrap; }
.grupo-podio-item strong { font-size: .82rem; font-variant-numeric: tabular-nums; }
.grupo-sem-ranking { margin: 0; color: var(--texto-suave); font-size: .75rem; }
.grupo-rodape { margin-top: auto; padding-top: 7px; border-top: 1px solid var(--verde-linha); color: var(--texto-suave); font-size: .68rem; }
.grupo-geral { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-top: 12px; padding: 12px 18px; border-radius: 14px; background: var(--verde); color: #fff; box-shadow: var(--sombra); }
.grupo-geral div { display: flex; flex-direction: column; gap: 3px; }
.grupo-geral span { font-size: clamp(.72rem, 1vw, .9rem); font-weight: 900; letter-spacing: .08em; }
.grupo-geral small { color: rgba(255,255,255,.78); font-size: .68rem; }
.grupo-geral strong { color: #fff !important; font-size: clamp(1.8rem, 3vw, 2.8rem); font-weight: 900; font-variant-numeric: tabular-nums; }
.grupo-vazio { display: grid; min-height: 220px; place-items: center; color: var(--texto-suave); font-weight: 700; }
@media (max-width: 760px) {
  .grupos-grade { grid-template-columns: 1fr; max-height: calc(100% - 125px); }
  .grupo-geral { padding: 10px 12px; }
  .podio-pelotao { grid-template-columns: 1fr; }
}
</style>