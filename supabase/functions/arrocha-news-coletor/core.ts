/**
 * Arrocha News — coletor automático (lógica pura, sem dependência de ambiente).
 *
 * Lê fontes externas, filtra pelo mundo do artesanato e devolve linhas prontas
 * para a tabela news_items. Usado pela Edge Function (index.ts) e pelos testes.
 *
 * Tipos de fonte suportados:
 *  - "mapas_culturais": plataformas Mapas Culturais (ex.: Mapa Cultural do Ceará).
 *    Busca oportunidades (editais) com inscrições ainda abertas pela API pública
 *    /api/opportunity/find, filtrando registrationTo=GTE(hoje).
 *  - "rss": qualquer feed RSS 2.0 ou Atom (ex.: Agência Brasil).
 *
 * Para um tipo de fonte novo: escreva um parser que devolva Candidate[] e
 * acrescente um "case" em collectSource().
 */

export type SourceKind = "mapas_culturais" | "rss";
export type NewsType = "edital" | "feira" | "evento" | "noticia" | "oportunidade";

export type Source = {
  id: string;
  name: string;
  kind: SourceKind;
  url: string;
  default_type: NewsType;
  default_state: string | null;
  is_national: boolean;
  keywords: string[];
  auto_publish: boolean;
  max_items: number;
};

export type Candidate = {
  title: string;
  link: string;
  summary: string | null;
  keywords_text?: string;
  published: string | null; // ISO
  starts_on: string | null; // YYYY-MM-DD
  ends_on: string | null;
  deadline_on: string | null;
  image_url: string | null;
};

export type NewsRow = {
  type: NewsType;
  title: string;
  summary: string | null;
  link_url: string;
  image_url: string | null;
  source_name: string;
  city: null;
  state: string | null;
  is_national: boolean;
  starts_on: string | null;
  ends_on: string | null;
  deadline_on: string | null;
  status: "pending" | "published";
  source: "automatica";
  source_id: string;
  external_key: string;
};

export type RunResult = {
  source_id: string;
  ok: boolean;
  fetched: number; // itens lidos da fonte
  matched: number; // passaram no filtro de palavras
  rows: NewsRow[];
  error?: string;
};

export type Fetcher = (url: string, init?: { headers?: Record<string, string> }) => Promise<{
  ok: boolean;
  status: number;
  text: () => Promise<string>;
}>;

// ---------------------------------------------------------------------------
// Texto
// ---------------------------------------------------------------------------
const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  aacute: "á",
  agrave: "à",
  acirc: "â",
  atilde: "ã",
  eacute: "é",
  ecirc: "ê",
  iacute: "í",
  oacute: "ó",
  ocirc: "ô",
  otilde: "õ",
  uacute: "ú",
  ccedil: "ç",
  Aacute: "Á",
  Eacute: "É",
  Iacute: "Í",
  Oacute: "Ó",
  Uacute: "Ú",
  Ccedil: "Ç",
  Atilde: "Ã",
  Otilde: "Õ",
  Ecirc: "Ê",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  ordm: "º",
  ordf: "ª",
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1]?.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e] ?? m;
  });
}

export function cleanText(s: string | null | undefined): string {
  if (!s) return "";
  let t = s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  t = t.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ");
  t = t.replace(/<br\s*\/?>|<\/p>/gi, " ").replace(/<[^>]+>/g, " ");
  t = decodeEntities(decodeEntities(t));
  return t.replace(/\s+/g, " ").trim();
}

export function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const sp = cut.lastIndexOf(" ");
  return `${(sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,.;:–-]+$/, "")}…`;
}

export const normalize = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Sem palavras-chave = aceita tudo. Com palavras: basta uma aparecer (sem acento/maiúscula). */
/**
 * Aceita somente conteúdos diretamente relacionados ao artesanato.
 */
export function matchesKeywords(text: string, keywords: string[]): boolean {
  const t = normalize(text);

  const craftTerms = [
    "artesanato",
    "artesao",
    "artesa",
    "artesaos",
    "artesas",
    "feira de artesanato",
    "producao artesanal",
    "renda de bilro",
    "ceramica artesanal",
    "bordado artesanal",
    "trabalho artesanal",
    "mestres artesaos",
    "mestras artesas",
    "associacao de artesaos",
    "cooperativa de artesaos",
    "comunidade artesanal",
    "comunidades artesanais",
    "construcao de pifanos",
    "pifano de taquara",
    "curso de pifanos",
    "cestaria artesanal",
    "trancado de palha",
    "artesanato em palha",
  ];

  return craftTerms.some((term) => {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?:^|[^a-z0-9])${escaped}(?=$|[^a-z0-9])`).test(t);
  });
}

/** Data em YYYY-MM-DD a partir de string ISO/"2026-01-27 23:59:00", Date ou {date: "..."} (Mapas). */
export function toDateOnly(v: unknown): string | null {
  if (!v) return null;
  if (typeof v === "object" && v !== null && "date" in v) return toDateOnly((v as { date: unknown }).date);
  if (typeof v !== "string") return null;
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

function toIso(v: string | null | undefined): string | null {
  if (!v) return null;
  const d = new Date(v.trim());
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

const isHttp = (u: string) => /^https?:\/\//i.test(u);

// ---------------------------------------------------------------------------
// RSS 2.0 / Atom
// ---------------------------------------------------------------------------
function tag(block: string, name: string): string | null {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"));
  return m ? m[1]! : null;
}
function attr(block: string, name: string, attribute: string): string | null {
  const m = block.match(new RegExp(`<${name}\\b[^>]*\\b${attribute}=["']([^"']+)["'][^>]*>`, "i"));
  return m ? decodeEntities(m[1]!) : null;
}

export function parseFeed(xml: string): Candidate[] {
  const out: Candidate[] = [];
  const isAtom = /<feed[\s>]/i.test(xml) && !/<rss[\s>]/i.test(xml);
  const blocks = xml.match(isAtom ? /<entry[\s>][\s\S]*?<\/entry>/gi : /<item[\s>][\s\S]*?<\/item>/gi) ?? [];
  for (const b of blocks) {
    const title = cleanText(tag(b, "title"));
    let link = isAtom
      ? (attr(b, "link(?=[^>]*rel=[\"']alternate[\"'])", "href") ?? attr(b, "link", "href") ?? "")
      : cleanText(tag(b, "link")) || cleanText(tag(b, "guid"));
    link = link.trim();
    const summary = cleanText(
      tag(b, "description") ?? tag(b, "summary") ?? tag(b, "content:encoded") ?? tag(b, "content"),
    );
    const published = toIso(
      cleanText(tag(b, "pubDate") ?? tag(b, "published") ?? tag(b, "updated") ?? tag(b, "dc:date")),
    );
    const image = attr(b, "media:content", "url") ?? attr(b, "media:thumbnail", "url") ??
      (/<enclosure[^>]*type=["']image/i.test(b) ? attr(b, "enclosure", "url") : null);
    if (!title || !isHttp(link)) continue;
    out.push({
      title,
      link,
      summary: summary || null,
      published,
      starts_on: null,
      ends_on: null,
      deadline_on: null,
      image_url: image && isHttp(image) ? image : null,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Mapas Culturais (oportunidades/editais)
// ---------------------------------------------------------------------------
export const MAPAS_FIELDS = "id,name,shortDescription,registrationFrom,registrationTo,singleUrl,terms";

export function mapasUrl(base: string, today: string, limit = 100): string {
  const b = base.replace(/\/+$/, "");
  const q = new URLSearchParams({
    "@select": MAPAS_FIELDS,
    registrationTo: `GTE(${today})`,
    "@order": "registrationTo ASC",
    "@limit": String(limit),
  });
  return `${b}/api/opportunity/find?${q.toString()}`;
}

type MapasOpportunity = {
  id?: number | string;
  name?: string;
  shortDescription?: string | null;
  registrationFrom?: unknown;
  registrationTo?: unknown;
  singleUrl?: string | null;
  terms?: { tag?: unknown } | null;
};

export function parseMapas(json: string, base: string): Candidate[] {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error("Resposta do Mapas Culturais não é JSON válido");
  }
  const list = Array.isArray(data) ? (data as MapasOpportunity[]) : [];
  const b = base.replace(/\/+$/, "");
  const out: Candidate[] = [];
  for (const o of list) {
    const title = cleanText(o.name);
    if (!title || o.id === undefined) continue;
    const link = o.singleUrl && isHttp(o.singleUrl) ? o.singleUrl : `${b}/oportunidade/${o.id}/`;
    const rawTags = o.terms?.tag;
    const tags = Array.isArray(rawTags)
      ? rawTags.map((tag) => {
          if (typeof tag === "string") return tag;
          if (tag && typeof tag === "object" && "name" in tag) {
            return String((tag as { name: unknown }).name);
          }
          return "";
        }).filter(Boolean).join(" ")
      : "";

    out.push({
      title,
      link,
      summary: cleanText(o.shortDescription) || null,
      keywords_text: cleanText(tags),
      published: null,
      starts_on: null,
      ends_on: null,
      deadline_on: toDateOnly(o.registrationTo),
      image_url: null,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Coleta de uma fonte
// ---------------------------------------------------------------------------
export function toRow(c: Candidate, s: Source): NewsRow {
  return {
    type: s.default_type,
    title: truncate(c.title, 160),
    summary: c.summary ? truncate(c.summary, 300) : null,
    link_url: c.link,
    image_url: c.image_url,
    source_name: s.name,
    city: null,
    state: s.is_national ? null : s.default_state,
    is_national: s.is_national,
    starts_on: c.starts_on,
    ends_on: c.ends_on,
    deadline_on: c.deadline_on,
    status: s.auto_publish ? "published" : "pending",
    source: "automatica",
    source_id: s.id,
    external_key: c.link,
  };
}

export async function collectSource(s: Source, fetcher: Fetcher, today: string): Promise<RunResult> {
  const base = { source_id: s.id, fetched: 0, matched: 0, rows: [] as NewsRow[] };
  try {
    const url = s.kind === "mapas_culturais" ? mapasUrl(s.url, today) : s.url;
    const res = await fetcher(url, {
      headers: {
        "User-Agent": "ArrochaNews/1.0 (+Arte & Cores; coletor de novidades do artesanato)",
        Accept: s.kind === "mapas_culturais"
          ? "application/json"
          : "application/rss+xml, application/atom+xml, text/xml, */*",
      },
    });
    if (!res.ok) throw new Error(`A fonte respondeu com erro ${res.status}`);
    const body = await res.text();
    const items = s.kind === "mapas_culturais" ? parseMapas(body, s.url) : parseFeed(body);
    const matched = items.filter(
      (c) =>
        matchesKeywords(`${c.title} ${c.summary ?? ""} ${c.keywords_text ?? ""}`, s.keywords) &&
        (!c.deadline_on || c.deadline_on >= today),
    );
    const seen = new Set<string>();
    const rows = matched
      .filter((c) => (seen.has(c.link) ? false : (seen.add(c.link), true)))
      .slice(0, Math.max(1, s.max_items))
      .map((c) => toRow(c, s));
    return { ...base, ok: true, fetched: items.length, matched: matched.length, rows };
  } catch (e) {
    return { ...base, ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** Data de hoje (YYYY-MM-DD) no fuso do Ceará. */
export function todayInFortaleza(now: Date = new Date()): string {
  return new Date(now.getTime() - 3 * 3600_000).toISOString().slice(0, 10);
}
