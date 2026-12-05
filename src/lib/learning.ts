/**
 * Camada de dados do módulo de Cursos e Tutoriais.
 *
 * Tudo que fala com o Supabase sobre cursos, tutoriais, progresso, avaliações,
 * feedback e onboarding passa por aqui. As telas usam os hooks (useXxx) e as
 * funções puras (nextContent, flattenContents...) para montar a interface.
 *
 * Regras importantes ficam no banco (SETUP_CURSOS_TUTORIAIS.sql):
 *  - liberação sequencial de módulos, conclusão automática de vídeo a 90%,
 *  - correção da prova no servidor (o gabarito nunca chega ao navegador),
 *  - intervalo entre tentativas e conclusão do onboarding.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database, Json } from "@/integrations/supabase/types";
import { useAuth } from "@/lib/auth";

type Tables = Database["public"]["Tables"];
type Enums = Database["public"]["Enums"];

export type LearningKind = Enums["learning_kind"];
export type ContentType = Enums["content_type"];
export type ProgressStatus = Enums["progress_status"];
export type FeedbackCategory = Enums["feedback_category"];
export type OnboardingStatus = Enums["onboarding_status"];

export type Course = Tables["courses"]["Row"];
export type CourseModule = Tables["course_modules"]["Row"];
export type ModuleContent = Tables["module_contents"]["Row"];
export type ContentProgress = Tables["user_content_progress"]["Row"];
export type Assessment = Tables["assessments"]["Row"];
export type AssessmentQuestion = Omit<Tables["assessment_questions"]["Row"], "options"> & {
  options: string[];
};
export type AssessmentAttempt = Omit<Tables["assessment_attempts"]["Row"], "result"> & {
  result: AttemptResultItem[];
};
export type CourseProgress = Omit<
  Database["public"]["Functions"]["get_course_progress"]["Returns"][number],
  "best_score"
> & {
  best_score: number | null;
};
export type ModuleProgress =
  Database["public"]["Functions"]["get_module_progress"]["Returns"][number];

export type AttemptResultItem = {
  question_id: string;
  position: number;
  chosen: number | null;
  /** Acertou ou não. A alternativa correta não é enviada ao app (decisão da Etapa 6). */
  correct: boolean;
  module_id: string | null;
};

export type ModuleWithContents = CourseModule & { contents: ModuleContent[] };
export type CourseWithModules = Course & { modules: ModuleWithContents[] };

export const MEDIA_BUCKET = "course-media";

// ---------------------------------------------------------------------------
// Rótulos em português (usados nas telas)
// ---------------------------------------------------------------------------
export const CONTENT_TYPE_LABEL: Record<ContentType, string> = {
  video: "Vídeo",
  text: "Leitura",
  guide: "Guia prático",
  checkpoint: "Checkpoint",
};

export const FEEDBACK_CATEGORY_LABEL: Record<FeedbackCategory, string> = {
  rating: "Avaliação",
  question: "Dúvida",
  suggestion: "Sugestão",
  problem: "Problema",
};

export const KIND_LABEL: Record<LearningKind, { singular: string; plural: string }> = {
  course: { singular: "Curso", plural: "Cursos" },
  tutorial: { singular: "Tutorial", plural: "Tutoriais" },
};

// ---------------------------------------------------------------------------
// Chaves de cache (React Query)
// ---------------------------------------------------------------------------
export const learningKeys = {
  all: ["learning"] as const,
  catalog: (kind?: LearningKind) => ["learning", "catalog", kind ?? "all"] as const,
  course: (courseId: string) => ["learning", "course", courseId] as const,
  courseProgress: (userId?: string) => ["learning", "progress", userId] as const,
  moduleProgress: (courseId: string, userId?: string) =>
    ["learning", "module-progress", courseId, userId] as const,
  contentProgress: (courseId: string, userId?: string) =>
    ["learning", "content-progress", courseId, userId] as const,
  assessment: (courseId: string) => ["learning", "assessment", courseId] as const,
  attempts: (userId?: string, assessmentId?: string) =>
    ["learning", "attempts", userId, assessmentId ?? "all"] as const,
  media: (path: string) => ["learning", "media", path] as const,
};

// ---------------------------------------------------------------------------
// Funções puras (sem acesso a rede) — fáceis de testar e reutilizar
// ---------------------------------------------------------------------------

/** Ordena módulos e conteúdos e remove os inativos. */
export function normalizeCourse(
  raw: Course & { modules: (CourseModule & { contents: ModuleContent[] })[] },
): CourseWithModules {
  return {
    ...raw,
    modules: [...raw.modules]
      .filter((m) => m.active)
      .sort((a, b) => a.position - b.position)
      .map((m) => ({
        ...m,
        contents: [...m.contents].filter((c) => c.active).sort((a, b) => a.position - b.position),
      })),
  };
}

/** Lista linear de conteúdos na ordem do curso. */
export function flattenContents(course: CourseWithModules): ModuleContent[] {
  return course.modules.flatMap((m) => m.contents);
}

/**
 * Conteúdo para "continuar de onde parei":
 * 1) o último acessado, se ainda não foi concluído;
 * 2) senão, o primeiro conteúdo não concluído (em módulo liberado);
 * 3) senão (tudo concluído), o primeiro conteúdo do curso.
 */
export function nextContent(
  course: CourseWithModules,
  progress: Map<string, ContentProgress>,
  lastContentId?: string | null,
  unlockedModuleIds?: Set<string>,
): ModuleContent | null {
  const all = flattenContents(course);
  if (all.length === 0) return null;
  const isUnlocked = (c: ModuleContent) => !unlockedModuleIds || unlockedModuleIds.has(c.module_id);

  if (lastContentId) {
    const last = all.find((c) => c.id === lastContentId);
    if (last && progress.get(last.id)?.status !== "completed" && isUnlocked(last)) return last;
  }
  const pending = all.find((c) => progress.get(c.id)?.status !== "completed" && isUnlocked(c));
  return pending ?? all[0] ?? null;
}

/** Conteúdo anterior/seguinte na ordem do curso (para navegação no player). */
export function siblingContents(course: CourseWithModules, contentId: string) {
  const all = flattenContents(course);
  const i = all.findIndex((c) => c.id === contentId);
  return {
    previous: i > 0 ? all[i - 1] : null,
    next: i >= 0 && i < all.length - 1 ? all[i + 1] : null,
    index: i,
    total: all.length,
  };
}

/** "1h 20min", "15min", "45s" */
export function formatDuration(minutes?: number | null, seconds?: number | null): string {
  const total = (minutes ?? 0) * 60 + (seconds ?? 0);
  if (total <= 0) return "";
  if (total < 60) return `${total}s`;
  const h = Math.floor(total / 3600);
  const m = Math.round((total % 3600) / 60);
  if (h === 0) return `${m}min`;
  return m === 0 ? `${h}h` : `${h}h ${m}min`;
}

/** Nota no formato brasileiro: 6,67 */
export function formatScore(score: number | null | undefined): string {
  if (score == null) return "—";
  return Number(score).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
}

/** Resumo para o perfil: em andamento, concluídos e percentual geral. */
export function summarizeProgress(rows: CourseProgress[], kind?: LearningKind) {
  const list = kind ? rows.filter((r) => r.kind === kind) : rows;
  const completed = list.filter((r) => r.completed_at);
  const inProgress = list.filter((r) => !r.completed_at && r.started_at);
  const total = list.reduce((s, r) => s + r.total_required, 0);
  const done = list.reduce((s, r) => s + r.completed_required, 0);
  return {
    total: list.length,
    completed: completed.length,
    inProgress: inProgress.length,
    notStarted: list.length - completed.length - inProgress.length,
    percent: total === 0 ? 0 : Math.round((100 * done) / total),
  };
}

/** Módulos para revisar com base nas questões erradas de uma tentativa. */
export function modulesToReview(attempt: Pick<AssessmentAttempt, "result">): string[] {
  return [
    ...new Set(
      attempt.result.filter((r) => !r.correct && r.module_id).map((r) => r.module_id as string),
    ),
  ];
}

/** Minutos restantes até poder refazer a prova (0 = pode refazer agora). */
export function retakeWaitMinutes(
  lastAttemptAt: string | null | undefined,
  cooldownMinutes: number,
  now: Date = new Date(),
): number {
  if (!lastAttemptAt || cooldownMinutes <= 0) return 0;
  const ready = new Date(lastAttemptAt).getTime() + cooldownMinutes * 60_000;
  return Math.max(0, Math.ceil((ready - now.getTime()) / 60_000));
}

/** Traduz erros do banco em mensagens amigáveis. */
export function learningErrorMessage(error: unknown): string {
  const msg =
    error instanceof Error
      ? error.message
      : String((error as { message?: string })?.message ?? error);
  if (/fetch|network/i.test(msg)) return "Sem conexão. Verifique sua internet e tente novamente.";
  // Mensagens das funções do banco já estão em português.
  return msg || "Algo deu errado. Tente novamente.";
}

function parseOptions(options: Json): string[] {
  return Array.isArray(options) ? options.map((o) => String(o)) : [];
}

function parseAttempt(row: Tables["assessment_attempts"]["Row"]): AssessmentAttempt {
  return {
    ...row,
    result: (Array.isArray(row.result) ? row.result : []) as unknown as AttemptResultItem[],
  };
}

// ---------------------------------------------------------------------------
// Acesso ao Supabase
// ---------------------------------------------------------------------------
const COURSE_SELECT = "*, modules:course_modules(*, contents:module_contents(*))";

export async function fetchCatalog(kind?: LearningKind): Promise<CourseWithModules[]> {
  let q = supabase.from("courses").select(COURSE_SELECT).eq("active", true).order("sort_order");
  if (kind) q = q.eq("kind", kind);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []).map((c) => normalizeCourse(c as never));
}

export async function fetchCourse(courseId: string): Promise<CourseWithModules | null> {
  const { data, error } = await supabase
    .from("courses")
    .select(COURSE_SELECT)
    .eq("id", courseId)
    .maybeSingle();
  if (error) throw error;
  return data ? normalizeCourse(data as never) : null;
}

export async function fetchOnboardingTutorial(): Promise<CourseWithModules | null> {
  const { data, error } = await supabase
    .from("courses")
    .select(COURSE_SELECT)
    .eq("is_onboarding", true)
    .eq("active", true)
    .order("sort_order")
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data ? normalizeCourse(data as never) : null;
}

export async function fetchCourseProgress(): Promise<CourseProgress[]> {
  const { data, error } = await supabase.rpc("get_course_progress");
  if (error) throw error;
  return (data ?? []).map((r) => ({
    ...r,
    percent: Number(r.percent),
    best_score: r.best_score == null ? null : Number(r.best_score),
  }));
}

export async function fetchModuleProgress(courseId: string): Promise<ModuleProgress[]> {
  const { data, error } = await supabase.rpc("get_module_progress", { _course_id: courseId });
  if (error) throw error;
  return (data ?? []).map((r) => ({ ...r, percent: Number(r.percent) }));
}

export async function fetchContentProgress(
  contentIds: string[],
): Promise<Map<string, ContentProgress>> {
  if (contentIds.length === 0) return new Map();
  const { data, error } = await supabase
    .from("user_content_progress")
    .select("*")
    .in("content_id", contentIds);
  if (error) throw error;
  return new Map((data ?? []).map((p) => [p.content_id, p]));
}

export async function saveContentProgress(input: {
  contentId: string;
  lastPositionSeconds?: number;
  watchedSeconds?: number;
  completed?: boolean;
}): Promise<ContentProgress> {
  const { data, error } = await supabase.rpc("save_content_progress", {
    _content_id: input.contentId,
    _last_position_seconds: Math.max(0, Math.floor(input.lastPositionSeconds ?? 0)),
    _watched_seconds: Math.max(0, Math.floor(input.watchedSeconds ?? 0)),
    _completed: input.completed ?? false,
  });
  if (error) throw error;
  return data as ContentProgress;
}

export async function setOnboardingStatus(status: OnboardingStatus): Promise<void> {
  const { error } = await supabase.rpc("set_onboarding_status", { _status: status });
  if (error) throw error;
}

/** URL temporária (1h) para um arquivo do bucket course-media. null se não existir. */
export async function getMediaUrl(path: string | null | undefined): Promise<string | null> {
  if (!path) return null;
  if (path.startsWith("http")) return path;
  const { data, error } = await supabase.storage.from(MEDIA_BUCKET).createSignedUrl(path, 60 * 60);
  if (error) return null;
  return data.signedUrl;
}

export async function fetchAssessment(
  courseId: string,
): Promise<{ assessment: Assessment; questions: AssessmentQuestion[] } | null> {
  const { data: assessment, error } = await supabase
    .from("assessments")
    .select("*")
    .eq("course_id", courseId)
    .eq("active", true)
    .maybeSingle();
  if (error) throw error;
  if (!assessment) return null;
  const { data: questions, error: qErr } = await supabase
    .from("assessment_questions")
    .select("*")
    .eq("assessment_id", assessment.id)
    .order("position");
  if (qErr) throw qErr;
  return {
    assessment,
    questions: (questions ?? []).map((q) => ({ ...q, options: parseOptions(q.options) })),
  };
}

export async function fetchAttempts(assessmentId?: string): Promise<AssessmentAttempt[]> {
  let q = supabase
    .from("assessment_attempts")
    .select("*")
    .order("created_at", { ascending: false });
  if (assessmentId) q = q.eq("assessment_id", assessmentId);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []).map(parseAttempt);
}

/** answers: { [questionId]: índice da opção escolhida } */
export async function submitAssessment(
  assessmentId: string,
  answers: Record<string, number>,
): Promise<AssessmentAttempt> {
  const { data, error } = await supabase.rpc("submit_assessment", {
    _assessment_id: assessmentId,
    _answers: answers,
  });
  if (error) throw error;
  return parseAttempt(data as Tables["assessment_attempts"]["Row"]);
}

export type FeedbackInput = {
  courseId: string;
  moduleId?: string | null;
  contentId?: string | null;
  category: FeedbackCategory;
  rating?: number | null;
  comment?: string | null;
};

export async function sendFeedback(userId: string, input: FeedbackInput): Promise<void> {
  const comment = input.comment?.trim() || null;
  if (!input.rating && !comment) throw new Error("Dê uma nota ou escreva um comentário.");
  if (comment && comment.length > 2000)
    throw new Error("Comentário muito longo (máximo 2000 caracteres).");
  const { error } = await supabase.from("learning_feedback").insert({
    user_id: userId,
    course_id: input.courseId,
    module_id: input.moduleId ?? null,
    content_id: input.contentId ?? null,
    category: input.category,
    rating: input.rating ?? null,
    comment,
  });
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// Hooks (React Query)
// ---------------------------------------------------------------------------
export function useCatalog(kind?: LearningKind) {
  const { user } = useAuth();
  return useQuery({
    queryKey: learningKeys.catalog(kind),
    enabled: !!user,
    queryFn: () => fetchCatalog(kind),
  });
}

export function useCourse(courseId: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: learningKeys.course(courseId),
    enabled: !!user && !!courseId,
    queryFn: () => fetchCourse(courseId),
  });
}

export function useCourseProgress() {
  const { user } = useAuth();
  return useQuery({
    queryKey: learningKeys.courseProgress(user?.id),
    enabled: !!user,
    queryFn: fetchCourseProgress,
  });
}

export function useModuleProgress(courseId: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: learningKeys.moduleProgress(courseId, user?.id),
    enabled: !!user && !!courseId,
    queryFn: () => fetchModuleProgress(courseId),
  });
}

export function useContentProgress(course: CourseWithModules | null | undefined) {
  const { user } = useAuth();
  const ids = course ? flattenContents(course).map((c) => c.id) : [];
  return useQuery({
    queryKey: learningKeys.contentProgress(course?.id ?? "", user?.id),
    enabled: !!user && !!course,
    queryFn: () => fetchContentProgress(ids),
  });
}

export function useAssessment(courseId: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: learningKeys.assessment(courseId),
    enabled: !!user && !!courseId,
    queryFn: () => fetchAssessment(courseId),
  });
}

export function useAttempts(assessmentId?: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: learningKeys.attempts(user?.id, assessmentId),
    enabled: !!user,
    queryFn: () => fetchAttempts(assessmentId),
  });
}

export function useMediaUrl(path: string | null | undefined) {
  return useQuery({
    queryKey: learningKeys.media(path ?? ""),
    enabled: !!path,
    staleTime: 50 * 60 * 1000, // URL assinada vale 1h
    queryFn: () => getMediaUrl(path),
  });
}

/** Salva progresso e atualiza todas as visões de progresso. */
export function useSaveProgress() {
  const qc = useQueryClient();
  const { refresh } = useAuth();
  return useMutation({
    mutationFn: saveContentProgress,
    onSuccess: async (row, vars) => {
      await qc.invalidateQueries({ queryKey: ["learning", "progress"] });
      await qc.invalidateQueries({ queryKey: ["learning", "module-progress"] });
      await qc.invalidateQueries({ queryKey: ["learning", "content-progress"] });
      // Conclusão do tutorial de boas-vindas altera o perfil (onboarding).
      if (vars.completed || row.status === "completed") await refresh();
    },
  });
}

export function useSubmitAssessment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { assessmentId: string; answers: Record<string, number> }) =>
      submitAssessment(v.assessmentId, v.answers),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["learning", "attempts"] });
      await qc.invalidateQueries({ queryKey: ["learning", "progress"] });
    },
  });
}

export function useSendFeedback() {
  const { user } = useAuth();
  return useMutation({
    mutationFn: (input: FeedbackInput) => {
      if (!user) throw new Error("Faça login para enviar feedback.");
      return sendFeedback(user.id, input);
    },
  });
}

export function useSetOnboardingStatus() {
  const { refresh } = useAuth();
  return useMutation({
    mutationFn: setOnboardingStatus,
    onSuccess: () => refresh(),
  });
}

/** Tutorial marcado como tour de boas-vindas (usado pelo convite do 1º login). */
export function useOnboardingTutorial(enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["learning", "onboarding-tutorial"],
    enabled: !!user && enabled,
    staleTime: 10 * 60 * 1000,
    queryFn: fetchOnboardingTutorial,
  });
}

/** Mapa avaliação -> curso (para agrupar tentativas por curso na aba "Notas"). */
export function useAssessmentIndex() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["learning", "assessment-index"],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("assessments")
        .select("id, course_id, passing_score");
      if (error) throw error;
      return data ?? [];
    },
  });
}

// ---------------------------------------------------------------------------
// Status exibido nos cartões
// ---------------------------------------------------------------------------
export type CourseStatus = "not_started" | "in_progress" | "completed" | "passed" | "failed";

export const COURSE_STATUS_LABEL: Record<CourseStatus, string> = {
  not_started: "Não iniciado",
  in_progress: "Em andamento",
  completed: "Concluído",
  passed: "Aprovado",
  failed: "Reprovado",
};

export function courseStatus(p: CourseProgress | undefined): CourseStatus {
  if (!p) return "not_started";
  if (p.kind === "course" && p.attempts > 0) return p.passed ? "passed" : "failed";
  if (p.completed_at) return "completed";
  if (p.started_at || p.completed_required > 0) return "in_progress";
  return "not_started";
}

/** Rótulo do botão principal conforme o status. */
export function primaryActionLabel(status: CourseStatus, kind: LearningKind): string {
  if (status === "not_started") return kind === "course" ? "Começar" : "Ver";
  if (status === "in_progress") return "Continuar";
  return kind === "course" ? "Revisar" : "Rever";
}

// ---------------------------------------------------------------------------
// Avaliação: rascunho das respostas (salvo no navegador até enviar)
// ---------------------------------------------------------------------------
const draftKey = (userId: string, assessmentId: string) =>
  `arte-cores:assessment-draft:${userId}:${assessmentId}`;

export type AssessmentDraft = { answers: Record<string, number>; current: number };

export function loadAssessmentDraft(userId: string, assessmentId: string): AssessmentDraft | null {
  try {
    const raw = window.localStorage.getItem(draftKey(userId, assessmentId));
    if (!raw) return null;
    const d = JSON.parse(raw) as AssessmentDraft;
    return d && typeof d === "object" && d.answers ? d : null;
  } catch {
    return null;
  }
}

export function saveAssessmentDraft(userId: string, assessmentId: string, draft: AssessmentDraft) {
  try {
    window.localStorage.setItem(draftKey(userId, assessmentId), JSON.stringify(draft));
  } catch {
    // Sem armazenamento disponível: a prova funciona, só não retoma após fechar a aba.
  }
}

export function clearAssessmentDraft(userId: string, assessmentId: string) {
  try {
    window.localStorage.removeItem(draftKey(userId, assessmentId));
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------------------
// Feedbacks — área administrativa
// ---------------------------------------------------------------------------
export type AdminFeedback = Tables["learning_feedback"]["Row"] & {
  course_title: string;
  course_kind: LearningKind | null;
  module_title: string | null;
  content_title: string | null;
  user_name: string | null;
};

export type AdminFeedbackFilters = {
  courseId?: string | undefined;
  category?: FeedbackCategory | undefined;
  status?: "open" | "resolved" | "all" | undefined;
};

export async function fetchAdminFeedback(filters: AdminFeedbackFilters): Promise<AdminFeedback[]> {
  let q = supabase.from("learning_feedback").select("*").order("created_at", { ascending: false }).limit(200);
  if (filters.courseId) q = q.eq("course_id", filters.courseId);
  if (filters.category) q = q.eq("category", filters.category);
  if (filters.status === "open") q = q.eq("resolved", false);
  if (filters.status === "resolved") q = q.eq("resolved", true);
  const { data, error } = await q;
  if (error) throw error;
  const rows = data ?? [];
  if (rows.length === 0) return [];

  const uniq = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => !!x))];
  const [courses, modules, contents, people] = await Promise.all([
    supabase.from("courses").select("id, title, kind").in("id", uniq(rows.map((r) => r.course_id))),
    uniq(rows.map((r) => r.module_id)).length
      ? supabase.from("course_modules").select("id, title").in("id", uniq(rows.map((r) => r.module_id)))
      : Promise.resolve({ data: [] as { id: string; title: string }[], error: null }),
    uniq(rows.map((r) => r.content_id)).length
      ? supabase.from("module_contents").select("id, title").in("id", uniq(rows.map((r) => r.content_id)))
      : Promise.resolve({ data: [] as { id: string; title: string }[], error: null }),
    supabase.from("profiles").select("id, name").in("id", uniq(rows.map((r) => r.user_id))),
  ]);
  const map = <T extends { id: string }>(r: { data: T[] | null }) => new Map((r.data ?? []).map((x) => [x.id, x]));
  const cm = map(courses);
  const mm = map(modules);
  const ctm = map(contents);
  const pm = map(people);
  return rows.map((r) => ({
    ...r,
    course_title: cm.get(r.course_id)?.title ?? "Curso removido",
    course_kind: (cm.get(r.course_id)?.kind as LearningKind | undefined) ?? null,
    module_title: r.module_id ? (mm.get(r.module_id)?.title ?? null) : null,
    content_title: r.content_id ? (ctm.get(r.content_id)?.title ?? null) : null,
    user_name: pm.get(r.user_id)?.name ?? null,
  }));
}

export function useAdminFeedback(filters: AdminFeedbackFilters, enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["learning", "admin-feedback", filters],
    enabled: !!user && enabled,
    queryFn: () => fetchAdminFeedback(filters),
  });
}

export function useSetFeedbackResolved() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { id: string; resolved: boolean }) => {
      const { error } = await supabase.from("learning_feedback").update({ resolved: v.resolved }).eq("id", v.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["learning", "admin-feedback"] }),
  });
}

/** Cursos/tutoriais são exclusivos de artesão e admin. */
export function useCanLearn(): boolean {
  const { roles } = useAuth();
  return roles.includes("artisan") || roles.includes("admin");
}
