# Nexo | Operações

[Usar o Nexo](https://alewxdev.github.io/nexo-operacoes/)

Painel de triagem com agente local de investigação. Implementado com Codex e JavaScript, sem backend ou chave. A demonstração gera 640 pedidos artificiais de forma reproduzível. Os arquivos de avaliação não fazem parte deste repositório.

## Roteiro de 90 segundos

1. Abra a demonstração ou clique em **Importar CSVs** e selecione juntos os três arquivos extraídos de pedidos, clientes e transportadoras. Nenhum upload é feito.
2. Compare a exposição atendida com a fila cronológica e ajuste a capacidade. Em **Critérios e custos**, altere a eficácia hipotética.
3. Clique em **Executar agente**. Abra uma investigação para ver o recorte aprendido. Em **Fila**, abra uma tarefa e marque a revisão.
4. Verifique os conflitos em **Auditoria**. Exporte o plano JSON antes de sair. As alterações ficam apenas na memória da aba.

## O que o agente faz

A cada execução, treina classificadores binários de árvore de decisão de profundidade um, um por tipo de ocorrência. A variável alvo é a ocorrência registrada. Em cada atributo categórico ou interação, compara a entropia antes e depois da divisão grupo/restante. Seleciona o maior ganho de informação com suporte mínimo de 12 casos positivos e concentração relativa mínima de 1,5. Sem evidência suficiente, não abre investigação para o tipo.

O agente abre investigações locais, escolhe uma verificação de processo pelo atributo aprendido, cria tarefas por pedido e liga cada tarefa ao padrão compatível. A política de prioridade e os encaminhamentos por tipo são determinísticos. Não há LLM, contatos externos, baixas ou reembolsos automáticos. A análise é descritiva e não prevê incidentes futuros. Uma concentração pode refletir volume de vendas ou composição da base. Valide com o total expedido e um grupo de controle.

## Interpretação

O índice combina exposição de cancelamento, cenário de perda de recompra pelo ticket médio e idade da fila. Um pedido ocupa uma vaga. Status divergentes exigem conciliação. Compare o valor esperado dos primeiros N com os N mais antigos, com desempate por ID. A hipótese de eficácia não mede retorno líquido nem garante economia. Avalie em piloto com grupos comparáveis, medindo cancelamentos, reenvios e custo por caso resolvido. A data de análise é fixa e o calendário é específico do cenário.

## Desenvolvimento

Use Node 22 para rodar `node --test tests.mjs`. Para abrir localmente, em uma cópia limpa deste repositório execute `python3 -m http.server 8000 --bind 127.0.0.1` e acesse http://127.0.0.1:8000. Não coloque arquivos privados no diretório servido.
