# Atlas por toque

O Atlas usa regras locais. Consultas e gravações usam os serviços autenticados do aplicativo. A interface fica em `src/pages/Chat` e a coordenação das ações em `src/features/chat/brain`.

## Experiência

- **Criar entrada ou saída** abre um rascunho. Escolher uma descrição preenche a categoria. Uma sugestão do histórico também recupera a forma de pagamento. Confira o valor e a data antes de confirmar.
- **Repetir lançamento** copia uma operação avulsa para hoje. O Atlas mostra um aviso quando já existe um item com a mesma descrição normalizada, tipo, valor e data. O aviso permite lançamentos legítimos iguais.
- **Consultar** combina período, movimento, situação, categoria, pagamento e descrição. A categoria selecionada exige correspondência exata. A descrição aceita trecho sem diferenciar acentos.
- **Comparar períodos** calcula o resultado confirmado e a diferença para o intervalo anterior. Meses completos são comparados com meses completos. Para outros intervalos, o Atlas usa a mesma quantidade de dias. O mês atual abrange o mês civil completo.
- **Mais ações** abre telas do aplicativo. A exportação de PDF, a gestão de metas e as operações de auditoria continuam nos respectivos módulos.

## Vários lançamentos

Abra **Vários lançamentos**, use **Adicionar outro** no cartão individual ou cole as operações diretamente no chat. Cada lote admite até 50 itens avulsos. Cada mensagem admite até 12 mil caracteres. Use uma linha por item, ponto e vírgula ou uma frase com operações distintas.

> Recebi 412,35 do Airbnb hoje; paguei limpeza hoje; recebi 230,17 do Booking amanhã

O Atlas pergunta o valor da limpeza. Responda “86,47 no Pix”. O cartão passa a mostrar R$ 325,88 confirmados e R$ 230,17 previstos. Para preencher dados comuns, use “Saídas de ontem: mercado 30,50; gasolina 100; luz” ou “tudo hoje no Pix”. Confira as datas, o sentido de cada movimento e os valores antes de salvar.

| Para fazer isto | Escreva ou toque |
| --- | --- |
| Preencher apenas o campo solicitado | “85,50”, “amanhã” ou “saída no Pix” |
| Corrigir por nome ou posição | “A limpeza foi no débito” ou “item 2 foi 90” |
| Ajustar dois valores juntos | “A primeira foi 350 e a segunda foi 150” |
| Especificar uma descrição ou categoria | “Descrição do item 2: Limpeza do chalé” ou “Categoria do item 2: Serviços” |
| Definir data ou pagamento em conjunto | “Ontem em todos” ou “os dois no Pix” |
| Incluir, remover ou recuperar | “Adicionar saída 15 de café hoje”, “remova a primeira” ou “desfazer” |
| Consultar sem perder os itens | “Quanto entrou em novembro?”, “e os previstos?”, “e em dezembro?” e **Voltar ao rascunho** |
| Descartar o lote | **Cancelar lote** |

Em casos ambíguos, escolha a linha no cartão. O campo de texto aceita várias linhas com Shift + Enter. A lista mantém até 20 edições para desfazer. Para informar um dia da semana sem ambiguidade, use DD/MM. O Atlas usa o dia local do aparelho. Datas futuras entram como previsões. Para parcelas, custos mensais e antecipação de um item futuro, use o Relatório.

Antes de gravar, o Atlas confere todos os itens, o bloqueio da auditoria e as configurações da conta. O botão de salvar ou a frase “confirmar lote” envia os lançamentos juntos. Coincidências de descrição, tipo, data e valor exigem confirmação adicional. Os identificadores permanecem estáveis durante a revisão para detectar tentativas repetidas após uma falha de conexão. A atualização das categorias e as regras de planejamento ocorrem após a gravação. Em caso de falha nessa etapa, confira o aviso antes de qualquer nova ação.

## Onde alterar

| Arquivo | Responsabilidade |
| --- | --- |
| [index.ts](./index.ts) | Recebe comandos dos botões e mensagens. Cria rascunhos e encaminha consultas. |
| [catalog.json](./catalog.json) | Descrições iniciais por tipo de operação e frases curtas. Cadastre as frases em minúsculas e sem acentos. |
| [memory.ts](./memory.ts) | Agrupa transações válidas por tipo, descrição, categoria e pagamento. Ordena por frequência e depois por data. |
| [periods.ts](./periods.ts) | Calcula intervalos locais, incluindo mudanças de ano e meses de duração diferente. |
| [corrections.ts](./corrections.ts) | Reconhece respostas curtas para corrigir o cartão aberto, como “amanhã”, “Pix” e “R$ 1.234,56”. |
| [batch](./batch/) | Lê valores em português, datas, descrições, tipos, categorias e pagamentos. Separa as operações e identifica os dados comuns. |
| [ledger/model.ts](./ledger/model.ts) | Controla o lote, pendências, edições, histórico e totais em centavos. |
| [ledger/conversation.ts](./ledger/conversation.ts) | Resolve referências a itens e interpreta respostas curtas. |
| [ledger/save.ts](./ledger/save.ts) | Valida, detecta duplicatas e coordena a gravação do lote. |
| [followUp.ts](./followUp.ts) | Reaproveita os filtros da última consulta quando a frase modifica um deles. |
| [interpretation.ts](./interpretation.ts) | Define o contrato opcional para sugestões externas, desligado por padrão. |
| [BatchReview.tsx](../../../pages/Chat/components/BatchReview.tsx) | Exibe os itens, perguntas, editor e totais do lote. |
| [assistant](../assistant/) | Interpreta texto livre, valida as informações e executa as ações financeiras. |
| [ChatPromptActions.tsx](../../../pages/Chat/components/ChatPromptActions.tsx) | Exibe os atalhos e os filtros. |

## Memória e confirmação

O contexto React fica dentro da sessão autenticada, identificado pelo usuário. A conversa sobrevive à navegação entre páginas. Recarregar o aplicativo ou sair encerra essa memória. O interpretador expira o contexto após 30 minutos de inatividade. As sugestões são recalculadas ao consultar o histórico da conta. O catálogo JSON contém apenas opções estáticas.

A seleção de uma sugestão gera um cartão editável. A confirmação explícita segue pelo fluxo de `handleAssistantMessage`. Consultar durante um lançamento preserva o rascunho. A repetição exclui parcelas, custos mensais, lançamentos anulados, excluídos e reembolsados.

## Integração futura com IA

O modo atual é `local`. Não há provedor externo configurado, chamada de IA ou chave no aplicativo. O parâmetro opcional de `runAtlas` permite testar um adaptador com uma função simulada. Ele só recebe a mensagem atual quando as regras locais não encontram uma ação e não existe uma tarefa pendente. A resposta aceita é um identificador de ação predefinida. O usuário escolhe se quer executar a sugestão. Respostas inesperadas e falhas mantêm as opções locais.

Para ativar futuramente, implemente o adaptador com um serviço autenticado no servidor, autorização do usuário e controle sobre os dados enviados. Mantenha a chave no servidor, fora do JSON, do armazenamento do navegador e de variáveis `VITE_*`. A cobertura das regras pode ser estimada com um conjunto de frases rotuladas, verificando tanto a ação reconhecida quanto os campos extraídos e os pedidos de esclarecimento.

## Como ampliar

Para incluir uma descrição comum, adicione nome e categoria em `income` ou `expense` no catálogo. Para uma ação nova, amplie o tipo `Command`, implemente o tratamento em `runAtlas` e ligue o botão ao comando. Cubra a ação nos testes de `__test__/chat-assistant` e a interação em `__test__/chat`.

Execute `npx vitest run __test__/chat __test__/chat-assistant` e `npx tsc --noEmit`.
