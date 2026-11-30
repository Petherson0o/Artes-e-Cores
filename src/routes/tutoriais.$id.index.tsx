import { createFileRoute } from "@tanstack/react-router";
import { LearningGate } from "@/components/learning/common";
import { CourseDetailPage } from "@/components/learning/CourseDetailPage";

export const Route = createFileRoute("/tutoriais/$id/")({
  head: () => ({
    meta: [
      { title: "Tutorial — Arte & Cores" },
      { name: "description", content: "Módulos e conteúdos do tutorial." },
    ],
  }),
  component: Page,
});

function Page() {
  const { id } = Route.useParams();
  return (
    <LearningGate>
      <CourseDetailPage kind="tutorial" courseId={id} />
    </LearningGate>
  );
}
