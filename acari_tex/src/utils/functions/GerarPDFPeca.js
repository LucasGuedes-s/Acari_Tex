/* eslint-disable */
import { jsPDF } from "jspdf";
import Chart from "chart.js/auto";
import {
  RL,
  RL_HEX,
  carregarLogo,
  desenharCabecalho,
  desenharTituloSecao,
  desenharTabela,
  desenharRodape,
} from "./relatorioPadrao";

export async function exportarProducaoPDF(pecaDetalhes) {
  if (!pecaDetalhes || typeof pecaDetalhes !== "object") return;

  const safeText = (t) => (t !== null && t !== undefined && t !== "" ? String(t) : "—");
  const formatarData = (data) =>
    data ? new Date(data).toLocaleDateString("pt-BR") : "—";

  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const logo = await carregarLogo();
  const emitidoEm = new Date().toLocaleString("pt-BR");

  const identificacaoOp = pecaDetalhes.id_da_op
    ? `OP-${safeText(pecaDetalhes.id_da_op)}`
    : safeText(pecaDetalhes.descricao);

  const subtitulo = pecaDetalhes.id_da_op
    ? `OP #${safeText(pecaDetalhes.id_da_op)} · ${safeText(pecaDetalhes.descricao)}`
    : safeText(pecaDetalhes.descricao);

  const cabecalho = () =>
    desenharCabecalho(doc, { titulo: "Ficha da OP", subtitulo, emitidoEm, logo });

  cabecalho();
  let y = RL.cabecalho + 12;

  const alturaPagina = doc.internal.pageSize.getHeight();
  const garantirEspaco = (altura) => {
    if (y + altura > alturaPagina - RL.rodape - 6) {
      doc.addPage();
      cabecalho();
      y = RL.cabecalho + 12;
    }
  };

  // ── Informações gerais ────────────────────────────────────────────────
  garantirEspaco(70);
  y = desenharTituloSecao(doc, "Informações gerais", y);
  y =
    desenharTabela(doc, {
      head: ["Campo", "Valor"],
      body: [
        ["Status", safeText(pecaDetalhes.status)],
        ["Quantidade total", safeText(pecaDetalhes.quantidade_pecas)],
        ["Total produzido", safeText(pecaDetalhes.totalProduzido)],
        ["Saldo restante", safeText(pecaDetalhes.saldo)],
        ["Pedido por", safeText(pecaDetalhes.pedido_por)],
        ["Data do pedido", formatarData(pecaDetalhes.data_do_pedido)],
        ["Data de entrega", formatarData(pecaDetalhes.data_de_entrega)],
      ],
      startY: y,
      columnStyles: { 0: { cellWidth: 60, fontStyle: "bold" } },
      didDrawPage: cabecalho,
    }) + 12;

  // ── Dados para os gráficos ────────────────────────────────────────────
  const producaoPorEtapa = Object.entries(pecaDetalhes.producaoPorEtapa || {}).map(
    ([etapa, registros]) => ({
      etapa,
      total: registros.reduce((s, r) => s + (Number(r.quantidade) || 0), 0),
    })
  );

  const funcMap = {};
  Object.values(pecaDetalhes.producaoPorEtapa || {}).forEach((regs) =>
    regs.forEach((r) => {
      if (!r.funcionario) return;
      funcMap[r.funcionario] =
        (funcMap[r.funcionario] || 0) + (Number(r.quantidade) || 0);
    })
  );
  const producaoPorFuncionario = Object.entries(funcMap).map(([nome, total]) => ({
    nome,
    total,
  }));

  const gerarGrafico = (titulo, labels, valores, tipo = "bar") =>
    new Promise((resolve) => {
      const canvas = document.createElement("canvas");
      canvas.width = 700;
      canvas.height = 350;
      const ctx = canvas.getContext("2d");

      new Chart(ctx, {
        type: tipo,
        data: {
          labels,
          datasets: [
            {
              label: titulo,
              data: valores,
              backgroundColor: RL_HEX.serie,
              borderColor: RL_HEX.primariaEscura,
              borderWidth: 1.5,
            },
          ],
        },
        options: {
          responsive: false,
          animation: false,
          plugins: {
            legend: { display: tipo !== "bar", position: "bottom" },
            title: {
              display: true,
              text: titulo,
              color: RL_HEX.primaria,
              font: { size: 16, weight: "bold" },
            },
          },
          scales: tipo === "bar" ? { y: { beginAtZero: true } } : {},
        },
      });

      setTimeout(() => resolve(canvas.toDataURL("image/png")), 250);
    });

  // ── Produção por etapa ────────────────────────────────────────────────
  if (producaoPorEtapa.length > 0) {
    const grafico = await gerarGrafico(
      "Total produzido por etapa",
      producaoPorEtapa.map((e) => e.etapa),
      producaoPorEtapa.map((e) => e.total)
    );

    garantirEspaco(105);
    y = desenharTituloSecao(doc, "Produção por etapa", y);
    doc.addImage(grafico, "PNG", RL.margem, y, 180, 85);
    y += 93;
  }

  // ── Produção por funcionário ──────────────────────────────────────────
  if (producaoPorFuncionario.length > 0) {
    const grafico = await gerarGrafico(
      "Produção por funcionário",
      producaoPorFuncionario.map((f) => f.nome),
      producaoPorFuncionario.map((f) => f.total)
    );

    garantirEspaco(105);
    y = desenharTituloSecao(doc, "Produção por funcionário", y);
    doc.addImage(grafico, "PNG", RL.margem, y, 180, 85);
    y += 93;
  }

  // ── Etapas da peça ────────────────────────────────────────────────────
  if (pecaDetalhes.pecasEtapas && pecaDetalhes.pecasEtapas.length) {
    garantirEspaco(40);
    y = desenharTituloSecao(doc, "Etapas da peça", y);
    desenharTabela(doc, {
      head: ["Nº", "Etapa", "Tempo padrão"],
      body: pecaDetalhes.pecasEtapas.map((et, i) => [
        i + 1,
        safeText(et.descricao),
        et.tempo_padrao !== null && et.tempo_padrao !== undefined
          ? `${Number(et.tempo_padrao).toFixed(2)} min`
          : "—",
      ]),
      startY: y,
      columnStyles: {
        0: { cellWidth: 18, halign: "center" },
        2: { cellWidth: 45, halign: "center" },
      },
      didDrawPage: cabecalho,
    });
  }

  desenharRodape(doc, { emitidoEm });

  doc.save(`LinhaTex_Ficha-${identificacaoOp}.pdf`);
}
