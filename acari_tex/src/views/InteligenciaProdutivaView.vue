<template>
  <div class="d-flex flex-column flex-xl-row">
    <SidebarNav />

    <main class="content-wrapper flex-grow-1">
      <div class="conteudo">

        <!-- ── Cabeçalho ── -->
        <section class="cabecalho">
          <div>
            <p class="eyebrow">Apoio à decisão — análise e simulação a qualquer horário</p>
            <h1>Inteligência Produtiva</h1>
            <p class="sub">
              Realocação inteligente de profissionais por eficiência — não por volume de peças.
            </p>
          </div>
          <div class="cabecalho-meta">
            <span class="badge-jornada">
              <i class="bi bi-clock-history"></i>
              Jornada: {{ fmtDuracao(jornadaMinutos) }}
            </span>
            <span v-if="base" class="badge-base">
              Base: {{ baseLabel }}
            </span>
          </div>
        </section>

        <section v-if="etapaEmDestaque && !erro" class="aviso-etapa" :class="{ gargalo: etapaEmDestaque.podeSerPrioridade }">
          <svg class="aviso-etapa-icone" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
            <g v-if="etapaEmDestaque.podeSerPrioridade">
              <path d="M10.3 3.8a2 2 0 0 1 3.4 0l8.5 14.7a2 2 0 0 1-1.7 3H3.5a2 2 0 0 1-1.7-3Z M12 9v5 M12 18v.1" />
            </g>
            <g v-else>
              <circle cx="12" cy="12" r="10" />
              <path d="M12 11v6 M12 7v.1" />
            </g>
          </svg>
          <div class="aviso-etapa-texto">
            <h2 class="titulo-secao">{{ etapaEmDestaque.podeSerPrioridade ? 'Atenção — Gargalo identificado' : 'Etapa selecionada' }}</h2>
            <p v-if="etapaEmDestaque.podeSerPrioridade">
              A etapa <strong>“{{ etapaEmDestaque.descricao }}”</strong> está com eficiência acumulada de
              <strong>{{ fmtPct(etapaEmDestaque.eficienciaAtual) }}</strong>, abaixo da meta.
              Isso pode atrasar as OPs em andamento.
              <template v-if="recomendacao">Consulte a recomendação de realocação para reduzir o gargalo.</template>
            </p>
            <p v-else>Confira a análise de realocação para <strong>{{ etapaEmDestaque.descricao }}</strong>.</p>
          </div>
          <button type="button" class="btn-ver-recomendacao" aria-controls="analise-realocacao"
            :aria-expanded="mostrarRecomendacao" @click="alternarRecomendacao">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
              <rect x="9" y="2" width="6" height="4" rx="1" />
              <path d="M9 4H4v18h16V4h-5 M8 13l3 3 5-6" />
            </svg>
            {{ mostrarRecomendacao ? 'Ocultar' : 'Ver' }} {{ recomendacao ? 'recomendações' : 'análise' }}
            <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor"
              stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path :d="mostrarRecomendacao ? 'M3 13l7-7 7 7' : 'M3 7l7 7 7-7'" />
            </svg>
          </button>
        </section>

        <!-- ── Configuração da análise ── -->
        <section class="card-padrao config">
          <div class="bloco">
            <h2 class="titulo-secao">
              <i class="bi bi-hourglass-split"></i> Período da realocação
            </h2>

            <div class="chips-periodo">
              <button
                v-for="opcao in opcoesPeriodo"
                :key="opcao.id"
                type="button"
                :class="['chip', { ativo: form.modoTempo === opcao.id }]"
                @click="form.modoTempo = opcao.id"
              >
                {{ opcao.label }}
              </button>
            </div>

            <div v-if="form.modoTempo === 'personalizado'" class="linha-campos">
              <button
                v-for="min in duracoesSugeridas"
                :key="min"
                type="button"
                :class="['chip-min', { ativo: Number(form.minutos) === min }]"
                @click="form.minutos = min"
              >
                {{ fmtDuracao(min) }}
              </button>
              <label class="campo-min">
                <span>Personalizado (min)</span>
                <input v-model.number="form.minutos" type="number" min="5" max="1440" step="5" class="input-num" />
              </label>
            </div>

            <div class="linha-campos">
              <label class="campo">
                <span>Intervalo previsto no período (min)</span>
                <input v-model.number="form.intervaloMinutos" type="number" min="0" max="180" step="5" class="input-num" />
              </label>
              <p class="hint">
                O expediente é lido dos horários reais da fábrica (abertura histórica de cada dia da
                semana + jornada cadastrada). Fora do expediente a análise continua: o resultado passa
                a ser uma previsão para o próximo período de funcionamento. O intervalo é descontado
                quando você informa.
              </p>
            </div>
          </div>

          <div class="bloco">
            <h2 class="titulo-secao">
              <i class="bi bi-diagram-3"></i> Etapa de destino
            </h2>

            <select v-model="form.etapaDestinoId" class="input-select">
              <option value="">Automática (maior necessidade de intervenção)</option>
              <option v-for="etapa in etapasOpcoes" :key="etapa.id" :value="etapa.id">
                {{ etapa.descricao }}
              </option>
            </select>

            <button type="button" class="btn-acao btn-analisar" :disabled="carregando || confirmando" @click="analisar(true)">
              <i class="bi bi-stars"></i>
              {{ carregando ? 'Analisando...' : 'Analisar realocação' }}
            </button>
            <small class="disclaimer">Ao analisar, o Gemini recebe indicadores sem nomes ou dados cadastrais.</small>
          </div>
        </section>

        <!-- ── Estados ── -->
        <div v-if="erro" class="estado-box erro">
          <i class="bi bi-exclamation-triangle estado-icone"></i>
          <p>{{ erro }}</p>
          <button type="button" class="btn-acao" @click="analisar">Tentar novamente</button>
        </div>

        <div v-else-if="carregando && !resultado" class="estado-box">
          <i class="bi bi-arrow-repeat estado-icone girando"></i>
          <p>Analisando a produção e a eficiência das etapas...</p>
        </div>

        <template v-else-if="resultado">
          <!-- ── Aviso de previsão fora do expediente ── -->
          <div v-if="resultado.previsao?.foraDoExpediente" class="aviso-previsao">
            <i class="bi bi-moon-stars"></i>
            <div>
              <strong>Fora do horário de expediente.</strong>
              Esta análise é uma <strong>previsão</strong> para o próximo período de funcionamento:
              <strong>{{ resultado.previsao.diaConsideradoLabel }}</strong>,
              das {{ resultado.previsao.abertura }} às {{ resultado.previsao.fechamento }}.
              <span v-if="resultado.previsao.intervaloMinutos">
                Intervalo de {{ fmtDuracao(resultado.previsao.intervaloMinutos) }} já descontado.
              </span>
              <span class="aviso-nota">
                Nenhuma produção é presumida fora dos horários de funcionamento da fábrica.
              </span>
            </div>
          </div>

          <!-- ── Indicadores principais ── -->
          <section class="grid-cards">
            <div class="card-indicador destaque">
              <span class="card-label">Eficiência geral de hoje</span>
              <span :class="['card-valor', classeEficiencia(resumo.eficienciaGeralAtual)]">
                {{ resumo.tempoTrabalhadoTotal > 0 ? fmtPct(resumo.eficienciaGeralAtual) : '—' }}
              </span>
              <span class="card-sub">
                {{ fmtDuracao(resultado.resumo.tempoTrabalhadoTotal) }} trabalhadas ·
                {{ resultado.base.profissionaisPresentes }} profissionais
              </span>
            </div>

            <div class="card-indicador">
              <span class="card-label">Eficiência estimada</span>
              <span :class="['card-valor', classeEficiencia(resumo.eficienciaGeralEstimada)]">
                {{ fmtPct(resumo.eficienciaGeralEstimada) }}
              </span>
              <span class="card-sub">Após a realocação recomendada</span>
            </div>

            <div class="card-indicador">
              <span class="card-label">Diferença estimada</span>
              <span :class="['card-valor', resumo.diferencaPp > 0 ? 'bom' : resumo.diferencaPp < 0 ? 'ruim' : 'neutro']">
                {{ fmtPp(resumo.diferencaPp) }}
              </span>
              <span class="card-sub">pontos percentuais</span>
            </div>

            <div v-if="resultado.etapaPrioritaria" class="card-indicador">
              <span class="card-label">Etapa prioritária</span>
              <span class="card-valor texto-md">
                {{ resultado.etapaPrioritaria.descricao }}
              </span>
              <span class="card-sub">
                Eficiência acumulada {{ fmtPct(resultado.etapaPrioritaria.eficienciaAtual) }}
                · {{ labelClassificacao(resultado.etapaPrioritaria.classificacao) }}
                <template v-if="resultado.etapaPrioritaria.metaPendente">
                  · {{ resultado.etapaPrioritaria.metaPendente }} peças pendentes
                </template>
              </span>
            </div>

            <div class="card-indicador">
              <span class="card-label">Duração recomendada</span>
              <span class="card-valor texto-md">
                {{ resumo.duracaoRecomendadaMin ? fmtDuracao(resumo.duracaoRecomendadaMin) : '—' }}
              </span>
              <span class="card-sub">
                <template v-if="resultado.janela.foraDoExpediente">
                  Previsão {{ resultado.janela.diaConsideradoLabel }}
                  · {{ resultado.janela.inicioTurnoLabel }}–{{ resultado.janela.fimTurnoLabel }}
                </template>
                <template v-else>
                  Expediente {{ resultado.janela.inicioTurnoLabel }}–{{ resultado.janela.fimTurnoLabel }}
                  · restam {{ fmtDuracao(resultado.janela.restanteTurnoMin) }}
                </template>
              </span>
            </div>

            <div class="card-indicador">
              <span class="card-label">Profissionais analisados</span>
              <span class="card-valor">{{ resumo.profissionaisAnalisados }}</span>
              <span class="card-sub">{{ resultado.profissionaisElegiveis.length }} elegível(is) na simulação</span>
            </div>
          </section>

          <p v-if="avisoIA || resultado.explicacaoIA?.aviso" class="medio" role="status">
            {{ avisoIA || resultado.explicacaoIA.aviso }}
          </p>

          <!-- ── Recomendação principal ── -->
          <section v-if="recomendacao" v-show="mostrarRecomendacao" id="analise-realocacao" class="card-padrao recomendacao">
            <div class="recomendacao-topo">
              <div>
                <span class="selo"><i class="bi bi-stars"></i> Recomendação inteligente</span>
                <h2 class="titulo-recomendacao">{{ recomendacao.funcionario }}</h2>
                <p class="origem">
                  <strong>{{ recomendacao.etapaOrigem }}</strong>
                  <span class="seta" aria-label="para">→</span>
                  <strong>{{ recomendacao.etapaDestino }}</strong>
                  · {{ recomendacao.duracaoLabel }}
                </p>
              </div>

              <div class="recomendacao-badges">
                <span :class="['badge-confianca', recomendacao.confianca]">
                  Confiança {{ recomendacao.confianca }}
                </span>
                <span class="badge-impacto" :class="{ positivo: recomendacao.deltaGeralPp > 0 }">
                  {{ fmtPp(recomendacao.deltaGeralPp) }} na eficiência geral
                </span>
              </div>
            </div>

            <p class="justificativa">
              <span v-if="motivoIA" class="fonte-ia">Explicação da IA</span>
              {{ recomendacao.justificativa }}
              {{ motivoIA }}
            </p>

            <div v-if="recomendacao.disponibilidadeOrigem" class="alerta disponibilidade">
              <i class="bi bi-info-circle"></i>
              <span><strong>Possível disponibilidade.</strong> {{ recomendacao.disponibilidadeOrigem }}</span>
            </div>
            <div v-else-if="recomendacao.alertaOrigem" class="alerta">
              <i class="bi bi-exclamation-octagon"></i>
              <span><strong>Risco de gargalo.</strong> {{ recomendacao.alertaOrigem }}</span>
            </div>

            <div class="recomendacao-acoes">
              <button type="button" class="btn-acao" :disabled="confirmando || carregando" @click="confirmar">
                <i class="bi bi-check2-circle"></i>
                {{ confirmando ? 'Registrando...' : 'Confirmar realocação' }}
              </button>
              <button type="button" class="btn-secundario" :aria-expanded="mostrarDetalhes" @click="mostrarDetalhes = !mostrarDetalhes">
                <i class="bi bi-list-ul"></i>
                {{ mostrarDetalhes ? 'Ocultar cálculos' : 'Ver detalhes dos cálculos' }}
              </button>
              <span class="acoes-rapidas">
                Simular por
                <button v-for="min in [30, 60, 120]" :key="min" type="button" class="btn-min" :disabled="confirmando || carregando" @click="refazerCom(min)">
                  {{ fmtDuracao(min) }}
                </button>
              </span>
            </div>

            <p class="disclaimer">
              <i class="bi bi-info-circle"></i>
              {{ recomendacao.aviso }}
            </p>

            <div v-if="mostrarDetalhes" class="detalhes">
              <h3 class="titulo-secao"><i class="bi bi-clipboard-data"></i> Detalhes da simulação</h3>
              <ul class="lista-detalhes">
                <li><span>Eficiência na etapa de origem (histórico)</span><strong>{{ fmtPct(recomendacao.eficienciaOrigem) }}</strong></li>
                <li><span>Eficiência na etapa de destino (histórico)</span><strong>{{ fmtPct(recomendacao.eficienciaDestino) }}</strong></li>
                <li><span>Impacto na etapa de origem</span><strong>{{ fmtPp(recomendacao.deltaOrigemPp) }}</strong></li>
                <li><span>Impacto na etapa de destino</span><strong>{{ fmtPp(recomendacao.deltaDestinoPp) }}</strong></li>
                <li><span>Peças adicionais estimadas no destino</span><strong>+{{ recomendacao.pecasAdicionaisDestino }}</strong></li>
                <li><span>Peças não produzidas na origem</span><strong>-{{ recomendacao.pecasPerdidasOrigem }}</strong></li>
                <li><span>Modo de tempo analisado</span><strong>{{ labelModo }}</strong></li>
                <li><span>Base de cálculo</span><strong>{{ baseLabel }} ({{ resultado.base.registros }} registros)</strong></li>
                <li><span>Previsão do ritmo</span><strong>{{ metodoPrevisao(recomendacao) }}</strong></li>
              </ul>
            </div>
          </section>

          <section v-else v-show="!etapaEmDestaque || mostrarRecomendacao" id="analise-realocacao" class="card-padrao">
            <h2 class="titulo-secao"><i class="bi bi-info-circle"></i> Sem recomendação de realocação</h2>
            <p v-if="resultado.explicacaoLocal" class="justificativa">
              A etapa <strong>{{ resultado.etapaPrioritaria.descricao }}</strong> {{ resultado.explicacaoLocal.situacao }}
              <br v-if="resultado.explicacaoLocal.equipe">
              {{ resultado.explicacaoLocal.equipe }}
            </p>
            <p v-else class="justificativa">
              <span v-if="resultado.explicacaoIA?.texto" class="fonte-ia">Explicação da IA</span>
              {{ resultado.explicacaoIA?.texto || resultado.mensagem || resultado.prioridadeStatus?.mensagem
                || 'Nenhuma transferência vantajosa foi identificada.' }}
            </p>
          </section>

          <!-- ── Comparação antes/depois + gráfico ── -->
          <section class="grid-comparacao">
            <div class="card-padrao">
              <h2 class="titulo-secao"><i class="bi bi-arrow-left-right"></i> Antes × depois</h2>
              <div class="tabela-scroll">
                <table class="tabela">
                  <thead>
                    <tr>
                      <th>Indicador</th>
                      <th class="num">Atual</th>
                      <th class="num">Simulado</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="linha in comparativo" :key="linha.indicador">
                      <td>
                        {{ linha.indicador }}
                        <small v-if="linha.unidade === 'pecas'" class="d-block neutro">
                          {{ linha.atual == null
                            ? 'Falta o tempo da peça ou de alguma etapa da OP.'
                            : 'Peças equivalentes no tempo trabalhado' }}
                        </small>
                      </td>
                      <td class="num">{{ linha.atual?.toLocaleString('pt-BR') ?? '—' }}</td>
                      <td class="num destaque-valor">{{ linha.simulado?.toLocaleString('pt-BR') ?? '—' }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div class="card-padrao">
              <h2 class="titulo-secao"><i class="bi bi-bar-chart-line"></i> Eficiência: atual × simulada</h2>
              <div class="grafico-wrap">
                <canvas ref="graficoCanvas"></canvas>
              </div>
              <small v-if="!comparativoDisponivel" class="neutro">Sem dados para comparar a eficiência.</small>
              <small v-else-if="!recomendacao" class="neutro">Sem realocação, a eficiência simulada permanece igual à atual.</small>
            </div>
          </section>

          <!-- ── Classificação das etapas ── -->
          <section v-if="resultado.etapasPrioritarias?.length" class="card-padrao">
            <h2 class="titulo-secao"><i class="bi bi-list-check"></i> Etapas analisadas</h2>
            <p class="legenda-classificacao">
              A produção e a eficiência acumulam os lançamentos desde o início de cada OP em andamento.
              O saldo pendente é calculado por OP. Só entram na realocação profissionais com produção hoje.
              A eficiência é baixa até 60%, intermediária acima de 60% até 75% e adequada acima de 75%.
              A lacuna compara a eficiência com 100%. A prioridade automática exige baixa eficiência,
              produção registrada e demanda pendente.
            </p>

            <div class="tabela-scroll">
              <table class="tabela">
                <thead>
                  <tr>
                    <th>Etapa</th>
                    <th class="num">Produção acumulada</th>
                    <th class="num">Eficiência</th>
                    <th class="num">Lacuna</th>
                    <th class="num">Pendente</th>
                    <th>Classificação</th>
                    <th>Por que (não) é prioridade</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="etapa in resultado.etapasPrioritarias" :key="etapa.idEtapa">
                    <td>{{ etapa.descricao }}</td>
                    <td class="num">{{ etapa.producao }}</td>
                    <td class="num">
                      {{ etapa.eficienciaAtual == null ? 'Sem dados' : fmtPct(etapa.eficienciaAtual) }}
                    </td>
                    <td class="num">
                      {{ etapa.lacunaEficienciaPp == null ? '—' : fmtPp(-etapa.lacunaEficienciaPp) }}
                    </td>
                    <td class="num">{{ etapa.metaPendente }}</td>
                    <td>
                      <span :class="['selo-classificacao', classeClassificacao(etapa.classificacao)]">
                        {{ labelClassificacao(etapa.classificacao) }}
                      </span>
                    </td>
                    <td class="motivo-classificacao">
                      {{ etapa.motivoNaoPrioridade || 'Reúne evidência suficiente para prioridade' }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <!-- ── Profissionais elegíveis ── -->
          <section v-if="resultado.etapaPrioritaria" class="card-padrao">
            <h2 class="titulo-secao"><i class="bi bi-people"></i> Profissionais elegíveis para {{ resultado.etapaPrioritaria?.descricao }}</h2>

            <div v-if="!resultado.profissionaisElegiveis.length" class="vazio">
              Nenhum profissional elegível no período escolhido. É necessário ter produção registrada na etapa de destino.
            </div>

            <div v-else class="tabela-scroll">
              <table class="tabela">
                <thead>
                  <tr>
                    <th>Profissional</th>
                    <th>Origem</th>
                    <th class="num">Eficiência origem</th>
                    <th class="num">Eficiência destino</th>
                    <th class="num">Tempo disponível</th>
                    <th>Confiança</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="prof in resultado.profissionaisElegiveis" :key="prof.funcionarioEmail">
                    <td>{{ prof.funcionario }}</td>
                    <td>{{ prof.etapaOrigem }}</td>
                    <td class="num">{{ fmtPct(prof.eficienciaOrigem) }}</td>
                    <td class="num">
                      {{ fmtPct(prof.eficienciaDestino) }}
                    </td>
                    <td class="num">{{ fmtDuracao(prof.tempoDisponivelMin) }}</td>
                    <td>
                      <span :class="['badge-confianca', prof.confianca]">{{ prof.confianca }}</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>


          <!-- ── Outras oportunidades ── -->
          <section v-if="oportunidades.length" class="card-padrao">
            <h2 class="titulo-secao"><i class="bi bi-shuffle"></i> Outras oportunidades simuladas</h2>
            <div class="tabela-scroll">
              <table class="tabela">
                <thead>
                  <tr>
                    <th>Profissional</th>
                    <th>Trajeto</th>
                    <th class="num">Duração</th>
                    <th class="num">Δ geral</th>
                    <th class="num">Δ origem</th>
                    <th class="num">Δ destino</th>
                    <th>Confiança</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="op in oportunidades" :key="`${op.funcionarioEmail}-${op.etapaDestinoId}`">
                    <td>{{ op.funcionario }}</td>
                    <td>{{ op.etapaOrigem }} → {{ op.etapaDestino }}</td>
                    <td class="num">{{ op.duracaoLabel }}</td>
                    <td class="num" :class="op.deltaGeralPp > 0 ? 'bom' : 'ruim'">{{ fmtPp(op.deltaGeralPp) }}</td>
                    <td class="num">{{ fmtPp(op.deltaOrigemPp) }}</td>
                    <td class="num">{{ fmtPp(op.deltaDestinoPp) }}</td>
                    <td><span :class="['badge-confianca', op.confianca]">{{ op.confianca }}</span></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <!-- ── Histórico de decisões ── -->
          <section class="card-padrao">
            <h2 class="titulo-secao"><i class="bi bi-clock-history"></i> Últimas decisões registradas</h2>

            <div v-if="erroHistorico" class="vazio">Não foi possível atualizar as decisões.
              <button type="button" class="btn-secundario" @click="carregarHistorico">Tentar novamente</button>
            </div>
            <div v-else-if="!historico.length" class="vazio">Nenhuma realocação confirmada até agora.</div>

            <div v-else class="tabela-scroll">
              <table class="tabela">
                <thead>
                  <tr>
                    <th>Início</th>
                    <th>Profissional</th>
                    <th>Trajeto</th>
                    <th>Situação</th>
                    <th class="num">Duração</th>
                    <th>Término previsto</th>
                    <th class="num">Previsto (geral)</th>
                    <th class="num">Realizado (destino)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="item in historico" :key="item.id">
                    <td>{{ fmtData(item.criadoEm) }}</td>
                    <td>{{ item.funcionario }}</td>
                    <td>{{ item.etapaOrigem || item.etapaOrigemId }} → {{ item.etapaDestino || item.etapaDestinoId }}</td>
                    <td>
                      <span :class="['badge-confianca', { alta: emAndamento(item) }]">
                        {{ emAndamento(item) ? 'Em andamento' : 'Período encerrado' }}
                      </span>
                    </td>
                    <td class="num">{{ fmtDuracao(item.duracaoMinutos) }}</td>
                    <td>{{ fmtData(item.terminoPrevisto) }}</td>
                    <td class="num">
                      {{ item.previsao.eficienciaGeralAntes == null
                        ? '—'
                        : `${item.previsao.eficienciaGeralAntes}% → ${item.previsao.eficienciaGeralDepois}%` }}
                    </td>
                    <td class="num">
                      {{ item.realizado.eficienciaDestino == null
                        ? 'Aguardando produção'
                        : fmtPct(item.realizado.eficienciaDestino) }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </template>

      </div>
    </main>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import Swal from 'sweetalert2'
import Chart from 'chart.js/auto'

import SidebarNav from '@/components/Sidebar.vue'
import api from '@/Axios'
import { useAuthStore } from '@/store/store'

const store = useAuthStore()

const form = reactive({
  modoTempo: 'restante',
  minutos: 60,
  etapaDestinoId: '',
  intervaloMinutos: 0,
})

const opcoesPeriodo = [
  { id: 'dia_inteiro', label: 'Dia inteiro' },
  { id: 'restante', label: 'Até o fim do expediente' },
  { id: 'personalizado', label: 'Por tempo determinado' },
]

const duracoesSugeridas = [30, 60, 120, 180]

const carregando = ref(false)
const gerandoIA = ref(false)
const avisoIA = ref('')
const erro = ref('')
const resultado = ref(null)
const historico = ref([])
const erroHistorico = ref(false)
const agoraHistorico = ref(Date.now())
let atualizarPeriodo

function emAndamento(item) {
  return item.status === 'confirmada' && agoraHistorico.value < Date.parse(item.terminoPrevisto)
}
const confirmando = ref(false)
const mostrarDetalhes = ref(false)
const mostrarRecomendacao = ref(false)
const graficoCanvas = ref(null)

let grafico = null

const jornadaMinutos = computed(
  () => resultado.value?.estabelecimento?.jornadaMinutos || 480,
)

const resumo = computed(() => resultado.value?.resumo || {})
const base = computed(() => resultado.value?.base || null)
const comparativoDisponivel = computed(() =>
  base.value?.baseCalculo !== 'sem_dados' && resumo.value.tempoTrabalhadoTotal > 0 &&
  resumo.value.eficienciaGeralAtual != null,
)
const comparativo = computed(() => {
  if (comparativoDisponivel.value && resultado.value?.comparativo?.length) return resultado.value.comparativo
  const atual = comparativoDisponivel.value ? fmtPct(resumo.value.eficienciaGeralAtual) : '—'
  return [{ indicador: 'Eficiência geral', atual, simulado: atual }]
})
const recomendacao = computed(() => resultado.value?.recomendacao || null)
const etapaEmDestaque = computed(() => resultado.value?.etapaPrioritaria)
const oportunidades = computed(() => resultado.value?.outrasOportunidades || [])


function metodoPrevisao(op) {
  return op.metodoPrevisao === 'ridge' ? 'Regressão Ridge' : 'Média histórica'
}

const motivoIA = computed(() => resultado.value?.explicacaoIA?.opcoes?.[0]?.motivo)
const baseLabel = computed(() => {
  if (!base.value) return '—'
  return `equipe de hoje (${fmtDataCurta(base.value.diaBase)}) · etapas das OPs em andamento`
})

const CLASSIFICACOES = {
  baixa_eficiencia: { label: 'Baixa eficiência', classe: 'ruim' },
  eficiencia_proxima: { label: 'Eficiência intermediária', classe: 'medio' },
  eficiencia_adequada: { label: 'Eficiência adequada', classe: 'bom' },
  sem_producao: { label: 'Sem produção', classe: 'neutro' },
  dados_insuficientes: { label: 'Dados insuficientes', classe: 'neutro' },
}

function labelClassificacao(chave) {
  return CLASSIFICACOES[chave]?.label || '—'
}

function classeClassificacao(chave) {
  return CLASSIFICACOES[chave]?.classe || 'neutro'
}

const labelModo = computed(() => {
  const modo = resultado.value?.parametros?.modoTempo
  if (modo === 'dia_inteiro') return 'Dia inteiro'
  if (modo === 'personalizado') return `Tempo determinado (${fmtDuracao(resultado.value?.parametros?.minutos)})`
  return 'Até o fim do expediente'
})

const etapasOpcoes = computed(() =>
  (resultado.value?.etapasPrioritarias || [])
    .map(etapa => ({ id: etapa.idEtapa, descricao: etapa.descricao }))
    .sort((a, b) => a.descricao.localeCompare(b.descricao)),
)

const authHeaders = () => ({ Authorization: store.pegar_token })

function paramsAnalise() {
  const params = {
    modoTempo: form.modoTempo,
    intervaloMinutos: Number(form.intervaloMinutos) || 0,
  }

  if (form.modoTempo === 'personalizado') {
    params.minutos = Number(form.minutos) || 0
  }

  if (form.etapaDestinoId !== '') {
    params.etapaDestinoId = Number(form.etapaDestinoId)
  }

  return params
}

async function analisar(comIA = false, manterAberta = false) {
  if (carregando.value) return
  erro.value = ''

  if (form.modoTempo === 'personalizado' && (!form.minutos || Number(form.minutos) <= 0)) {
    erro.value = 'Informe um tempo personalizado maior que zero.'
    return
  }

  carregando.value = true
  gerandoIA.value = comIA === true
  avisoIA.value = ''
  const atualizarHistorico = carregarHistorico()
  try {
    const { data } = await api.post(
      '/inteligencia-produtiva/simular-realocacao',
      { ...paramsAnalise(), explicarComIA: gerandoIA.value },
      { headers: authHeaders(), timeout: 30000 },
    )
    if (gerandoIA.value && !data.explicacaoIA && !data.explicacaoLocal) avisoIA.value = 'A análise por IA está indisponível.'
    if (!manterAberta || data.etapaPrioritaria?.idEtapa !== etapaEmDestaque.value?.idEtapa) {
      mostrarRecomendacao.value = comIA === true
      mostrarDetalhes.value = false
    }
    resultado.value = data
    if (!etapasOpcoes.value.some(etapa => etapa.id === form.etapaDestinoId)) {
      form.etapaDestinoId = ''
    }
    if (comIA === true && !manterAberta) {
      await nextTick()
      document.getElementById('analise-realocacao')?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    }
  } catch (e) {
    if (gerandoIA.value && resultado.value) avisoIA.value = 'Não foi possível atualizar a análise. A simulação anterior foi mantida.'
    else erro.value = e?.response?.data?.message || 'Não foi possível concluir a análise.'
  } finally {
    gerandoIA.value = false
    await atualizarHistorico
    carregando.value = false
  }
}

async function carregarHistorico() {
  try {
    const { data } = await api.get('/inteligencia-produtiva/historico', {
      headers: authHeaders(),
      params: { limite: 5 },
    })
    historico.value = data.registros || []
    erroHistorico.value = false
    clearInterval(atualizarPeriodo)
    const diferenca = data.agora ? Date.parse(data.agora) - Date.now() : 0
    agoraHistorico.value = Date.now() + diferenca
    if (historico.value.some(emAndamento)) {
      atualizarPeriodo = setInterval(() => {
        agoraHistorico.value = Date.now() + diferenca
        if (!historico.value.some(emAndamento)) clearInterval(atualizarPeriodo)
      }, 1000)
    }
  } catch (e) {
    erroHistorico.value = true
  }
}

async function alternarRecomendacao() {
  mostrarRecomendacao.value = !mostrarRecomendacao.value
  if (mostrarRecomendacao.value) {
    await nextTick()
    document.getElementById('analise-realocacao')?.scrollIntoView({ block: 'nearest' })
  }
}

async function refazerCom(minutos) {
  form.modoTempo = 'personalizado'
  form.minutos = minutos
  await analisar(true, true)
}

async function confirmar() {
  if (!recomendacao.value || confirmando.value || carregando.value) return

  const r = recomendacao.value
  const confirmacao = await Swal.fire({
    title: 'Confirmar realocação?',
    html:
      `<strong>${r.funcionario}</strong> de <strong>${r.etapaOrigem}</strong> ` +
      `para <strong>${r.etapaDestino}</strong> por <strong>${r.duracaoLabel}</strong>.<br><br>` +
      '<small>O período começa na confirmação. Durante esse tempo, o profissional ficará fora das novas recomendações. ' +
      'A produção e a etapa cadastrada permanecem inalteradas.</small>',
    icon: 'question',
    showCancelButton: true,
    confirmButtonText: 'Confirmar',
    cancelButtonText: 'Cancelar',
    confirmButtonColor: '#059669',
  })

  if (!confirmacao.isConfirmed || confirmando.value || carregando.value || r !== recomendacao.value) return

  confirmando.value = true
  try {
    await api.post(
      '/inteligencia-produtiva/confirmar-realocacao',
      {
        funcionarioEmail: r.funcionarioEmail,
        etapaOrigemId: r.etapaOrigemId,
        etapaDestinoId: r.etapaDestinoId,
        duracaoMinutos: r.duracaoMinutos,
        modoTempo: resultado.value?.parametros?.modoTempo || 'personalizado',
        confianca: r.confianca,
        eficienciaGeralAntes: r.antes.eficienciaGeral,
        eficienciaGeralDepois: r.depois.eficienciaGeral,
        eficienciaOrigemAntes: r.antes.eficienciaOrigem,
        eficienciaOrigemDepois: r.depois.eficienciaOrigem,
        eficienciaDestinoAntes: r.antes.eficienciaDestino,
        eficienciaDestinoDepois: r.depois.eficienciaDestino,
        capacidadeAntes: r.antes.capacidade,
        capacidadeDepois: r.depois.capacidade,
        justificativa: r.justificativa,
        geradoEm: resultado.value?.geradoEm,
      },
      { headers: authHeaders() },
    )

    Swal.fire({
      icon: 'success',
      title: 'Decisão registrada',
      text: 'Acompanhe o período da realocação em Últimas decisões registradas.',
      confirmButtonColor: '#059669',
    })
  } catch (e) {
    // O interceptor já avisa quando outra aba confirmou a realocação.
    if (e.response?.status !== 409) {
      Swal.fire({
        icon: 'error',
        title: 'Não foi possível registrar',
        text: e?.response?.data?.message || 'Tente novamente.',
        confirmButtonColor: '#059669',
      })
      return
    }
  } finally {
    confirmando.value = false
  }

  resultado.value = null
  mostrarDetalhes.value = false
  await analisar()
}

/* ── Gráfico ── */

function desenharGrafico() {
  if (grafico) {
    grafico.destroy()
    grafico = null
  }
  if (!graficoCanvas.value) return

  const linhas = comparativo.value.filter(l => l.unidade !== 'pecas' && String(l.atual).endsWith('%'))
  const labels = linhas.map(l => l.indicador)
  const percentual = valor => {
    const numero = parseFloat(String(valor).replace(',', '.'))
    return Number.isFinite(numero) ? numero : null
  }
  const atual = linhas.map(l => percentual(l.atual))
  const simulado = linhas.map(l => percentual(l.simulado))

  grafico = new Chart(graficoCanvas.value.getContext('2d'), {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: 'Atual',
          data: atual,
          backgroundColor: 'rgba(4, 120, 87, 0.45)',
          borderColor: 'rgba(4, 120, 87, 1)',
          borderWidth: 1,
        },
        {
          label: 'Simulado',
          data: simulado,
          backgroundColor: 'rgba(16, 185, 129, 0.9)',
          borderColor: 'rgba(5, 150, 105, 1)',
          borderWidth: 1,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom' },
        tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${ctx.parsed.y}%` } },
      },
      scales: {
        y: {
          beginAtZero: true,
          title: { display: true, text: 'Eficiência (%)' },
          ticks: { callback: value => `${value}%` },
        },
      },
    },
  })
}

watch(
  [comparativo, graficoCanvas],
  () => nextTick(desenharGrafico),
)

/* ── Formatação ── */

function fmtDuracao(minutos) {
  const total = Math.max(0, Math.round(Number(minutos) || 0))
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h && m) return `${h}h${String(m).padStart(2, '0')}`
  if (h) return `${h}h`
  return `${m}min`
}

function fmtPct(valor) {
  if (valor == null || Number.isNaN(Number(valor))) return '—'
  return `${Number(valor).toFixed(1).replace('.', ',')}%`
}

function fmtPp(valor) {
  if (valor == null || Number.isNaN(Number(valor))) return '—'
  const numero = Number(valor)
  return `${numero > 0 ? '+' : ''}${numero.toFixed(1).replace('.', ',')} p.p.`
}

function classeEficiencia(valor) {
  const n = Number(valor) || 0
  if (n >= 90) return 'bom'
  if (n >= 70) return 'medio'
  return 'ruim'
}

function fmtDataCurta(iso) {
  if (!iso) return '—'
  const [ano, mes, dia] = String(iso).split('-')
  return `${dia}/${mes}/${ano}`
}

function fmtData(valor) {
  if (!valor) return '—'
  return new Date(valor).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

onMounted(analisar)

onBeforeUnmount(() => {
  clearInterval(atualizarPeriodo)
  if (grafico) grafico.destroy()
})
</script>

<style scoped>
.content-wrapper {
  --verde-950: #052e22;
  --verde-900: #0a4030;
  --verde-800: #065f46;
  --verde-700: #047857;
  --verde-600: #059669;
  --verde-500: #10b981;
  --verde-200: #a7f3d0;
  --verde-100: #d1fae5;
  --verde-50: #ecfdf5;
  --tinta: #10261d;
  --tinta-suave: #5a6f65;
  --borda: #d3e4da;
  --alerta: #b45309;
  --alerta-fundo: #fef3c7;
  --ruim: #b12626;

  color: var(--tinta);
  padding: 24px;
  min-width: 0;
  min-height: 100vh;
}

.conteudo {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding-left: 200px;
  margin: 0 auto;
}

/* Cabeçalho */
.cabecalho {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 16px;
  padding: 24px;
  border-radius: 14px;
  background: linear-gradient(135deg, var(--verde-900), var(--verde-700));
  color: #fff;
}

.cabecalho h1 {
  margin: 0;
  font-size: 1.7rem;
  font-weight: 700;
}

.eyebrow {
  margin: 0 0 4px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-size: 0.72rem;
  color: var(--verde-200);
}

.cabecalho .sub {
  margin: 6px 0 0;
  color: var(--verde-100);
  max-width: 620px;
}

.cabecalho-meta {
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: flex-end;
}

.badge-jornada,
.badge-base {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.14);
  border: 1px solid rgba(255, 255, 255, 0.25);
  font-size: 0.82rem;
}

/* Cards */
.card-padrao {
  background: #fff;
  border: 1px solid var(--borda);
  border-radius: 12px;
  padding: 20px;
}

.titulo-secao {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0 0 14px;
  font-size: 1.02rem;
  font-weight: 700;
  color: var(--verde-900);
}

.titulo-secao i {
  color: var(--verde-600);
}

.config {
  display: grid;
  grid-template-columns: 1.4fr 1fr;
  gap: 24px;
}

.bloco {
  min-width: 0;
}

.chips-periodo {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 14px;
}

.chip,
.chip-min,
.btn-min {
  font: inherit;
  cursor: pointer;
  border-radius: 999px;
  border: 1px solid var(--verde-200);
  background: var(--verde-50);
  color: var(--verde-800);
  padding: 8px 16px;
  font-weight: 600;
  transition: all 0.15s;
}

.chip.ativo,
.chip-min.ativo {
  background: var(--verde-600);
  border-color: var(--verde-600);
  color: #fff;
}

.chip-min {
  padding: 6px 12px;
  font-size: 0.85rem;
}

.btn-min {
  padding: 6px 12px;
  font-size: 0.82rem;
}

.linha-campos {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 12px;
  margin-top: 10px;
}

.campo,
.campo-min {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 0.82rem;
  color: var(--tinta-suave);
}

.campo-min {
  min-width: 150px;
}

.input-num,
.input-select {
  font: inherit;
  padding: 8px 10px;
  border: 1px solid var(--borda);
  border-radius: 8px;
  background: #fff;
  color: var(--tinta);
  min-width: 120px;
}

.input-select {
  width: 100%;
  margin-bottom: 14px;
}

.hint {
  margin: 0;
  font-size: 0.78rem;
  color: var(--tinta-suave);
  max-width: 340px;
}

.btn-acao,
.btn-secundario {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font: inherit;
  cursor: pointer;
  border-radius: 8px;
  padding: 9px 18px;
  font-weight: 600;
  transition: all 0.15s;
}

.btn-acao,
.btn-ver-recomendacao {
  background: var(--verde-600);
  color: #fff;
  border: 1px solid var(--verde-600);
}

.btn-acao:hover:not(:disabled),
.btn-ver-recomendacao:hover:not(:disabled) {
  background: var(--verde-700);
}

.btn-acao:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-secundario {
  background: #fff;
  color: var(--verde-800);
  border: 1px solid var(--verde-200);
}

.btn-secundario:hover {
  background: var(--verde-50);
}

.btn-analisar {
  width: 100%;
  justify-content: center;
}

/* Indicadores */
.grid-cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 14px;
}

.card-indicador {
  background: #fff;
  border: 1px solid var(--borda);
  border-radius: 12px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.card-indicador.destaque {
  border-color: var(--verde-500);
  background: linear-gradient(180deg, var(--verde-50), #fff);
}

.card-label {
  font-size: 0.76rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--tinta-suave);
  font-weight: 600;
}

.card-valor {
  font-size: 1.55rem;
  font-weight: 700;
  color: var(--verde-900);
  overflow-wrap: anywhere;
}

.card-valor.texto-md {
  font-size: 1.15rem;
}

.card-sub {
  font-size: 0.78rem;
  color: var(--tinta-suave);
}

.bom {
  color: var(--verde-700) !important;
}

.medio {
  color: #a16207 !important;
}

.ruim {
  color: var(--ruim) !important;
}

.neutro {
  color: var(--tinta-suave) !important;
}

/* Aviso de previsão fora do expediente */
.aviso-previsao {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  background: #eef2ff;
  border: 1px solid #c7d2fe;
  color: #312e81;
  border-radius: 12px;
  padding: 14px 16px;
  font-size: 0.9rem;
  line-height: 1.5;
}

.aviso-previsao i {
  font-size: 1.15rem;
  color: #4338ca;
}

.aviso-nota {
  display: block;
  margin-top: 4px;
  font-size: 0.8rem;
  color: #4338ca;
}

/* Classificação das etapas */
.legenda-classificacao {
  margin: -6px 0 12px;
  font-size: 0.78rem;
  color: var(--tinta-suave);
}

.selo-classificacao {
  display: inline-block;
  border-radius: 999px;
  padding: 2px 10px;
  font-size: 0.75rem;
  font-weight: 600;
  border: 1px solid currentColor;
  white-space: nowrap;
}

.motivo-classificacao {
  font-size: 0.8rem;
  color: var(--tinta-suave);
  max-width: 280px;
}

/* Recomendação */
.aviso-etapa {
  --destaque: #009b65;
  display: grid;
  grid-template-columns: 44px 2px minmax(0, 1fr) auto;
  gap: 16px;
  align-items: center;
  padding: 10px 17px;
  border: 1px solid #10b981;
  border-radius: 16px;
  background: #fff;
  text-align: left;
}

.aviso-etapa::before {
  content: '';
  grid-column: 2;
  grid-row: 1;
  align-self: stretch;
  margin-block: 10px;
  background: var(--destaque);
}

.aviso-etapa.gargalo .aviso-etapa-icone { color: #e67700; }

.aviso-etapa-icone {
  grid-column: 1;
  grid-row: 1;
  justify-self: center;
  width: 40px;
  color: var(--destaque);
}

.aviso-etapa-texto {
  grid-column: 3;
  overflow-wrap: anywhere;
}

.aviso-etapa h2 {
  margin-bottom: 4px;
}

.aviso-etapa.gargalo h2 {
  font-size: clamp(1.2rem, 1.6vw, 1.4rem);
}

.aviso-etapa p {
  margin: 0;
  font-size: 1rem;
  line-height: 1.4;
}

.aviso-etapa strong { font-weight: 600; }

.btn-ver-recomendacao {
  grid-column: 4;
  justify-self: end;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border-radius: 10px;
  padding: 12px;
  font: inherit;
  font-size: 1rem;
  font-weight: 500;
  cursor: pointer;
}

.btn-ver-recomendacao:focus-visible { outline: 3px solid var(--destaque); outline-offset: 3px; }

@media (max-width: 900px) {
  .aviso-etapa { grid-template-columns: 30px 2px minmax(0, 1fr); padding: 10px 16px; gap: 8px 12px; }
  .aviso-etapa-icone { width: 30px; }
  .btn-ver-recomendacao { grid-column: 1 / -1; width: 100%; }
}

.recomendacao {
  border-color: var(--verde-500);
  box-shadow: 0 8px 24px rgba(5, 150, 105, 0.09);
}

.fonte-ia {
  display: block;
  color: var(--verde-700);
  font-size: 0.8rem;
  font-weight: 700;
}

.recomendacao-topo {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  align-items: flex-start;
}

.selo {
  display: inline-block;
  background: var(--verde-100);
  color: var(--verde-800);
  border-radius: 999px;
  padding: 3px 10px;
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.titulo-recomendacao {
  margin: 8px 0 2px;
  font-size: 1.3rem;
  color: var(--verde-900);
}

.seta {
  color: var(--verde-500);
  margin: 0 4px;
}

.origem {
  margin: 0;
  color: var(--tinta-suave);
  font-size: 0.9rem;
}

.recomendacao-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.badge-impacto {
  background: var(--verde-50);
  border: 1px solid var(--verde-200);
  color: var(--verde-800);
  border-radius: 999px;
  padding: 5px 12px;
  font-size: 0.8rem;
  font-weight: 600;
}

.badge-impacto.positivo {
  background: var(--verde-600);
  border-color: var(--verde-600);
  color: #fff;
}

.justificativa {
  margin: 16px 0;
  line-height: 1.55;
  color: var(--tinta);
}

.alerta {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  background: var(--alerta-fundo);
  border: 1px solid #fcd34d;
  color: #78350f;
  border-radius: 8px;
  padding: 10px 12px;
  font-size: 0.86rem;
  margin-bottom: 14px;
}

.alerta.disponibilidade {
  background: var(--verde-100);
  border-color: #a7f3d0;
  color: var(--verde-800);
}

.recomendacao-acoes {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.acoes-rapidas {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-left: auto;
}

.disclaimer {
  margin: 14px 0 0;
  font-size: 0.78rem;
  color: var(--tinta-suave);
  display: flex;
  gap: 6px;
  align-items: flex-start;
}

.detalhes {
  margin-top: 18px;
  padding-top: 16px;
  border-top: 1px dashed var(--borda);
}

.lista-detalhes {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 8px 20px;
}

.lista-detalhes li {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  font-size: 0.85rem;
  border-bottom: 1px solid #eef5f0;
  padding: 6px 0;
}

.lista-detalhes span {
  color: var(--tinta-suave);
}

/* Badges de confiança */
.badge-confianca {
  display: inline-block;
  border-radius: 999px;
  padding: 3px 10px;
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: capitalize;
  background: #eef2f0;
  color: #475569;
}

.badge-confianca.alta {
  background: var(--verde-100);
  color: var(--verde-800);
}

.badge-confianca.intermediaria {
  background: #fef3c7;
  color: #92400e;
}

.badge-confianca.baixa {
  background: #fee2e2;
  color: #991b1b;
}

/* Comparação + gráfico */
.grid-comparacao {
  display: grid;
  grid-template-columns: 1.1fr 1fr;
  gap: 18px;
}

.grafico-wrap {
  position: relative;
  height: 260px;
}

.tabela-scroll {
  overflow-x: auto;
}

.tabela {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.86rem;
}

.tabela th,
.tabela td {
  text-align: left;
  padding: 9px 10px;
  border-bottom: 1px solid #eef5f0;
  white-space: nowrap;
}

.tabela th {
  font-size: 0.74rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--tinta-suave);
}

.tabela .num {
  text-align: right;
}

.destaque-valor {
  color: var(--verde-700);
  font-weight: 700;
}

.vazio {
  color: var(--tinta-suave);
  font-size: 0.88rem;
  padding: 8px 0;
}

/* Estados */
.estado-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 40px 20px;
  text-align: center;
  background: #fff;
  border: 1px dashed var(--verde-500);
  border-radius: 12px;
  color: var(--tinta-suave);
}

.estado-box p {
  margin: 0;
  max-width: 520px;
}

.estado-box.erro {
  border-color: #fca5a5;
  background: #fff7f7;
}

.estado-icone {
  font-size: 2.2rem;
  color: var(--verde-600);
}

.estado-box.erro .estado-icone {
  color: var(--ruim);
}

/* Responsivo */
@media (max-width: 1200px) {
  .conteudo {
    padding-left: 0;
  }

  .config,
  .grid-comparacao {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 768px) {
  .content-wrapper {
    padding: 16px;
  }

  .cabecalho {
    flex-direction: column;
    align-items: flex-start;
  }

  .cabecalho-meta {
    align-items: flex-start;
  }

  .cabecalho h1 {
    font-size: 1.4rem;
  }

  .acoes-rapidas {
    margin-left: 0;
  }

  .card-valor {
    font-size: 1.3rem;
  }
}
</style>
