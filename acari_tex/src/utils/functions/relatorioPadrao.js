/**
 * relatorioPadrao.js
 * ─────────────────────────────────────────────────────────────────────────
 * Estilo único dos relatórios em PDF do Linha Tex.
 *
 * Todos os relatórios (executivo, situação das OPs, ficha da OP, mapa do dia
 * e OPs selecionadas) passam por esta base, para que compartilhem:
 *
 *   • a mesma paleta (verde #0D6632 / #084D24, texto, linhas e fundos);
 *   • a mesma faixa de cabeçalho com a marca, título, subtítulo e emissão;
 *   • o mesmo título de seção (barra verde + texto em negrito);
 *   • a mesma tabela (cabeçalho verde, linhas zebradas, margens iguais);
 *   • o mesmo rodapé (linha fina, "Linha Tex • … • Emitido em …", página X de Y).
 *
 * Nenhuma regra de cálculo vive aqui — só desenho.
 */

import autoTable from 'jspdf-autotable'
import logoUrl from '@/assets/Logo.png'

export const RL = {
  pagina: { largura: 210, altura: 297 }, // A4 em mm
  margem: 14,
  cabecalho: 32,
  rodape: 16,
  cor: {
    primaria: [13, 102, 50], // #0D6632
    primariaEscura: [8, 77, 36], // #084D24
    primariaMedia: [25, 135, 84], // #198754
    primariaClara: [231, 248, 239], // #E7F8EF
    texto: [5, 46, 20],
    textoSecundario: [51, 65, 85],
    textoSuave: [100, 143, 115],
    linha: [220, 238, 227],
    linhaSuave: [226, 232, 240],
    fundo: [247, 252, 249],
    branco: [255, 255, 255],
  },
}

/** Cores em hexadecimal, para gráficos (Chart.js). */
export const RL_HEX = {
  primaria: '#0D6632',
  primariaEscura: '#084D24',
  primariaMedia: '#198754',
  clara: '#E7F8EF',
  texto: '#052E14',
  textoSuave: '#648F73',
  serie: ['#0D6632', '#198754', '#25754E', '#2D8A5C', '#379F6A', '#40B57A'],
}

export const larguraUtil = () => RL.pagina.largura - RL.margem * 2

let logoCache

/** Logo da marca como dataURL (com a proporção), carregada uma única vez. */
export async function carregarLogo() {
  if (logoCache !== undefined) return logoCache

  logoCache = null

  try {
    logoCache = await new Promise((resolve, reject) => {
      const img = new Image()
      img.crossOrigin = 'Anonymous'
      img.onload = () => {
        const canvas = document.createElement('canvas')
        canvas.width = img.width
        canvas.height = img.height
        canvas.getContext('2d').drawImage(img, 0, 0)
        resolve({
          src: canvas.toDataURL('image/png'),
          proporcao: img.height > 0 ? img.width / img.height : 1,
        })
      }
      img.onerror = reject
      img.src = logoUrl
    })
  } catch (erro) {
    logoCache = null
  }

  return logoCache
}

/** Faixa verde de cabeçalho. Repetida em todas as páginas dos relatórios. */
export function desenharCabecalho(doc, { titulo, subtitulo = null, emitidoEm = null, logo = null }) {
  const { largura } = RL.pagina

  doc.setFillColor(...RL.cor.primariaEscura)
  doc.rect(0, 0, largura, RL.cabecalho, 'F')
  doc.setFillColor(...RL.cor.primaria)
  doc.rect(0, RL.cabecalho, largura, 1.2, 'F')

  let x = RL.margem

  if (logo && logo.src) {
    const alturaLogo = 15
    const larguraLogo = Math.min(38, alturaLogo * (logo.proporcao || 1))
    doc.addImage(logo.src, 'PNG', RL.margem, (RL.cabecalho - alturaLogo) / 2, larguraLogo, alturaLogo)
    x += larguraLogo + 6
  }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(15)
  doc.setTextColor(...RL.cor.branco)
  doc.text(titulo, x, 15, { maxWidth: largura - x - RL.margem - 32 })

  if (subtitulo) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(...RL.cor.primariaClara)
    doc.text(subtitulo, x, 23, { maxWidth: largura - x - RL.margem - 40 })
  }

  if (emitidoEm) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(...RL.cor.primariaClara)
    doc.text(`Emitido em ${emitidoEm}`, largura - RL.margem, 15, { align: 'right' })
  }
}

/** Título de seção: barra verde + texto em negrito. Retorna o Y seguinte. */
export function desenharTituloSecao(doc, titulo, y) {
  doc.setFillColor(...RL.cor.primaria)
  doc.rect(RL.margem, y, 2.2, 6.5, 'F')

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12.5)
  doc.setTextColor(...RL.cor.texto)
  doc.text(titulo, RL.margem + 6, y + 5.5, { maxWidth: larguraUtil() - 6 })

  return y + 11
}

/**
 * Tabela padrão. Devolve o Y final para continuar o conteúdo abaixo dela.
 * `didDrawPage` recebe o cabeçalho de volta quando a tabela quebra de página.
 */
export function desenharTabela(
  doc,
  { head, body, startY, fontSize = 8.5, columnStyles = {}, didDrawPage = null }
) {
  autoTable(doc, {
    startY,
    head: [head],
    body,
    margin: {
      left: RL.margem,
      right: RL.margem,
      top: RL.cabecalho + 6,
      bottom: RL.rodape + 6,
    },
    theme: 'striped',
    styles: {
      font: 'helvetica',
      fontSize,
      cellPadding: 2.6,
      textColor: RL.cor.textoSecundario,
      lineColor: RL.cor.linha,
      lineWidth: 0.1,
    },
    headStyles: {
      fillColor: RL.cor.primaria,
      textColor: RL.cor.branco,
      fontStyle: 'bold',
      fontSize,
    },
    alternateRowStyles: { fillColor: RL.cor.fundo },
    columnStyles,
    ...(didDrawPage ? { didDrawPage: () => didDrawPage() } : {}),
  })

  return doc.lastAutoTable.finalY
}

/** Rodapé padrão em todas as páginas: emissão à esquerda, numeração à direita. */
export function desenharRodape(doc, { emitidoEm = null, empresa = null } = {}) {
  const total = doc.internal.getNumberOfPages()
  const { largura, altura } = RL.pagina

  const texto = ['Linha Tex', empresa, emitidoEm ? `Emitido em ${emitidoEm}` : null]
    .filter(Boolean)
    .join(' • ')

  for (let pagina = 1; pagina <= total; pagina++) {
    doc.setPage(pagina)

    doc.setDrawColor(...RL.cor.linha)
    doc.setLineWidth(0.4)
    doc.line(RL.margem, altura - 14, largura - RL.margem, altura - 14)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(...RL.cor.textoSuave)
    doc.text(texto, RL.margem, altura - 8)
    doc.text(`Página ${pagina} de ${total}`, largura - RL.margem, altura - 8, { align: 'right' })
  }
}
