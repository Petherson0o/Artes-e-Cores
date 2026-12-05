-- =====================================================================
-- ARTE & CORES — ARROCHA NEWS: COLETOR AUTOMÁTICO (fontes externas)
-- ---------------------------------------------------------------------
-- Executar UMA vez no SQL Editor do Supabase, DEPOIS do SETUP_ARROCHA_NEWS.sql.
-- Não apaga dados. Cria:
--   * tabela news_sources (de onde o robô busca novidades) — só admin vê/edita;
--   * colunas source_id e external_key em news_items (origem e anti-repetição);
--   * 2 fontes iniciais: Mapa Cultural do Ceará (editais) e Agência Brasil (notícias).
--
-- O robô é a Edge Function "arrocha-news-coletor" (supabase/functions/).
-- O AGENDAMENTO (rodar sozinho a cada X horas) fica no arquivo separado
-- SETUP_ARROCHA_NEWS_AGENDAMENTO.sql, porque precisa do endereço do projeto.
-- =====================================================================

BEGIN;

CREATE TABLE public.news_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 80),           -- aparece como "Fonte:" no cartão
  kind TEXT NOT NULL CHECK (kind IN ('mapas_culturais', 'rss')),
  url TEXT NOT NULL CHECK (url ~* '^https://'),
  default_type public.news_type NOT NULL DEFAULT 'noticia',
  default_state CHAR(2),                                                   -- UF das novidades desta fonte
  is_national BOOLEAN NOT NULL DEFAULT false,
  keywords TEXT[] NOT NULL DEFAULT '{}',                                   -- vazio = aceita tudo
  auto_publish BOOLEAN NOT NULL DEFAULT false,                             -- false = entra como pendente
  max_items INTEGER NOT NULL DEFAULT 20 CHECK (max_items BETWEEN 1 AND 100),
  active BOOLEAN NOT NULL DEFAULT true,
  last_run_at TIMESTAMPTZ,
  last_status TEXT CHECK (last_status IN ('ok', 'error')),
  last_error TEXT,
  last_fetched INTEGER,
  last_added INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_news_sources_updated BEFORE UPDATE ON public.news_sources
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.news_items
  ADD COLUMN IF NOT EXISTS source_id UUID REFERENCES public.news_sources(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS external_key TEXT;
-- A mesma notícia (mesmo link) nunca entra duas vezes.
CREATE UNIQUE INDEX IF NOT EXISTS news_items_external_key_uq ON public.news_items (external_key);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.news_sources TO authenticated;   -- limitado pelas políticas
GRANT ALL ON public.news_sources TO service_role;
ALTER TABLE public.news_sources ENABLE ROW LEVEL SECURITY;
CREATE POLICY "news_sources_admin_all" ON public.news_sources FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin')) WITH CHECK (private.has_role(auth.uid(), 'admin'));

-- Fontes iniciais (podem ser editadas/desligadas na tela Admin → Arrocha News → Fontes)
INSERT INTO public.news_sources (name, kind, url, default_type, default_state, is_national, keywords, auto_publish, max_items)
VALUES
  ('Mapa Cultural do Ceará', 'mapas_culturais', 'https://mapacultural.secult.ce.gov.br',
   'edital', 'CE', false,
   ARRAY['artesanato','artesão','artesã','artesanal','cultura popular','patrimônio','economia criativa',
         'feira','mestre','mestra','tradição','tradicional','renda','cerâmica','bordado','palha','cultura viva'],
   false, 30),
  ('Agência Brasil', 'rss', 'https://agenciabrasil.ebc.com.br/feed/ultimasnoticias/feed.xml',
   'noticia', NULL, true,
   ARRAY['artesanato','artesão','artesã','artesanal','economia criativa','renda de bilro','cerâmica',
         'feira de artesanato','bordado','cultura popular'],
   false, 10);

COMMIT;
