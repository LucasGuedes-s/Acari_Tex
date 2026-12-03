import { jsPDF } from "jspdf";
import {
  RL,
  carregarLogo,
  desenharCabecalho,
  desenharTituloSecao,
  desenharTabela,
  desenharRodape,
} from "./relatorioPadrao";

// Função para formatar o status
function formatarStatus(status) {
  const map = {
    nao_iniciado: "Não Iniciado",
    em_progresso: "Em Progresso",
    coleta: "Aguardando Coleta",
    finalizado: "Finalizado",
    pendente: "Pendente",
    cancelado: "Cancelado",
  };
  return map[status] || status;
}

export async function gerarPDF(
  dadosPorStatus,
  titulo = "Situação das OPs",
  nomeArquivo = null
) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const logo = await carregarLogo();
  const emitidoEm = new Date().toLocaleString("pt-BR");

  const secoes = Object.entries(dadosPorStatus || {}).filter(
    ([, lista]) => Array.isArray(lista) && lista.length > 0
  );

  const totalOps = secoes.reduce((soma, [, lista]) => soma + lista.length, 0);

  const cabecalho = () =>
    desenharCabecalho(doc, {
      titulo,
      subtitulo: `${totalOps} ordem(ns) de produção`,
      emitidoEm,
      logo,
    });

  cabecalho();

  let y = RL.cabecalho + 12;

  if (!secoes.length) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(...RL.cor.textoSuave);
    doc.text("Nenhuma ordem de produção encontrada.", RL.margem, y);
  }

  for (const [status, lista] of secoes) {
    // Garante espaço para o título da seção e o cabeçalho da tabela.
    if (y > RL.pagina.altura - RL.rodape - 45) {
      doc.addPage();
      cabecalho();
      y = RL.cabecalho + 12;
    }

    const statusFormatado = formatarStatus(status);

    y = desenharTituloSecao(doc, statusFormatado.toUpperCase(), y);

    y =
      desenharTabela(doc, {
        head: ["ID OP", "Descrição", "Qtd. peças", "Status"],
        body: lista.map((p) => [
          p.id_da_op ?? "—",
          p.descricao || "—",
          p.quantidade_pecas ?? 0,
          formatarStatus(p.status || status),
        ]),
        startY: y,
        columnStyles: {
          0: { halign: "center", cellWidth: 22 },
          2: { halign: "center", cellWidth: 26 },
          3: { halign: "center", cellWidth: 36 },
        },
        didDrawPage: cabecalho,
      }) + 12;
  }

  desenharRodape(doc, { emitidoEm });

  doc.save(nomeArquivo || `${titulo}.pdf`);
}
