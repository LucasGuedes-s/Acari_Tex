/**
 * pdfRelatorioBase.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Base visual ÚNICA dos relatórios de produção em PDF (pdfkit).
 *
 * Extraído do relatório executivo (Services/relatorioProducaoService.js) para
 * que os relatórios separados nasçam com a mesma identidade: mesma paleta,
 * mesmo cabeçalho por página, mesmo padrão de título de seção, cards, tabelas,
 * gráficos de barras/linhas, caixas de nota e rodapé numerado.
 *
 * Nada de regra de negócio aqui: apenas desenho e formatação.
 */

const PDFDocument = require('pdfkit')
const { formatarBR } = require('./producaoCalculos')

// ══════════════════════════════════════════════════════════════════════════════
// PALETA (idêntica ao relatório executivo)
// ══════════════════════════════════════════════════════════════════════════════

const CORES = {
  primaria: '#0D6632',
  primariaEscura: '#084D24',
  primariaMedia: '#198754',
  primariaClara: '#E7F8EF',
  primariaSuave: '#CFEAD9',
  acentoAzul: '#1D4ED8',
  acentoAzulClaro: '#EFF6FF',
  texto: '#052E14',
  textoSecundario: '#334155',
  textoSuave: '#64748B',
  linha: '#CBD5E1',
  linhaSuave: '#E2E8F0',
  branco: '#FFFFFF',
  fundoCard: '#F8FAFC',
  fundoVerdeCard: '#F2FBF6',
  alto: '#0C6B34',
  altoFundo: '#DCFCE7',
  medio: '#92400E',
  medioFundo: '#FEF3C7',
  baixo: '#B91C1C',
  baixoFundo: '#FEE2E2',
  estorno: '#7C2D12',
  estornoFundo: '#FFEDD5',
  // Séries de gráfico
  serie: ['#0D6632', '#1D4ED8', '#C2410C', '#7C3AED', '#0E7490', '#B45309'],
  serieSuave: ['#94A3B8', '#93C5FD', '#FDBA74', '#C4B5FD', '#67E8F9', '#FCD34D'],
}

const LIMIAR_EFICIENCIA_ALTA = 100
const LIMIAR_EFICIENCIA_ATENCAO = 75

// ══════════════════════════════════════════════════════════════════════════════
// FORMATAÇÃO
// ══════════════════════════════════════════════════════════════════════════════

const fmtQtd = v => Number(v || 0).toLocaleString('pt-BR')

const fmtDec = (v, casas = 1) =>
  Number(v || 0).toLocaleString('pt-BR', {
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  })

const fmtPct = (v, casas = 1) =>
  v === null || v === undefined || Number.isNaN(Number(v))
    ? '—'
    : `${Number(v).toLocaleString('pt-BR', {
        minimumFractionDigits: casas,
        maximumFractionDigits: casas,
      })}%`

const fmtMinutos = min => {
  const total = Math.round(Number(min || 0))
  if (total <= 0) return '0 min'
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h === 0) return `${m} min`
  return `${fmtQtd(total)} min (${h}h${String(m).padStart(2, '0')})`
}

const fmtHoras = min => {
  const total = Math.round(Number(min || 0))
  const h = Math.floor(total / 60)
  const m = total % 60
  return `${h}h${String(m).padStart(2, '0')}`
}

const fmtData = valor => (valor ? formatarBR(valor) : '—')

const fmtDataCurta = dataISO => {
  if (!dataISO) return '—'
  const [, mm, dd] = String(dataISO).split('-')
  return dd && mm ? `${dd}/${mm}` : String(dataISO)
}

const DIAS_SEMANA_CURTO = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

const rotuloDiaSemana = dataISO => {
  const d = new Date(`${dataISO}T12:00:00Z`)
  return Number.isNaN(d.getTime()) ? '—' : DIAS_SEMANA_CURTO[d.getUTCDay()]
}

function corEficiencia(valor) {
  if (valor >= LIMIAR_EFICIENCIA_ALTA) return CORES.alto
  if (valor >= LIMIAR_EFICIENCIA_ATENCAO) return CORES.medio
  if (valor > 0) return CORES.baixo
  return CORES.textoSuave
}

function fundoEficiencia(valor) {
  if (valor >= LIMIAR_EFICIENCIA_ALTA) return CORES.altoFundo
  if (valor >= LIMIAR_EFICIENCIA_ATENCAO) return CORES.medioFundo
  if (valor > 0) return CORES.baixoFundo
  return CORES.fundoCard
}

function leituraEficiencia(valor) {
  if (!valor) return 'Sem dados'
  if (valor >= LIMIAR_EFICIENCIA_ALTA) return 'Acima da referência'
  if (valor >= LIMIAR_EFICIENCIA_ATENCAO) return 'Atenção'
  return 'Crítico'
}

// ══════════════════════════════════════════════════════════════════════════════
// RELATÓRIO (fábrica do documento + helpers de desenho)
// ══════════════════════════════════════════════════════════════════════════════

function criarRelatorio({
  titulo,
  numeroParte = null,
  subtitulo = null,
  empresa = 'Linha Tex',
  cnpj = null,
  periodoLabel = '',
  tipoLabel = '',
  emissao = '',
  responsavel = null,
}) {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 56, bottom: 52, left: 40, right: 40 },
    bufferPages: true,
    info: {
      Title: `${titulo} — ${periodoLabel}`,
      Author: empresa || 'Linha Tex',
      Subject: 'Relatório de Produção — Linha Tex',
      Creator: 'Linha Tex · Gestão Industrial',
    },
  })

  const chunks = []
  doc.on('data', chunk => chunks.push(chunk))

  const MARGEM_ESQ = 40
  const MARGEM_TOPO = 56
  const MARGEM_BASE = 52
  const LARGURA = doc.page.width - MARGEM_ESQ * 2
  const ALTURA = doc.page.height

  let y = MARGEM_TOPO

  const concluido = new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)
  })

  // ── Cabeçalho de página ───────────────────────────────────────────────────
  function desenharCabecalho() {
    doc.rect(0, 0, doc.page.width, 30).fill(CORES.primariaEscura)

    doc.font('Helvetica-Bold').fontSize(8.5).fillColor(CORES.branco)
    doc.text('LINHA TEX', MARGEM_ESQ, 10, { width: 120, lineBreak: false })

    doc.font('Helvetica').fontSize(7.8).fillColor(CORES.primariaSuave)
    doc.text(
      `${titulo}  |  ${empresa}${periodoLabel ? `  |  ${periodoLabel}` : ''}`,
      MARGEM_ESQ + 120,
      10.5,
      { width: LARGURA - 120, align: 'right', lineBreak: false }
    )
  }

  function novaPagina() {
    doc.addPage()
    desenharCabecalho()
    y = MARGEM_TOPO
  }

  function precisa(altura) {
    if (y + altura > ALTURA - MARGEM_BASE) {
      novaPagina()
      return true
    }
    return false
  }

  function espaco(altura = 6) {
    y += altura
  }

  // ── Textos ────────────────────────────────────────────────────────────────
  function medir(texto, largura, tamanho, fonte = 'Helvetica') {
    doc.font(fonte).fontSize(tamanho)
    return doc.heightOfString(String(texto ?? ''), { width: largura })
  }

  function cortar(texto, largura) {
    const str = String(texto ?? '')
    if (doc.widthOfString(str) <= largura) return str
    let cortado = str
    while (cortado.length > 1 && doc.widthOfString(`${cortado}…`) > largura) {
      cortado = cortado.slice(0, -1)
    }
    return `${cortado.trimEnd()}…`
  }

  function paragrafo(texto, { tamanho = 8.5, cor = CORES.textoSecundario, negrito = false, lineGap = 1.6 } = {}) {
    const altura = medir(texto, LARGURA, tamanho, negrito ? 'Helvetica-Bold' : 'Helvetica') + 4
    precisa(altura)
    doc
      .font(negrito ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(tamanho)
      .fillColor(cor)
      .text(texto, MARGEM_ESQ, y, { width: LARGURA, lineGap })
    y += altura
  }

  function bullets(itens, { tamanho = 8.2, cor = CORES.textoSecundario } = {}) {
    for (const item of itens) {
      const texto = typeof item === 'string' ? item : `${item.titulo}: ${item.texto}`
      const altura = medir(texto, LARGURA - 14, tamanho) + 3
      precisa(altura)
      doc.circle(MARGEM_ESQ + 2.5, y + 4, 1.6).fill(CORES.primariaMedia)
      doc.font('Helvetica').fontSize(tamanho).fillColor(cor)
      doc.text(texto, MARGEM_ESQ + 12, y, { width: LARGURA - 12, lineGap: 1.2 })
      y += altura
    }
  }

  // ── Cabeçalho do documento (capa compacta) ────────────────────────────────
  function cabecalhoDocumento({ titulo: tituloCapa = null, linhas = [], destaques = [], descricao = null } = {}) {
    // Permite que cada bloco de um documento consolidado traga o próprio título
    // na faixa verde, mesmo compartilhando um único PDF.
    const tituloFaixa = tituloCapa || titulo
    const alturaFaixa = 112
    doc.rect(0, 0, doc.page.width, alturaFaixa).fill(CORES.primariaEscura)
    doc.rect(0, alturaFaixa, doc.page.width, 4).fill(CORES.primariaMedia)

    // Emblema
    doc.roundedRect(MARGEM_ESQ, 24, 34, 34, 6).fill(CORES.branco)
    doc.save()
    doc.lineWidth(1.8).strokeColor(CORES.primaria)
    ;[12, 17, 22].forEach(off => {
      doc.moveTo(MARGEM_ESQ + 8, 24 + off).lineTo(MARGEM_ESQ + 26, 24 + off).stroke()
    })
    doc.lineWidth(1.8).strokeColor(CORES.primariaMedia)
    doc.moveTo(MARGEM_ESQ + 13, 30).lineTo(MARGEM_ESQ + 13, 52).stroke()
    doc.moveTo(MARGEM_ESQ + 21, 30).lineTo(MARGEM_ESQ + 21, 52).stroke()
    doc.restore()

    doc.font('Helvetica').fontSize(8).fillColor(CORES.primariaSuave)
    doc.text(`LINHA TEX  ·  GESTÃO INDUSTRIAL`, MARGEM_ESQ + 44, 27, { width: 260, lineBreak: false })

    doc.font('Helvetica-Bold').fontSize(17).fillColor(CORES.branco)
    doc.text(cortar(tituloFaixa, LARGURA - 44), MARGEM_ESQ + 44, 37, { width: LARGURA - 44, lineBreak: false })

    doc.font('Helvetica').fontSize(8.4).fillColor(CORES.primariaSuave)
    doc.text(
      [tipoLabel, periodoLabel].filter(Boolean).join('  ·  '),
      MARGEM_ESQ + 44,
      59,
      { width: LARGURA - 44, lineBreak: false }
    )

    if (descricao) {
      doc.font('Helvetica').fontSize(7.6).fillColor('#D7EFE1')
      doc.text(descricao, MARGEM_ESQ, 78, { width: LARGURA, lineGap: 1, height: 30, ellipsis: true })
    }

    y = alturaFaixa + 16

    if (linhas.length) {
      const alturaLinha = 18
      const alturaCaixa = 12 + linhas.length * alturaLinha
      precisa(alturaCaixa + 6)

      doc.roundedRect(MARGEM_ESQ, y, LARGURA, alturaCaixa, 5).fill(CORES.fundoCard)
      doc.roundedRect(MARGEM_ESQ, y, LARGURA, alturaCaixa, 5).lineWidth(0.6).stroke(CORES.linha)

      let yLinha = y + 10
      for (const item of linhas) {
        doc.font('Helvetica-Bold').fontSize(7).fillColor(CORES.textoSuave)
        doc.text(String(item.label).toUpperCase(), MARGEM_ESQ + 12, yLinha, {
          width: 150,
          lineBreak: false,
        })

        doc.font('Helvetica-Bold').fontSize(8.4).fillColor(CORES.texto)
        doc.text(String(item.valor ?? '—'), MARGEM_ESQ + 168, yLinha - 0.5, {
          width: LARGURA - 180,
          lineBreak: false,
        })

        yLinha += alturaLinha
      }

      y += alturaCaixa + 10
    }

    if (destaques.length) {
      cards(destaques, { colunas: destaques.length >= 4 ? 4 : destaques.length, destaque: true })
    }
  }

  // ── Título de seção ───────────────────────────────────────────────────────
  function secao(rotulo, tituloSecao, subtituloSecao = null) {
    precisa(subtituloSecao ? 42 : 30)

    doc.roundedRect(MARGEM_ESQ, y, 20, 15, 3).fill(CORES.primaria)
    doc.font('Helvetica-Bold').fontSize(8.6).fillColor(CORES.branco)
    doc.text(String(rotulo).padStart(2, '0'), MARGEM_ESQ, y + 3.6, {
      width: 20,
      align: 'center',
      lineBreak: false,
    })

    doc.font('Helvetica-Bold').fontSize(11.5).fillColor(CORES.texto)
    doc.text(tituloSecao, MARGEM_ESQ + 26, y + 2, { width: LARGURA - 26, lineBreak: false })

    y += 18
    doc
      .moveTo(MARGEM_ESQ, y)
      .lineTo(MARGEM_ESQ + LARGURA, y)
      .lineWidth(0.8)
      .stroke(CORES.primariaSuave)
    y += 5

    if (subtituloSecao) {
      const h = medir(subtituloSecao, LARGURA, 7.6)
      doc.font('Helvetica').fontSize(7.6).fillColor(CORES.textoSuave)
      doc.text(subtituloSecao, MARGEM_ESQ, y, { width: LARGURA, lineGap: 1.2 })
      y += h + 5
    }
  }

  // ── Cards de indicadores ──────────────────────────────────────────────────
  function cards(itens, { colunas = 3, altura = 46, destaque = false } = {}) {
    const gap = 7
    const larg = (LARGURA - gap * (colunas - 1)) / colunas

    for (let i = 0; i < itens.length; i += colunas) {
      precisa(altura + gap)
      const linha = itens.slice(i, i + colunas)

      linha.forEach((card, c) => {
        const x = MARGEM_ESQ + c * (larg + gap)
        const fundo = card.fundo || (destaque ? CORES.fundoVerdeCard : CORES.fundoCard)
        const borda = card.borda || (destaque ? CORES.primariaSuave : CORES.linha)

        doc.roundedRect(x, y, larg, altura, 4).fill(fundo)
        doc.roundedRect(x, y, larg, altura, 4).lineWidth(0.5).stroke(borda)

        doc.font('Helvetica-Bold').fontSize(6.4).fillColor(CORES.textoSuave)
        doc.text(cortar(card.label, larg - 16), x + 8, y + 6, {
          width: larg - 16,
          lineBreak: false,
        })

        doc.font('Helvetica-Bold').fontSize(card.tamanhoValor || 12).fillColor(card.cor || CORES.primaria)
        doc.text(cortar(card.valor, larg - 16), x + 8, y + 16, {
          width: larg - 16,
          lineBreak: false,
        })

        if (card.detalhe) {
          doc.font('Helvetica').fontSize(6.3).fillColor(CORES.textoSecundario)
          doc.text(cortar(card.detalhe, larg - 16), x + 8, y + altura - 12, {
            width: larg - 16,
            lineBreak: false,
          })
        }
      })

      y += altura + gap
    }
  }

  // ── Caixa de nota / destaque textual ──────────────────────────────────────
  function caixa({ titulo: tituloCaixa, texto, cor = CORES.primariaEscura, fundo = CORES.fundoCard, borda = CORES.linha } = {}) {
    const larguraTexto = LARGURA - 20
    const alturaTexto = medir(texto || '', larguraTexto, 7.6) + (tituloCaixa ? 12 : 0)
    const altura = alturaTexto + 14

    precisa(altura + 6)

    doc.roundedRect(MARGEM_ESQ, y, LARGURA, altura, 4).fill(fundo)
    doc.roundedRect(MARGEM_ESQ, y, LARGURA, altura, 4).lineWidth(0.5).stroke(borda)

    let yTexto = y + 7
    if (tituloCaixa) {
      doc.font('Helvetica-Bold').fontSize(8).fillColor(cor)
      doc.text(tituloCaixa, MARGEM_ESQ + 10, yTexto, { width: larguraTexto })
      yTexto += 12
    }

    if (texto) {
      doc.font('Helvetica').fontSize(7.6).fillColor(CORES.textoSecundario)
      doc.text(texto, MARGEM_ESQ + 10, yTexto, { width: larguraTexto, lineGap: 1.4 })
    }

    y += altura + 8
  }

  // ── Tabela paginada ───────────────────────────────────────────────────────
  function normalizarCelula(valor) {
    if (valor && typeof valor === 'object' && !Array.isArray(valor)) {
      return {
        texto: valor.texto ?? '',
        negrito: !!valor.negrito,
        cor: valor.cor || null,
        fundo: valor.fundo || null,
      }
    }
    return { texto: valor ?? '', negrito: false, cor: null, fundo: null }
  }

  const semLinhas = linhas => !linhas || linhas.length === 0

  function tabela({ colunas, linhas, totais = null, alturaLinha = 14, titulo: tituloTabela = null, nota = null }) {
    const soma = colunas.reduce((s, c) => s + c.width, 0)
    const fator = LARGURA / soma
    const cols = colunas.map(c => ({ ...c, width: c.width * fator }))

    if (tituloTabela) {
      precisa(24)
      doc.font('Helvetica-Bold').fontSize(8.4).fillColor(CORES.texto)
      doc.text(tituloTabela, MARGEM_ESQ, y, { width: LARGURA })
      y += 12
    }

    const desenharCabecalho = () => {
      doc.rect(MARGEM_ESQ, y, LARGURA, 16).fill(CORES.primaria)
      let x = MARGEM_ESQ
      cols.forEach(col => {
        doc.font('Helvetica-Bold').fontSize(6.8).fillColor(CORES.branco)
        doc.text(cortar(col.header, col.width - 6), x + 3, y + 5, {
          width: col.width - 6,
          align: col.align || 'left',
          lineBreak: false,
        })
        x += col.width
      })
      y += 16
    }

    precisa(16 + alturaLinha * Math.min(linhas.length || 1, 6))
    desenharCabecalho()

    linhas.forEach((linha, idx) => {
      if (y + alturaLinha > ALTURA - MARGEM_BASE) {
        novaPagina()
        desenharCabecalho()
      }

      const zebra = idx % 2 === 0 ? CORES.branco : CORES.fundoCard
      doc.rect(MARGEM_ESQ, y, LARGURA, alturaLinha).fill(zebra)

      let x = MARGEM_ESQ
      linha.forEach((valor, i) => {
        const col = cols[i]
        const celula = normalizarCelula(valor)
        if (celula.fundo) {
          doc.rect(x, y, col.width, alturaLinha).fill(celula.fundo)
        }
        doc
          .font(celula.negrito ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(6.8)
          .fillColor(celula.cor || CORES.textoSecundario)
        doc.text(cortar(celula.texto, col.width - 6), x + 3, y + (alturaLinha - 7) / 2, {
          width: col.width - 6,
          align: col.align || 'left',
          lineBreak: false,
        })
        x += col.width
      })

      doc
        .moveTo(MARGEM_ESQ, y + alturaLinha)
        .lineTo(MARGEM_ESQ + LARGURA, y + alturaLinha)
        .lineWidth(0.25)
        .stroke(CORES.linhaSuave)

      y += alturaLinha
    })

    if (semLinhas(linhas)) {
      doc.font('Helvetica-Oblique').fontSize(7.4).fillColor(CORES.textoSuave)
      doc.text('Nenhum registro para os critérios informados.', MARGEM_ESQ + 4, y + 5, { width: LARGURA })
      y += 18
    }

    if (totais) {
      if (y + 16 > ALTURA - MARGEM_BASE) {
        novaPagina()
        desenharCabecalho()
      }
      doc.rect(MARGEM_ESQ, y, LARGURA, 16).fill(CORES.primariaClara)
      let x = MARGEM_ESQ
      totais.forEach((valor, i) => {
        const col = cols[i]
        const celula = normalizarCelula(valor)
        doc.font('Helvetica-Bold').fontSize(6.8).fillColor(celula.cor || CORES.primariaEscura)
        doc.text(cortar(celula.texto, col.width - 6), x + 3, y + 5, {
          width: col.width - 6,
          align: col.align || 'left',
          lineBreak: false,
        })
        x += col.width
      })
      y += 16
    }

    if (nota) {
      y += 4
      doc.font('Helvetica').fontSize(6.8).fillColor(CORES.textoSuave)
      const h = medir(nota, LARGURA, 6.8)
      precisa(h + 4)
      doc.text(nota, MARGEM_ESQ, y, { width: LARGURA, lineGap: 1 })
      y += h + 2
    }

    y += 8
  }

  // ── Gráfico de barras (agrupadas) ─────────────────────────────────────────
  function graficoBarras({
    titulo: tituloGrafico,
    categorias = [],
    series = [],
    altura = 140,
    casasDecimais = 0,
    sufixo = '',
    mostrarValores = null,
  }) {
    if (!categorias.length || !series.length) return

    const alturaCaixa = altura
    precisa(alturaCaixa + 24)

    doc.roundedRect(MARGEM_ESQ, y, LARGURA, alturaCaixa, 4).fill(CORES.fundoCard)
    doc.roundedRect(MARGEM_ESQ, y, LARGURA, alturaCaixa, 4).lineWidth(0.4).stroke(CORES.linha)

    doc.font('Helvetica-Bold').fontSize(7.8).fillColor(CORES.texto)
    doc.text(tituloGrafico || '', MARGEM_ESQ + 10, y + 7, { width: LARGURA - 200, lineBreak: false })

    // Legenda
    let legendaX = MARGEM_ESQ + LARGURA - 10
    ;[...series].reverse().forEach(serie => {
      const larguraRotulo = doc.font('Helvetica').fontSize(6.4).widthOfString(serie.label)
      legendaX -= larguraRotulo + 14
      doc.rect(legendaX, y + 9, 7, 7).fill(serie.cor)
      doc.font('Helvetica').fontSize(6.4).fillColor(CORES.textoSecundario)
      doc.text(serie.label, legendaX + 10, y + 9, { lineBreak: false })
      legendaX -= 8
    })

    const plotX = MARGEM_ESQ + 34
    const plotY = y + 24
    const plotW = LARGURA - 68
    const plotH = alturaCaixa - 52

    const valores = categorias.flatMap(c => c.valores.map(v => Number(v) || 0))
    const maxValor = Math.max(1, ...valores)
    const maxEscala = maxValor * 1.12

    for (let g = 0; g <= 4; g++) {
      const gy = plotY + (plotH * g) / 4
      doc
        .moveTo(plotX, gy)
        .lineTo(plotX + plotW, gy)
        .lineWidth(0.3)
        .stroke(CORES.linha)

      const val = maxEscala * (1 - g / 4)
      doc.font('Helvetica').fontSize(5.8).fillColor(CORES.textoSuave)
      doc.text(
        `${Number(val).toLocaleString('pt-BR', {
          minimumFractionDigits: casasDecimais,
          maximumFractionDigits: casasDecimais,
        })}${sufixo}`,
        MARGEM_ESQ + 3,
        gy - 3,
        { width: 29, align: 'right', lineBreak: false }
      )
    }

    const slot = plotW / categorias.length
    const grupoW = Math.min(slot * 0.7, 26)
    const barraW = grupoW / series.length

    categorias.forEach((cat, idx) => {
      const base = plotX + idx * slot + (slot - grupoW) / 2

      cat.valores.forEach((valor, s) => {
        const v = Number(valor) || 0
        if (v <= 0) return
        const h = Math.min(plotH, (v / maxEscala) * plotH)
        const cor = series[s]?.cor || CORES.primaria
        doc.rect(base + s * barraW, plotY + plotH - h, Math.max(2, barraW - 0.8), h).fill(cor)
      })

      const rotulo = cat.label || ''
      const mostrar =
        mostrarValores !== null ? mostrarValores : categorias.length <= 18
      if (mostrar || idx % Math.ceil(categorias.length / 12) === 0) {
        doc.font('Helvetica').fontSize(5.6).fillColor(CORES.textoSuave)
        doc.text(rotulo, plotX + idx * slot - 4, plotY + plotH + 4, {
          width: slot + 8,
          align: 'center',
          lineBreak: false,
        })
      }
    })

    y += alturaCaixa + 10
  }

  // ── Gráfico de linhas (multi-série) ───────────────────────────────────────
  function graficoLinhas({
    titulo: tituloGrafico,
    categorias = [],
    series = [],
    altura = 140,
    maxOverride = null,
    sufixo = '%',
  }) {
    if (!categorias.length || !series.length) return

    const alturaCaixa = altura
    precisa(alturaCaixa + 24)

    doc.roundedRect(MARGEM_ESQ, y, LARGURA, alturaCaixa, 4).fill(CORES.fundoCard)
    doc.roundedRect(MARGEM_ESQ, y, LARGURA, alturaCaixa, 4).lineWidth(0.4).stroke(CORES.linha)

    doc.font('Helvetica-Bold').fontSize(7.8).fillColor(CORES.texto)
    doc.text(tituloGrafico || '', MARGEM_ESQ + 10, y + 7, { width: LARGURA - 220, lineBreak: false })

    let legendaX = MARGEM_ESQ + LARGURA - 10
    ;[...series].reverse().forEach(serie => {
      const larguraRotulo = doc.font('Helvetica').fontSize(6.2).widthOfString(serie.label)
      legendaX -= larguraRotulo + 13
      doc
        .moveTo(legendaX, y + 12)
        .lineTo(legendaX + 8, y + 12)
        .lineWidth(1.4)
        .stroke(serie.cor)
      doc.circle(legendaX + 4, y + 12, 1.6).fill(serie.cor)
      doc.font('Helvetica').fontSize(6.2).fillColor(CORES.textoSecundario)
      doc.text(serie.label, legendaX + 10, y + 9, { lineBreak: false })
      legendaX -= 6
    })

    const plotX = MARGEM_ESQ + 34
    const plotY = y + 24
    const plotW = LARGURA - 68
    const plotH = alturaCaixa - 52

    const todos = series.flatMap(s => s.valores.map(v => Number(v) || 0))
    const maxValor = Math.max(1, ...todos)
    const maxEscala = maxOverride || Math.ceil(maxValor / 20) * 20 || 20

    for (let g = 0; g <= 4; g++) {
      const gy = plotY + (plotH * g) / 4
      doc
        .moveTo(plotX, gy)
        .lineTo(plotX + plotW, gy)
        .lineWidth(0.3)
        .stroke(CORES.linha)

      doc.font('Helvetica').fontSize(5.8).fillColor(CORES.textoSuave)
      doc.text(`${Math.round(maxEscala * (1 - g / 4))}${sufixo}`, MARGEM_ESQ + 3, gy - 3, {
        width: 29,
        align: 'right',
        lineBreak: false,
      })
    }

    const slot = categorias.length > 1 ? plotW / (categorias.length - 1) : plotW

    series.forEach(serie => {
      doc.save()
      doc.strokeColor(serie.cor).lineWidth(1.4)
      let iniciado = false
      serie.valores.forEach((valor, idx) => {
        const v = Math.min(Number(valor) || 0, maxEscala)
        const px = plotX + idx * slot
        const py = plotY + plotH - (v / maxEscala) * plotH
        if (!iniciado) {
          doc.moveTo(px, py)
          iniciado = true
        } else {
          doc.lineTo(px, py)
        }
      })
      doc.stroke()
      doc.restore()

      serie.valores.forEach((valor, idx) => {
        const v = Math.min(Number(valor) || 0, maxEscala)
        const px = plotX + idx * slot
        const py = plotY + plotH - (v / maxEscala) * plotH
        doc.circle(px, py, 1.5).fill(serie.cor)
      })
    })

    categorias.forEach((rotulo, idx) => {
      const mostrar = categorias.length <= 16 || idx % Math.ceil(categorias.length / 12) === 0
      if (!mostrar) return
      doc.font('Helvetica').fontSize(5.6).fillColor(CORES.textoSuave)
      doc.text(rotulo, plotX + idx * slot - 10, plotY + plotH + 4, {
        width: 24,
        align: 'center',
        lineBreak: false,
      })
    })

    y += alturaCaixa + 10
  }

  // ── Rodapé em todas as páginas ────────────────────────────────────────────
  function fechar() {
    const range = doc.bufferedPageRange()

    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(range.start + i)

      // O rodapé é desenhado abaixo da margem inferior: zerar a margem evita que
      // o pdfkit crie uma página nova ao posicionar o texto.
      doc.page.margins.bottom = 0

      const yRodape = doc.page.height - 34

      doc
        .moveTo(MARGEM_ESQ, yRodape - 6)
        .lineTo(MARGEM_ESQ + LARGURA, yRodape - 6)
        .lineWidth(0.4)
        .stroke(CORES.linhaSuave)

      doc.font('Helvetica-Bold').fontSize(6.6).fillColor(CORES.primaria)
      doc.text('LINHA TEX · RELATÓRIO DE PRODUÇÃO', MARGEM_ESQ, yRodape, {
        width: 220,
        lineBreak: false,
      })

      doc.font('Helvetica').fontSize(6.4).fillColor(CORES.textoSuave)
      doc.text(
        `${periodoLabel}${responsavel ? `  ·  Emitido por ${responsavel}` : ''}${emissao ? `  ·  ${emissao}` : ''}`,
        MARGEM_ESQ + 220,
        yRodape,
        { width: LARGURA - 300, align: 'right', lineBreak: false }
      )

      doc.font('Helvetica-Bold').fontSize(6.6).fillColor(CORES.primaria)
      doc.text(`${i + 1} / ${range.count}`, MARGEM_ESQ + LARGURA - 60, yRodape, {
        width: 60,
        align: 'right',
        lineBreak: false,
      })
    }

    doc.end()
    return concluido
  }

  desenharCabecalho()

  return {
    doc,
    COR: CORES,
    LARGURA,
    get y() {
      return y
    },
    cabecalhoDocumento,
    secao,
    cards,
    caixa,
    tabela,
    graficoBarras,
    graficoLinhas,
    paragrafo,
    bullets,
    espaco,
    novaPagina,
    precisa,
    fechar,
  }
}

module.exports = {
  CORES,
  LIMIAR_EFICIENCIA_ALTA,
  LIMIAR_EFICIENCIA_ATENCAO,
  corEficiencia,
  fundoEficiencia,
  leituraEficiencia,
  fmtQtd,
  fmtDec,
  fmtPct,
  fmtMinutos,
  fmtHoras,
  fmtData,
  fmtDataCurta,
  rotuloDiaSemana,
  criarRelatorio,
}
