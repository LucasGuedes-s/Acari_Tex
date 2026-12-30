import { jsPDF } from 'jspdf'
import {
  RL, larguraUtil, carregarLogo, desenharCabecalho, desenharTituloSecao,
  desenharTabela, desenharRodape,
} from './relatorioPadrao'

function desenharIndicadores(doc, indicadores, y) {
  const intervalo = 3
  const largura = (larguraUtil() - intervalo * (indicadores.length - 1)) / indicadores.length
  indicadores.forEach(([rotulo, valor], i) => {
    const x = RL.margem + i * (largura + intervalo)
    doc.setFillColor(...RL.cor.fundo)
    doc.setDrawColor(...RL.cor.linha)
    doc.roundedRect(x, y, largura, 19, 1.5, 1.5, 'FD')
    doc.setTextColor(...RL.cor.textoSecundario)
    doc.setFont('helvetica', 'bold').setFontSize(7)
    doc.text(rotulo.toUpperCase(), x + 3, y + 6)
    doc.setTextColor(...RL.cor.primariaEscura)
    doc.setFontSize(14)
    doc.text(valor, x + 3, y + 14)
  })
  return y + 26
}

export async function gerarPDFRecomendacao({ geradoEm, indicadores, detalhes, aviso, projecao, troca, explicacao }) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const emitidoEm = new Date().toLocaleString('pt-BR')
  const logo = await carregarLogo()
  const topo = RL.cabecalho + 7
  const limite = RL.pagina.altura - RL.rodape - 6
  const titulo = aviso ? 'Simulação de realocação' : 'Recomendação de realocação'
  doc.setProperties({ title: titulo, author: 'Linha Tex' })
  let y = desenharIndicadores(doc, indicadores, topo)

  function reservar(altura) {
    if (y + altura > limite) {
      doc.addPage()
      y = topo
    }
  }

  function secao(nome, head, body, columnStyles) {
    reservar(35)
    const startY = desenharTituloSecao(doc, nome, y)
    y = desenharTabela(doc, { head, body, columnStyles, startY }) + 5
  }

  const rotulos = { 0: { cellWidth: 74, fontStyle: 'bold' } }
  secao(aviso ? 'Simulação' : 'Realocação sugerida', ['Campo', 'Valor'],
    aviso ? [['Aviso', aviso], ...detalhes] : detalhes, rotulos)
  secao('Projeção de produção', ['Indicador', 'Resultado'], projecao, rotulos)
  if (troca?.movimentos?.length) {
    secao('Troca recomendada', ['Campo', 'Valor'], [
      ['Tipo', troca.tipo],
      ...troca.movimentos,
      ['Ganho previsto', troca.ganho],
      ...(troca.mensagem ? [['Resumo', troca.mensagem]] : []),
    ], rotulos)
  }

  if (explicacao?.opcoes?.length) {
    secao('Opções da IA', ['Profissional', 'Trajeto', 'Min', 'Ganho (p.p.)', 'Motivo'],
      explicacao.opcoes.map(o => [o.funcionario, `${o.origem} para ${o.destino}`, o.minutos,
        typeof o.ganho === 'number' ? o.ganho.toLocaleString('pt-BR') : o.ganho, o.motivo]),
      { 0: { cellWidth: 34 }, 1: { cellWidth: 44 }, 2: { cellWidth: 14 }, 3: { cellWidth: 25 } })
  }
  if (explicacao?.texto) {
    reservar(21)
    y = desenharTituloSecao(doc, 'Explicação da IA', y)
    doc.setFont('helvetica', 'normal').setFontSize(9)
    doc.setTextColor(...RL.cor.textoSecundario)
    for (const linha of doc.splitTextToSize(explicacao.texto, larguraUtil())) {
      reservar(5)
      doc.text(linha, RL.margem, y + 3)
      y += 5
    }
  }

  for (let pagina = 1; pagina <= doc.getNumberOfPages(); pagina++) {
    doc.setPage(pagina)
    desenharCabecalho(doc, { titulo, subtitulo: `Inteligência Produtiva • Análise de ${geradoEm}`, emitidoEm, logo })
  }
  desenharRodape(doc, { emitidoEm })
  doc.save('inteligencia-produtiva.pdf')
}
