-- Módulo Inteligência Produtiva: registro das decisões de realocação.
-- Migração ADITIVA: cria apenas uma tabela nova, sem alterar dados existentes.

CREATE TABLE `RealocacaoInteligente` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `estabelecimentoCnpj` VARCHAR(191) NOT NULL,
  `criadoPor` VARCHAR(191) NULL,
  `funcionarioEmail` VARCHAR(191) NOT NULL,
  `funcionarioNome` VARCHAR(191) NULL,
  `etapaOrigemId` INTEGER NOT NULL,
  `etapaDestinoId` INTEGER NOT NULL,
  `duracaoMinutos` INTEGER NOT NULL,
  `modoTempo` VARCHAR(191) NOT NULL DEFAULT 'personalizado',
  `confianca` VARCHAR(191) NOT NULL DEFAULT 'baixa',
  `eficienciaGeralAntes` DOUBLE NULL,
  `eficienciaGeralDepois` DOUBLE NULL,
  `eficienciaOrigemAntes` DOUBLE NULL,
  `eficienciaOrigemDepois` DOUBLE NULL,
  `eficienciaDestinoAntes` DOUBLE NULL,
  `eficienciaDestinoDepois` DOUBLE NULL,
  `capacidadeAntes` INTEGER NULL,
  `capacidadeDepois` INTEGER NULL,
  `justificativa` TEXT NULL,
  `status` VARCHAR(191) NOT NULL DEFAULT 'confirmada',
  `simuladoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `criadoEm` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `atualizadoEm` DATETIME(3) NOT NULL,

  INDEX `RealocacaoInteligente_estabelecimentoCnpj_criadoEm_idx`(`estabelecimentoCnpj`, `criadoEm`),
  INDEX `RealocacaoInteligente_funcionarioEmail_idx`(`funcionarioEmail`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
