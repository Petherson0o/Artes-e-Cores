/** Faixa laranja "Continuar" (design tutoriais.pdf): leva ao conteúdo onde a pessoa parou. */
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import {
  nextContent,
  useContentProgress,
  useCourse,
  useModuleProgress,
  type CourseProgress,
} from "@/lib/learning";
import { cleanTitle, contentPath } from "@/components/learning/common";

export function ContinueBanner({
  row,
  showDetail = false,
}: {
  row: CourseProgress;
  showDetail?: boolean;
}) {
  const course = useCourse(row.course_id);
  const modules = useModuleProgress(row.course_id);
  const contents = useContentProgress(course.data);

  if (!course.data || modules.isLoading || contents.isLoading) {
    return <Skeleton className="h-20 w-full rounded-xl" />;
  }
  const unlocked = new Set((modules.data ?? []).filter((m) => m.unlocked).map((m) => m.module_id));
  const target = nextContent(
    course.data,
    contents.data ?? new Map(),
    row.last_content_id,
    unlocked,
  );
  if (!target) return null;
  const mod = course.data.modules.find((m) => m.id === target.module_id);

  return (
    <Link
      to={contentPath(course.data.kind)}
      params={{ id: course.data.id, conteudoId: target.id }}
      className="group flex items-center gap-4 rounded-xl bg-lp-orange p-4 text-lp-on-orange shadow-sm transition-colors hover:bg-lp-orange-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-ink sm:px-5"
    >
      <div className="grid min-w-0 flex-1 gap-1.5">
        <span className="w-fit rounded bg-lp-yellow px-4 py-0.5 text-[11px] font-semibold text-lp-orange-strong">
          Continuar
        </span>
        <span className="truncate text-base font-bold sm:text-lg">
          {cleanTitle(course.data.title)}
        </span>
        {showDetail && (
          <span className="truncate text-xs font-semibold opacity-90">
            {mod && `Módulo ${mod.position} · `}
            {target.title} · {Math.round(row.percent)}% concluído
          </span>
        )}
      </div>
      <span
        aria-hidden
        className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-lp-yellow text-lp-orange-strong transition-transform group-hover:translate-x-0.5"
      >
        <ChevronRight className="h-6 w-6" strokeWidth={3} />
      </span>
    </Link>
  );
}

/** Curso/tutorial acessado mais recentemente e ainda não concluído. */
export function pickResume(rows: CourseProgress[], kind?: CourseProgress["kind"]) {
  return rows
    .filter((r) => (!kind || r.kind === kind) && r.last_accessed_at && !r.completed_at)
    .sort((a, b) => (b.last_accessed_at ?? "").localeCompare(a.last_accessed_at ?? ""))[0];
}
