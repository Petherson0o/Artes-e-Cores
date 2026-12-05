/**
 * Admin → Arrocha News → Fontes
 * Fontes externas que o robô (Edge Function "arrocha-news-coletor") consulta
 * sozinho a cada poucas horas. Aqui o admin liga/desliga, escolhe se publica
 * direto ou manda para aprovação, ajusta as palavras-chave e pode "Buscar agora".
 */
import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import {
  NEWS_TYPE_META,
  NEWS_TYPES,
  SOURCE_KIND_META,
  UFS,
  newsErrorMessage,
  parseKeywords,
  useDeleteSource,
  useNewsSources,
  useRunCollector,
  useSaveSource,
  type CollectorReport,
  type NewsSource,
  type NewsType,
  type SourceKind,
} from "@/lib/news";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

function reportToast(r: CollectorReport) {
  const added = r.sources.reduce((s, x) => s + x.added, 0);
  const failed = r.sources.filter((x) => !x.ok);
  if (failed.length) {
    toast.warning(
      `${added} ${added === 1 ? "novidade nova" : "novidades novas"}. ${failed.length} ${failed.length === 1 ? "fonte falhou" : "fontes falharam"}: ${failed.map((f) => f.source).join(", ")}`,
    );
  } else {
    toast.success(
      added === 0
        ? "Busca concluída: nenhuma novidade nova."
        : `${added} ${added === 1 ? "novidade nova encontrada" : "novidades novas encontradas"}! Confira em "Sugestões pendentes".`,
    );
  }
}

export function AdminNewsSources() {
  const sources = useNewsSources();
  const save = useSaveSource();
  const del = useDeleteSource();
  const run = useRunCollector();
  const [editing, setEditing] = useState<NewsSource | "new" | null>(null);
  const [runningId, setRunningId] = useState<string | "all" | null>(null);

  const runNow = (id?: string) => {
    setRunningId(id ?? "all");
    run.mutate(id, {
      onSuccess: reportToast,
      onError: (e) => toast.error(newsErrorMessage(e)),
      onSettled: () => setRunningId(null),
    });
  };
  const toggle = (s: NewsSource, field: "active" | "auto_publish", value: boolean) =>
    save.mutate(
      { id: s.id, values: { [field]: value } },
      { onError: (e) => toast.error(newsErrorMessage(e)) },
    );

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 rounded-lg bg-muted/50 p-3 text-sm">
        <p>
          O robô do Arrocha News consulta estas fontes <strong>sozinho, a cada 6 horas</strong>, e
          traz só o que tiver as palavras-chave do artesanato. As novidades encontradas vão para{" "}
          <strong>“Sugestões pendentes”</strong>, a não ser que a fonte esteja em “Publicar direto”.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => runNow()} disabled={runningId !== null}>
            <RefreshCw
              className={`mr-1 h-4 w-4 ${runningId === "all" ? "animate-spin" : ""}`}
              aria-hidden
            />
            {runningId === "all" ? "Buscando..." : "Buscar em todas agora"}
          </Button>
          <Button size="sm" variant="outline" onClick={() => setEditing("new")}>
            <Plus className="mr-1 h-4 w-4" aria-hidden /> Nova fonte
          </Button>
        </div>
      </div>

      {sources.isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando fontes...</p>
      ) : sources.error ? (
        <p className="text-sm">Não foi possível carregar. {newsErrorMessage(sources.error)}</p>
      ) : (sources.data ?? []).length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma fonte cadastrada.</p>
      ) : (
        <ul className="grid gap-3">
          {(sources.data ?? []).map((s) => (
            <li key={s.id} className="grid gap-2 rounded-lg border border-border p-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">{s.name}</p>
                <Badge variant="secondary">
                  {SOURCE_KIND_META[s.kind as SourceKind]?.label ?? s.kind}
                </Badge>
                <Badge variant="outline">{NEWS_TYPE_META[s.default_type].label}</Badge>
                <Badge variant="outline">
                  {s.is_national ? "Brasil" : (s.default_state ?? "—")}
                </Badge>
                {!s.active && <Badge variant="outline">Desligada</Badge>}
              </div>
              <a
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-fit max-w-full items-center gap-1 truncate text-xs text-primary hover:underline"
              >
                <span className="truncate">{s.url}</span>{" "}
                <ExternalLink className="h-3 w-3 shrink-0" aria-hidden />
              </a>
              <p className="text-xs">
                {!s.last_run_at ? (
                  <span className="inline-flex items-center gap-1 text-muted-foreground">
                    <Clock className="h-3.5 w-3.5" aria-hidden /> Ainda não buscou
                  </span>
                ) : s.last_status === "ok" ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Última busca{" "}
                    {fmtDateTime(s.last_run_at)} · {plural(s.last_fetched ?? 0, "lido", "lidos")} ·{" "}
                    {plural(s.last_added ?? 0, "novo", "novos")}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-destructive">
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> Falhou em{" "}
                    {fmtDateTime(s.last_run_at)}: {s.last_error}
                  </span>
                )}
              </p>
              <p className="text-xs text-muted-foreground">
                <strong className="text-foreground">Palavras-chave:</strong>{" "}
                {s.keywords.length ? s.keywords.join(", ") : "nenhuma (traz tudo)"}
              </p>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <label className="inline-flex items-center gap-2 text-xs font-medium">
                  <Switch
                    checked={s.active}
                    onCheckedChange={(v) => toggle(s, "active", v)}
                    aria-label="Fonte ligada"
                  />
                  Ligada
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-medium">
                  <Switch
                    checked={s.auto_publish}
                    onCheckedChange={(v) => toggle(s, "auto_publish", v)}
                    aria-label="Publicar direto, sem aprovação"
                  />
                  Publicar direto (sem aprovação)
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={runningId !== null}
                  onClick={() => runNow(s.id)}
                >
                  <RefreshCw
                    className={`mr-1 h-4 w-4 ${runningId === s.id ? "animate-spin" : ""}`}
                    aria-hidden
                  />
                  {runningId === s.id ? "Buscando..." : "Buscar agora"}
                </Button>
                <Button size="sm" variant="outline" onClick={() => setEditing(s)}>
                  <Pencil className="mr-1 h-4 w-4" aria-hidden /> Editar
                </Button>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button size="sm" variant="ghost" className="text-destructive">
                      <Trash2 className="mr-1 h-4 w-4" aria-hidden /> Excluir
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Excluir a fonte “{s.name}”?</AlertDialogTitle>
                      <AlertDialogDescription>
                        O robô deixa de consultá-la. As novidades que já vieram dela continuam no
                        Arrocha News.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancelar</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={() =>
                          del.mutate(s.id, {
                            onSuccess: () => toast.success("Fonte excluída"),
                            onError: (e) => toast.error(newsErrorMessage(e)),
                          })
                        }
                      >
                        Excluir
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[92vh] w-[calc(100%-1.5rem)] max-w-lg overflow-y-auto">
          <DialogTitle>{editing === "new" ? "Nova fonte" : "Editar fonte"}</DialogTitle>
          <DialogDescription>
            De onde o robô do Arrocha News vai buscar novidades.
          </DialogDescription>
          {editing !== null && (
            <SourceForm
              initial={editing === "new" ? null : editing}
              pending={save.isPending}
              onCancel={() => setEditing(null)}
              onSubmit={(values) =>
                save.mutate(
                  { id: editing === "new" ? undefined : editing.id, values },
                  {
                    onSuccess: () => {
                      setEditing(null);
                      toast.success("Fonte salva");
                    },
                    onError: (e) => toast.error(newsErrorMessage(e)),
                  },
                )
              }
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

const field = "grid gap-1 text-sm font-medium";
const input =
  "h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

function SourceForm({
  initial,
  pending,
  onSubmit,
  onCancel,
}: {
  initial: NewsSource | null;
  pending: boolean;
  onSubmit: (v: Partial<NewsSource>) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [kind, setKind] = useState<SourceKind>((initial?.kind as SourceKind) ?? "rss");
  const [url, setUrl] = useState(initial?.url ?? "");
  const [type, setType] = useState<NewsType>(initial?.default_type ?? "noticia");
  const [isNational, setIsNational] = useState(initial?.is_national ?? false);
  const [uf, setUf] = useState(initial?.default_state ?? "CE");
  const [keywords, setKeywords] = useState((initial?.keywords ?? []).join(", "));
  const [maxItems, setMaxItems] = useState(initial?.max_items ?? 20);

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({
          name: name.trim(),
          kind,
          url,
          default_type: type,
          is_national: isNational,
          default_state: isNational ? null : uf || null,
          keywords: parseKeywords(keywords),
          max_items: Math.min(100, Math.max(1, Number(maxItems) || 20)),
        });
      }}
    >
      <label className={field}>
        Nome (aparece como “Fonte:” no cartão) *
        <input
          className={input}
          required
          minLength={2}
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label className={field}>
        Tipo de fonte
        <select
          className={input}
          value={kind}
          onChange={(e) => setKind(e.target.value as SourceKind)}
        >
          {(Object.keys(SOURCE_KIND_META) as SourceKind[]).map((k) => (
            <option key={k} value={k}>
              {SOURCE_KIND_META[k].label}
            </option>
          ))}
        </select>
      </label>
      <label className={field}>
        Endereço *
        <input
          className={input}
          type="url"
          required
          placeholder="https://..."
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <span className="text-xs font-normal text-muted-foreground">
          {SOURCE_KIND_META[kind].hint}
        </span>
      </label>
      <label className={field}>
        As novidades desta fonte entram como
        <select
          className={input}
          value={type}
          onChange={(e) => setType(e.target.value as NewsType)}
        >
          {NEWS_TYPES.map((t) => (
            <option key={t} value={t}>
              {NEWS_TYPE_META[t].label}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap items-end gap-4">
        <label className="inline-flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            className="h-4 w-4"
            checked={isNational}
            onChange={(e) => setIsNational(e.target.checked)}
          />
          Vale para o Brasil todo
        </label>
        {!isNational && (
          <label className={field}>
            UF
            <select className={`${input} w-24`} value={uf} onChange={(e) => setUf(e.target.value)}>
              {UFS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <label className={field}>
        Palavras-chave (separadas por vírgula)
        <textarea
          className={`${input} h-auto min-h-20 py-2`}
          value={keywords}
          onChange={(e) => setKeywords(e.target.value)}
          placeholder="artesanato, artesão, economia criativa, feira, renda de bilro..."
        />
        <span className="text-xs font-normal text-muted-foreground">
          Só entra o que tiver pelo menos uma delas no título ou no resumo (acentos e maiúsculas não
          importam). Em branco = traz tudo.
        </span>
      </label>
      <label className={field}>
        Máximo de novidades por busca
        <input
          className={`${input} w-28`}
          type="number"
          min={1}
          max={100}
          value={maxItems}
          onChange={(e) => setMaxItems(Number(e.target.value))}
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Salvando..." : "Salvar"}
        </Button>
      </div>
    </form>
  );
}
