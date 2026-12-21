-- Índices compostos para os filtros mais usados.
-- Producao: quase toda consulta filtra estabelecimento + período (data_inicio).
CREATE INDEX `Producao_id_Estabelecimento_data_inicio_idx` ON `Producao`(`id_Estabelecimento`, `data_inicio`);
-- Producao: consultas e somas por OP + etapa.
CREATE INDEX `Producao_id_da_op_id_da_funcao_idx` ON `Producao`(`id_da_op`, `id_da_funcao`);
-- Producao: produção do funcionário em um período.
CREATE INDEX `Producao_id_funcionario_data_inicio_idx` ON `Producao`(`id_funcionario`, `data_inicio`);

-- Intercorrencias: lista e relatórios por estabelecimento + data.
CREATE INDEX `Intercorrencias_estabelecimentoCnpj_data_ocorrencia_idx` ON `Intercorrencias`(`estabelecimentoCnpj`, `data_ocorrencia`);

-- Faltas: busca por estabelecimento + data.
CREATE INDEX `Faltas_estabelecimento_data_idx` ON `Faltas`(`estabelecimento`, `data`);

-- Financeiro: lançamentos por estabelecimento + período.
CREATE INDEX `Financeiro_estabelecimentoCnpj_data_idx` ON `Financeiro`(`estabelecimentoCnpj`, `data`);
