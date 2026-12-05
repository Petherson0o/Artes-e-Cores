import { createFileRoute } from "@tanstack/react-router";
import { LearningGate } from "@/components/learning/common";
import { AssessmentPage } from "@/components/learning/AssessmentPage";

export const Route = createFileRoute("/cursos/$id/avaliacao")({
  head: () => ({
    meta: [
      { title: "Avaliação final — Arte & Cores" },
      { name: "description", content: "Avaliação final do curso." },
    ],
  }),
  component: Page,
});

function Page() {
  const { id } = Route.useParams();
  return (
    <LearningGate>
      <AssessmentPage courseId={id} />
    </LearningGate>
  );
}
