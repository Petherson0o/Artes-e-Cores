/**
 * Convite de boas-vindas (Etapa 5) — visual conforme a imagem de referência
 * enviada ("Boas Vindas / arrochapp", carretel, agulha e linha).
 *
 * Regras (combinadas):
 *  - só ARTESÃO com o tour "pendente" (primeiro login, inclusive contas antigas);
 *  - uma vez por sessão, ~1s depois de a página carregar;
 *  - nunca no login, dentro do próprio tour, no carrinho ou na finalização da compra;
 *  - "Aceitar" → grava "adiado" e abre o 1º conteúdo do tour
 *    (o banco grava "concluído" sozinho quando o tour termina);
 *  - "Mais tarde", X, Esc ou clique fora → grava "adiado".
 *  Depois de responder, o convite não volta: o tour fica no perfil e em Tutoriais.
 */
import { useEffect, useState } from "react";
import "@fontsource/nunito/400.css";
import "@fontsource/nunito/600.css";
import "@fontsource/nunito/800.css";
import "@fontsource/yellowtail/400.css";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { ArrowRight, Clock, Heart, Scissors, User, X } from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/lib/auth";
import {
  flattenContents,
  useOnboardingTutorial,
  useSetOnboardingStatus,
  type OnboardingStatus,
} from "@/lib/learning";

const SHOW_DELAY_MS = 1000;
const EXCLUDED_PREFIXES = ["/auth", "/carrinho", "/checkout"];

// Cores tiradas da imagem de referência.
const BROWN = "#5b2c12";
const ORANGE = "#e8650c";

const sessionKey = (userId: string) => `arte-cores:onboarding-invite:${userId}`;

function answeredThisSession(userId: string): boolean {
  try {
    return window.sessionStorage.getItem(sessionKey(userId)) === "1";
  } catch {
    return false;
  }
}

function markAnswered(userId: string) {
  try {
    window.sessionStorage.setItem(sessionKey(userId), "1");
  } catch {
    // Sem sessionStorage (modo privado restrito): o status no banco já evita repetir.
  }
}

export function OnboardingInvite() {
  const { user, profile, roles, loading } = useAuth();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const setStatus = useSetOnboardingStatus();

  const eligible =
    !loading &&
    !!user &&
    !!profile &&
    roles.includes("artisan") &&
    profile.onboarding_status === "pending";

  const tutorial = useOnboardingTutorial(eligible);
  const tour = tutorial.data;
  const first = tour ? flattenContents(tour)[0] : undefined;

  const excluded =
    EXCLUDED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`)) ||
    (!!tour && pathname.startsWith(`/tutoriais/${tour.id}`));

  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!eligible || !user || !first || excluded || answeredThisSession(user.id)) return;
    const t = window.setTimeout(() => setOpen(true), SHOW_DELAY_MS);
    return () => window.clearTimeout(t);
  }, [eligible, user, first, excluded]);

  if (!eligible || !tour || !first || !user) return null;

  const answer = (status: OnboardingStatus) => {
    markAnswered(user.id);
    setOpen(false);
    // Falha de rede não bloqueia a pessoa: no próximo login o convite aparece de novo.
    setStatus.mutate(status);
  };

  const accept = () => {
    answer("postponed");
    void navigate({
      to: "/tutoriais/$id/conteudo/$conteudoId",
      params: { id: tour.id, conteudoId: first.id },
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // X, Esc ou clique fora = "mais tarde" (adiado).
        if (!next && open) answer("postponed");
      }}
    >
      <DialogContent
        className="w-[calc(100%-1.5rem)] max-w-[760px] gap-0 overflow-hidden rounded-[28px] border-0 p-0 shadow-2xl sm:rounded-[28px] [&>button:last-child]:hidden"
        style={{
          background: "radial-gradient(120% 90% at 50% 35%, #fff3e4 0%, #fde6cd 55%, #f9d8b6 100%)",
          color: BROWN,
          fontFamily: '"Nunito", "Open Sans", ui-sans-serif, system-ui, sans-serif',
        }}
      >
        <BackgroundDoodles />

        <DialogClose
          aria-label="Fechar"
          className="absolute top-4 right-4 z-20 grid h-11 w-11 place-items-center rounded-full transition-colors hover:bg-black/5 focus-visible:ring-2 focus-visible:outline-none sm:top-5 sm:right-5"
          style={{ color: "#2b1a10" }}
        >
          <X className="h-7 w-7" strokeWidth={2.6} aria-hidden />
        </DialogClose>

        <div className="relative z-10 grid justify-items-center px-5 pt-10 pb-6 text-center sm:px-12 sm:pt-12 sm:pb-8">
          {/* Título "Boas Vindas" + marca "arrochapp" */}
          <DialogTitle className="grid justify-items-center gap-0 font-normal">
            <span
              className="block text-[64px] leading-[0.95] sm:text-[112px]"
              style={{ fontFamily: '"Yellowtail", cursive', color: BROWN }}
            >
              Boas Vindas
            </span>
            <span className="relative -mt-1 block sm:-mt-3">
              <svg
                aria-hidden
                viewBox="0 0 300 40"
                className="absolute top-1 -left-24 h-6 w-52 sm:-left-40 sm:h-9 sm:w-80"
                preserveAspectRatio="none"
              >
                <path
                  d="M4 30 C 80 10, 190 4, 296 12"
                  fill="none"
                  stroke={ORANGE}
                  strokeWidth="7"
                  strokeLinecap="round"
                />
              </svg>
              <span
                className="relative text-[44px] leading-none sm:text-[72px]"
                style={{ fontFamily: '"Yellowtail", cursive' }}
              >
                <span style={{ color: "#3c3c3c" }}>arroch</span>
                <span style={{ color: ORANGE }}>app</span>
              </span>
            </span>
          </DialogTitle>

          {/* Carretel, linha e agulha */}
          <ThreadIllustration />

          <DialogDescription
            className="relative z-10 -mt-2 max-w-md text-[19px] leading-snug sm:-mt-4 sm:text-[28px]"
            style={{ color: BROWN }}
          >
            Preparamos um <strong className="font-extrabold">tutorial</strong>
            <br className="hidden sm:block" /> do nosso{" "}
            <strong className="font-extrabold">aplicativo para você!</strong>
          </DialogDescription>

          <div className="mt-6 grid w-full max-w-[560px] gap-3 sm:mt-7 sm:grid-cols-[1.1fr_1fr] sm:gap-6">
            <button
              type="button"
              onClick={accept}
              autoFocus
              className="inline-flex h-14 items-center justify-center gap-4 rounded-full text-[22px] font-semibold text-white shadow-[0_6px_14px_-4px_rgba(232,101,12,0.55)] transition-transform hover:-translate-y-0.5 focus-visible:ring-4 focus-visible:ring-[#e8650c]/35 focus-visible:ring-offset-2 focus-visible:ring-offset-[#fde6cd] focus-visible:outline-none sm:h-[72px] sm:text-[30px]"
              style={{ background: ORANGE }}
            >
              Aceitar <ArrowRight className="h-7 w-7 sm:h-8 sm:w-8" strokeWidth={2.4} aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => answer("postponed")}
              className="inline-flex h-14 items-center justify-center gap-3 rounded-full border-2 bg-[#fff6ec] text-[22px] font-semibold transition-colors hover:bg-white focus-visible:ring-4 focus-visible:ring-[#e8650c]/40 focus-visible:outline-none sm:h-[72px] sm:text-[30px]"
              style={{ borderColor: BROWN, color: "#2b1a10" }}
            >
              <Clock className="h-7 w-7 sm:h-8 sm:w-8" strokeWidth={2.2} aria-hidden /> Mais tarde
            </button>
          </div>

          <p
            className="mt-6 inline-flex items-center gap-3 text-sm sm:mt-8 sm:text-lg"
            style={{ color: "#2b1a10" }}
          >
            <User className="h-6 w-6 shrink-0 sm:h-7 sm:w-7" strokeWidth={1.8} aria-hidden />
            Esse tutorial pode ser visitado na aba de perfil novamente.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Desenhos bem claros ao fundo (botões de costura, corações, tesoura). */
function BackgroundDoodles() {
  const cls = "pointer-events-none absolute opacity-[0.13]";
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <SewingButton className={`${cls} top-12 left-8 h-14 w-14`} />
      <Heart className={`${cls} top-6 left-[38%] h-10 w-10`} strokeWidth={1.5} />
      <Heart className={`${cls} top-8 right-[30%] h-9 w-9`} strokeWidth={1.5} />
      <SewingButton className={`${cls} top-24 right-10 h-12 w-12`} />
      <Heart className={`${cls} bottom-24 left-6 h-10 w-10`} strokeWidth={1.5} />
      <SewingButton className={`${cls} bottom-6 left-10 h-12 w-12`} />
      <Scissors className={`${cls} right-6 bottom-28 h-16 w-16 rotate-[30deg]`} strokeWidth={1.3} />
      <Heart className={`${cls} right-24 bottom-6 h-10 w-10`} strokeWidth={1.5} />
    </div>
  );
}

function SewingButton({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} fill="none" stroke={BROWN} strokeWidth="2.5">
      <circle cx="24" cy="24" r="20" />
      <circle cx="24" cy="24" r="14" strokeWidth="1.5" />
      <circle cx="19" cy="19" r="2.5" fill={BROWN} stroke="none" />
      <circle cx="29" cy="19" r="2.5" fill={BROWN} stroke="none" />
      <circle cx="19" cy="29" r="2.5" fill={BROWN} stroke="none" />
      <circle cx="29" cy="29" r="2.5" fill={BROWN} stroke="none" />
    </svg>
  );
}

/** Carretel de linha laranja à esquerda, linha ondulada e agulha à direita. */
function ThreadIllustration() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 640 200"
      className="pointer-events-none relative -mt-6 h-auto w-full max-w-[640px] sm:-mt-10"
    >
      <defs>
        <linearGradient id="oi-wood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f1d3a1" />
          <stop offset="1" stopColor="#c99a5b" />
        </linearGradient>
        <linearGradient id="oi-thread" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#c94f06" />
          <stop offset="0.45" stopColor="#ff8a2a" />
          <stop offset="1" stopColor="#c94f06" />
        </linearGradient>
        <linearGradient id="oi-steel" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#6d7278" />
          <stop offset="0.5" stopColor="#eef0f2" />
          <stop offset="1" stopColor="#80858b" />
        </linearGradient>
      </defs>

      {/* linha saindo do carretel e subindo até a agulha */}
      <path
        d="M70 150 C 170 120, 260 160, 360 150 S 540 120, 595 49 C 602 40, 612 46, 606 56"
        fill="none"
        stroke={ORANGE}
        strokeWidth="3"
        strokeLinecap="round"
      />

      {/* carretel (inclinado) */}
      <g transform="translate(46 128) rotate(-14)">
        <ellipse
          cx="0"
          cy="-40"
          rx="38"
          ry="12"
          fill="url(#oi-wood)"
          stroke="#a87a3f"
          strokeWidth="1.5"
        />
        <rect x="-30" y="-40" width="60" height="78" fill="url(#oi-thread)" />
        {Array.from({ length: 12 }).map((_, i) => (
          <path
            key={i}
            d={`M-30 ${-34 + i * 6} Q 0 ${-30 + i * 6} 30 ${-34 + i * 6}`}
            stroke="#b44604"
            strokeOpacity="0.45"
            strokeWidth="1.2"
            fill="none"
          />
        ))}
        <ellipse
          cx="0"
          cy="40"
          rx="38"
          ry="12"
          fill="url(#oi-wood)"
          stroke="#a87a3f"
          strokeWidth="1.5"
        />
        <ellipse cx="0" cy="-40" rx="11" ry="4" fill="#8a5d2b" />
      </g>

      {/* agulha (diagonal) */}
      <g transform="translate(520 190) rotate(-62)">
        <path
          d="M0 -3 L 170 -5 Q 182 0 170 5 L 0 3 Q -6 0 0 -3 Z"
          fill="url(#oi-steel)"
          stroke="#5f6469"
          strokeWidth="0.8"
        />
        <ellipse
          cx="160"
          cy="0"
          rx="9"
          ry="2.2"
          fill="#f9dcc0"
          stroke="#5f6469"
          strokeWidth="0.8"
        />
      </g>
    </svg>
  );
}
