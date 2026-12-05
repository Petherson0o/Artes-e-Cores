-- =====================================================================
-- ARTE & CORES — ARROCHA NEWS: AGENDAMENTO DO COLETOR
-- ---------------------------------------------------------------------
-- Faz o robô buscar novidades sozinho a cada 6 horas.
-- Executar no SQL Editor DEPOIS de publicar a função:
--     supabase functions deploy arrocha-news-coletor
--     supabase secrets set ARROCHA_NEWS_CRON_SECRET=<a mesma senha usada abaixo>
--
-- ANTES DE EXECUTAR, troque os 3 valores marcados com <<< >>>:
--   <<<PROJECT_REF>>>  -> o código do projeto (aparece na URL: https://<ref>.supabase.co)
--   <<<ANON_KEY>>>     -> Project Settings → API → chave "anon public"
--   <<<CRON_SECRET>>>  -> a mesma senha do "supabase secrets set" acima
--
-- Para mudar a frequência, troque '0 */6 * * *' (a cada 6h) por, ex.,
-- '0 8,14,20 * * *' (às 8h, 14h e 20h UTC).
-- Para parar:  select cron.unschedule('arrocha-news-coletor');
-- =====================================================================

-- Extensões (no Supabase: Database → Extensions; o comando abaixo também ativa)
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Remove agendamento anterior com o mesmo nome (se existir), para poder reexecutar.
SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'arrocha-news-coletor';

SELECT cron.schedule(
  'arrocha-news-coletor',
  '0 */6 * * *',
  $$
  SELECT net.http_post(
    url     := 'https://<<<PROJECT_REF>>>.supabase.co/functions/v1/arrocha-news-coletor',
    headers := jsonb_build_object(
      'Content-Type',  'application/json',
      'Authorization', 'Bearer <<<ANON_KEY>>>',
      'x-cron-secret', '<<<CRON_SECRET>>>'
    ),
    body    := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);

-- Conferir:   select jobname, schedule, active from cron.job;
-- Histórico:  select * from cron.job_run_details order by start_time desc limit 10;
