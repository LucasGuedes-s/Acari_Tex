import Swal from 'sweetalert2';

const COR_PRIMARIA = '#145a32';
const COR_SECUNDARIA = '#64748b';

function montarOpcoes(opcoes) {
  if (typeof opcoes === 'string' || opcoes === undefined) {
    return {
      title: opcoes,
      confirmButtonColor: COR_PRIMARIA,
    };
  }

  if (!opcoes || typeof opcoes !== 'object') {
    return opcoes;
  }

  const base = {
    confirmButtonColor: COR_PRIMARIA,
    cancelButtonColor: COR_SECUNDARIA,
  };

  if (opcoes.toast) {
    delete base.confirmButtonColor;
    delete base.cancelButtonColor;
  }

  return { ...base, ...opcoes };
}

/**
 * Centraliza os alertas do sistema (SweetAlert2) com a paleta do LinhaTex.
 * Mantém a API de Swal.fire e adiciona atalhos para os casos mais usados.
 */
const AlertaConfirmacao = {
  fire(opcoes, texto, icone) {
    if (typeof opcoes === 'string' || opcoes === undefined) {
      return Swal.fire({
        title: opcoes,
        text: texto,
        icon: icone,
        confirmButtonColor: COR_PRIMARIA,
      });
    }

    return Swal.fire(montarOpcoes(opcoes));
  },

  confirmar({
    titulo = 'Confirmar ação?',
    texto = '',
    confirmarTexto = 'Confirmar',
    cancelarTexto = 'Cancelar',
    icone = 'warning',
    ...opcoes
  } = {}) {
    return Swal.fire({
      title: titulo,
      text: texto,
      icon: icone,
      showCancelButton: true,
      confirmButtonText: confirmarTexto,
      cancelButtonText: cancelarTexto,
      confirmButtonColor: COR_PRIMARIA,
      cancelButtonColor: COR_SECUNDARIA,
      reverseButtons: true,
      ...opcoes,
    }).then((resultado) => resultado.isConfirmed);
  },

  sucesso(titulo, texto, opcoes = {}) {
    return AlertaConfirmacao.fire({
      icon: 'success',
      title: titulo,
      text: texto,
      ...opcoes,
    });
  },

  erro(titulo, texto, opcoes = {}) {
    return AlertaConfirmacao.fire({
      icon: 'error',
      title: titulo,
      text: texto,
      ...opcoes,
    });
  },

  aviso(titulo, texto, opcoes = {}) {
    return AlertaConfirmacao.fire({
      icon: 'warning',
      title: titulo,
      text: texto,
      ...opcoes,
    });
  },

  info(titulo, texto, opcoes = {}) {
    return AlertaConfirmacao.fire({
      icon: 'info',
      title: titulo,
      text: texto,
      ...opcoes,
    });
  },

  toast(icone, titulo, opcoes = {}) {
    return AlertaConfirmacao.fire({
      toast: true,
      position: 'top-end',
      icon: icone,
      title: titulo,
      showConfirmButton: false,
      timer: 3000,
      timerProgressBar: true,
      ...opcoes,
    });
  },

  loading(titulo = 'Carregando...', texto = '', opcoes = {}) {
    return Swal.fire({
      title: titulo,
      text: texto,
      allowOutsideClick: false,
      allowEscapeKey: false,
      didOpen: () => {
        Swal.showLoading();
      },
      ...opcoes,
    });
  },

  showLoading(...args) {
    return Swal.showLoading(...args);
  },

  close(...args) {
    return Swal.close(...args);
  },

  mixin(opcoes) {
    return Swal.mixin(opcoes);
  },

  getPopup() {
    return Swal.getPopup();
  },

  stopTimer() {
    return Swal.stopTimer();
  },

  resumeTimer() {
    return Swal.resumeTimer();
  },

  showValidationMessage(mensagem) {
    return Swal.showValidationMessage(mensagem);
  },
};

export default AlertaConfirmacao;
