/**
 * Arrocha News — botão do cabeçalho + painel lateral.
 * Visível para todos (visitante, cliente, artesão, admin).
 * Visual provisório no padrão do design tutoriais.pdf (até o design oficial).
 */
import { useEffect, useMemo, useState } from "react";
import "@fontsource/open-sans/400.css";
import "@fontsource/open-sans/600.css";
import "@fontsource/open-sans/700.css";
import "@fontsource/permanent-marker/400.css";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  CalendarDays,
  ExternalLink,
  Lightbulb,
  MapPin,
  Megaphone,
  Newspaper,
  SearchX,
  Star,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/lib/auth";
import {
  NEWS_TYPE_META,
  NEWS_TYPES,
  getLastSeen,
  isNew,
  markSeen,
  newsDateLine,
  newsErrorMessage,
  newsPlace,
  sortForUser,
  useNewsFeed,
  useSuggestNews,
  type NewsItem,
  type NewsType,
} from "@/lib/news";
import { cn } from "@/lib/utils";
import { lpButton } from "@/components/learning/common";
import { NewsForm, emptyNewsForm, formToRow } from "@/components/news/NewsForm";

const TYPE_STYLE: Record<NewsType, string> = {
  edital: "bg-lp-orange text-lp-on-orange",
  feira: "bg-lp-yellow-strong text-lp-ink",
  evento: "bg-lp-peach text-lp-ink",
  noticia: "bg-lp-ink text-lp-bg",
  oportunidade: "bg-emerald-600 text-white",
};

function useLastSeen() {
  const [lastSeen, setLastSeen] = useState<string | null>(null);
  useEffect(() => {
    setLastSeen(getLastSeen());
    const on = () => setLastSeen(getLastSeen());
    window.addEventListener("arrocha-news-seen", on);
    window.addEventListener("storage", on);
    return () => {
      window.removeEventListener("arrocha-news-seen", on);
      window.removeEventListener("storage", on);
    };
  }, []);
  return lastSeen;
}

export function ArrochaNewsButton() {
  const feed = useNewsFeed();
  const lastSeen = useLastSeen();
  const [open, setOpen] = useState(false);
  // Valor congelado ao abrir: os cartões continuam marcados como "Novo" enquanto o painel está aberto.
  const [seenAtOpen, setSeenAtOpen] = useState<string | null>(null);
  const newCount = (feed.data ?? []).filter((n) => isNew(n, lastSeen)).length;

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setSeenAtOpen(getLastSeen());
          markSeen();
        }
      }}
    >
      <SheetTrigger asChild>
        <button
          type="button"
          aria-label={newCount ? `Arrocha News, ${newCount} novidades` : "Arrocha News"}
          className="relative inline-flex h-9 items-center gap-1.5 rounded-full bg-lp-yellow px-2.5 font-lp text-sm font-bold text-lp-orange-strong transition-colors hover:bg-lp-yellow-strong focus-visible:ring-2 focus-visible:ring-lp-orange focus-visible:outline-none sm:px-3.5"
        >
          <Newspaper className="h-5 w-5" strokeWidth={2.3} aria-hidden />
          <span className="hidden sm:inline">Arrocha News</span>
          <span className="sm:hidden">News</span>
          {newCount > 0 && (
            <span className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-lp-orange px-1 text-[10px] text-white ring-2 ring-background">
              {newCount > 9 ? "9+" : newCount}
            </span>
          )}
        </button>
      </SheetTrigger>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 border-0 bg-lp-bg p-0 font-lp text-lp-ink sm:max-w-[440px] [&>button:last-child]:top-5 [&>button:last-child]:right-5 [&>button:last-child]:text-lp-on-orange [&>button:last-child]:opacity-90"
      >
        <NewsPanel
          items={feed.data}
          loading={feed.isLoading}
          error={feed.error}
          retry={() => void feed.refetch()}
          lastSeen={seenAtOpen}
          onNavigate={() => setOpen(false)}
        />
      </SheetContent>
    </Sheet>
  );
}

function NewsPanel({
  items,
  loading,
  error,
  retry,
  lastSeen,
  onNavigate,
}: {
  items: NewsItem[] | undefined;
  loading: boolean;
  error: unknown;
  retry: () => void;
  lastSeen: string | null;
  onNavigate: () => void;
}) {
  const { user, profile } = useAuth();
  const userUf = profile?.state ?? null;
  const [type, setType] = useState<NewsType | "all">("all");
  const [region, setRegion] = useState<"all" | "mine">("all");

  const sorted = useMemo(() => sortForUser(items ?? [], userUf), [items, userUf]);
  const counts = useMemo(() => {
    const c = new Map<NewsType, number>();
    for (const n of sorted) c.set(n.type, (c.get(n.type) ?? 0) + 1);
    return c;
  }, [sorted]);
  const shown = sorted.filter(
    (n) =>
      (type === "all" || n.type === type) &&
      (region === "all" || n.is_national || n.state === userUf),
  );

  return (
    <>
      <header className="bg-lp-orange px-5 pt-5 pb-4 text-lp-on-orange">
        <div className="flex items-center gap-2 pr-8">
          <Megaphone className="h-7 w-7 shrink-0" strokeWidth={2.2} aria-hidden />
          <SheetTitle className="font-lp-title text-3xl tracking-wide text-lp-on-orange uppercase">
            Arrocha News
          </SheetTitle>
        </div>
        <SheetDescription className="mt-1 text-sm text-lp-on-orange/90">
          Editais, feiras, eventos e notícias do mundo do artesanato.
        </SheetDescription>
      </header>

      <div className="grid gap-3 border-b border-lp-track bg-lp-yellow px-4 py-3">
        <div
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1"
          role="group"
          aria-label="Filtrar por tipo"
        >
          <Chip active={type === "all"} onClick={() => setType("all")}>
            Tudo ({sorted.length})
          </Chip>
          {NEWS_TYPES.filter((t) => counts.get(t)).map((t) => (
            <Chip key={t} active={type === t} onClick={() => setType(t)}>
              {NEWS_TYPE_META[t].plural} ({counts.get(t)})
            </Chip>
          ))}
        </div>
        {userUf && (
          <div className="flex gap-2" role="group" aria-label="Filtrar por região">
            <Chip small active={region === "all"} onClick={() => setRegion("all")}>
              Todo o Brasil
            </Chip>
            <Chip small active={region === "mine"} onClick={() => setRegion("mine")}>
              <MapPin className="h-3.5 w-3.5" aria-hidden /> Perto de mim ({userUf})
            </Chip>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4">
        {loading ? (
          <div className="grid gap-3" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-40 w-full rounded-2xl" />
            ))}
          </div>
        ) : error ? (
          <div className="grid justify-items-center gap-3 py-10 text-center text-sm">
            <p>Não foi possível carregar as novidades. {newsErrorMessage(error)}</p>
            <button type="button" className={lpButton} onClick={retry}>
              Tentar novamente
            </button>
          </div>
        ) : shown.length === 0 ? (
          <div className="grid justify-items-center gap-2 py-12 text-center text-sm text-lp-ink-soft">
            <SearchX className="h-9 w-9 text-lp-orange" aria-hidden />
            {sorted.length === 0
              ? "Ainda não há novidades por aqui. Volte em breve!"
              : "Nenhuma novidade com esses filtros."}
          </div>
        ) : (
          <ul className="grid gap-3">
            {shown.map((n) => (
              <li key={n.id}>
                <NewsCard item={n} isNewItem={isNew(n, lastSeen)} />
              </li>
            ))}
          </ul>
        )}
      </div>

      <footer className="border-t border-lp-track bg-lp-panel px-4 py-3">
        {user ? (
          <SuggestNews defaultState={profile?.state ?? null} />
        ) : (
          <p className="text-center text-sm text-lp-ink-soft">
            Sabe de uma feira ou edital?{" "}
            <Link
              to="/auth"
              onClick={onNavigate}
              className="font-bold text-lp-orange-strong hover:underline"
            >
              Entre para sugerir
            </Link>
          </p>
        )}
      </footer>
    </>
  );
}

function Chip({
  active,
  small,
  onClick,
  children,
}: {
  active: boolean;
  small?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full border-2 font-semibold whitespace-nowrap transition-colors",
        small ? "h-8 px-3 text-xs" : "h-9 px-3.5 text-sm",
        active
          ? "border-lp-orange bg-lp-orange text-lp-on-orange"
          : "border-lp-orange/40 bg-lp-panel text-lp-ink hover:border-lp-orange",
      )}
    >
      {children}
    </button>
  );
}

export function NewsCard({ item: n, isNewItem }: { item: NewsItem; isNewItem: boolean }) {
  const date = newsDateLine(n);
  const place = newsPlace(n);
  return (
    <article className="lp-panel grid gap-2.5 overflow-hidden p-4">
      {n.image_url && (
        <img
          src={n.image_url}
          alt=""
          loading="lazy"
          className="-mx-4 -mt-4 mb-1 aspect-[16/7] w-[calc(100%+2rem)] max-w-none object-cover"
        />
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className={cn(
            "rounded-md px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide",
            TYPE_STYLE[n.type],
          )}
        >
          {NEWS_TYPE_META[n.type].label}
        </span>
        {n.pinned && (
          <span className="inline-flex items-center gap-1 rounded-md border border-dashed border-lp-orange px-2 py-0.5 text-[11px] font-bold text-lp-orange-strong">
            <Star className="h-3 w-3 fill-lp-orange text-lp-orange" aria-hidden /> Destaque
          </span>
        )}
        {isNewItem && (
          <span className="rounded-md bg-lp-yellow px-2 py-0.5 text-[11px] font-bold text-lp-orange-strong">
            Novo
          </span>
        )}
      </div>
      <h3 className="font-lp text-base leading-snug font-bold">{n.title}</h3>
      {n.summary && <p className="line-clamp-3 text-sm text-lp-ink-soft">{n.summary}</p>}
      {(date || place) && (
        <div className="grid gap-1 text-xs font-semibold">
          {date && (
            <span
              className={cn(
                "inline-flex items-center gap-1.5",
                date.urgent ? "text-red-600" : "text-lp-ink",
              )}
            >
              <CalendarDays className="h-4 w-4 shrink-0" aria-hidden /> {date.text}
            </span>
          )}
          {place && (
            <span className="inline-flex items-center gap-1.5 text-lp-ink">
              <MapPin className="h-4 w-4 shrink-0" aria-hidden /> {place}
            </span>
          )}
        </div>
      )}
      <div className="flex items-center justify-between gap-2 pt-1">
        <span className="min-w-0 truncate text-[11px] text-lp-ink-soft">
          {n.source_name ? `Fonte: ${n.source_name}` : ""}
        </span>
        {n.link_url && (
          <a
            href={n.link_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-lp-orange px-4 text-xs font-bold text-lp-on-orange hover:bg-lp-orange-strong"
          >
            Ver mais <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            <span className="sr-only">(abre em nova aba)</span>
          </a>
        )}
      </div>
    </article>
  );
}

function SuggestNews({ defaultState }: { defaultState: string | null }) {
  const [open, setOpen] = useState(false);
  const suggest = useSuggestNews();
  return (
    <>
      <button type="button" className={cn(lpButton, "w-full")} onClick={() => setOpen(true)}>
        <Lightbulb className="h-4 w-4" aria-hidden /> Sugerir uma novidade
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92vh] w-[calc(100%-1.5rem)] max-w-lg overflow-y-auto rounded-2xl border-0 bg-lp-panel p-5 font-lp text-lp-ink">
          <div className="grid gap-1 pr-6">
            <DialogTitle className="font-lp text-xl font-bold">Sugerir uma novidade</DialogTitle>
            <DialogDescription className="text-sm text-lp-ink-soft">
              Conhece uma feira, bazar, edital ou evento? Conte pra gente! A equipe confere antes de
              publicar.
            </DialogDescription>
          </div>
          {open && (
            <NewsForm
              initial={emptyNewsForm(null, defaultState)}
              submitLabel="Enviar sugestão"
              pending={suggest.isPending}
              onCancel={() => setOpen(false)}
              onSubmit={(v) =>
                suggest.mutate(formToRow(v, false) as Parameters<typeof suggest.mutate>[0], {
                  onSuccess: () => {
                    setOpen(false);
                    toast.success("Obrigado! Sua sugestão será analisada pela equipe.");
                  },
                  onError: (e) => toast.error(newsErrorMessage(e)),
                })
              }
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
