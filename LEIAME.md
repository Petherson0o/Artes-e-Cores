# Arrocha News (completo): painel lateral + admin + robô

Contém **só os arquivos do Arrocha News**, para aplicar em cima do projeto que já tem cursos,
tutoriais e avaliações (até a Etapa 6). Copie cada arquivo para o mesmo caminho, substituindo.

## Arquivos

| Arquivo | Situação |
|---|---|
| `src/components/news/ArrochaNews.tsx` | **novo**: botão do cabeçalho + painel lateral |
| `src/components/news/NewsForm.tsx` | **novo**: formulário (sugestão e admin) |
| `src/components/news/AdminNews.tsx` | **novo**: seção "Arrocha News" no /admin |
| `src/components/news/AdminNewsSources.tsx` | **novo**: aba "Fontes automáticas" (robô) |
| `src/lib/news.ts` | **novo**: camada de dados |
| `src/components/AppShell.tsx` | alterado: +2 linhas (botão no cabeçalho) |
| `src/routes/admin.tsx` | alterado: +2 linhas (seção no admin) |
| `src/integrations/supabase/types.ts` | alterado: tipos das tabelas novas |
| `supabase/SETUP_ARROCHA_NEWS.sql` | **novo**: tabela de novidades + 6 exemplos |
| `supabase/SETUP_ARROCHA_NEWS_COLETOR.sql` | **novo**: fontes do robô |
| `supabase/SETUP_ARROCHA_NEWS_AGENDAMENTO.sql` | **novo**: robô a cada 6 h (editar 3 valores) |
| `supabase/functions/arrocha-news-coletor/` | **novo**: o robô (Edge Function) |

Sem dependências novas (`package.json` não muda).

## Passo a passo

1. Copiar os arquivos.
2. **SQL Editor**, nesta ordem:
   1. `supabase/SETUP_ARROCHA_NEWS.sql`
   2. `supabase/SETUP_ARROCHA_NEWS_COLETOR.sql`
3. Subir o site. Já aparece o botão **"Arrocha News"** no cabeçalho, com 6 novidades de exemplo.
4. **Robô** (para buscar novidades sozinho):
   ```bash
   supabase secrets set ARROCHA_NEWS_CRON_SECRET=<senha-longa>
   supabase functions deploy arrocha-news-coletor
   ```
   Testar: **/admin → Arrocha News → Fontes automáticas → "Buscar em todas agora"**.
   O que o robô achar cai em **"Sugestões pendentes"**.
5. **Agendar** (a cada 6 h): editar os 3 valores `<<< >>>` de
   `supabase/SETUP_ARROCHA_NEWS_AGENDAMENTO.sql` e executar.

Os passos 4 e 5 são opcionais. Sem eles, o Arrocha News funciona com o cadastro manual no
admin e as sugestões da comunidade.

## Como funciona
- **Todos veem** (inclusive quem não está logado): botão no cabeçalho, painel lateral com
  editais, feiras e bazares, eventos, notícias e oportunidades; filtros; contador de "novo".
- **Quem publica:**
  - o admin, em **/admin → Arrocha News → Nova novidade**;
  - a comunidade **sugere**, e só aparece depois de aprovado (quem sugeriu recebe um aviso
    em Notificações);
  - o **robô** traz editais do **Mapa Cultural do Ceará** e notícias da **Agência Brasil**
    que tenham palavras do artesanato.
- **Vencidos somem sozinhos:** editais depois do prazo; feiras e eventos depois da data.

## Limpar os exemplos
```sql
delete from public.news_items where source = 'exemplo';
```

## Se algo der errado
| Sintoma | O que fazer |
|---|---|
| "O robô ainda não foi publicado" | Fazer o passo 4 |
| Fonte com "Falhou: erro 403/503" | Site da fonte fora do ar ou recusando. Tentar depois ou desligar a fonte |
| Robô traz 0 do Mapa Cultural | Nenhum edital aberto com as palavras-chave. Ajustar as palavras da fonte em "Editar" |
