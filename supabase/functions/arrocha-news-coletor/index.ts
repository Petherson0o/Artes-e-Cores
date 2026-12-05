import { withSupabase } from "npm:@supabase/server@1";
import {
  collectSource,
  type Fetcher,
  type Source,
  todayInFortaleza,
} from "./core.ts";

const FETCH_TIMEOUT_MS = 20_000;

const fetcher: Fetcher = (url, init) =>
  fetch(url, {
    ...init,
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

const json = (body: unknown, status = 200) =>
  Response.json(body, { status });

Deno.serve(
  withSupabase(
    {
      auth: ["user", "secret:arrocha_news_cron"],
      cors: {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
          "Access-Control-Allow-Methods": "POST, OPTIONS",
        },
      },
    },
    async (req, ctx) => {
      if (req.method !== "POST") {
        return json({ error: "Use POST" }, 405);
      }

      const db = ctx.supabaseAdmin;

      // Chamadas feitas por usuários precisam ser de administradores.
      if (ctx.authMode === "user") {
        const userId = ctx.userClaims?.id;

        if (!userId) {
          return json({ error: "Não autorizado" }, 401);
        }

        const { data: role, error: roleError } = await db
          .from("user_roles")
          .select("role")
          .eq("user_id", userId)
          .eq("role", "admin")
          .maybeSingle();

        if (roleError) {
          return json({ error: "Erro ao verificar permissões" }, 500);
        }

        if (!role) {
          return json(
            { error: "Apenas administradores podem buscar novidades" },
            403,
          );
        }
      }

      // Lê o corpo sem transformar JSON inválido em coleta geral.
      let body: { source_id?: string } = {};

      try {
        const raw = await req.text();

        if (raw.trim()) {
          const parsed: unknown = JSON.parse(raw);

          if (
            typeof parsed !== "object" ||
            parsed === null ||
            Array.isArray(parsed)
          ) {
            return json({ error: "Corpo inválido" }, 400);
          }

          const value = parsed as Record<string, unknown>;

          if (
            value.source_id !== undefined &&
            typeof value.source_id !== "string"
          ) {
            return json({ error: "source_id inválido" }, 400);
          }

          body = value as { source_id?: string };
        }
      } catch {
        return json({ error: "JSON inválido" }, 400);
      }

      let query = db.from("news_sources").select("*");

      query = body.source_id
        ? query.eq("id", body.source_id)
        : query.eq("active", true);

      const { data: sources, error: sourceError } = await query;

      if (sourceError) {
        return json({ error: sourceError.message }, 500);
      }

      const today = todayInFortaleza();

      const report: Array<{
        source: string;
        ok: boolean;
        fetched: number;
        added: number;
        error?: string;
      }> = [];

      for (const source of (sources ?? []) as Source[]) {
        const result = await collectSource(source, fetcher, today);

        let added = 0;
        let error = result.error;

        if (result.ok && result.rows.length > 0) {
          const { data: inserted, error: insertError } = await db
            .from("news_items")
            .upsert(result.rows, {
              onConflict: "external_key",
              ignoreDuplicates: true,
            })
            .select("id");

          if (insertError) {
            error = insertError.message;
          }

          added = inserted?.length ?? 0;
        }

        const ok = result.ok && !error;

        const { error: updateError } = await db
          .from("news_sources")
          .update({
            last_run_at: new Date().toISOString(),
            last_status: ok ? "ok" : "error",
            last_error: ok
              ? null
              : (error ?? "Erro desconhecido").slice(0, 500),
            last_fetched: result.fetched,
            last_added: added,
          })
          .eq("id", source.id);

        if (updateError) {
          error = error
            ? `${error}; ${updateError.message}`
            : updateError.message;
        }

        report.push({
          source: source.name,
          ok: ok && !updateError,
          fetched: result.fetched,
          added,
          ...((error || updateError)
            ? { error: error ?? updateError?.message }
            : {}),
        });
      }

      return json({
        ran_at: new Date().toISOString(),
        sources: report,
      });
    },
  ),
);
