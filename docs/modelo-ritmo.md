# Previsão do ritmo de produção

O backend treina uma regressão Ridge por estabelecimento. Cada exemplo representa
um profissional em uma etapa durante um dia de produção. O alvo é o ritmo diário,
calculado pela soma dos tempos padrão aplicados às peças dividida pelos minutos
trabalhados. O valor 1 equivale a 100% de eficiência.

## Treino e avaliação

O treino reaproveita os lançamentos deduplicados e os tempos aplicados pela
Inteligência Produtiva na consulta padrão de 30 dias. Exclui o dia em andamento.
Cada exemplo usa pelo menos três dias anteriores da mesma pessoa na mesma etapa.
A regressão estima um ajuste à média ponderada usando o desvio do último dia,
o desvio dos três dias recentes, a tendência entre o primeiro e o último desses
três dias e o desvio no mesmo dia da semana. A previsão fica entre os ritmos
mínimo e máximo já observados nessa janela individual.

Os últimos 25% dos dias com exemplos, com mínimo de três dias, ficam reservados
para avaliação cronológica. Os pesos permanecem fixos nessa avaliação. Ao prever
cada dia, o modelo pode usar observações de dias de teste anteriores. O painel
mostra o erro absoluto médio da eficiência diária em pontos percentuais.

Para ativação, exigem-se sete datas com exemplos, 40 exemplos de treino, 20 de
teste e redução de pelo menos 5% no erro frente à média histórica. Um empate com
a média mantém o método histórico. A versão ativa anterior concorre nos mesmos
dias de teste quando foi treinada antes deles.

## Operação

A primeira análise padrão treina o modelo e a primeira consulta após sete dias
repete o processo. O backend grava pesos e métricas em `back_end/.modelos/`,
separados por banco e estabelecimento. Apagar o arquivo local provoca um novo
treino na próxima consulta. Para desativar o modelo, configure
`MODELO_RITMO=off` no ambiente do backend e reinicie o serviço.

Consultas com outra janela histórica usam a média histórica. Mesmo com um
modelo aprovado, a simulação recorre à média nas duas etapas se faltar histórico
recente na origem ou no destino. As regras de elegibilidade e a pontuação de
realocação continuam no simulador. O Gemini apenas explica a análise.

A avaliação mede a previsão de produtividade observada. Ela não permite atribuir
ganhos à transferência nem garante que o ritmo diário se repetirá em um período
curto. Mudanças nos tempos padrão cadastrados também podem afetar o histórico.

## Testes

Na pasta `back_end`, execute `node --test tests/modeloRitmo_test.js` e
`node tests/inteligenciaProdutiva_test.js`. Os testes usam exemplos em memória.
