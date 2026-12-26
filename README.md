# Nexo | Operações

[Usar o Nexo](https://alewxdev.github.io/nexo-operacoes/)

Painel de triagem com agente local de investigação. Implementado com Codex e JavaScript, sem backend ou chave. A demonstração gera 640 pedidos artificiais de forma reproduzível. Os arquivos de avaliação não fazem parte deste repositório.

## Roteiro de 90 segundos

1. Abra a demonstração ou clique em **Importar CSVs** e selecione juntos os três arquivos extraídos de pedidos, clientes e transportadoras. Nenhum upload é feito.
2. Compare a exposição atendida com a fila cronológica e ajuste a capacidade. Em **Critérios e custos**, altere a eficácia hipotética.
3. Clique em **Executar agente**. Abra uma investigação para ver o recorte aprendido. Em **Fila**, abra uma tarefa e marque a revisão.
4. Verifique os conflitos em **Auditoria**. Em **Relatórios**, exporte o plano em PDF, Excel ou JSON antes de sair. As alterações ficam apenas na memória da aba.

## O que o agente faz

A cada execução, treina classificadores binários de árvore de decisão de profundidade um, um por tipo de ocorrência. A variável alvo é a ocorrência registrada. Em cada atributo categórico ou interação, compara a entropia antes e depois da divisão grupo/restante. Seleciona o maior ganho de informação com suporte mínimo de 12 casos positivos e concentração relativa mínima de 1,5. Sem evidência suficiente, não abre investigação para o tipo.

O agente abre investigações locais, escolhe uma verificação de processo pelo atributo aprendido, cria tarefas por pedido e liga cada tarefa ao padrão compatível. A política de prioridade e os encaminhamentos por tipo são determinísticos. Nenhuma ação gera contatos, baixas ou reembolsos automáticos. A análise é descritiva e não prevê incidentes futuros. Uma concentração pode refletir volume de vendas ou composição da base. Valide com o total expedido e um grupo de controle.

## Interpretação

O índice combina exposição de cancelamento, cenário de perda de recompra pelo ticket médio e idade da fila. Um pedido ocupa uma vaga. Status divergentes exigem conciliação. Compare o valor esperado dos primeiros N com os N mais antigos, com desempate por ID. A hipótese de eficácia não mede retorno líquido nem garante economia. Avalie em piloto com grupos comparáveis, medindo cancelamentos, reenvios e custo por caso resolvido. A data de análise é fixa e o calendário é específico do cenário.

## Desenvolvimento

Use Node 22 para rodar `node --test tests.mjs`. Para abrir localmente, em uma cópia limpa deste repositório execute `python3 -m http.server 8000 --bind 127.0.0.1` e acesse http://127.0.0.1:8000. Não coloque arquivos privados no diretório servido.

## Painel e decisões

A visita guiada mostra o painel, o agente e um pedido. As barras do painel abrem os pedidos que formam cada agregado. Compare por transportadora, UF, centro, impressora, tipo e lote. O custo de reposição serve de referência para a sugestão. Baixas logísticas, conflitos de status e confirmações pendentes exigem conferência. Não há comprovação de falha de máquina ou de responsabilidade do operador apenas pelo volume de ocorrências.

## IA opcional no navegador

Após executar o agente, abra uma tarefa em **Fila → Parecer com Qwen**. O modelo Qwen2.5-0.5B-Instruct pontua os números das perguntas possíveis a partir do caso e do procedimento. A aplicação escolhe a opção com maior pontuação, impõe verificações obrigatórias e compõe o parecer com valores calculados localmente. É uma sugestão para revisão. Para acrescentá-la ao Excel, use **Adicionar à tarefa**.

Essa etapa usa um Web Worker com Transformers.js e ONNX Runtime Web. Somente ao pedir o parecer, o dispositivo busca pesos quantizados de aproximadamente 512 MB e arquivos de configuração em [Hugging Face](https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct). O cache depende do navegador. Use uma conexão adequada e memória disponível. Não são enviados arquivos, pedidos ou prompts. O agente de triagem, o painel e os relatórios funcionam sem o modelo adicional.

## Dependências

Bibliotecas distribuídas em vendor com as licenças correspondentes: Transformers.js 3.8.1, ONNX Runtime Web, jsPDF 4.2.1 e SheetJS 0.18.5 (somente escrita de planilha, sem leitura de arquivos Excel). Para verificar a base local artificial execute node --test tests.mjs.

## Central de tarefas

Clique em **Executar agente** e digite “maior risco”, “mais atrasados” ou “conflitos de status”. O classificador local identifica a intenção entre comandos predefinidos. Filtre por equipe, abra um pedido e marque a revisão ou reabra o caso. A exportação JSON agrupa as tarefas pendentes por equipe. Guarde o arquivo em local privado quando usar dados reais.

As revisões duram apenas durante a sessão e se perdem ao recarregar a página. O agente recomenda ações. A equipe continua responsável por contatar clientes e autorizar reembolsos.
