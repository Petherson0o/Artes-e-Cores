/**
 * Formulário de novidade do Arrocha News — usado na sugestão da comunidade
 * (campos básicos) e no admin (campos extras: fonte, imagem, destaque, status).
 */
import { useState, type FormEvent } from "react";
import {
  NEWS_TYPE_META,
  NEWS_TYPES,
  UFS,
  type NewsInsert,
  type NewsItem,
  type NewsType,
} from "@/lib/news";
import { cn } from "@/lib/utils";
import { lpButton, lpButtonOutline } from "@/components/learning/common";

export type NewsFormValues = {
  type: NewsType;
  title: string;
  summary: string;
  link_url: string;
  city: string;
  state: string;
  is_national: boolean;
  starts_on: string;
  ends_on: string;
  deadline_on: string;
  // somente admin
  source_name: string;
  image_url: string;
  pinned: boolean;
  status: "published" | "pending";
};

export function emptyNewsForm(
  item?: NewsItem | null,
  defaultState?: string | null,
): NewsFormValues {
  return {
    type: item?.type ?? "feira",
    title: item?.title ?? "",
    summary: item?.summary ?? "",
    link_url: item?.link_url ?? "",
    city: item?.city ?? "",
    state: item?.state ?? defaultState ?? "",
    is_national: item?.is_national ?? false,
    starts_on: item?.starts_on ?? "",
    ends_on: item?.ends_on ?? "",
    deadline_on: item?.deadline_on ?? "",
    source_name: item?.source_name ?? "",
    image_url: item?.image_url ?? "",
    pinned: item?.pinned ?? false,
    status: item?.status === "pending" ? "pending" : "published",
  };
}

/** Converte o formulário em colunas da tabela (strings vazias são limpas em cleanNewsInput). */
export function formToRow(v: NewsFormValues, admin: boolean): Partial<NewsInsert> {
  const dated = v.type === "feira" || v.type === "evento";
  const deadline = v.type === "edital" || v.type === "oportunidade" || v.type === "evento";
  const row: Partial<NewsInsert> = {
    type: v.type,
    title: v.title,
    summary: v.summary,
    link_url: v.link_url,
    city: v.city,
    state: v.state,
    is_national: v.is_national,
    starts_on: dated ? v.starts_on : "",
    ends_on: dated ? v.ends_on : "",
    deadline_on: deadline ? v.deadline_on : "",
  };
  if (admin) {
    Object.assign(row, {
      source_name: v.source_name,
      image_url: v.image_url,
      pinned: v.pinned,
      status: v.status,
    });
  }
  return row;
}

const input =
  "h-11 w-full rounded-xl border-2 border-lp-track bg-lp-panel px-3 text-sm text-lp-ink focus:border-lp-orange focus:outline-none";
const label = "grid gap-1 text-sm font-semibold text-lp-ink";

export function NewsForm({
  initial,
  admin = false,
  submitLabel,
  pending,
  onSubmit,
  onCancel,
}: {
  initial: NewsFormValues;
  admin?: boolean;
  submitLabel: string;
  pending?: boolean;
  onSubmit: (v: NewsFormValues) => void;
  onCancel: () => void;
}) {
  const [v, setV] = useState<NewsFormValues>(initial);
  const set = <K extends keyof NewsFormValues>(k: K, value: NewsFormValues[K]) =>
    setV((s) => ({ ...s, [k]: value }));
  const dated = v.type === "feira" || v.type === "evento";
  const deadline = v.type === "edital" || v.type === "oportunidade" || v.type === "evento";

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit(v);
  };

  return (
    <form onSubmit={submit} className="grid gap-4 font-lp">
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-semibold text-lp-ink">Tipo</legend>
        <div className="flex flex-wrap gap-2">
          {NEWS_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={v.type === t}
              onClick={() => set("type", t)}
              className={cn(
                "h-10 rounded-full border-2 px-4 text-sm font-semibold transition-colors",
                v.type === t
                  ? "border-lp-orange bg-lp-orange text-lp-on-orange"
                  : "border-lp-track bg-lp-panel text-lp-ink hover:border-lp-orange",
              )}
            >
              {NEWS_TYPE_META[t].label}
            </button>
          ))}
        </div>
      </fieldset>

      <label className={label}>
        Título *
        <input
          className={input}
          required
          minLength={3}
          maxLength={160}
          value={v.title}
          onChange={(e) => set("title", e.target.value)}
          placeholder="Ex.: Feira de Artesanato do Crato"
        />
      </label>

      <label className={label}>
        Resumo
        <textarea
          className={cn(input, "h-auto min-h-24 py-2")}
          maxLength={600}
          value={v.summary}
          onChange={(e) => set("summary", e.target.value)}
          placeholder="O que é, para quem, como participar..."
        />
      </label>

      <label className={label}>
        Link para mais informações
        <input
          className={input}
          type="url"
          value={v.link_url}
          onChange={(e) => set("link_url", e.target.value)}
          placeholder="https://..."
        />
      </label>

      <label className="flex items-center gap-2 text-sm font-semibold text-lp-ink">
        <input
          type="checkbox"
          className="h-5 w-5 accent-[var(--lp-orange)]"
          checked={v.is_national}
          onChange={(e) => set("is_national", e.target.checked)}
        />
        Vale para o Brasil todo
      </label>
      {!v.is_national && (
        <div className="grid grid-cols-[1fr_96px] gap-3">
          <label className={label}>
            Cidade
            <input
              className={input}
              value={v.city}
              onChange={(e) => set("city", e.target.value)}
              placeholder="Ex.: Fortaleza"
            />
          </label>
          <label className={label}>
            UF
            <select
              className={input}
              value={v.state}
              onChange={(e) => set("state", e.target.value)}
            >
              <option value="">—</option>
              {UFS.map((uf) => (
                <option key={uf} value={uf}>
                  {uf}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {(dated || deadline) && (
        <div className="grid gap-3 sm:grid-cols-3">
          {dated && (
            <>
              <label className={label}>
                Começa em
                <input
                  className={input}
                  type="date"
                  value={v.starts_on}
                  onChange={(e) => set("starts_on", e.target.value)}
                />
              </label>
              <label className={label}>
                Termina em
                <input
                  className={input}
                  type="date"
                  value={v.ends_on}
                  min={v.starts_on || undefined}
                  onChange={(e) => set("ends_on", e.target.value)}
                />
              </label>
            </>
          )}
          {deadline && (
            <label className={label}>
              {v.type === "evento" ? "Inscrições até" : "Prazo de inscrição"}
              <input
                className={input}
                type="date"
                value={v.deadline_on}
                onChange={(e) => set("deadline_on", e.target.value)}
              />
            </label>
          )}
        </div>
      )}

      {admin && (
        <div className="grid gap-3 rounded-2xl bg-lp-bg p-3">
          <label className={label}>
            Fonte (quem divulgou)
            <input
              className={input}
              value={v.source_name}
              onChange={(e) => set("source_name", e.target.value)}
              placeholder="Ex.: Sebrae CE"
            />
          </label>
          <label className={label}>
            Imagem (link da imagem, opcional)
            <input
              className={input}
              type="url"
              value={v.image_url}
              onChange={(e) => set("image_url", e.target.value)}
              placeholder="https://..."
            />
          </label>
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2 text-sm font-semibold text-lp-ink">
              <input
                type="checkbox"
                className="h-5 w-5 accent-[var(--lp-orange)]"
                checked={v.pinned}
                onChange={(e) => set("pinned", e.target.checked)}
              />
              Destaque (fica no topo)
            </label>
            <label className="flex items-center gap-2 text-sm font-semibold text-lp-ink">
              <input
                type="checkbox"
                className="h-5 w-5 accent-[var(--lp-orange)]"
                checked={v.status === "published"}
                onChange={(e) => set("status", e.target.checked ? "published" : "pending")}
              />
              Publicar agora
            </label>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 pt-1">
        <button type="button" className={lpButtonOutline} onClick={onCancel}>
          Cancelar
        </button>
        <button type="submit" className={lpButton} disabled={pending}>
          {pending ? "Enviando..." : submitLabel}
        </button>
      </div>
    </form>
  );
}
