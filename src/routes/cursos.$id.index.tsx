import { createFileRoute } from "@tanstack/react-router";
import { LearningGate } from "@/components/learning/common";
import { CourseDetailPage } from "@/components/learning/CourseDetailPage";

export const Route = createFileRoute("/cursos/$id/")({
  head: () => ({
    meta: [
      { title: "Curso — Arte & Cores" },
      { name: "description", content: "Módulos e conteúdos do curso." },
    ],
  }),
  component: Page,
});

function Page() {
  const { id } = Route.useParams();
  return (
    <LearningGate>
      <CourseDetailPage kind="course" courseId={id} />
    </LearningGate>
  );
}
