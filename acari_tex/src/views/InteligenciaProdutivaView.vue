<template>
  <div class="d-flex flex-column flex-xl-row">
    <SidebarNav />

    <main class="content-wrapper flex-grow-1">
      <div class="conteudo">

        <!-- ── Cabeçalho ── -->
        <header class="cabecalho">
          <svg class="ondas" viewBox="0 0 500 200" preserveAspectRatio="none" aria-hidden="true">
            <path d="M80 104C315 125 378 35 500 -6V103C367 52 239 132 80 104Z" />
            <path d="M145 200C262 151 315 41 500 103C339 65 310 155 218 200Z" />
          </svg>
          <div class="simbolo-cabecalho" aria-hidden="true">
            <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round">
              <path d="M2 10 16 3 30 10 16 17Z M2 16l14 7 14-7 M2 22l14 7 14-7" />
            </svg>
          </div>
          <div class="cabecalho-texto">
            <p class="eyebrow">Apoio à decisão</p>
            <h1>Inteligência Produtiva
              <svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">
                <path d="M9 1Q10 8 17 9Q10 10 9 17Q8 10 1 9Q8 8 9 1M22 11Q23 20 32 21Q23 22 22 31Q21 22 12 21Q21 20 22 11" />
              </svg>
            </h1>
            <p class="sub">
              Realocação inteligente de profissionais por eficiência — <span>não por volume de peças.</span>
            </p>
          </div>
          <div class="cabecalho-meta">
            <span class="badge-jornada">
              <i class="bi bi-clock" aria-hidden="true"></i>
              <strong>Jornada: {{ fmtDuracao(jornadaMinutos) }}</strong>
            </span>
            <span v-if="base" class="badge-base">
              <i class="bi bi-calendar3" aria-hidden="true"></i>
              <span><strong>Base:</strong> {{ baseLabel }}</span>
            </span>
          </div>
        </header>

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
              <template v-if="recomendacao?.avisoSimulacao">Confira a simulação para o período escolhido.</template>
              <template v-else-if="recomendacao">Consulte a recomendação de realocação para reduzir o gargalo.</template>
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
            {{ mostrarRecomendacao ? 'Ocultar' : 'Ver' }} {{ recomendacao?.avisoSimulacao ? 'simulação' : recomendacao ? 'recomendações' : 'análise' }}
            <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor"
              stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path :d="mostrarRecomendacao ? 'M3 13l7-7 7 7' : 'M3 7l7 7 7-7'" />
            </svg>
          </button>
        </section>

        <!-- ── Configuração da análise ── -->
        <section class="card-padrao config">
          <div class="bloco">
            <header class="config-topo">
              <i class="bi bi-hourglass-split" aria-hidden="true"></i>
              <div>
                <h2 id="titulo-periodo" class="titulo-secao">Período da realocação</h2>
                <p>Defina o intervalo de análise da realocação</p>
              </div>
            </header>

            <div class="chips-periodo" role="group" aria-labelledby="titulo-periodo">
              <button
                v-for="opcao in opcoesPeriodo"
                :key="opcao.id"
                type="button"
                class="chip"
                :aria-pressed="form.modoTempo === opcao.id"
                @click="form.modoTempo = opcao.id"
              >
                <i :class="['bi', opcao.icone]" aria-hidden="true"></i>
                <span>{{ opcao.label }}</span>
                <i v-if="form.modoTempo === opcao.id" class="bi bi-check-circle-fill selecionado" aria-hidden="true"></i>
              </button>
            </div>

            <div v-if="form.modoTempo === 'personalizado'" class="linha-campos" role="group" aria-label="Duração personalizada">
              <button
                v-for="min in duracoesSugeridas"
                :key="min"
                type="button"
                class="chip-min" :aria-pressed="Number(form.minutos) === min"
                @click="form.minutos = min"
              >
                {{ fmtDuracao(min) }}
              </button>
              <label class="campo-min">
                <span>Personalizado (min)</span>
                <input v-model.number="form.minutos" type="number" min="5" max="1440" step="5" class="input-num" />
              </label>
            </div>

            <label class="campo-intervalo">
              <i class="bi bi-clock" aria-hidden="true"></i>
              <span>Intervalo previsto no período (min)</span>
              <input v-model.number="form.intervaloMinutos" type="number" min="0" max="180" step="5" class="input-num" />
            </label>
            <p class="hint">
              <i class="bi bi-info-circle" aria-hidden="true"></i>
              <span>
                A análise usa a escala cadastrada ou, na ausência dela, a abertura histórica e a jornada
                da fábrica. Fora do expediente, a previsão considera o próximo turno.
              </span>
            </p>
          </div>

          <div class="bloco destino">
            <header class="config-topo">
              <i class="bi bi-diagram-3" aria-hidden="true"></i>
              <div>
                <h2 id="titulo-destino" class="titulo-secao">Etapa de destino</h2>
                <p>Selecione para onde realocar a atividade</p>
              </div>
            </header>

            <select v-model="form.etapaDestinoId" class="input-select" aria-labelledby="titulo-destino">
              <option value="">{{ destinoCompacto ? 'Automática' : 'Automática (maior necessidade de intervenção)' }}</option>
              <option v-for="etapa in etapasOpcoes" :key="etapa.id" :value="etapa.id">
                {{ etapa.descricao }}
              </option>
            </select>
            <small v-if="destinoCompacto && form.etapaDestinoId === ''" class="destino-ajuda">
              Seleciona a etapa com maior necessidade de intervenção.
            </small>

            <button type="button" class="btn-acao btn-analisar" :disabled="carregando || confirmando" @click="analisar(true)">
              <i class="bi bi-stars" aria-hidden="true"></i>
              {{ carregando ? 'Analisando...' : 'Analisar realocação' }}
            </button>
          </div>
        </section>

        <!-- ── Estados ── -->
        <div v-if="erro" class="estado-box erro" role="alert">
          <i class="bi bi-exclamation-triangle estado-icone" aria-hidden="true"></i>
          <p>{{ erro }}</p>
          <button type="button" class="btn-acao" @click="analisar">Tentar novamente</button>
        </div>

        <div v-else-if="carregando && !resultado" class="estado-box" role="status">
          <i class="bi bi-arrow-repeat estado-icone girando" aria-hidden="true"></i>
          <p>Analisando a produção e a eficiência das etapas...</p>
        </div>

        <template v-else-if="resultado">
          <!-- ── Aviso de previsão fora do expediente ── -->
          <div v-if="resultado.previsao?.foraDoExpediente" class="aviso-previsao">
            <i class="bi bi-moon-stars" aria-hidden="true"></i>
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
          <section class="indicadores" aria-labelledby="titulo-indicadores">
            <header class="indicadores-topo">
              <h2 id="titulo-indicadores" class="titulo-secao">
                <i class="bi bi-bar-chart" aria-hidden="true"></i> Indicadores
              </h2>
              <span class="indicadores-periodo">
                {{ resultado.janela.foraDoExpediente ? 'Dados de: ' + resultado.janela.diaConsideradoLabel : 'Análise dos dados de hoje' }}
              </span>
            </header>

            <div class="grid-cards">
              <div class="card-indicador">
                <span class="card-label">Eficiência atual</span>
                <span :class="['card-valor', resumo.tempoTrabalhadoTotal > 0 ? classeEficiencia(resumo.eficienciaGeralAtual) : 'neutro']">
                  {{ resumo.tempoTrabalhadoTotal > 0 ? fmtPct(resumo.eficienciaGeralAtual) : '—' }}
                </span>
                <span class="card-sub">
                  {{ fmtDuracao(resultado.resumo.tempoTrabalhadoTotal) }} trabalhadas ·
                  {{ resultado.base.profissionaisPresentes }} {{ resultado.base.profissionaisPresentes === 1 ? 'profissional' : 'profissionais' }}
                </span>
              </div>

              <div class="card-indicador">
                <span class="card-label">Eficiência projetada</span>
                <span class="card-valor projetada">
                  {{ fmtPct(resumo.eficienciaGeralEstimada) }}
                </span>
                <span class="card-sub" v-if="recomendacao">Sem realocação: {{ fmtPct(recomendacao.antes.eficienciaGeral) }}</span>
                <span class="card-sub" v-else>Sem realocação recomendada</span>
              </div>

              <div class="card-indicador">
                <span class="card-label">Ganho estimado</span>
                <span :class="['card-valor ganho', resumo.diferencaPp > 0 ? 'bom' : resumo.diferencaPp < 0 ? 'ruim' : 'neutro']">
                  {{ fmtPp(resumo.diferencaPp) }}
                </span>
                <span class="card-sub">{{ recomendacao ? 'Com realocação' : 'Sem projeção' }}</span>
              </div>

              <div class="card-indicador">
                <span class="card-label">Etapa prioritária</span>
                <span class="card-valor texto-md">
                  {{ resultado.etapaPrioritaria?.descricao || '—' }}
                </span>
                <span class="card-sub">
                  <template v-if="resultado.etapaPrioritaria?.metaPendente != null">
                    {{ resultado.etapaPrioritaria.metaPendente }}
                    {{ resultado.etapaPrioritaria.metaPendente === 1 ? 'peça pendente' : 'peças pendentes' }}
                  </template>
                  <template v-else>Sem prioridade definida</template>
                </span>
              </div>

              <div class="card-indicador">
                <span class="card-label">{{ minutosFixos ? 'Tempo produtivo' : 'Duração recomendada' }}</span>
                <span class="card-valor texto-md">
                  {{ duracaoIndicador }}
                </span>
                <span v-if="minutosFixos && resultado.janela.intervaloMinutos" class="card-sub">
                  {{ fmtDuracao(minutosFixos) }} − {{ fmtDuracao(resultado.janela.intervaloMinutos) }} de intervalo
                </span>
                <span class="card-sub">Expediente {{ resultado.janela.inicioTurnoLabel }}–{{ resultado.janela.fimTurnoLabel }}</span>
              </div>

              <div class="card-indicador">
                <span class="card-label">Profissionais analisados</span>
                <span class="card-valor texto-md">
                  {{ resumo.profissionaisAnalisados }}
                </span>
                <span class="card-sub">{{ resultado.profissionaisElegiveis.length }} {{ resultado.profissionaisElegiveis.length === 1 ? 'elegível' : 'elegíveis' }} na simulação</span>
              </div>
            </div>
          </section>

          <p v-if="avisoIA || resultado.explicacaoIA?.aviso" class="medio" role="status">
            {{ avisoIA || resultado.explicacaoIA?.aviso }}
          </p>

          <!-- ── Incerteza da previsão × erro do modelo ── -->
          <div v-if="recomendacao?.incerteza || resultado.modeloRitmo" class="aviso-modelo" role="status">
            <span v-if="recomendacao?.incerteza">
              <strong>Incerteza da previsão:</strong>
              ±{{ fmtNum(recomendacao.incerteza.incertezaPp) }} p.p.
              (previsto {{ fmtPct(recomendacao.incerteza.previstoPp) }}, faixa
              {{ fmtPct(recomendacao.incerteza.minimoPp) }}–{{ fmtPct(recomendacao.incerteza.maximoPp) }}).
            </span>
            <span v-if="resultado.modeloRitmo?.ativo">
              <strong>Erro do modelo:</strong>
              {{ fmtNum(resultado.modeloRitmo.erroModeloPp) }} p.p.
              (média histórica: {{ fmtNum(resultado.modeloRitmo.erroHistoricoPp) }} p.p.).
            </span>
            <span v-else-if="resultado.modeloRitmo">
              <strong>Modelo de ritmo:</strong> inativo — {{ labelMotivoModelo }}.
            </span>
          </div>
          <p v-if="recomendacao && resultado.explicacaoIA?.texto" class="medio">
            {{ resultado.explicacaoIA.texto }}
          </p>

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
                  <span class="selo" role="status" aria-atomic="true">
                    {{ recomendacao.avisoSimulacao ? 'Simulação hipotética' : 'Recomendação inteligente' }}
                    <template v-if="!recomendacao.avisoSimulacao"> · {{ indiceFila + 1 }} de {{ fila.length }}</template>
                    <span class="visually-hidden">{{ recomendacao.funcionario }} para {{ recomendacao.etapaDestino }}</span>
                  </span>
                  <h2 class="titulo-recomendacao">{{ recomendacao.funcionario }}</h2>
                  <p class="origem">
                    <strong>{{ recomendacao.etapaOrigem }} → {{ recomendacao.etapaDestino }}</strong>
                    · {{ recomendacao.duracaoLabel }}
                    <span v-if="recomendacao.avisoSimulacao" role="status"> - {{ recomendacao.avisoSimulacao }}</span>
                  </p>
                </div>
              </div>
              <div class="recomendacao-badges">
                <span :class="['badge-confianca', recomendacao.confianca]">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 4 6v6q0 6 8 10 8-4 8-10V6Z M9 12l2 2 4-5" /></svg>
                  Confiança {{ recomendacao.confianca === 'intermediaria' ? 'intermediária' : recomendacao.confianca }}
                </span>
                <div class="dropdown">
                  <button type="button" class="btn-exportar" data-bs-toggle="dropdown" aria-expanded="false">
                    <i class="bi bi-download" aria-hidden="true"></i>
                    Exportar
                    <i class="bi bi-chevron-down" aria-hidden="true"></i>
                  </button>
                  <ul class="dropdown-menu dropdown-menu-end">
                    <li><button class="dropdown-item" type="button" @click="exportarCSV">Exportar CSV</button></li>
                    <li><button class="dropdown-item" type="button" @click="exportarPDF">Exportar PDF</button></li>
                  </ul>
                </div>
              </div>
            </div>

            <div class="recomendacao-corpo">
              <div class="explicacao-recomendacao">
                <h3>Por que {{ recomendacao.funcionario }}?</h3>
                <p>
                  A eficiência individual prevista para {{ recomendacao.funcionario }} é de
                  <strong>{{ fmtPct(recomendacao.eficienciaIndividualPrevistaDestino) }}</strong> em {{ recomendacao.etapaDestino }}
                  e <strong>{{ fmtPct(recomendacao.eficienciaIndividualPrevistaOrigem) }}</strong> em {{ recomendacao.etapaOrigem }}.
                  {{ minutosFixos ? 'Simulação de realocação por' : 'Recomendamos a realocação por' }}
                  <strong>{{ recomendacao.duracaoLabel }}.</strong>
                </p>
              </div>
              <div class="impactos">
                <div v-for="item in impactos" :key="item.campo" class="impacto"
                  :class="{ destino: item.campo === 'Destino', queda: item.delta < 0 }">
                  <span>{{ item.rotulo }}</span>
                  <strong>{{ item.etapa }}</strong>
                  <small v-if="item.historica">Média histórica da etapa → previsão</small>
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
            <div v-if="trocaRealocacao" class="alerta" :class="{ disponibilidade: trocaRealocacao.possivel }">
              <i class="bi bi-arrow-left-right" aria-hidden="true"></i>
              <span>
                <strong>{{ trocaRealocacao.possivel ? (trocaRealocacao.tipo === 'cadeia' ? 'Troca recomendada em cadeia:' : 'Troca recomendada entre etapas:') : 'Troca entre etapas:' }}</strong>
                {{ trocaRealocacao.mensagem }}
                <template v-if="trocaRealocacao.movimentos.length">
                  {{ trocaRealocacao.movimentos.map(m => `${m.funcionario}: ${m.etapaOrigem} → ${m.etapaDestino}`).join('; ') }}.
                </template>
              </span>
            </div>
            <div v-if="recomendacao.disponibilidadeOrigem" class="alerta disponibilidade">
              <i class="bi bi-info-circle" aria-hidden="true"></i>
              <span><strong>Possível disponibilidade.</strong> {{ recomendacao.disponibilidadeOrigem }}</span>
            </div>
            <div v-else-if="recomendacao.alertaOrigem" class="alerta">
              <i class="bi bi-exclamation-octagon" aria-hidden="true"></i>
              <span><strong>Risco de gargalo.</strong> {{ recomendacao.alertaOrigem }}</span>
            </div>

            <div class="recomendacao-acoes">
              <span v-if="!recomendacao.avisoSimulacao && resultado.janela.foraDoExpediente"
                class="aviso-previsao aviso-turno" role="status">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l3 2" />
                </svg>
                <span><strong>Refaça a análise no início do turno</strong> para confirmar a realocação.</span>
              </span>
              <button v-if="!recomendacao.avisoSimulacao && !resultado.janela.foraDoExpediente"
                type="button" class="btn-acao" :disabled="confirmando || carregando" @click="confirmar">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 12 5 5L20 6" /></svg>
                {{ confirmando ? 'Registrando...' : textoBotaoConfirmar }}
              </button>
              <button v-if="fila.length > 1" type="button" class="btn-secundario"
                :disabled="indiceFila === fila.length - 1 || confirmando || carregando" @click="moverFila(1)">
                Próximo <i class="bi bi-arrow-right" aria-hidden="true"></i>
              </button>
              <button v-if="fila.length > 1" type="button" class="btn-secundario"
                :disabled="indiceFila === 0 || confirmando || carregando" @click="moverFila(-1)">
                <i class="bi bi-arrow-left" aria-hidden="true"></i> Anterior
              </button>
              <button type="button" class="btn-secundario" aria-controls="calculos-realocacao" :aria-expanded="mostrarDetalhes" @click="mostrarDetalhes = !mostrarDetalhes">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h1m-1 6h1m-1 6h1M8 6h13M8 12h13M8 18h13" /></svg>
                {{ mostrarDetalhes ? 'Ocultar cálculos' : 'Ver cálculos' }}
              </button>
              <span class="acoes-rapidas" role="group" aria-label="Duração da simulação">
                <span role="status">{{ refazendoAnalise ? 'Refazendo a análise...' : 'Simular por:' }}</span>
                <button v-for="min in duracoesSugeridas" :key="min" type="button" class="btn-min"
                  :aria-pressed="minutosFixos === min"
                  :disabled="confirmando || carregando" @click="refazerCom(min)">
                  {{ fmtDuracao(min) }}
                </button>
                <button v-if="minutosFixos" type="button" class="btn-min"
                  :disabled="confirmando || carregando" @click="refazerCom(null)">Automático</button>
              </span>
            </div>

            <p class="disclaimer">
              <span><strong v-if="recomendacao.confianca === 'baixa'">Histórico curto ou muito variável. </strong>{{ recomendacao.aviso }}</span>
            </p>

            <div v-show="mostrarDetalhes" id="calculos-realocacao" class="detalhes">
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
                <li v-if="recomendacao.referenciaHistoricaDestino">
                  <span>Diferença em relação à média histórica do destino</span>
                  <strong>{{ fmtPp(recomendacao.referenciaHistoricaDestino.diferencaPp) }}</strong>
                </li>
                <li v-else><span>Impacto na etapa de destino</span><strong>{{ fmtPp(recomendacao.deltaDestinoPp) }}</strong></li>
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
                <li v-if="recomendacao.incerteza">
                  <span>Margem de incerteza no destino</span>
                  <strong>±{{ fmtNum(recomendacao.incerteza.incertezaPp) }} p.p. ({{ recomendacao.incerteza.base }})</strong>
                </li>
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
              <button v-if="minutosFixos" type="button" class="btn-secundario" :disabled="carregando"
                @click="refazerCom(null)">{{ carregando ? 'Refazendo a análise...' : 'Voltar à duração recomendada' }}</button>
            </div>
          </section>

          <!-- ── Comparação antes/depois + gráfico ── -->
          <section class="grid-comparacao">
            <div class="card-padrao">
              <h2 id="titulo-comparacao" class="titulo-secao"><i class="bi bi-arrow-left-right" aria-hidden="true"></i> {{ recomendacao ? 'Comparação das projeções' : 'Antes × depois' }}</h2>
              <div class="tabela-scroll">
                <table class="tabela" aria-labelledby="titulo-comparacao">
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
                        <small v-else-if="linha.unidade === 'pecas' && !capacidade" class="d-block neutro">
                          Peças equivalentes pelo tempo das etapas.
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
              <h2 id="titulo-eficiencia" class="titulo-secao"><i class="bi bi-bar-chart-line" aria-hidden="true"></i> {{ recomendacao ? 'Eficiência projetada' : 'Eficiência: atual × simulada' }}</h2>
              <div class="grafico-wrap">
                <canvas ref="graficoCanvas" role="img" aria-labelledby="titulo-eficiencia"></canvas>
              </div>
              <small v-if="!comparativoDisponivel" class="neutro">Sem dados para comparar a eficiência.</small>
              <small v-else-if="!recomendacao" class="neutro">Sem realocação, a eficiência simulada permanece igual à atual.</small>
            </div>
          </section>

          <!-- ── Classificação das etapas ── -->
          <section v-if="etapasAnalisadas.length" class="card-padrao">
            <h2 id="titulo-etapas" class="titulo-secao"><i class="bi bi-list-check" aria-hidden="true"></i> Etapas analisadas</h2>

            <div class="tabela-scroll">
              <table class="tabela tabela-etapas" aria-labelledby="titulo-etapas">
                <thead>
                  <tr>
                    <th>Etapa</th>
                    <th class="num">Produção acumulada</th>
                    <th class="num">Eficiência</th>
                    <th class="num">Lacuna</th>
                    <th class="num">Pendente</th>
                    <th>Classificação</th>
                    <th>Situação da realocação</th>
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
                    <td class="situacao-realocacao">
                      {{ textoSituacao(etapa.situacaoRealocacao) }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section v-if="resultado.etapaPrioritaria || candidatos.length" class="card-padrao">
            <h2 id="titulo-candidatos" class="titulo-secao">
              <i class="bi bi-people" aria-hidden="true"></i> Análise de oportunidades de realocação
            </h2>
            <div v-if="!candidatos.length" class="vazio">
              Nenhum profissional elegível para {{ resultado.etapaPrioritaria?.descricao }} no período escolhido.
            </div>
            <div v-else class="tabela-scroll">
              <table class="tabela tabela-candidatos" aria-labelledby="titulo-candidatos">
                <thead>
                  <tr>
                    <th scope="col">Profissional</th>
                    <th scope="col">Origem → Destino</th>
                    <th scope="col" class="num">Eficiência no destino</th>
                    <th scope="col" class="num">Duração sugerida</th>
                    <th scope="col" class="num">Ganho geral</th>
                    <th scope="col">Situação</th>
                  </tr>
                </thead>
                <tbody v-for="({ chave, prof, op, situacao }, i) in candidatos" :key="chave">
                  <tr class="linha-candidato" :class="{ aberta: expandida === chave }" @click="alternarLinha(chave)">
                    <td>
                      <button class="abrir-candidato" type="button" :aria-expanded="expandida === chave"
                        :aria-controls="'detalhe-candidato-' + i" @click.stop="alternarLinha(chave)">
                        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                          <path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="2"/>
                        </svg>
                        {{ prof.funcionario }}
                        <span class="visually-hidden">para {{ prof.etapaDestino }}</span>
                      </button>
                    </td>
                    <td>{{ prof.etapaOrigem }} → {{ prof.etapaDestino }}</td>
                    <td class="num">{{ fmtPct(prof.eficienciaDestino) }}</td>
                    <td class="num">{{ op?.duracaoLabel || '—' }}</td>
                    <td class="num" :class="{ bom: op?.deltaGeralPp > 0, ruim: op?.deltaGeralPp < 0 }">
                      {{ fmtPp(op?.deltaGeralPp) }}
                    </td>
                    <td><span :class="['situacao-candidato', situacao]">{{ rotulosSituacao[situacao] }}</span></td>
                  </tr>
                  <tr v-show="expandida === chave" :id="'detalhe-candidato-' + i">
                    <td colspan="6" class="detalhe-candidato">
                      <dl>
                        <div><dt>Eficiência na origem</dt><dd>{{ fmtPct(prof.eficienciaOrigem) }}</dd></div>
                        <div><dt>Eficiência no destino</dt><dd>{{ fmtPct(prof.eficienciaDestino) }}</dd></div>
                        <div><dt>Tempo disponível</dt><dd>{{ prof.tempoDisponivelMin == null ? '—' : fmtDuracao(prof.tempoDisponivelMin) }}</dd></div>
                        <div><dt>Impacto na origem</dt><dd>{{ fmtPp(op?.deltaOrigemPp) }}</dd></div>
                        <div>
                          <dt>Impacto no destino</dt>
                          <dd>{{ fmtPp(op?.referenciaHistoricaDestino?.diferencaPp ?? op?.deltaDestinoPp) }}
                            <small v-if="op?.referenciaHistoricaDestino">vs. média histórica</small>
                          </dd>
                        </div>
                        <div><dt>Confiança</dt><dd>
                          <span :class="['badge-confianca', prof.confianca]">
                            {{ prof.confianca === 'intermediaria' ? 'Intermediária' : prof.confianca }}
                          </span>
                        </dd></div>
                      </dl>
                      <p v-if="!op">{{ prof.motivo || 'O profissional é elegível, mas a análise não sugeriu uma realocação para este trajeto.' }}</p>
                      <p v-else-if="op.avisoSimulacao || op.alertaOrigem">{{ op.avisoSimulacao || op.alertaOrigem }}</p>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <!-- ── Histórico de decisões ── -->
          <section class="card-padrao">
            <h2 id="titulo-historico" class="titulo-secao">
              <i class="bi bi-clock-history" aria-hidden="true"></i> Últimas decisões registradas
            </h2>
            <p v-if="calibracao?.comRealizado" class="hint">
              <i class="bi bi-bullseye" aria-hidden="true"></i>
              <span>
                {{ calibracao.comRealizado }} de {{ calibracao.encerradas }}
                {{ calibracao.encerradas === 1 ? 'realocação encerrada' : 'realocações encerradas' }} com produção medida.
                Erro médio absoluto: <strong>{{ fmtNum(calibracao.erroMedioAbsolutoPp) }} p.p.</strong>
                · viés médio: <strong>{{ fmtPp(calibracao.viesMedioPp) }}</strong>.
              </span>
            </p>

            <div v-if="erroHistorico" class="vazio">Não foi possível atualizar as decisões.
              <button type="button" class="btn-secundario" @click="carregarHistorico">Tentar novamente</button>
            </div>
            <div v-else-if="!historico.length" class="vazio">Nenhuma realocação confirmada até agora.</div>

            <div v-else class="historico-decisoes">
              <table class="tabela tabela-historico" aria-labelledby="titulo-historico">
                <thead>
                  <tr>
                    <th class="num">Início</th>
                    <th>Profissional</th>
                    <th>Trajeto</th>
                    <th>Situação</th>
                    <th class="num">Duração</th>
                    <th class="num">Término previsto</th>
                    <th class="num">Previsto (geral)</th>
                    <th class="num">Realizado (destino)</th>
                    <th class="num">Erro (p.p.)</th>
                    <th class="acoes-decisao">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="item in historico" :key="item.id">
                    <td class="num"><span class="text-nowrap">{{ fmtData(item.criadoEm) }}</span></td>
                    <td>{{ item.funcionario }}</td>
                    <td>{{ item.etapaOrigem || item.etapaOrigemId }} → {{ item.etapaDestino || item.etapaDestinoId }}</td>
                    <td>
                      <span :class="['badge-confianca', { alta: emAndamento(item) }]">
                        {{ emAndamento(item) ? 'Em andamento' : (item.status === 'revertida' ? 'Revertida' : item.status === 'encerrada' ? 'Encerrada' : 'Período encerrado') }}
                      </span>
                      <small v-if="emAndamento(item)" class="tempo-restante">{{ tempoRestante(item) }} min restantes</small>
                    </td>
                    <td class="num">{{ fmtDuracao(item.duracaoMinutos) }}</td>
                    <td class="num"><span class="text-nowrap">{{ fmtData(item.terminoPrevisto) }}</span></td>
                    <td class="num">
                      {{ item.previsao.eficienciaGeralAntes == null
                        ? '—'
                        : `${item.previsao.eficienciaGeralAntes}% → ${item.previsao.eficienciaGeralDepois}%` }}
                    </td>
                    <td class="num">
                      {{ item.realizado.eficienciaDestino == null
                        ? (item.status === 'encerrada' ? 'Sem produção registrada' : 'Aguardando produção')
                        : fmtPct(item.realizado.eficienciaDestino) }}
                    </td>
                    <td class="num">{{ item.erroAbsolutoPp == null ? '—' : fmtNum(item.erroAbsolutoPp) }}</td>
                    <td class="acoes-decisao">
                      <button v-if="item.reversivel" type="button" class="btn-desfazer"
                        :aria-label="'Desfazer realocação de ' + item.funcionario" @click="reverter(item)">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8"
                          stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                          <path d="M8 4 3 9l5 5M3 9h12a5 5 0 0 1 0 10H9" />
                        </svg>
                        Desfazer
                      </button>
                      <span v-else>—</span>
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
import { confirmarRealocacao } from '@/utils/realocacao'
import Chart from 'chart.js/auto'

import SidebarNav from '@/components/Sidebar.vue'
import { useRoute } from 'vue-router'
import api from '@/Axios'
import { useAuthStore } from '@/store/store'
import { gerarPDFRecomendacao } from '@/utils/functions/gerarPDFRecomendacao'
import { saveAs } from 'file-saver'

const store = useAuthStore()
const route = useRoute()

const form = reactive({
  modoTempo: 'restante',
  minutos: 60,
  etapaDestinoId: '',
  intervaloMinutos: 0,
})

const telaEstreita = window.matchMedia('(max-width: 560px)')
const destinoCompacto = ref(telaEstreita.matches)
function ajustarDestino(evento) {
  destinoCompacto.value = evento.matches
}

const opcoesPeriodo = [
  { id: 'dia_inteiro', label: 'Dia inteiro', icone: 'bi-calendar3' },
  { id: 'restante', label: 'Até o fim do expediente', icone: 'bi-calendar2-week' },
  { id: 'personalizado', label: 'Por tempo determinado', icone: 'bi-stopwatch' },
]

const duracoesSugeridas = [30, 60, 120, 180]

const carregando = ref(false)
const refazendoAnalise = ref(false)
const gerandoIA = ref(false)
const avisoIA = ref('')
const erro = ref('')
const analise = ref(null)
const indiceFila = ref(0)
const fila = computed(() => {
  const dados = analise.value
  return dados?.recomendacao ? [dados.recomendacao, ...dados.outrasOportunidades] : []
})

function moverFila(passo) {
  if (fila.value.length < 2 || carregando.value || confirmando.value) return
  indiceFila.value = (indiceFila.value + passo + fila.value.length) % fila.value.length
  mostrarDetalhes.value = false
}

// O card, os indicadores e as exportações usam a mesma sugestão.
const resultado = computed(() => {
  const dados = analise.value
  const r = fila.value[indiceFila.value]
  if (!r || !indiceFila.value) return dados
  const destino = dados.destinosFila?.[r.etapaDestinoId]
  return {
    ...dados,
    ...destino,
    recomendacao: r,
    trocaRealocacao: r.trocaRealocacao || null,
    comparativo: r.comparativo,
    explicacaoIA: null,
    resumo: {
      ...dados.resumo,
      etapaPrioritaria: destino?.etapaPrioritaria ?? dados.etapaPrioritaria,
      eficienciaGeralEstimada: r.depois.eficienciaGeral,
      diferencaPp: r.deltaGeralPp,
      duracaoRecomendadaMin: r.duracaoMinutos,
    },
  }
})
const historico = ref([])
const calibracao = ref(null)
const erroHistorico = ref(false)
const agoraHistorico = ref(Date.now())
let atualizarPeriodo

function emAndamento(item) {
  return item.status === 'confirmada' && agoraHistorico.value < Date.parse(item.terminoPrevisto)
}
function tempoRestante(item) {
  if (!emAndamento(item)) return 0
  const ms = Date.parse(item.terminoPrevisto) - agoraHistorico.value
  return Math.max(0, Math.ceil(ms / 60000))
}
const confirmando = ref(false)

const etapasAnalisadas = computed(() =>
  (resultado.value?.etapasPrioritarias || []).filter(etapa => etapa.podeSerPrioridade),
)

const SITUACOES = {
  sem_elegiveis: 'Nenhum profissional elegível',
  demanda_coberta: 'A equipe atual consegue atender à demanda',
  sem_ganho: 'Nenhuma realocação gera ganho produtivo',
  sem_tempo: 'Sem tempo disponível no expediente',
  hipotetica: 'Apenas simulação hipotética para esta duração',
}

function textoSituacao(situacao) {
  if (situacao?.status === 'disponivel') {
    return situacao.quantidade === 1 ? '1 sugestão disponível' : `${situacao.quantidade} sugestões disponíveis`
  }
  return SITUACOES[situacao?.status] || 'Análise indisponível'
}
const mostrarDetalhes = ref(false)
const mostrarRecomendacao = ref(false)
const graficoCanvas = ref(null)

let grafico = null

const jornadaMinutos = computed(
  () => resultado.value?.estabelecimento?.jornadaMinutos || 480,
)

const resumo = computed(() => resultado.value?.resumo || {})
const duracaoIndicador = computed(() => {
  const minutos = resumo.value.duracaoRecomendadaMin
  if (!minutos) return '—'
  if (minutos % 60) return fmtDuracao(minutos)
  return minutos === 60 ? '1 hora' : `${minutos / 60} horas`
})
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
const trocaRealocacao = computed(() => resultado.value?.trocaRealocacao || recomendacao.value?.trocaRealocacao || null)
const textoBotaoConfirmar = computed(() => {
  const troca = trocaRealocacao.value
  if (troca?.possivel && troca.movimentos?.length >= 2) {
    return troca.tipo === 'cadeia'
      ? `Confirmar troca em cadeia (${troca.movimentos.length} etapas)`
      : 'Confirmar troca entre etapas'
  }
  return 'Confirmar realocação'
})
const capacidade = computed(() => recomendacao.value?.projecaoCapacidade)
const minutosFixos = computed(() => resultado.value?.parametros?.duracaoFixa ? resultado.value.parametros.minutos : null)
const rotuloSem = computed(() => {
  if (!recomendacao.value) return 'Atual'
  return recomendacao.value.referenciaHistoricaDestino ? 'Referência' : 'Sem realocação'
})
const rotuloCom = computed(() => recomendacao.value ? 'Com realocação' : 'Simulado')
const impactos = computed(() => {
  const r = recomendacao.value
  if (!r) return []
  return [
    { rotulo: 'Etapa de destino', campo: 'Destino', etapa: r.etapaDestino, historica: r.referenciaHistoricaDestino },
    { rotulo: 'Etapa de origem', campo: 'Origem', etapa: r.etapaOrigem },
    { rotulo: 'Resultado', campo: 'Geral', etapa: 'Eficiência geral' },
  ].map(item => ({
    ...item,
    antes: item.historica?.eficiencia ?? r.antes['eficiencia' + item.campo],
    depois: r.depois['eficiencia' + item.campo],
    delta: item.historica?.diferencaPp ?? r['delta' + item.campo + 'Pp'],
  }))
})
const etapaEmDestaque = computed(() => resultado.value?.etapaPrioritaria)
const tituloDemanda = computed(() => {
  const demanda = resultado.value?.demandaDestino
  if (demanda?.necessidadeAdicional !== 0) return ''
  return demanda.pendente ? 'A equipe prevista deve atender à demanda' : 'Etapa sem peças pendentes'
})
const gargaloEmDestaque = computed(() => !tituloDemanda.value && etapaEmDestaque.value?.podeSerPrioridade)
const expandida = ref(null)
function alternarLinha(chave) {
  expandida.value = expandida.value === chave ? null : chave
}

const rotulosSituacao = {
  recomendada: 'Recomendada',
  alternativa: 'Alternativa',
  elegivel: 'Apenas elegível',
  hipotetica: 'Simulação hipotética',
}

function chaveTrajeto(p) {
  return JSON.stringify([p.funcionarioEmail, p.etapaOrigemId, p.etapaDestinoId])
}

const candidatos = computed(() => {
  const dados = analise.value
  if (!dados) return []
  const perfis = new Map()
  for (const destino of [dados, ...Object.values(dados.destinosFila || {})]) {
    for (const prof of destino.profissionaisElegiveis || []) {
      perfis.set(chaveTrajeto(prof), prof)
    }
  }

  // A fila já está ordenada pelo benefício, considerando a perda na origem.
  const linhas = fila.value.map((op, indice) => {
    const chave = chaveTrajeto(op)
    const prof = perfis.get(chave) || op
    perfis.delete(chave)
    const situacao = op.avisoSimulacao ? 'hipotetica' : indice === 0 ? 'recomendada' : 'alternativa'
    return { chave, prof, op, situacao }
  })
  for (const [chave, prof] of perfis) {
    linhas.push({ chave, prof, situacao: 'elegivel' })
  }
  return linhas
})


function metodoPrevisao(op) {
  return op.metodoPrevisao === 'ridge' ? 'Regressão Ridge' : 'Média histórica'
}

const MOTIVOS_MODELO = {
  historico_insuficiente: 'histórico insuficiente',
  sem_melhoria: 'sem melhora sobre a média histórica',
  indisponivel: 'modelo indisponível',
}
const labelMotivoModelo = computed(() =>
  MOTIVOS_MODELO[resultado.value?.modeloRitmo?.motivo] || 'sem ganho comprovado sobre a média histórica',
)

function fmtNum(valor) {
  if (valor == null || Number.isNaN(Number(valor))) return '—'
  return Number(valor).toFixed(1).replace('.', ',')
}

const baseLabel = computed(() => {
  if (!base.value) return '—'
  if (minutosFixos.value) return `simulação de ${duracaoIndicador.value} de produção com os demais profissionais nos horários previstos`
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
  etapasAnalisadas.value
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

async function analisar(comIA = false, manterAberta = false, minutos = null) {
  if (carregando.value) return
  erro.value = ''

  const params = paramsAnalise()
  if (minutos) Object.assign(params, { modoTempo: 'personalizado', minutos, duracaoFixa: true })
  if (params.modoTempo === 'personalizado' && !(params.minutos > 0)) {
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
      { ...params, incluirFila: true, explicarComIA: gerandoIA.value },
      { headers: authHeaders(), timeout: 30000 },
    )
    const anterior = manterAberta && recomendacao.value
    expandida.value = null
    analise.value = data
    indiceFila.value = anterior ? Math.max(0, fila.value.findIndex(r =>
      r.funcionarioEmail === anterior.funcionarioEmail &&
      r.etapaOrigemId === anterior.etapaOrigemId && r.etapaDestinoId === anterior.etapaDestinoId,
    )) : 0
    if (!manterAberta || anterior?.etapaDestinoId !== recomendacao.value?.etapaDestinoId) {
      mostrarRecomendacao.value = comIA === true || (manterAberta && mostrarRecomendacao.value)
      mostrarDetalhes.value = false
    }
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

function linhasProjecao(r) {
  const referencia = r.referenciaHistoricaDestino
  const linhas = [
    ['Capacidade sem realocação', r.antes.capacidade ?? '—'],
    ['Capacidade com realocação', r.depois.capacidade ?? '—'],
  ]
  if (r.projecaoCapacidade) {
    linhas.push(['Média histórica do dia da semana (peças)', r.projecaoCapacidade.media])
    if (r.projecaoCapacidade.limitado) linhas.push(['Ganho em peças', 'Limitado por risco de gargalo'])
  } else if (r.antes.capacidade != null) linhas.push(['Base da capacidade', 'Peças equivalentes pelo tempo das etapas'])
  if (!referencia) return linhas
  return [
    ...linhas,
    ['Média histórica da etapa de destino', fmtPct(referencia.eficiencia)],
    ['Eficiência prevista no destino', fmtPct(r.depois.eficienciaDestino)],
    ['Diferença em relação à média histórica', fmtPp(referencia.diferencaPp)],
  ]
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
    linhas.push([r.recomendacao.avisoSimulacao ? 'Simulação' : 'Recomendação', r.recomendacao.funcionario])
    if (r.recomendacao.avisoSimulacao) linhas.push(['Aviso', r.recomendacao.avisoSimulacao])
    linhas.push(['Origem', r.recomendacao.etapaOrigem])
    linhas.push(['Destino', r.recomendacao.etapaDestino])
    linhas.push(['Duração (min)', r.recomendacao.duracaoMinutos])
    linhas.push(['Confiança', r.recomendacao.confianca])
    linhas.push(['Ganho geral (pp)', r.recomendacao.deltaGeralPp])
    linhas.push(...linhasProjecao(r.recomendacao))
    const troca = r.trocaRealocacao || r.recomendacao.trocaRealocacao
    if (troca?.possivel && troca.movimentos?.length) {
      linhas.push(['', ''])
      linhas.push(['Troca recomendada', troca.tipo === 'cadeia'
        ? `Cadeia (${troca.movimentos.length} etapas)`
        : 'Entre etapas'])
      troca.movimentos.forEach((m, i) => {
        linhas.push([`Movimento ${i + 1}`, `${m.funcionario}: ${m.etapaOrigem} -> ${m.etapaDestino}`])
      })
      linhas.push(['Ganho previsto da troca (pp)', troca.deltaGeralPp ?? ''])
    }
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
  const r = resultado.value
  const rec = r?.recomendacao
  if (!rec) return
  const troca = r.trocaRealocacao || rec.trocaRealocacao
  const trocaRecomendada = troca?.possivel && troca.movimentos?.length
    ? {
        tipo: troca.tipo === 'cadeia'
          ? `Cadeia (${troca.movimentos.length} etapas)`
          : 'Entre etapas',
        movimentos: troca.movimentos.map((m, i) => [
          `Movimento ${i + 1}`,
          `${m.funcionario}: ${m.etapaOrigem} para ${m.etapaDestino}`,
        ]),
        ganho: fmtPp(troca.deltaGeralPp),
        mensagem: troca.mensagem,
      }
    : null
  return gerarPDFRecomendacao({
    geradoEm: fmtData(r.geradoEm),
    indicadores: [
      ['Eficiência geral atual', fmtPct(r.resumo?.eficienciaGeralAtual)],
      ['Eficiência geral prevista', fmtPct(rec.depois.eficienciaGeral)],
      ['Ganho geral', fmtPp(rec.deltaGeralPp)],
    ],
    detalhes: [
      ['Profissional', rec.funcionario],
      ['Etapa prioritária', r.etapaPrioritaria?.descricao || '—'],
      ['Situação', r.prioridadeStatus?.status?.replaceAll('_', ' ') || '—'],
      ['Trajeto', `${rec.etapaOrigem} para ${rec.etapaDestino}`],
      ['Duração', fmtDuracao(rec.duracaoMinutos)],
      ['Confiança', rec.confianca === 'intermediaria' ? 'intermediária' : rec.confianca],
    ],
    aviso: rec.avisoSimulacao,
    projecao: linhasProjecao(rec),
    troca: trocaRecomendada,
    explicacao: r.explicacaoIA,
  })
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
    calibracao.value = data.calibracao || null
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
  refazendoAnalise.value = true
  try {
    await analisar(true, true, minutos)
  } finally {
    refazendoAnalise.value = false
  }
}

async function confirmar() {
  if (confirmando.value || carregando.value) return
  const r = recomendacao.value
  confirmando.value = true
  try {
    const atualizar = await confirmarRealocacao(r, resultado.value,
      () => !carregando.value && r === recomendacao.value)
    if (!atualizar) return
  } finally {
    confirmando.value = false
  }

  analise.value = null
  indiceFila.value = 0
  mostrarDetalhes.value = false
  await analisar(false, true)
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
    analisar(false, true, minutosFixos.value)
  }, 800)
}

async function abrirAnaliseInicial() {
  const sugestao = window.history.state?.sugestaoDashboard
  const etapa = Number(route.query.etapa)
  if (Number.isInteger(etapa) && etapa > 0) form.etapaDestinoId = etapa
  await analisar()
  if (!sugestao || !analise.value) return
  const indice = fila.value.findIndex(r => r.funcionarioEmail === sugestao.funcionarioEmail &&
    r.etapaOrigemId === sugestao.etapaOrigemId && r.etapaDestinoId === sugestao.etapaDestinoId)
  if (indice < 0) {
    avisoIA.value = 'Essa recomendação não está mais disponível. A análise foi atualizada.'
    return
  }
  indiceFila.value = indice
  mostrarRecomendacao.value = true
  await nextTick()
  document.getElementById('analise-realocacao')?.scrollIntoView({ block: 'start' })
}

onMounted(() => {
  telaEstreita.addEventListener('change', ajustarDestino)
  abrirAnaliseInicial()
  const cnpj = store.pegar_usuario?.cnpj
  if (cnpj) {
    socket = io('https://linhatex.cloud', { transports: ['websocket'] })
    socket.on(`nova_atualizacao_${cnpj}`, agendarAtualizacao)
  }
})

onBeforeUnmount(() => {
  telaEstreita.removeEventListener('change', ajustarDestino)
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
  container-type: inline-size;
  position: relative;
  isolation: isolate;
  overflow: hidden;
  display: grid;
  grid-template-columns: 11.6% minmax(0, 1fr) 36.6%;
  align-items: center;
  border-radius: 18px;
  background: linear-gradient(110deg, #06392c, #004534 48%, #006046);
  box-shadow: 0 6px 18px #083a291a;
  text-align: left;
  color: white;
}

.ondas {
  position: absolute;
  inset: 0 0 0 auto;
  width: 37%;
  height: 100%;
  z-index: -1;
  fill: #00b883;
  opacity: .18;
}

.simbolo-cabecalho {
  display: grid;
  place-items: center;
  justify-self: center;
  width: 6.4cqw;
  aspect-ratio: 1;
  background: #80efc833;
  border-radius: 25%;
}
.simbolo-cabecalho svg { width: 55%; }

.cabecalho-texto {
  position: relative;
  padding: 1.35cqw 2cqw 1.6cqw;
}
.cabecalho-texto::before {
  content: '';
  position: absolute;
  inset: 16% auto 16% 0;
  border-left: 1px solid #baffeb85;
}
.cabecalho h1 {
  display: flex;
  align-items: center;
  gap: .4em;
  margin: 0;
  font-size: clamp(1.55rem, 2.6cqw, 2.8rem);
  line-height: 1.2;
  letter-spacing: -.035em;
  font-weight: 800;
  color: #fff;
}

.cabecalho h1 svg { width: .86em; flex: none; color: #a7f3d0; transform: translateY(-.2em); }

.eyebrow {
  width: fit-content;
  margin: 0 0 .45cqw;
  padding: .28em 1em;
  border-radius: 999px;
  font-size: clamp(.76rem, 1.15cqw, 1.1rem);
  font-weight: 700;
  line-height: 1.3;
  background: #187455;
  color: #c2ffe7;
}

.cabecalho .sub {
  margin: .5cqw 0 0;
  font-size: clamp(.8rem, 1.25cqw, 1.23rem);
  line-height: 1.38;
  font-weight: 500;
  color: #bcf6df;
}

.cabecalho .sub span { display: inline-block; }

.cabecalho-meta {
  display: flex;
  flex-direction: column;
  gap: .85cqw;
  align-items: flex-start;
  padding: 0 1.8cqw 0 2.7cqw;
  border-left: 1px solid #baffeb55;
  min-width: 0;
}

.badge-jornada,
.badge-base {
  display: inline-flex;
  align-items: center;
  gap: .8em;
  padding: .65em 1.2em;
  border-radius: 999px;
  background: #8af3cc24;
  border: 1px solid #dcfff74a;
  font-size: clamp(.78rem, 1.15cqw, 1.1rem);
  line-height: 1.35;
  font-weight: 500;
}
.cabecalho-meta i { font-size: 1.18em; line-height: 1; }
.cabecalho-meta strong { font-weight: 700; }

@container (max-width: 840px) {
  .simbolo-cabecalho { grid-column: 1; width: 8cqw; }
  .cabecalho-texto { grid-column: 2 / -1; padding: 14px 18px; }
  .cabecalho-meta {
    grid-column: 1 / -1;
    flex-flow: row wrap;
    border: 0;
    padding: 0 16px 12px;
    gap: 8px;
  }
  .ondas { width: 70%; }
}

@container (max-width: 540px) {
  .simbolo-cabecalho { position: absolute; top: 12px; left: 16px; width: 34px; }
  .cabecalho-texto { grid-column: 1 / -1; padding: 17px 16px 9px; }
  .cabecalho-texto::before { display: none; }
  .eyebrow { margin: 0 0 12px 44px; }
  .cabecalho h1 { font-size: clamp(1.12rem, 5.5cqw, 1.55rem); }
  .cabecalho .sub { margin-top: 6px; font-size: .75rem; }
  .badge-base { border-radius: 16px; }
}

/* Cards */
.card-padrao {
  --recuo-card: 20px;
  min-width: 0;
  background: #fff;
  border: 1px solid var(--borda);
  border-radius: 12px;
  padding: var(--recuo-card);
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

.card-padrao > .titulo-secao {
  margin: calc(-1 * var(--recuo-card)) calc(-1 * var(--recuo-card)) 14px;
  padding: 10px var(--recuo-card);
  border-radius: 11px 11px 0 0;
  border-bottom: 1px solid #dce8e4;
  overflow-wrap: anywhere;
}

.config {
  --recuo: clamp(16px, 1.5vw, 24px);
  --separacao: clamp(18px, 2vw, 36px);
  --espaco-topo: 16px;
  overflow: hidden;
  --linha: #d7dfe2;
  display: grid;
  grid-template-columns: minmax(0, 1.13fr) minmax(0, 1fr);
  gap: var(--separacao);
  padding: var(--espaco-topo) var(--recuo);
  border-color: #dfe5e8;
  border-radius: 18px;
  box-shadow: 0 6px 18px #153b3210;
  text-align: left;
  color: #122827;
}

.bloco {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.bloco.destino {
  border-left: 1px solid var(--linha);
  padding-left: var(--separacao);
}

.config-topo {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 36px;
  margin: calc(-1 * var(--espaco-topo)) calc(-1 * var(--separacao)) 0 calc(-1 * var(--recuo));
  padding: calc(var(--espaco-topo) - 6px) var(--separacao) 6px var(--recuo);
  box-shadow: inset 0 -1px #dce8e4;
}

.destino .config-topo {
  margin-inline: calc(-1 * var(--separacao)) calc(-1 * var(--recuo));
  padding-inline: var(--separacao) var(--recuo);
}

.config-topo > i {
  display: grid;
  place-items: center;
  flex: none;
  color: var(--verde-600);
  font-size: 1.02rem;
}

.config-topo .titulo-secao { margin: 0; font-size: 1.02rem; line-height: 1.25; }
.config-topo p { margin: 0; color: #52656e; font-size: .78rem; line-height: 1.25; }

.chips-periodo {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  margin-top: 5px;
  gap: 10px;
}

.chip {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 6px 18px;
  min-height: 62px;
  background: white;
  border: 1px solid var(--linha);
  border-radius: 11px;
  font: inherit;
  font-size: .88rem;
  font-weight: 700;
  line-height: 1.23;
  color: inherit;
  cursor: pointer;
}

.chip span { max-width: 14ch; text-wrap: balance; }
.chip i { font-size: 1.22rem; color: #007954; line-height: 1; }
.chip:hover { border-color: var(--verde-600); }
.chip[aria-pressed="true"] {
  background: var(--verde-600);
  border-color: var(--verde-600);
  color: white;
}
.chip[aria-pressed="true"] i { color: #bcf6e6; }
.chip[aria-pressed="true"] .selecionado {
  position: absolute;
  top: 5px;
  right: 5px;
  font-size: .85rem;
  color: white;
}
.config :focus-visible {
  outline: 3px solid #10b981;
  outline-offset: 3px;
}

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

.chip-min[aria-pressed="true"] {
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
  margin-bottom: 10px;
}

.campo-min {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 0.82rem;
  color: var(--tinta-suave);
  flex: 1 1 150px;
  min-width: 0;
}

.input-num,
.input-select {
  font: inherit;
  padding: 10px 14px;
  border: 1px solid var(--linha);
  border-radius: 11px;
  background: #fff;
  color: var(--tinta);
  min-width: 0;
  box-sizing: border-box;
  width: 100%;
}

.input-select {
  margin-top: 5px;
  padding-block: 6px;
  height: 41px;
  font-size: .93rem;
  font-weight: 500;
}

.campo-intervalo {
  display: grid;
  grid-template-columns: auto 1fr minmax(76px, 30%);
  align-items: center;
  gap: 10px;
  padding: 0 0 0 12px;
  background: #f9faf9;
  border-radius: 12px;
  font-weight: 600;
  font-size: .88rem;
}
.campo-intervalo i { color: #465c60; font-size: 1.1rem; }
.destino-ajuda { margin: -3px 0 0; color: #52656e; font-size: .78rem; line-height: 1.3; }
.campo-intervalo input { font-weight: 500; font-size: .94rem; height: 41px; padding-block: 4px; }

.hint {
  display: flex;
  gap: 12px;
  margin: 0;
  font-size: .77rem;
  line-height: 1.3;
  padding: 5px 10px;
  min-height: 43px;
  box-sizing: border-box;
}
.hint { align-items: center; background: #edf9f5; border-radius: 12px; }
.hint i { color: #008457; font-size: 1.18rem; }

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

.btn-acao:disabled,
.btn-secundario:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-secundario {
  background: #fff;
  color: var(--verde-800);
  border: 1px solid var(--verde-200);
}

.btn-secundario:hover:not(:disabled) {
  background: var(--verde-50);
}

.config .btn-analisar {
  width: 100%;
  justify-content: center;
  min-height: 46px;
  padding: 6px 14px;
  border-radius: 14px;
  box-shadow: 0 5px 12px #00764d30;
  font-size: 1rem;
  font-weight: 700;
}

/* Indicadores */
.indicadores {
  container-type: inline-size;
  background: #fff;
  border: 1px solid #dce8e4;
  border-radius: 20px;
  box-shadow: 0 3px 14px #11392b10;
  color: #202732;
}

.indicadores-topo,
.btn-exportar,
.card-valor {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.indicadores-topo {
  padding: 8px 1.8%;
  flex-wrap: wrap;
  justify-content: space-between;
}

.indicadores-topo .titulo-secao {
  margin: 0 auto 0 0;
}

.indicadores-periodo {
  font-size: clamp(.85rem, 1.1cqw, 1.2rem);
}

.btn-exportar {
  background: #f5fffa;
  color: #00592e;
  border: 1px solid var(--verde-500);
  border-radius: 12px;
  padding: .65em 1em;
  font-weight: 700;
  font-size: .95em;
  line-height: 1.25;
}

.btn-exportar:hover,
.btn-exportar[aria-expanded="true"] {
  background: var(--verde-100);
}

.grid-cards {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  background: #fff;
  padding: clamp(12px, 1cqw, 18px) 0;
  border-radius: 18px;
  box-shadow: 0 1px 5px #11392b18;
}

.card-indicador {
  display: grid;
  grid-row: span 3;
  grid-template-rows: subgrid;
  align-items: center;
  row-gap: .3rem;
  padding: 0 .65rem;
  text-align: center;
  line-height: 1.3;
  overflow-wrap: anywhere;
}

.card-indicador + .card-indicador {
  border-left: 1px solid #cfdadf;
}

.card-label {
  text-wrap: balance;
}

.card-valor {
  justify-content: center;
  color: var(--verde-950);
  font-size: clamp(1.75rem, 2.7cqw, 3.2rem);
  font-weight: 800;
  letter-spacing: -.035em;
}

.card-valor.projetada {
  color: #005731;
}

.card-valor.texto-md,
.card-valor.ganho {
  font-size: clamp(1.3rem, 2cqw, 2.3rem);
}

.card-valor.ganho {
  justify-self: center;
  border-radius: 2em;
  padding: .1em .65em;
}

.ganho.bom { background: #ccfae9; }
.ganho.ruim { background: #ffe4e4; }

.card-sub {
  font-size: clamp(.8rem, 1cqw, 1.15rem);
  text-wrap: balance;
}

@container (max-width: 1150px) {
  .grid-cards { grid-template-columns: repeat(3, minmax(0, 1fr)); row-gap: 1rem; }
  .card-indicador:nth-child(4) { border-left: 0; }
}

@container (max-width: 740px) {
  .indicadores-topo { padding: 8px 12px; }
  .grid-cards { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .card-indicador:nth-child(odd) { border-left: 0; }
  .card-indicador:nth-child(even) { border-left: 1px solid #cfdadf; }
  .card-valor { gap: .35rem; }
}

@container (max-width: 320px) {
  .grid-cards { grid-template-columns: 1fr; }
  .card-indicador:nth-child(even) { border: 0; }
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
.selo-classificacao {
  display: inline-block;
  border-radius: 999px;
  padding: 2px 10px;
  font-size: 0.75rem;
  font-weight: 600;
  border: 1px solid currentColor;
  white-space: nowrap;
}

.tabela-etapas .situacao-realocacao {
  width: 33%;
  white-space: normal;
  overflow-wrap: anywhere;
  line-height: 1.4;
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
  --recuo-card: clamp(14px, 1.6vw, 30px);
  --recuo-vertical: clamp(12px, 1vw, 18px);
  padding: var(--recuo-vertical) var(--recuo-card);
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
  margin: calc(-1 * var(--recuo-vertical)) calc(-1 * var(--recuo-card)) 0;
  padding: var(--recuo-vertical) var(--recuo-card) 10px;
  border-radius: inherit;
  border-bottom-left-radius: 0;
  border-bottom-right-radius: 0;
  border-bottom: 1px solid #dfe9e3;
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
  --recuo-explicacao: 1.45cqw;
  position: relative;
  padding: 0 var(--recuo-explicacao) 12px 22px;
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
  margin: 0 calc(-1 * var(--recuo-explicacao)) 6px -22px;
  padding: 9px var(--recuo-explicacao) 8px 22px;
  border-radius: inherit;
  border-bottom-left-radius: 0;
  border-bottom-right-radius: 0;
  border-bottom: 1px solid #dce8e4;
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
.aviso-turno {
  align-items: center;
  gap: .6em;
  padding: .55em .85em;
  font-size: inherit;
  line-height: 1.35;
}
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
  .explicacao-recomendacao { --recuo-explicacao: 10px; padding-bottom: 10px; }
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
  .recomendacao-badges > span, .btn-exportar { font-size: .85em; padding: .55em 1em; }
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

.tabela .acoes-decisao { text-align: center; }
.btn-desfazer {
  display: inline-flex;
  align-items: center;
  gap: .5em;
  padding: .55em .85em;
  border: 1px solid #e13232;
  border-radius: 10px;
  background: #fff1f0;
  color: #ba1717;
  cursor: pointer;
  font: inherit;
  font-size: .9em;
  font-weight: 700;
}
.btn-desfazer svg { width: 1.15em; height: 1.15em; }
.btn-desfazer:hover { background: #ffe1de; }
.btn-desfazer:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }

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

.card-label,
.tabela th {
  font-size: 0.74rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--tinta-suave);
}

.tabela .num {
  text-align: right;
}

.linha-candidato { cursor: pointer; }
.linha-candidato:hover, .linha-candidato.aberta { background: #f3faf6; }
.linha-candidato .abrir-candidato {
  display: inline-flex;
  align-items: center;
  gap: .5rem;
  margin: 0;
  padding: .3rem 0;
  background: transparent;
  color: var(--tinta);
  border: 0;
  font: inherit;
  font-weight: 600;
}
.abrir-candidato svg { color: var(--verde-800); flex-shrink: 0; }
.aberta .abrir-candidato svg { transform: rotate(90deg); }
.abrir-candidato:focus-visible { outline: 2px solid var(--verde-800); }
.situacao-candidato {
  display: inline-block;
  padding: .25rem .65rem;
  border-radius: 1rem;
  font-size: .76rem;
  font-weight: 600;
  background: #eef2f5;
  color: #475569;
}
.situacao-candidato.recomendada { background: var(--verde-100); color: var(--verde-800); }
.situacao-candidato.alternativa { background: #e7f0ff; color: #214f98; }
.situacao-candidato.hipotetica { background: var(--alerta-fundo); color: var(--alerta); }
.tabela .detalhe-candidato {
  background: #f8fbfa;
  white-space: normal;
  padding: 1rem;
}
.detalhe-candidato dl {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(135px, 1fr));
  gap: 1rem;
  margin: 0;
}
.detalhe-candidato dt { font-size: .78rem; color: var(--tinta-suave); }
.detalhe-candidato dd { margin: .25rem 0 0; }
.detalhe-candidato p { margin: .8rem 0 0; color: var(--tinta-suave); }
@media (max-width: 1100px) {
  .tabela-candidatos, .tabela-candidatos tbody, .tabela-candidatos tr { display: block; }
  .tabela-candidatos thead { position: absolute; clip-path: inset(50%); width: 1px; overflow: hidden; }
  .tabela-candidatos tbody { border-bottom: 1px solid var(--borda); }
  .tabela-candidatos .linha-candidato {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: center;
    padding: .6rem;
  }
  .tabela-candidatos .linha-candidato td {
    padding: .25rem;
    white-space: normal;
    border: 0;
    overflow-wrap: anywhere;
  }
  .linha-candidato td:nth-child(6) { grid-area: 1 / 2; }
  .linha-candidato td:nth-child(2) { grid-column: 1 / -1; }
  .tabela-candidatos .linha-candidato .num {
    grid-column: 1 / -1;
    display: flex;
    justify-content: space-between;
  }
  .linha-candidato .num::before { color: var(--tinta-suave); }
  .linha-candidato td:nth-child(3)::before { content: 'Eficiência no destino'; }
  .linha-candidato td:nth-child(4)::before { content: 'Duração sugerida'; }
  .linha-candidato td:nth-child(5)::before { content: 'Ganho geral'; }
  .tabela-candidatos .detalhe-candidato { display: block; }
}

.tabela-etapas .num,
.tabela-candidatos .num,
.tabela-historico .num {
  text-align: center;
}

.tabela-etapas th,
.tabela-etapas td,
.tabela-historico th,
.tabela-historico td {
  padding-inline: 7px;
}

.tabela-etapas th,
.tabela-etapas td:first-child {
  white-space: normal;
}

.historico-decisoes {
  container-type: inline-size;
}

.tabela-historico th,
.tabela-historico td {
  white-space: normal;
  text-wrap: balance;
}

.tabela-historico td:nth-child(2),
.tabela-historico td:nth-child(3) {
  overflow-wrap: anywhere;
  min-width: min(8em, 100%);
}

.tempo-restante {
  display: block;
  margin-top: .25rem;
  color: var(--tinta-suave);
}

@container (max-width: 75rem) {
  .tabela-historico th,
  .tabela-historico td {
    padding-inline: 5px;
  }
}

@container (max-width: 64rem) {
  .tabela-historico, .tabela-historico tbody { display: block; }
  .tabela-historico thead { position: absolute; clip-path: inset(50%); width: 1px; overflow: hidden; }
  .tabela-historico tr {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: .85rem;
    padding-block: 1rem;
  }
  .tabela-historico tr + tr { border-top: 1px solid var(--borda); }
  .historico-decisoes .tabela-historico td {
    min-width: 0;
    padding: 0;
    border: 0;
    text-align: left;
    text-wrap: wrap;
    overflow-wrap: anywhere;
  }
  .tabela-historico td::before {
    display: block;
    margin-bottom: .25rem;
    font-size: .75rem;
    font-weight: 600;
    color: var(--tinta-suave);
  }
  .tabela-historico td:nth-child(1)::before { content: 'Início'; }
  .tabela-historico td:nth-child(2)::before { content: 'Profissional'; }
  .tabela-historico td:nth-child(3)::before { content: 'Trajeto'; }
  .tabela-historico td:nth-child(4)::before { content: 'Situação'; }
  .tabela-historico td:nth-child(5)::before { content: 'Duração'; }
  .tabela-historico td:nth-child(6)::before { content: 'Término previsto'; }
  .tabela-historico td:nth-child(7)::before { content: 'Previsto (geral)'; }
  .tabela-historico td:nth-child(8)::before { content: 'Realizado (destino)'; }
  .tabela-historico td:nth-child(9)::before { content: 'Erro (p.p.)'; }
  .tabela-historico td:nth-child(10)::before { content: 'Ações'; }
}
@container (max-width: 44rem) {
  .tabela-historico tr { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@container (max-width: 16rem) {
  .tabela-historico tr { grid-template-columns: 1fr; }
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

  .grid-comparacao {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 1020px) {
  .config { --separacao: var(--recuo); grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .bloco.destino { border-left: 0; border-top: 1px solid var(--linha); padding: var(--espaco-topo) 0 0; }
}

@media (max-width: 600px) {
  .config { --recuo: 10px; --espaco-topo: 10px; }
  .config-topo { gap: 10px; }
  .config-topo .titulo-secao { font-size: 1rem; }
  .config-topo p { font-size: .78rem; }
  .chips-periodo { grid-template-columns: 1fr; gap: 4px; }
  .chip {
    justify-content: flex-start;
    gap: 12px;
    padding: 5px 30px 5px 10px;
    min-height: 37px;
    font-size: .85rem;
    text-align: left;
  }
  .chip span { max-width: none; }
  .chip i { font-size: 1.15rem; }
  .chip[aria-pressed="true"] .selecionado { top: 50%; transform: translateY(-50%); }
  .campo-intervalo { padding-left: 6px; gap: 6px; font-size: .8rem; }
  .campo-intervalo input { padding: 8px; }
  .hint { padding: 6px; gap: 8px; font-size: .78rem; }
}

@media (max-width: 768px) {
  .content-wrapper {
    padding: 16px;
  }

  .acoes-rapidas {
    margin-left: 0;
  }

}
</style>
