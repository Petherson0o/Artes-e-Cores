-- =====================================================================
-- ARTE & CORES — ETAPA 6: avaliações
-- ---------------------------------------------------------------------
-- Executar UMA vez no SQL Editor do Supabase, DEPOIS do
-- SETUP_CURSOS_TUTORIAIS.sql (e do SETUP_ETAPA5_ONBOARDING.sql).
-- Não cria tabelas. Pode ser executado de novo sem problema.
--
-- 1) Nota mínima passa a ser 6 (padrão e avaliações existentes).
--    Continua sendo POR AVALIAÇÃO: dá para usar outra nota num curso
--    específico com  UPDATE public.assessments SET passing_score = 8 WHERE ...
-- 2) A correção deixa de devolver/guardar a alternativa correta e a
--    explicação: o artesão vê só se acertou ou errou cada questão e
--    quais módulos revisar (decisão da Etapa 6). O gabarito continua
--    em assessment_answer_keys, inacessível pelo app.
-- 3) Tentativas ilimitadas (já era assim). O intervalo entre tentativas
--    continua configurável por avaliação (cooldown_minutes; 0 = sem espera).
-- =====================================================================

BEGIN;

-- 1. Nota mínima 6 ----------------------------------------------------
ALTER TABLE public.assessments ALTER COLUMN passing_score SET DEFAULT 6;
UPDATE public.assessments SET passing_score = 6 WHERE passing_score = 7;

-- Recalcula "aprovado" das tentativas já feitas com a nova nota mínima.
UPDATE public.assessment_attempts t
   SET passed = t.score >= a.passing_score
  FROM public.assessments a
 WHERE a.id = t.assessment_id AND t.passed IS DISTINCT FROM (t.score >= a.passing_score);

-- 2. Correção sem gabarito no resultado -------------------------------
CREATE OR REPLACE FUNCTION public.submit_assessment(_assessment_id UUID, _answers JSONB)
RETURNS public.assessment_attempts
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid UUID := auth.uid();
  _a public.assessments;
  _last TIMESTAMPTZ;
  _wait INTEGER;
  _total NUMERIC := 0;
  _got NUMERIC := 0;
  _score NUMERIC;
  _result JSONB := '[]'::jsonb;
  _q RECORD;
  _chosen INTEGER;
  _row public.assessment_attempts;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Faça login para continuar'; END IF;
  SELECT * INTO _a FROM public.assessments WHERE id = _assessment_id AND active;
  IF NOT FOUND THEN RAISE EXCEPTION 'Avaliação não encontrada'; END IF;
  IF NOT private.can_access_course(_a.course_id) THEN RAISE EXCEPTION 'Sem acesso a esta avaliação'; END IF;

  IF NOT EXISTS (SELECT 1 FROM public.user_course_state
                 WHERE user_id = _uid AND course_id = _a.course_id AND completed_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Conclua todos os módulos obrigatórios antes da avaliação';
  END IF;

  SELECT max(created_at) INTO _last FROM public.assessment_attempts
  WHERE user_id = _uid AND assessment_id = _assessment_id;
  IF _last IS NOT NULL AND _last > now() - make_interval(mins => _a.cooldown_minutes) THEN
    _wait := greatest(1, ceil(extract(epoch FROM (_last + make_interval(mins => _a.cooldown_minutes) - now())) / 60)::int);
    RAISE EXCEPTION 'Aguarde % minuto(s) para tentar novamente', _wait;
  END IF;

  FOR _q IN
    SELECT q.id, q.position, q.weight, q.module_id, k.correct_index
    FROM public.assessment_questions q
    JOIN public.assessment_answer_keys k ON k.question_id = q.id
    WHERE q.assessment_id = _assessment_id ORDER BY q.position
  LOOP
    _chosen := CASE WHEN jsonb_typeof(_answers -> _q.id::text) = 'number'
                    THEN (_answers ->> _q.id::text)::int END;
    _total := _total + _q.weight;
    IF _chosen = _q.correct_index THEN _got := _got + _q.weight; END IF;
    -- Só o necessário para a tela: acertou/errou e o módulo para revisar.
    _result := _result || jsonb_build_object(
      'question_id', _q.id, 'position', _q.position, 'chosen', _chosen,
      'correct', _chosen IS NOT DISTINCT FROM _q.correct_index,
      'module_id', _q.module_id);
  END LOOP;

  IF _total = 0 THEN RAISE EXCEPTION 'Avaliação sem questões'; END IF;
  _score := round(10 * _got / _total, 2);

  BEGIN
    INSERT INTO public.assessment_attempts
      (user_id, assessment_id, attempt_number, score, passed, answers, result)
    VALUES (_uid, _assessment_id,
            coalesce((SELECT max(attempt_number) FROM public.assessment_attempts
                      WHERE user_id = _uid AND assessment_id = _assessment_id), 0) + 1,
            _score, _score >= _a.passing_score, coalesce(_answers, '{}'::jsonb), _result)
    RETURNING * INTO _row;
  EXCEPTION WHEN unique_violation THEN
    -- Dois envios ao mesmo tempo (ex.: clique duplo): só o primeiro vale.
    RAISE EXCEPTION 'Esta tentativa já foi enviada';
  END;
  RETURN _row;
END; $$;

GRANT EXECUTE ON FUNCTION public.submit_assessment(UUID, JSONB) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.submit_assessment(UUID, JSONB) FROM anon, public;

-- Remove o gabarito de tentativas antigas (feitas antes desta etapa).
UPDATE public.assessment_attempts
   SET result = (SELECT coalesce(jsonb_agg(e - 'correct_index' - 'explanation'), '[]'::jsonb)
                   FROM jsonb_array_elements(result) e)
 WHERE result::text LIKE '%correct_index%' OR result::text LIKE '%explanation%';

COMMIT;
