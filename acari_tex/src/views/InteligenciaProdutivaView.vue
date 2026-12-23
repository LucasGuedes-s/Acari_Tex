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

        <section v-if="etapaEmDestaque && !erro" class="aviso-etapa" :class="{ gargalo: gargaloEmDestaque }">
          <svg class="aviso-etapa-icone" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
            <g v-if="gargaloEmDestaque">
              <path d="M10.3 3.8a2 2 0 0 1 3.4 0l8.5 14.7a2 2 0 0 1-1.7 3H3.5a2 2 0 0 1-1.7-3Z M12 9v5 M12 18v.1" />
            </g>
            <g v-else>
              <circle cx="12" cy="12" r="10" />
              <path d="M12 11v6 M12 7v.1" />
            </g>
          </svg>
          <div class="aviso-etapa-texto">
            <h2 class="titulo-secao">{{ tituloDemanda || (gargaloEmDestaque ? 'Atenção — Gargalo identificado' : 'Etapa selecionada') }}</h2>
            <p v-if="tituloDemanda">{{ resultado.mensagem }}</p>
            <p v-else-if="gargaloEmDestaque">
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
                A análise usa a escala cadastrada ou, na ausência dela, a abertura histórica e a jornada
                da fábrica. Fora do expediente, a previsão considera o próximo turno.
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
                A previsão considera apenas o próximo turno. O saldo das OPs inclui toda a produção já registrada.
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
                {{ resultado.base.profissionaisPresentes }} {{ resultado.base.profissionaisPresentes === 1 ? 'profissional' : 'profissionais' }}
              </span>
            </div>

            <div class="card-indicador">
              <span class="card-label">{{ recomendacao ? 'Com realocação' : 'Eficiência estimada' }}</span>
              <span :class="['card-valor', classeEficiencia(resumo.eficienciaGeralEstimada)]">
                {{ fmtPct(resumo.eficienciaGeralEstimada) }}
              </span>
              <span class="card-sub" v-if="recomendacao">Sem realocação: {{ fmtPct(recomendacao.antes.eficienciaGeral) }}</span>
              <span class="card-sub" v-else>Sem realocação recomendada</span>
            </div>

            <div class="card-indicador">
              <span class="card-label">Diferença estimada</span>
              <span :class="['card-valor', resumo.diferencaPp > 0 ? 'bom' : resumo.diferencaPp < 0 ? 'ruim' : 'neutro']">
                {{ fmtPp(resumo.diferencaPp) }}
              </span>
              <span class="card-sub">Em relação à previsão sem realocação</span>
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
              <span class="card-sub">{{ resultado.profissionaisElegiveis.length }} {{ resultado.profissionaisElegiveis.length === 1 ? 'elegível' : 'elegíveis' }} na simulação</span>
            </div>
          </section>

          <p v-if="avisoIA || resultado.explicacaoIA?.aviso" class="medio" role="status">
            {{ avisoIA || resultado.explicacaoIA?.aviso }}
          </p>
          <p v-if="resultado.explicacaoIA?.texto" class="medio">
            {{ resultado.explicacaoIA.texto }}
          </p>
          <div v-if="resultado && etapasBaixaEficiencia.length" class="medio" role="alert" style="margin-bottom:1rem;color:#b00020">
            Atenção: {{ etapasBaixaEficiencia.map(e => e.descricao || e.idEtapa).join(', ') }} abaixo do limite de eficiência.
          </div>

          <div v-if="resultado" class="medio" style="margin-bottom:1rem">
            <button type="button" class="btn-secundario" @click="exportarCSV">Exportar CSV</button>
            <button type="button" class="btn-secundario" style="margin-left:.5rem" @click="exportarPDF">Exportar PDF</button>
          </div>

          <div v-if="resultado.explicacaoIA?.opcoes?.length" class="medio">
            <div v-for="(opcao, i) in resultado.explicacaoIA.opcoes" :key="i" class="card-padrao" style="margin-bottom:.75rem">
              <strong>{{ opcao.funcionario }}</strong>
              <span> · {{ opcao.origem }} → {{ opcao.destino }} · {{ opcao.minutos }} min</span>
              <p>Ganho geral: {{ opcao.ganho }} pp · Origem: {{ opcao.impactoOrigem }} pp · Destino: {{ opcao.impactoDestino }} pp</p>
              <p>Confiança: {{ opcao.confianca }}<span v-if="opcao.riscoGargalo"> · Risco de gargalo na origem</span></p>
              <p>{{ opcao.motivo }}</p>
            </div>
          </div>

          <!-- ── Recomendação principal ── -->
          <section v-if="recomendacao" v-show="mostrarRecomendacao" id="analise-realocacao" class="card-padrao recomendacao">
            <div class="recomendacao-topo">
              <div class="identidade">
                <span class="icone-recomendacao" aria-hidden="true">
                  <svg viewBox="0 0 32 32">
                    <path d="m16 4 2.6 7.4L26 14l-7.4 2.6L16 24l-2.6-7.4L6 14l7.4-2.6Z M26 22l1 2.6 2.6 1-2.6 1L26 29l-1-2.4-2.6-1 2.6-1Z" />
                  </svg>
                </span>
                <div>
                  <span class="selo">Recomendação inteligente</span>
                  <h2 class="titulo-recomendacao">{{ recomendacao.funcionario }}</h2>
                  <p class="origem">
                    <strong>{{ recomendacao.etapaOrigem }} → {{ recomendacao.etapaDestino }}</strong>
                    · {{ recomendacao.duracaoLabel }}
                  </p>
                </div>
              </div>
              <div class="recomendacao-badges">
                <span :class="['badge-confianca', recomendacao.confianca]">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 4 6v6q0 6 8 10 8-4 8-10V6Z M9 12l2 2 4-5" /></svg>
                  Confiança {{ recomendacao.confianca === 'intermediaria' ? 'intermediária' : recomendacao.confianca }}
                </span>
              </div>
            </div>

            <div class="recomendacao-corpo">
              <div class="explicacao-recomendacao">
                <h3>Por que {{ recomendacao.funcionario }}?</h3>
                <p>
                  A eficiência individual prevista para {{ recomendacao.funcionario }} é de
                  <strong>{{ fmtPct(recomendacao.eficienciaIndividualPrevistaDestino) }}</strong> em {{ recomendacao.etapaDestino }}
                  e <strong>{{ fmtPct(recomendacao.eficienciaIndividualPrevistaOrigem) }}</strong> em {{ recomendacao.etapaOrigem }}.
                  Recomendamos a realocação por
                  <strong>{{ recomendacao.duracaoLabel }}.</strong>
                </p>
              </div>
              <div class="impactos">
                <div v-for="item in impactos" :key="item.campo" class="impacto"
                  :class="{ destino: item.campo === 'Destino', queda: item.delta < 0 }">
                  <span>{{ item.rotulo }}</span>
                  <strong>{{ item.etapa }}</strong>
                  <div class="percentuais">{{ fmtPct(item.antes) }} <span>→</span> <b>{{ fmtPct(item.depois) }}</b></div>
                  <span v-if="item.delta != null" class="variacao">{{ fmtPp(item.delta) }}</span>
                  <small v-else>Sem base de comparação</small>
                  <small v-if="item.campo === 'Destino'">{{ recomendacao.pecasAdicionaisDestino }} {{ recomendacao.pecasAdicionaisDestino === 1 ? 'peça' : 'peças' }} a mais</small>
                  <small v-if="item.campo === 'Origem'">{{ recomendacao.pecasPerdidasOrigem }} {{ recomendacao.pecasPerdidasOrigem === 1 ? 'peça' : 'peças' }} a menos</small>
                  <small v-if="item.campo === 'Origem' && recomendacao.origemSemEquipe">
                    Sem equipe no intervalo. Produção futura interrompida.
                  </small>
                </div>
              </div>
            </div>

            <div v-if="etapaEmDestaque?.metaPendente > 0" class="alerta">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 2h6m-3 8v4l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0" /></svg>
              <span><strong>{{ etapaEmDestaque.riscoAtraso > 0 ? 'Prazo em risco:' : 'Demanda pendente:' }}</strong>
                {{ recomendacao.etapaDestino }} tem {{ etapaEmDestaque.metaPendente.toLocaleString('pt-BR') }}
                {{ etapaEmDestaque.metaPendente === 1 ? 'peça pendente' : 'peças pendentes' }} nas OPs em execução.</span>
            </div>
            <div v-if="recomendacao.disponibilidadeOrigem" class="alerta disponibilidade">
              <i class="bi bi-info-circle"></i>
              <span><strong>Possível disponibilidade.</strong> {{ recomendacao.disponibilidadeOrigem }}</span>
            </div>
            <div v-else-if="recomendacao.alertaOrigem" class="alerta">
              <i class="bi bi-exclamation-octagon"></i>
              <span><strong>Risco de gargalo.</strong> {{ recomendacao.alertaOrigem }}</span>
            </div>

            <div class="recomendacao-acoes">
              <span v-if="resultado.janela.foraDoExpediente">Refaça a análise no início do turno para confirmar a realocação.</span>
              <button v-else type="button" class="btn-acao" :disabled="confirmando || carregando" @click="confirmar">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 12 5 5L20 6" /></svg>
                {{ confirmando ? 'Registrando...' : 'Confirmar realocação' }}
              </button>
              <button type="button" class="btn-secundario" :aria-expanded="mostrarDetalhes" @click="mostrarDetalhes = !mostrarDetalhes">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h1m-1 6h1m-1 6h1M8 6h13M8 12h13M8 18h13" /></svg>
                {{ mostrarDetalhes ? 'Ocultar cálculos' : 'Ver cálculos' }}
              </button>
              <span class="acoes-rapidas">
                Simular por:
                <button v-for="min in [30, 60, 120]" :key="min" type="button" class="btn-min"
                  :aria-pressed="resultado.parametros?.modoTempo === 'personalizado' && resultado.parametros.minutos === min"
                  :disabled="confirmando || carregando" @click="refazerCom(min)">
                  {{ fmtDuracao(min) }}
                </button>
              </span>
            </div>

            <p class="disclaimer">
              <span><strong v-if="recomendacao.confianca === 'baixa'">Histórico curto ou muito variável. </strong>{{ recomendacao.aviso }}</span>
            </p>

            <div v-if="mostrarDetalhes" class="detalhes">
              <ul class="lista-detalhes">
                <template v-if="resultado.demandaDestino">
                  <li><span>Peças pendentes no destino</span><strong>{{ resultado.demandaDestino.pendente }}</strong></li>
                  <li><span>Peças previstas da equipe em {{ fmtDuracao(resultado.demandaDestino.periodoMinutos) }}</span><strong>{{ resultado.demandaDestino.pecasEquipe }}</strong></li>
                  <li><span>Peças restantes sem reforço</span><strong>{{ resultado.demandaDestino.necessidadeAdicional }}</strong></li>
                </template>
                <li v-if="etapaEmDestaque?.metaPendente > 0"><span>Risco de atraso</span><strong>{{ Math.round(etapaEmDestaque.riscoAtraso * 100) }}%</strong></li>
                <li><span>Histórico individual na origem</span><strong>{{ fmtPct(recomendacao.eficienciaOrigem) }}</strong></li>
                <li><span>Histórico individual no destino</span><strong>{{ fmtPct(recomendacao.eficienciaDestino) }}</strong></li>
                <li><span>Impacto na etapa de origem</span><strong>{{ fmtPp(recomendacao.deltaOrigemPp) }}</strong></li>
                <li><span>Impacto na etapa de destino</span><strong>{{ fmtPp(recomendacao.deltaDestinoPp) }}</strong></li>
                <li><span>Peças adicionais estimadas no destino</span><strong>+{{ recomendacao.pecasAdicionaisDestino }}</strong></li>
                <li><span>Peças a menos previstas na origem</span><strong>−{{ recomendacao.pecasPerdidasOrigem }}</strong></li>
                <template v-if="resultado.previsaoPecas">
                  <li><span>Peças finalizadas no turno</span><strong>{{ resultado.previsaoPecas.realizadas }}</strong></li>
                  <template v-if="resultado.previsaoPecas.mediaDiaria != null">
                    <li><span>Média diária em {{ resultado.previsaoPecas.dias }} dias de produção</span><strong>{{ resultado.previsaoPecas.mediaDiaria }} peças</strong></li>
                    <li><span>Maior produção diária no histórico</span><strong>{{ resultado.previsaoPecas.picoDiario }} peças</strong></li>
                  </template>
                </template>
                <li><span>Modo de tempo analisado</span><strong class="texto">{{ labelModo }}</strong></li>
                <li><span>Base de cálculo</span><strong class="texto">{{ baseLabel }}</strong></li>
                <li><span>Previsão do ritmo</span><strong class="texto">{{ metodoPrevisao(recomendacao) }}</strong></li>
              </ul>
            </div>
          </section>

          <section v-else v-show="!etapaEmDestaque || mostrarRecomendacao" id="analise-realocacao" class="card-padrao sem-recomendacao">
            <svg class="icone-prancheta" viewBox="0 0 104 96" aria-hidden="true">
              <path fill="#e7f8f3" d="M5 49C12 29 27 26 44 9S77 0 84 19s28 30 14 47S66 76 51 87 18 98 7 84-1 65 5 49Z" />
              <g stroke="#106953" stroke-width="4.2" stroke-linejoin="round">
                <rect x="26" y="17" width="56" height="64" rx="5" fill="#fff" fill-opacity=".65" />
                <path fill="#fff" d="M43 12h5a6 6 0 0 1 12 0h5a4 4 0 0 1 4 4v5a3 3 0 0 1-3 3H42a3 3 0 0 1-3-3v-5a4 4 0 0 1 4-4Z" />
              </g>
              <g fill="none" stroke="#26866e" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
                <path d="m36 38 3 3 6-6m-9 16 3 3 6-6m-9 16 3 3 6-6M52 51h14M52 64h9" />
                <path d="M52 38h16" opacity=".2" />
              </g>
              <circle cx="81" cy="73" r="19" fill="#36a484" stroke="white" stroke-width="4" />
              <path d="m73 73 6 5 10-10" fill="none" stroke="white" stroke-width="3.5" />
            </svg>
            <div class="mensagem-recomendacao">
              <h2 class="titulo-secao">Nenhuma recomendação no momento</h2>
              <p v-if="resultado.explicacaoLocal?.equipe">{{ resultado.explicacaoLocal.equipe }}</p>
              <p v-else-if="resultado.mensagem">{{ resultado.mensagem }}</p>
              <p v-else>Não identificamos oportunidades de realocação para melhorar a eficiência no período atual.</p>
            </div>
          </section>

          <!-- ── Comparação antes/depois + gráfico ── -->
          <section class="grid-comparacao">
            <div class="card-padrao">
              <h2 class="titulo-secao"><i class="bi bi-arrow-left-right"></i> {{ recomendacao ? 'Comparação das projeções' : 'Antes × depois' }}</h2>
              <div class="tabela-scroll">
                <table class="tabela">
                  <thead>
                    <tr>
                      <th>Indicador</th>
                      <th class="num">{{ rotuloSem }}</th>
                      <th class="num">{{ rotuloCom }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="linha in comparativo" :key="linha.indicador">
                      <td>
                        {{ linha.indicador }}
                        <small v-if="linha.unidade === 'pecas' && linha.atual == null" class="d-block neutro">
                          Roteiro ou tempos insuficientes.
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
              <h2 class="titulo-secao"><i class="bi bi-bar-chart-line"></i> {{ recomendacao ? 'Eficiência projetada' : 'Eficiência: atual × simulada' }}</h2>
              <div class="grafico-wrap">
                <canvas ref="graficoCanvas"></canvas>
              </div>
              <small v-if="!comparativoDisponivel" class="neutro">Sem dados para comparar a eficiência.</small>
              <small v-else-if="!recomendacao" class="neutro">Sem realocação, a eficiência simulada permanece igual à atual.</small>
            </div>
          </section>

          <!-- ── Classificação das etapas ── -->
          <section v-if="etapasAnalisadas.length" class="card-padrao">
            <h2 class="titulo-secao"><i class="bi bi-list-check"></i> Etapas analisadas</h2>
            <p class="legenda-classificacao">
              A produção e a eficiência acumulam os lançamentos desde o início de cada OP em andamento.
              O saldo pendente é calculado por OP. Sem apontamento no turno, a simulação estima a origem pelo histórico e considera a escala disponível.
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
                  <tr v-for="etapa in etapasAnalisadas" :key="etapa.idEtapa">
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
                        {{ emAndamento(item) ? 'Em andamento' : (item.status === 'revertida' ? 'Revertida' : 'Período encerrado') }}
                      </span>
                      <button v-if="item.reversivel" type="button" class="btn-secundario" style="margin-left:.5rem" @click="reverter(item)">Desfazer</button>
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
import { io } from 'socket.io-client'
import AlertaConfirmacao from '@/services/alertaConfirmacao'
import Chart from 'chart.js/auto'

import SidebarNav from '@/components/Sidebar.vue'
import api from '@/Axios'
import { useAuthStore } from '@/store/store'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { saveAs } from 'file-saver'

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

const etapasAnalisadas = computed(() => (resultado.value?.etapasPrioritarias || []).filter(e => e.classificacao !== 'sem_producao'))

const etapasBaixaEficiencia = computed(() => {
  const etapas = etapasAnalisadas.value
  return etapas.filter(e => e.classificacao === 'baixa_eficiencia' || (e.eficienciaAtual != null && e.eficienciaAtual < 70))
})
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
  !!resultado.value?.recomendacao || (
    resultado.value?.janela.dentroDoExpediente && resumo.value.tempoTrabalhadoTotal > 0 &&
    resumo.value.eficienciaGeralAtual != null
  ),
)
const comparativo = computed(() => {
  if (comparativoDisponivel.value && resultado.value?.comparativo?.length) {
    return resultado.value.comparativo.filter(linha => !linha.finalizadas)
  }
  const atual = comparativoDisponivel.value ? fmtPct(resumo.value.eficienciaGeralAtual) : '—'
  return [{ indicador: 'Eficiência geral', atual, simulado: atual }]
})
const recomendacao = computed(() => resultado.value?.recomendacao || null)
const rotuloSem = computed(() => recomendacao.value ? 'Sem realocação' : 'Atual')
const rotuloCom = computed(() => recomendacao.value ? 'Com realocação' : 'Simulado')
const impactos = computed(() => {
  const r = recomendacao.value
  if (!r) return []
  return [
    { rotulo: 'Etapa de destino', campo: 'Destino', etapa: r.etapaDestino },
    { rotulo: 'Etapa de origem', campo: 'Origem', etapa: r.etapaOrigem },
    { rotulo: 'Resultado', campo: 'Geral', etapa: 'Eficiência geral' },
  ].map(item => ({
    ...item,
    antes: r.antes['eficiencia' + item.campo],
    depois: r.depois['eficiencia' + item.campo],
    delta: r['delta' + item.campo + 'Pp'],
  }))
})
const etapaEmDestaque = computed(() => resultado.value?.etapaPrioritaria)
const tituloDemanda = computed(() => {
  const demanda = resultado.value?.demandaDestino
  if (demanda?.necessidadeAdicional !== 0) return ''
  return demanda.pendente ? 'A equipe prevista deve atender à demanda' : 'Etapa sem peças pendentes'
})
const gargaloEmDestaque = computed(() => !tituloDemanda.value && etapaEmDestaque.value?.podeSerPrioridade)
const oportunidades = computed(() => resultado.value?.outrasOportunidades || [])


function metodoPrevisao(op) {
  return op.metodoPrevisao === 'ridge' ? 'Regressão Ridge' : 'Média histórica'
}

const baseLabel = computed(() => {
  if (!base.value) return '—'
  const janela = resultado.value.janela
  if (janela.foraDoExpediente) return `somente o turno previsto de ${fmtDataCurta(janela.diaConsiderado)}`
  return base.value.minutosRealizadosNaSimulacao > 0
    ? 'produção do turno atual e previsão para o período restante'
    : 'previsão para o restante do turno atual'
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

function exportarCSV() {
  if (!resultado.value) return
  const r = resultado.value
  const linhas = []
  linhas.push(['Campo', 'Valor'])
  linhas.push(['Etapa prioritária', r.etapaPrioritaria?.descricao || ''])
  linhas.push(['Situação', r.prioridadeStatus?.status || ''])
  linhas.push(['Eficiência geral atual', r.resumo?.eficienciaGeralAtual ?? ''])
  if (r.recomendacao) {
    linhas.push(['', ''])
    linhas.push(['Recomendação', r.recomendacao.funcionario])
    linhas.push(['Origem', r.recomendacao.etapaOrigem])
    linhas.push(['Destino', r.recomendacao.etapaDestino])
    linhas.push(['Duração (min)', r.recomendacao.duracaoMinutos])
    linhas.push(['Confiança', r.recomendacao.confianca])
    linhas.push(['Ganho geral (pp)', r.recomendacao.deltaGeralPp])
  }
  if (r.explicacaoIA?.opcoes?.length) {
    linhas.push(['', ''])
    linhas.push(['Opções IA', ''])
    for (const o of r.explicacaoIA.opcoes) {
      linhas.push([o.funcionario, `${o.origem} -> ${o.destino} | ${o.minutos}min | ganho ${o.ganho}pp | ${o.motivo}`])
    }
  }
  if (r.explicacaoIA?.texto) {
    linhas.push(['', ''])
    linhas.push(['Explicação IA', r.explicacaoIA.texto])
  }
  const csv = linhas.map(l => l.map(v => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n')
  saveAs(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), 'inteligencia-produtiva.csv')
}

function exportarPDF() {
  if (!resultado.value) return
  const r = resultado.value
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  doc.text('Inteligência Produtiva', 14, 16)
  const linhas = [
    ['Etapa prioritária', r.etapaPrioritaria?.descricao || '—'],
    ['Situação', r.prioridadeStatus?.status || '—'],
    ['Eficiência geral atual', r.resumo?.eficienciaGeralAtual ?? '—'],
  ]
  if (r.recomendacao) {
    linhas.push(['Recomendação', r.recomendacao.funcionario])
    linhas.push(['Trajeto', `${r.recomendacao.etapaOrigem} -> ${r.recomendacao.etapaDestino}`])
    linhas.push(['Duração (min)', r.recomendacao.duracaoMinutos])
    linhas.push(['Confiança', r.recomendacao.confianca])
  }
  autoTable(doc, { head: [['Campo', 'Valor']], body: linhas, startY: 22 })
  let y = doc.lastAutoTable.finalY + 8
  if (r.explicacaoIA?.opcoes?.length) {
    doc.text('Opções (IA)', 14, y)
    y += 4
    autoTable(doc, {
      head: [['Profissional', 'Trajeto', 'Min', 'Ganho (pp)', 'Motivo']],
      body: r.explicacaoIA.opcoes.map(o => [o.funcionario, `${o.origem} -> ${o.destino}`, o.minutos, o.ganho, o.motivo]),
      startY: y,
    })
    y = doc.lastAutoTable.finalY + 8
  }
  if (r.explicacaoIA?.texto) {
    doc.text('Explicação (IA)', 14, y)
    doc.text(doc.splitTextToSize(r.explicacaoIA.texto, 180), 14, y + 6)
  }
  doc.save('inteligencia-produtiva.pdf')
}

async function reverter(item) {
  try {
    await api.post('/inteligencia-produtiva/reverter-realocacao', { id: item.id }, { headers: authHeaders() })
    await carregarHistorico()
  } catch (e) {
    erroHistorico.value = true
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
  const confirmacao = await AlertaConfirmacao.fire({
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

    AlertaConfirmacao.fire({
      icon: 'success',
      title: 'Decisão registrada',
      text: 'Acompanhe o período da realocação em Últimas decisões registradas.',
      confirmButtonColor: '#059669',
    })
  } catch (e) {
    // O interceptor já avisa quando outra aba confirmou a realocação.
    if (e.response?.status !== 409) {
      AlertaConfirmacao.fire({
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

  const linhas = comparativo.value.filter(l => l.unidade !== 'pecas' &&
    [l.atual, l.simulado].some(valor => String(valor).endsWith('%')))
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
          label: rotuloSem.value,
          data: atual,
          backgroundColor: 'rgba(4, 120, 87, 0.45)',
          borderColor: 'rgba(4, 120, 87, 1)',
          borderWidth: 1,
        },
        {
          label: rotuloCom.value,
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

let socket = null
let atualizarTimer = null

function agendarAtualizacao() {
  if (atualizarTimer) clearTimeout(atualizarTimer)
  atualizarTimer = setTimeout(() => {
    analisar(false, true)
  }, 800)
}

onMounted(() => {
  analisar()
  const cnpj = store.pegar_usuario?.cnpj
  if (cnpj) {
    socket = io('https://linhatex.cloud', { transports: ['websocket'] })
    socket.on(`nova_atualizacao_${cnpj}`, agendarAtualizacao)
  }
})

onBeforeUnmount(() => {
  clearInterval(atualizarPeriodo)
  if (atualizarTimer) clearTimeout(atualizarTimer)
  if (socket) {
    socket.disconnect()
    socket = null
  }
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
  padding-left: var(--sidebar-largura, 200px);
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
  container-type: inline-size;
  --principal: #0b6948;
  --menta: #d7f2e6;
  --contorno: #39b980;
  --texto: #18332c;
  border: 1px solid var(--contorno);
  border-radius: clamp(20px, 2vw, 36px);
  padding: clamp(12px, 1vw, 18px) clamp(14px, 1.6vw, 30px);
  background: #fff;
  text-align: left;
  color: var(--texto);
  overflow-wrap: anywhere;
}

.recomendacao svg {
  width: 1.15em;
  height: 1.15em;
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.3;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.recomendacao-topo, .identidade, .recomendacao-badges, .recomendacao-acoes, .acoes-rapidas {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: clamp(10px, 1.1cqw, 20px);
  font-size: clamp(.9rem, 1.15cqw, 1.08rem);
}

.recomendacao-topo {
  justify-content: space-between;
  border-bottom: 1px solid #dfe9e3;
  padding-bottom: 10px;
}

.identidade { flex-wrap: nowrap; gap: 1.85cqw; }
.icone-recomendacao {
  display: grid;
  place-items: center;
  width: clamp(48px, 4cqw, 64px);
  aspect-ratio: 1;
  flex: none;
  color: white;
  background: var(--principal);
  border-radius: 28%;
}
.icone-recomendacao svg { width: 48%; height: 48%; }
.selo, .variacao, .recomendacao-badges > span {
  display: inline-flex;
  align-items: center;
  gap: .6em;
  border-radius: 99px;
  background: var(--menta);
  color: #085d41;
  padding: .31em .9em;
  font-weight: 700;
  line-height: 1.25;
}

.selo {
  text-transform: uppercase;
  font-size: .75em;
  letter-spacing: .065em;
}
.titulo-recomendacao {
  margin: .08em 0;
  font-size: 1.55em;
  line-height: 1.1;
  font-weight: 800;
  color: #073f2c;
}
.origem { margin: 0; color: #43564e; }
.origem strong { color: var(--texto); }
.recomendacao-badges > span { padding: .72em 1.2em; font-size: .95em; text-transform: none; }
.destino .variacao {
  color: white;
  background: var(--principal);
  font-weight: 800;
}

.recomendacao-corpo {
  display: grid;
  grid-template-columns: minmax(0, 34.2fr) minmax(0, 64fr);
  gap: 1.9cqw;
  margin: 10px 0;
}
.sem-recomendacao {
  container-type: inline-size;
  display: flex;
  align-items: center;
  gap: clamp(14px, 1.5vw, 28px);
  padding: clamp(16px, 2vw, 34px) clamp(18px, 2.1vw, 36px);
  background: #fbfbfc;
  border: 2px solid #d6dbdf;
  border-radius: clamp(16px, 1.6vw, 28px);
  box-shadow: 0 9px 12px -5px rgb(18 76 68 / 12%);
  text-align: left;
}
.icone-prancheta {
  flex: none;
  width: clamp(50px, 7.8cqw, 124px);
}
.mensagem-recomendacao {
  position: relative;
  padding-left: clamp(14px, 1.8cqw, 30px);
}
.mensagem-recomendacao::before {
  content: '';
  position: absolute;
  inset: 12% auto 12% 0;
  width: 2px;
  background: #c5ced2;
}
.mensagem-recomendacao h2 {
  line-height: 1.2;
  margin: 0 0 .35em;
}
.mensagem-recomendacao p {
  color: #4b5561;
  font-size: .9rem;
  font-weight: 400;
  line-height: 1.35;
  margin: 0;
  text-wrap: pretty;
}
@container (max-width: 500px) {
  .icone-prancheta { width: 40px; align-self: flex-start; }
  .mensagem-recomendacao::before { inset-block: 0; }
}

.explicacao-recomendacao, .impactos {
  border-radius: clamp(16px, 1.5cqw, 24px);
}
.explicacao-recomendacao {
  position: relative;
  padding: 12px 1.45cqw 12px 22px;
  border: 1px solid #dbe7e0;
  font-size: clamp(.91rem, 1.16cqw, 1.08rem);
  line-height: 1.38;
}
.explicacao-recomendacao::before {
  content: '';
  position: absolute;
  inset: 10px auto 10px 7px;
  width: 3px;
  border-radius: 3px;
  background: #00a65a;
}
.explicacao-recomendacao h3 {
  margin: 0 0 5px;
  font-size: 1em;
  font-weight: 700;
  color: #006435;
}
.explicacao-recomendacao p { margin: 0; }
.impactos {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  background: #e9f6ef;
  padding: 8px 1cqw;
  gap: .85cqw;
}
.impacto {
  display: grid;
  grid-template-rows: auto auto auto auto;
  align-content: start;
  justify-items: start;
  align-items: center;
  gap: 4px;
  padding: 8px 1cqw;
  border: 1px solid transparent;
  border-radius: clamp(12px, 1.1cqw, 20px);
  font-size: clamp(.8rem, 1cqw, .95rem);
  line-height: 1.25;
  color: #52665e;
  font-weight: 600;
}
.impacto.destino { background: white; border-color: var(--contorno); }
.impacto small { grid-column: 1 / -1; font-size: .9em; }
.impacto strong { color: #073f2c; font-size: 1.2em; font-weight: 800; }
.percentuais { font-size: 1.4em; color: var(--texto); font-weight: 700; }
.percentuais span { color: #51635b; font-weight: 500; }
.percentuais b { color: var(--principal); }
.variacao { font-size: 1.13em; padding-block: .26em; }
.queda .percentuais b, .queda .variacao { color: #a32626; }
.queda .variacao { background: #ffe3df; }

.alerta {
  display: flex;
  align-items: center;
  gap: .9em;
  background: #fff1c7;
  color: #503000;
  border-radius: clamp(12px, 1.1cqw, 20px);
  padding: .5em 1em;
  font-size: clamp(.88rem, 1.08cqw, 1rem);
  margin-top: 10px;
}
.alerta svg { width: 1.35em; height: 1.35em; color: #714500; }
.alerta.disponibilidade { background: var(--menta); color: var(--verde-800); }
.recomendacao-acoes { margin-top: 12px; }
.recomendacao-acoes button { border-radius: .75em; padding: .55em 1.2em; font-weight: 700; justify-content: center; gap: .65em; }
.recomendacao-acoes .btn-acao { background: var(--principal); border-color: var(--principal); font-size: 1.06em; }
.recomendacao-acoes .btn-secundario { color: #073f2c; border-color: var(--contorno); }
.acoes-rapidas { margin-left: auto; color: #40554c; gap: .7em; }
.acoes-rapidas .btn-min {
  background: var(--menta);
  border: 0;
  color: #073f2c;
  padding: .52em .65em;
  min-width: 3.65em;
  border-radius: 99px;
  font-size: .95em;
}
.acoes-rapidas .btn-min:is([aria-pressed="true"], :hover) { background: var(--principal); color: white; }
.disclaimer {
  margin: 8px 0 0;
  font-size: clamp(.8rem, .94cqw, .92rem);
  color: #52665e;
}
@container (max-width: 1040px) {
  .recomendacao-corpo { grid-template-columns: 1fr; gap: 8px; }
  .explicacao-recomendacao { padding: 10px 10px 10px 22px; }
  .impactos { padding: 10px; }
  .explicacao-recomendacao h3 { margin-bottom: 6px; }
  .impacto { padding: 7px; }
  .recomendacao-acoes button { padding: .6em 1em; }
}
@container (max-width: 680px) {
  .identidade { gap: 12px; }
  .icone-recomendacao { width: 44px; }
  .selo { font-size: .66em; }
  .titulo-recomendacao { font-size: 1.6em; }
  .recomendacao-badges > span { font-size: .85em; padding: .55em 1em; }
  .impactos { grid-template-columns: minmax(0, 1fr); padding: 10px; gap: 4px; }
  .impacto { grid-template-columns: 1fr auto; grid-template-rows: auto auto; gap: 3px; }
  .impacto strong { grid-area: 1 / 2; text-align: right; font-size: 1.04em; }
  .percentuais { font-size: 1.12em; }
  .variacao { justify-self: end; font-size: 1em; }
  .alerta { padding: 12px; align-items: flex-start; }
  .recomendacao-acoes > button { width: 100%; }
  .acoes-rapidas { margin: auto; gap: 6px; font-size: .87rem; }
  .acoes-rapidas .btn-min { padding: 8px 10px; min-width: 3em; }
}

.detalhes {
  margin-top: 18px;
  padding-top: 16px;
  border-top: 1px dashed var(--borda);
}

.lista-detalhes {
  overflow-wrap: normal;
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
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

.lista-detalhes strong:not(.texto) {
  flex-shrink: 0;
  white-space: nowrap;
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
