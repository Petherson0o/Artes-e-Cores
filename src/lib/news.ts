/**
 * Arrocha News — camada de dados.
 *
 * Novidades do mundo do artesanato (editais, feiras/bazares, eventos, notícias,
 * oportunidades). Regras importantes ficam no banco (SETUP_ARROCHA_NEWS.sql):
 * só o publicado aparece; itens vencidos somem sozinhos (get_news_feed);
 * sugestões da comunidade entram como "pendente" até um admin aprovar.
 *
 * Para um tipo novo no futuro: acrescente no enum news_type (banco) e em NEWS_TYPE_META.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { useAuth } from "@/lib/auth";

export type NewsItem = Database["public"]["Tables"]["news_items"]["Row"];
export type NewsInsert = Database["public"]["Tables"]["news_items"]["Insert"];
export type NewsType = Database["public"]["Enums"]["news_type"];
export type NewsStatus = Database["public"]["Enums"]["news_status"];
export type NewsSource = Database["public"]["Tables"]["news_sources"]["Row"];
export type NewsSourceInsert = Database["public"]["Tables"]["news_sources"]["Insert"];
export type SourceKind = "mapas_culturais" | "rss";

export const SOURCE_KIND_META: Record<SourceKind, { label: string; hint: string }> = {
  mapas_culturais: {
    label: "Mapas Culturais (editais)",
    hint: "Endereço do portal, ex.: https://mapacultural.secult.ce.gov.br — busca editais com inscrição aberta.",
  },
  rss: {
    label: "Feed RSS/Atom (notícias)",
    hint: "Endereço do feed, ex.: https://agenciabrasil.ebc.com.br/feed/ultimasnoticias/feed.xml",
  },
};

export const NEWS_TYPE_META: Record<NewsType, { label: string; plural: string }> = {
  edital: { label: "Edital", plural: "Editais" },
  feira: { label: "Feira e bazar", plural: "Feiras e bazares" },
  evento: { label: "Evento", plural: "Eventos" },
  noticia: { label: "Notícia", plural: "Notícias" },
  oportunidade: { label: "Oportunidade", plural: "Oportunidades" },
};
export const NEWS_TYPES = Object.keys(NEWS_TYPE_META) as NewsType[];

export const UFS = [
  "AC",
  "AL",
  "AP",
  "AM",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MT",
  "MS",
  "MG",
  "PA",
  "PB",
  "PR",
  "PE",
  "PI",
  "RJ",
  "RN",
  "RS",
  "RO",
  "RR",
  "SC",
  "SP",
  "SE",
  "TO",
] as const;

export const newsKeys = {
  feed: ["news", "feed"] as const,
  mine: (uid?: string) => ["news", "mine", uid] as const,
  admin: (status: NewsStatus | "all") => ["news", "admin", status] as const,
};

// ---------------------------------------------------------------------------
// Funções puras
// ---------------------------------------------------------------------------
const parseDate = (d: string) => new Date(`${d}T12:00:00`);
const fmt = (d: string) =>
  parseDate(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

/** Dias até uma data (0 = hoje). */
export function daysUntil(d: string, today: Date = new Date()): number {
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  return Math.round((parseDate(d).getTime() - t.getTime()) / 86_400_000);
}

/** Linha de data do cartão: "Inscrições até 15/12 · faltam 3 dias", "12/12 a 14/12"… */
export function newsDateLine(
  n: Pick<NewsItem, "starts_on" | "ends_on" | "deadline_on">,
  today = new Date(),
) {
  if (n.deadline_on) {
    const d = daysUntil(n.deadline_on, today);
    const left =
      d === 0 ? "último dia!" : d === 1 ? "falta 1 dia" : d > 1 ? `faltam ${d} dias` : "";
    return {
      text: `Inscrições até ${fmt(n.deadline_on)}${left ? ` · ${left}` : ""}`,
      urgent: d >= 0 && d <= 3,
    };
  }
  if (n.starts_on) {
    const range =
      n.ends_on && n.ends_on !== n.starts_on
        ? `${fmt(n.starts_on)} a ${fmt(n.ends_on)}`
        : fmt(n.starts_on);
    const d = daysUntil(n.starts_on, today);
    const when = d === 0 ? " · é hoje!" : d === 1 ? " · amanhã" : "";
    return { text: `${range}${when}`, urgent: d >= 0 && d <= 1 };
  }
  return null;
}

export function newsPlace(n: Pick<NewsItem, "city" | "state" | "is_national">) {
  if (n.is_national) return "Brasil";
  if (n.city && n.state) return `${n.city} - ${n.state}`;
  return n.city ?? n.state ?? null;
}

/** Ordena: destaques, depois da UF da pessoa, depois o resto (mantendo a ordem do feed). */
export function sortForUser(items: NewsItem[], userState?: string | null) {
  const uf = userState?.toUpperCase();
  const rank = (n: NewsItem) => (n.pinned ? 0 : uf && n.state === uf ? 1 : 2);
  return items
    .map((n, i) => ({ n, i }))
    .sort((a, b) => rank(a.n) - rank(b.n) || a.i - b.i)
    .map((x) => x.n);
}

// ---------------------------------------------------------------------------
// "Novo": último acesso ao painel guardado no navegador (funciona sem login)
// ---------------------------------------------------------------------------
const SEEN_KEY = "arte-cores:arrocha-news:last-seen";

export function getLastSeen(): string | null {
  try {
    return window.localStorage.getItem(SEEN_KEY);
  } catch {
    return null;
  }
}
export function markSeen(at: string = new Date().toISOString()) {
  try {
    window.localStorage.setItem(SEEN_KEY, at);
    window.dispatchEvent(new Event("arrocha-news-seen"));
  } catch {
    // sem armazenamento: o pontinho só não some
  }
}
export function isNew(n: Pick<NewsItem, "published_at">, lastSeen: string | null) {
  if (!n.published_at) return false;
  return !lastSeen || n.published_at > lastSeen;
}

// ---------------------------------------------------------------------------
// Supabase
// ---------------------------------------------------------------------------
export async function fetchNewsFeed(): Promise<NewsItem[]> {
  const { data, error } = await supabase.rpc("get_news_feed");
  if (error) throw error;
  return (data ?? []) as NewsItem[];
}

export function useNewsFeed() {
  return useQuery({ queryKey: newsKeys.feed, queryFn: fetchNewsFeed, staleTime: 5 * 60 * 1000 });
}

export type NewsSuggestion = Pick<
  NewsInsert,
  | "type"
  | "title"
  | "summary"
  | "link_url"
  | "city"
  | "state"
  | "is_national"
  | "starts_on"
  | "ends_on"
  | "deadline_on"
>;

/** Limpa campos vazios e valida o básico antes de gravar. */
export function cleanNewsInput<T extends Partial<NewsInsert>>(input: T): T {
  const out: Partial<NewsInsert> = { ...input };
  for (const k of Object.keys(out) as (keyof NewsInsert)[]) {
    const v = out[k];
    if (typeof v === "string")
      (out as Record<string, unknown>)[k] = v.trim() === "" ? null : v.trim();
  }
  if (out.state) out.state = out.state.toUpperCase();
  if (out.is_national) {
    out.city = null;
    out.state = null;
  }
  if ((out.title ?? "").length < 3) throw new Error("Escreva um título com pelo menos 3 letras.");
  if (out.link_url && !/^https?:\/\//i.test(out.link_url))
    throw new Error("O link precisa começar com http:// ou https://");
  if (out.starts_on && out.ends_on && out.ends_on < out.starts_on)
    throw new Error("A data de fim não pode ser antes do início.");
  return out as T;
}

export function useSuggestNews() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: NewsSuggestion) => {
      if (!user) throw new Error("Entre na sua conta para sugerir uma novidade.");
      const row = cleanNewsInput({ ...input, submitted_by: user.id, source: "comunidade" });
      const { error } = await supabase.from("news_items").insert(row);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["news", "mine"] }),
  });
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------
export function useAdminNews(status: NewsStatus | "all") {
  const { user } = useAuth();
  return useQuery({
    queryKey: newsKeys.admin(status),
    enabled: !!user,
    queryFn: async () => {
      let q = supabase
        .from("news_items")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200);
      if (status !== "all") q = q.eq("status", status);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as NewsItem[];
    },
  });
}

export function useSaveNews() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { id?: string | undefined; values: Partial<NewsInsert> }) => {
      const values = cleanNewsInput(v.values);
      if (v.id) {
        const { error } = await supabase.from("news_items").update(values).eq("id", v.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("news_items").insert({
          ...(values as NewsInsert),
          source: "admin",
          status: values.status ?? "published",
          reviewed_by: user?.id ?? null,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["news"] }),
  });
}

export function useReviewNews() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { id: string; status: NewsStatus; note?: string | null }) => {
      const { error } = await supabase
        .from("news_items")
        .update({ status: v.status, review_note: v.note ?? null, reviewed_by: user?.id ?? null })
        .eq("id", v.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["news"] }),
  });
}

export function useDeleteNews() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("news_items").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["news"] }),
  });
}

export function newsErrorMessage(e: unknown): string {
  const msg = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e);
  if (/fetch|network/i.test(msg)) return "Sem conexão. Verifique sua internet e tente novamente.";
  if (/link_url_check/.test(msg)) return "O link precisa começar com http:// ou https://";
  if (/title_check/.test(msg)) return "O título precisa ter entre 3 e 160 caracteres.";
  return msg || "Algo deu errado. Tente novamente.";
}

// ---------------------------------------------------------------------------
// Coletor automático — fontes (somente admin)
// ---------------------------------------------------------------------------
export const COLLECTOR_FUNCTION = "arrocha-news-coletor";

export function useNewsSources() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["news", "sources"],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("news_sources").select("*").order("created_at");
      if (error) throw error;
      return (data ?? []) as NewsSource[];
    },
  });
}

/** Palavras separadas por vírgula ou linha → lista limpa, sem repetir. */
export function parseKeywords(text: string): string[] {
  const seen = new Set<string>();
  return text
    .split(/[,\n;]/)
    .map((k) => k.trim())
    .filter((k) => k.length > 0 && !seen.has(k.toLowerCase()) && (seen.add(k.toLowerCase()), true));
}

export function useSaveSource() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { id?: string | undefined; values: Partial<NewsSourceInsert> }) => {
      const values = { ...v.values };
      if (values.url !== undefined) {
        values.url = values.url.trim();
        if (!/^https:\/\//i.test(values.url))
          throw new Error("O endereço da fonte precisa começar com https://");
      }
      if (values.name !== undefined && values.name.trim().length < 2)
        throw new Error("Dê um nome para a fonte.");
      if (values.is_national) values.default_state = null;
      if (values.default_state) values.default_state = values.default_state.toUpperCase();
      if (v.id) {
        const { error } = await supabase.from("news_sources").update(values).eq("id", v.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("news_sources").insert(values as NewsSourceInsert);
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["news", "sources"] }),
  });
}

export function useDeleteSource() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("news_sources").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["news", "sources"] }),
  });
}

export type CollectorReport = {
  ran_at: string;
  sources: { source: string; ok: boolean; fetched: number; added: number; error?: string }[];
};

/** Chama o robô agora (todas as fontes ativas ou só uma). */
export function useRunCollector() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (sourceId?: string) => {
      const { data, error } = await supabase.functions.invoke(COLLECTOR_FUNCTION, {
        body: sourceId ? { source_id: sourceId } : {},
      });
      if (error) {
        const msg = String((error as { message?: string }).message ?? error);
        if (/Failed to send|fetch|not found|404/i.test(msg))
          throw new Error(
            "O robô ainda não foi publicado no Supabase (supabase functions deploy arrocha-news-coletor).",
          );
        throw error;
      }
      return data as CollectorReport;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["news"] }),
  });
}
