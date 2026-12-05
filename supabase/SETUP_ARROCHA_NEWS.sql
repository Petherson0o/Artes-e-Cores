-- =====================================================================
-- ARTE & CORES — ARROCHA NEWS
-- ---------------------------------------------------------------------
-- Executar UMA vez no SQL Editor do Supabase, DEPOIS do SETUP_INICIAL.sql.
-- Não altera nenhuma tabela existente. Cria:
--   * tabela news_items (editais, feiras/bazares, eventos, notícias, oportunidades);
--   * permissões: todos (inclusive visitantes) leem o que está publicado;
--     usuário logado pode SUGERIR (fica "pendente" até um admin aprovar);
--     admin cadastra, aprova, destaca e despublica;
--   * função get_news_feed() — só publicadas e ainda válidas (prazo/data não vencidos);
--   * aviso na área de Notificações quando a sugestão é aprovada ou recusada;
--   * novidades de EXEMPLO (source = 'exemplo') — ver comando de limpeza no fim.
--
-- Preparado para o futuro: a coluna "source" aceita 'automatica' para uma
-- coleta automática (ex.: Edge Function agendada lendo RSS) sem mudar a tabela.
-- =====================================================================

BEGIN;

CREATE TYPE public.news_type   AS ENUM ('edital', 'feira', 'evento', 'noticia', 'oportunidade');
CREATE TYPE public.news_status AS ENUM ('pending', 'published', 'rejected');

CREATE TABLE public.news_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type public.news_type NOT NULL,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 3 AND 160),
  summary TEXT CHECK (summary IS NULL OR char_length(summary) <= 600),
  image_url TEXT,
  link_url TEXT CHECK (link_url IS NULL OR link_url ~* '^https?://'),
  source_name TEXT,                                     -- ex.: "Sebrae CE", "Prefeitura de Fortaleza"
  city TEXT,
  state CHAR(2),                                        -- UF; NULL + is_national = Brasil todo
  is_national BOOLEAN NOT NULL DEFAULT false,
  starts_on DATE,                                       -- início do evento/feira
  ends_on DATE,                                         -- fim do evento/feira
  deadline_on DATE,                                     -- prazo de inscrição (editais/oportunidades)
  pinned BOOLEAN NOT NULL DEFAULT false,                -- destaque no topo
  status public.news_status NOT NULL DEFAULT 'pending',
  source TEXT NOT NULL DEFAULT 'admin' CHECK (source IN ('admin', 'comunidade', 'automatica', 'exemplo')),
  submitted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  review_note TEXT,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (ends_on IS NULL OR starts_on IS NULL OR ends_on >= starts_on)
);
CREATE INDEX news_items_feed_idx ON public.news_items (status, pinned DESC, published_at DESC);
CREATE TRIGGER trg_news_items_updated BEFORE UPDATE ON public.news_items
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- Ao publicar, registra a data de publicação.
CREATE OR REPLACE FUNCTION private.news_set_published_at() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.status = 'published' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'published') THEN
    NEW.published_at := coalesce(NEW.published_at, now());
  END IF;
  IF NEW.state IS NOT NULL THEN NEW.state := upper(NEW.state); END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_news_published_at BEFORE INSERT OR UPDATE ON public.news_items
  FOR EACH ROW EXECUTE FUNCTION private.news_set_published_at();

-- Sugestões da comunidade: quem não é admin só cria "pendente", sem destaque,
-- em nome próprio (impede burlar a moderação pela API).
CREATE OR REPLACE FUNCTION private.news_guard_suggestion() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') AND NOT private.has_role(auth.uid(), 'admin') THEN
    NEW.status := 'pending';
    NEW.pinned := false;
    NEW.source := 'comunidade';
    NEW.submitted_by := auth.uid();
    NEW.reviewed_by := NULL;
    NEW.review_note := NULL;
    NEW.published_at := NULL;
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_news_guard_suggestion BEFORE INSERT ON public.news_items
  FOR EACH ROW EXECUTE FUNCTION private.news_guard_suggestion();

-- Avisa quem sugeriu quando a sugestão é aprovada ou recusada (área de Notificações).
CREATE OR REPLACE FUNCTION private.news_notify_review() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.submitted_by IS NOT NULL AND OLD.status = 'pending' AND NEW.status <> 'pending' THEN
    INSERT INTO public.notifications (user_id, type, title, body)
    VALUES (
      NEW.submitted_by,
      'arrocha_news',
      CASE WHEN NEW.status = 'published' THEN 'Sua sugestão foi publicada no Arrocha News!'
           ELSE 'Sua sugestão para o Arrocha News não foi publicada' END,
      CASE WHEN NEW.status = 'published' THEN NEW.title
           ELSE coalesce(NEW.review_note, NEW.title) END
    );
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_news_notify_review AFTER UPDATE OF status ON public.news_items
  FOR EACH ROW EXECUTE FUNCTION private.news_notify_review();

-- ---------------------------------------------------------------------
-- Permissões
-- ---------------------------------------------------------------------
GRANT SELECT ON public.news_items TO anon, authenticated;
GRANT INSERT ON public.news_items TO authenticated;
GRANT UPDATE, DELETE ON public.news_items TO authenticated;    -- limitado pelas políticas (só admin)
GRANT ALL ON public.news_items TO service_role;

ALTER TABLE public.news_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "news_select_published" ON public.news_items FOR SELECT TO anon, authenticated
  USING (status = 'published'
         OR (auth.uid() IS NOT NULL AND submitted_by = auth.uid())
         OR private.has_role(auth.uid(), 'admin'));
CREATE POLICY "news_insert_logged" ON public.news_items FOR INSERT TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "news_admin_update" ON public.news_items FOR UPDATE TO authenticated
  USING (private.has_role(auth.uid(), 'admin')) WITH CHECK (private.has_role(auth.uid(), 'admin'));
CREATE POLICY "news_admin_delete" ON public.news_items FOR DELETE TO authenticated
  USING (private.has_role(auth.uid(), 'admin'));

-- ---------------------------------------------------------------------
-- Feed: publicadas e ainda válidas. Some sozinho quando vence:
--   edital/oportunidade -> depois do prazo (deadline_on);
--   feira/evento        -> depois do fim (ends_on, ou starts_on se não houver fim);
--   notícia             -> não vence (fica até ser despublicada).
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_news_feed()
RETURNS SETOF public.news_items
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT n.* FROM public.news_items n
  WHERE n.status = 'published'
    AND coalesce(n.deadline_on, n.ends_on, n.starts_on, 'infinity'::date) >= current_date
  ORDER BY n.pinned DESC, n.published_at DESC NULLS LAST
  LIMIT 200;
$$;
GRANT EXECUTE ON FUNCTION public.get_news_feed() TO anon, authenticated;

-- ---------------------------------------------------------------------
-- Novidades de EXEMPLO (para ver funcionando). Remover com:
--   DELETE FROM public.news_items WHERE source = 'exemplo';
-- ---------------------------------------------------------------------
INSERT INTO public.news_items
  (type, title, summary, source_name, city, state, is_national, starts_on, ends_on, deadline_on, pinned, status, source, link_url)
VALUES
  ('edital', '[EXEMPLO] Edital de apoio ao artesanato cearense',
   'Seleção de projetos de artesãos e cooperativas para apoio financeiro e participação em feiras. Texto de exemplo.',
   'Secretaria de Cultura (exemplo)', 'Fortaleza', 'CE', false, NULL, NULL, current_date + 20, true, 'published', 'exemplo', 'https://example.com/edital'),
  ('feira', '[EXEMPLO] Feirinha de Artesanato da Beira-Mar',
   'Barracas de artesanato regional, rendas, cerâmica e comidas típicas. Entrada gratuita. Texto de exemplo.',
   'Organização da feira (exemplo)', 'Fortaleza', 'CE', false, current_date + 3, current_date + 5, NULL, false, 'published', 'exemplo', NULL),
  ('evento', '[EXEMPLO] Oficina gratuita de fotografia de produtos',
   'Aprenda a fotografar suas peças com o celular para vender mais pela internet. Texto de exemplo.',
   'Sebrae (exemplo)', 'Juazeiro do Norte', 'CE', false, current_date + 10, current_date + 10, current_date + 8, false, 'published', 'exemplo', 'https://example.com/oficina'),
  ('noticia', '[EXEMPLO] Renda de bilro ganha destaque em mostra nacional',
   'Peças de rendeiras do litoral cearense são selecionadas para exposição em São Paulo. Texto de exemplo.',
   'Portal de notícias (exemplo)', NULL, NULL, true, NULL, NULL, NULL, false, 'published', 'exemplo', 'https://example.com/noticia'),
  ('oportunidade', '[EXEMPLO] Loja colaborativa procura artesãos',
   'Espaço em loja colaborativa com taxa reduzida para novos expositores. Texto de exemplo.',
   'Loja colaborativa (exemplo)', 'Sobral', 'CE', false, NULL, NULL, current_date + 30, false, 'published', 'exemplo', NULL),
  ('feira', '[EXEMPLO] Bazar Nacional de Economia Criativa',
   'Bazar com artesãos de todo o Brasil; inscrições de expositores abertas. Texto de exemplo.',
   'Organização do bazar (exemplo)', 'Recife', 'PE', false, current_date + 25, current_date + 27, current_date + 15, false, 'published', 'exemplo', 'https://example.com/bazar');

COMMIT;
