# Organização e acesso aos dados financeiros

A migração [20261214160208](../supabase/migrations/20261214160208_isolate_financial_access.sql) mantém as tabelas públicas e as assinaturas usadas pelo PWA. O esquema `finance_internal` fica fora dos esquemas expostos pela Data API. Não adicionar esse esquema à lista de APIs do projeto.

## Mapa das dez tabelas

| Área | Tabelas | Limite de acesso do aplicativo |
| --- | --- | --- |
| Empresa | `companies`, `business_settings` | A empresa pertence a `owner_user_id`. As configurações usam `companies.id` como `company_id`. |
| Cadastro financeiro | `transaction_categories`, `transaction_settings` | Cada conta administra suas categorias e preferências. |
| Lançamentos | `transactions` | O titular pode editar e restaurar. Só pode excluir definitivamente itens com `deleted_at` preenchido. |
| Planejamento | `goals`, `cash_planning_movements` | A meta define o titular. Movimentos manuais aceitam vínculo nulo. Se houver transação vinculada, ela deve pertencer ao mesmo titular. Metas são arquivadas por status. |
| Auditoria | `financial_audit_preferences`, `financial_audits` | O titular configura a preferência. A abertura cria faixas pendentes. A confirmação exige o titular, a data de liberação e o caminho do certificado correspondente. |
| Consolidação | `financial_monthly_summaries` | Somente leitura direta dos resumos da sessão. A atualização ocorre pela RPC ou pelo gatilho de transações. |

O papel `anon` perdeu o acesso às dez tabelas e às rotinas públicas da aplicação. As políticas RLS usam a identidade da sessão. As permissões administrativas do backend permanecem separadas. A chave de serviço não deve ser incluída no PWA.

## Recálculo e auditoria

1. O cliente chama `public.refresh_financial_monthly_summaries(p_year)`.
2. A função delega a `finance_internal.refresh_own_summaries(p_year)`. Ela exige `auth.uid()` e não recebe o identificador do usuário como argumento.
3. A rotina interna chama o cálculo existente. A função que recebe um usuário explícito continua disponível para o backend e para o gatilho. Clientes não podem chamá-la diretamente.

A auditoria continua usando as RPCs de criação e confirmação. Os privilégios de coluna impedem a edição do período e da data de liberação após a criação. Os controles de propriedade não comprovam a autenticidade criptográfica do JSON. O teste SQL não envia arquivos para o Storage.

## Verificação

Execute o arquivo inteiro com uma conexão administrativa em uma base de teste com pelo menos duas contas. O script usa as duas primeiras sessões simuladas, cria dados temporários dentro da transação e encerra com `ROLLBACK`. Ele não cria contas nem exibe identificadores.

```powershell
node_modules/.bin/supabase.cmd db query --local --file supabase/checks/financial_access.sql
npm.cmd test
npm.cmd run build
```

[O teste SQL](../supabase/checks/financial_access.sql) compara a visibilidade de cada tabela com o conjunto esperado por titular. Também valida o bloqueio de vínculos cruzados, a lixeira, o histórico dos movimentos, o recálculo e a confirmação por JSON. Para validar outra implantação, confira o projeto vinculado antes de usar `--linked`.

Em 14/12/2026, a comparação por SHA-256 de todas as linhas agrupadas por tabela coincidiu antes e depois da migração. Foram 530 linhas em dez tabelas. Os 24 resumos conferiram com os totais da função do banco. A CLI emitiu um aviso de que o `SET LOCAL lock_timeout` inicial estava fora de um bloco explícito de transação. O limite de espera de três segundos não ficou garantido nessa execução. O histórico remoto e as permissões foram verificados após a aplicação.

## Pontos preservados para revisão separada

- Os 40 lançamentos com divergência entre `status` e `is_confirmed` foram preservados. O cálculo por data, os saldos e as regras de confirmação continuam iguais.
- Os dois IDs de empresa diferem dos IDs dos respectivos titulares. [O serviço de configuração](../src/services/business.service.ts) e a rotina de saldo inicial ainda usam o ID do usuário como `company_id` em algumas buscas. Uma correção precisa validar o saldo inicial e o que aparece nas telas.
- O [bloqueio de senhas vazadas](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection) segue desativado. O recurso depende do plano e altera a aceitação de senhas.
- A versão registrada da ordenação de texto é `153.120` e a atual é `153.121`. Há sete índices públicos usando a ordenação padrão. Planejar com o provedor uma revisão dos objetos dependentes antes de atualizar a versão. [Orientação do PostgreSQL](https://www.postgresql.org/docs/17/sql-altercollation.html).
- Os 12 índices que o diagnóstico marcou como sem uso foram mantidos. O intervalo observado pode não incluir operações ocasionais.

## Configuração local

O Git e o envio local à Vercel ignoram `.env` e os caches da CLI. Para uma nova instalação, use `.env.example` como referência e configure os valores específicos do ambiente fora do Git. Retirar um arquivo do índice não apaga versões anteriores do histórico.
