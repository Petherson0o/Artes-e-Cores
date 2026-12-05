# CHANGELOG — Arrocha News

## [1.1] — 05/12/2026 (inclui a 1.0)

### Novo
- **Botão "Arrocha News"** no cabeçalho de todas as páginas, com contador de novidades não vistas.
- **Painel lateral** com editais, feiras e bazares, eventos, notícias e oportunidades. Tem filtros
  por tipo e "Perto de mim" (UF do perfil), destaques no topo e "Ver mais" para a fonte original.
- **Vencidos somem sozinhos:** edital depois do prazo; feira e evento depois da data.
- **Sugestões da comunidade** (usuário logado) com aprovação do admin e aviso em Notificações.
- **/admin → Arrocha News:** cadastrar, aprovar, recusar, destacar, editar e excluir.
- **Robô de coleta** (Edge Function `arrocha-news-coletor`): busca editais abertos no
  **Mapa Cultural do Ceará** e notícias da **Agência Brasil** a cada 6 h, filtrando por palavras
  do artesanato e sem repetir. Aba **"Fontes automáticas"** no admin: ligar e desligar fontes,
  publicar direto ou mandar para aprovação, palavras-chave, "Buscar agora" e status da última busca.
- 6 novidades **de exemplo** (marcadas "[EXEMPLO]") para ver funcionando.

### Mudou
- `AppShell.tsx` (+2 linhas), `admin.tsx` (+2 linhas), `types.ts` (tipos novos).
- Banco: tabelas novas `news_items` e `news_sources`. Nada existente foi alterado ou apagado.

### Testado
- Painel, admin e sugestões: 30/30. Fontes automáticas: 16/16. Lógica do robô: 24/24.
- Robô rodando no Deno (ambiente do Supabase) com banco local e fontes simuladas.
- Regressão de cursos, tutoriais, convite e avaliações: tudo OK.
- Encaixe verificado: projeto até a Etapa 6 + este pacote → compila sem erros novos.
- ⚠️ O robô não foi testado contra os sites reais (sem acesso externo no ambiente do Claude).
  O primeiro "Buscar agora" é o teste final.
