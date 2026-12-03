/* eslint-disable */
import { jsPDF } from 'jspdf'
import Chart from 'chart.js/auto'
import {
  RL,
  carregarLogo,
  desenharCabecalho,
  desenharTituloSecao,
  desenharTabela,
  desenharRodape,
} from './relatorioPadrao'

// 🔹 Gráfico de pizza para cada etapa (meta × produzido)
function gerarGraficoPizzaEtapa(etapa, meta, produzido) {
  const canvas = document.createElement('canvas')
  canvas.width = 300
  canvas.height = 300

  const ctx = canvas.getContext('2d')

  const chart = new Chart(ctx, {
    type: 'pie',
    data: {
      labels: ['Meta', 'Produzido'],
      datasets: [
        {
          data: [meta, produzido],
          backgroundColor: ['rgba(13,102,50,0.35)', 'rgba(13,102,50,1)'],
        },
      ],
    },
    options: {
      responsive: false,
      animation: false,
      plugins: {
        title: {
          display: true,
          text: etapa,
          color: '#0D6632',
          font: { size: 11 },
        },
        legend: {
          position: 'bottom',
          labels: { boxWidth: 12, font: { size: 8 } },
        },
      },
    },
  })

  const image = canvas.toDataURL('image/png', 1.0)
  chart.destroy()
  return image
}

function prepararGraficoEtapas(op) {
  const mapa = {}

  ;(op.etapas || []).forEach(e => {
    mapa[e.etapa?.descricao] = {
      meta: e.quantidade_meta || 0,
      produzido: 0,
    }
  })

  ;(op.producao_peca || []).forEach(p => {
    const nome = p.producao_etapa?.descricao
    if (mapa[nome]) {
      mapa[nome].produzido += Number(p.quantidade_pecas) || 0
    }
  })

  return mapa
}

function formatarDataHora(dataHora) {
  if (!dataHora) return '-'
  const d = new Date(dataHora)
  const dia = String(d.getDate()).padStart(2, '0')
  const mes = String(d.getMonth() + 1).padStart(2, '0')
  const ano = d.getFullYear()
  return `${dia}/${mes}/${ano}`
}

export async function gerarPdfOPs(ops) {
  if (!Array.isArray(ops) || !ops.length) return

  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const logo = await carregarLogo()
  const emitidoEm = new Date().toLocaleString('pt-BR')

  const cabecalho = () =>
    desenharCabecalho(doc, {
      titulo: 'Relatório de OPs selecionadas',
      subtitulo: `${ops.length} ordem(ns) de produção`,
      emitidoEm,
      logo,
    })

  ops.forEach((op, index) => {
    if (index > 0) doc.addPage()
    cabecalho()

    let y = RL.cabecalho + 12

    const garantirEspaco = altura => {
      if (y + altura > RL.pagina.altura - RL.rodape - 6) {
        doc.addPage()
        cabecalho()
        y = RL.cabecalho + 12
      }
    }

    // ── Identificação da OP ────────────────────────────────────────────
    y = desenharTituloSecao(
      doc,
      `OP #${op.id_da_op ?? '—'} · ${op.descricao || 'Sem descrição'}`,
      y
    )

    y =
      desenharTabela(doc, {
        head: ['Campo', 'Valor'],
        body: [
          ['OP', String(op.id_da_op ?? '—')],
          ['Estabelecimento', op.Estabelecimento?.nome || '—'],
          ['Quantidade prevista', String(op.quantidade_pecas ?? '—')],
          ['Peça final', op.Estabelecimento?.peca_final || '—'],
        ],
        startY: y,
        columnStyles: { 0: { cellWidth: 60, fontStyle: 'bold' } },
        didDrawPage: cabecalho,
      }) + 12

    // ── Produzido × meta por etapa ─────────────────────────────────────
    const etapas = prepararGraficoEtapas(op)
    const chavesEtapas = Object.keys(etapas)

    if (chavesEtapas.length) {
      garantirEspaco(90)
      y = desenharTituloSecao(doc, 'Produzido × meta por etapa', y)

      let coluna = 0
      for (const etapa of chavesEtapas) {
        const valores = etapas[etapa]
        const imagem = gerarGraficoPizzaEtapa(etapa, valores.meta, valores.produzido)
        const x = coluna === 0 ? RL.margem : RL.margem + 96

        garantirEspaco(70)
        doc.addImage(imagem, 'PNG', x, y, 88, 66)

        if (coluna === 1) {
          y += 71
          coluna = 0
        } else {
          coluna = 1
        }
      }

      if (coluna === 1) y += 71
      y += 4
    }

    // ── Detalhes da produção ───────────────────────────────────────────
    garantirEspaco(45)
    y = desenharTituloSecao(doc, 'Detalhes da produção', y)

    desenharTabela(doc, {
      head: ['Funcionário', 'Etapa', 'Qtd.', 'Data/hora'],
      body: (op.producao_peca || []).map(p => [
        p.producao_funcionario?.nome || 'Desconhecido',
        p.producao_etapa?.descricao || '—',
        String(p.quantidade_pecas ?? '—'),
        `${formatarDataHora(p.data_inicio)} ${p.hora_registro || ''}`.trim(),
      ]),
      startY: y,
      fontSize: 7.5,
      columnStyles: {
        2: { cellWidth: 20, halign: 'center' },
        3: { cellWidth: 40, halign: 'right' },
      },
      didDrawPage: cabecalho,
    })
  })

  desenharRodape(doc, { emitidoEm })

  doc.save('LinhaTex_OPs-selecionadas.pdf')
}
