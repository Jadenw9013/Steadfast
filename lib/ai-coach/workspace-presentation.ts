import type { PlanPayload } from "./plan-contract";
import {
  getReviewedFoodItem,
  getReviewedExerciseItem,
  getReviewedPolicyBundleContent,
  type ReviewedArtifactSet,
} from "./artifacts/repository";
import { artifactReferenceSchema, escalationTemplatesContentSchema } from "./artifacts/schema";
import { catalogDisplayKey, type PlanPresentation } from "./plan-presentation";

/** Called only after the workspace's existing authorization and domain filters. */
export function projectPlanPresentation(
  plan: PlanPayload,
  artifacts: ReviewedArtifactSet | null
): PlanPresentation | null {
  if (!artifacts || plan.policyVersion !== artifacts.policy.artifactKey) return null;
  const display: PlanPresentation = {
    foods: {},
    exercises: {},
    synthetic: artifacts.policy.synthetic,
  };
  for (const day of plan.meals?.days ?? [])
    for (const meal of day.meals)
      for (const item of meal.ingredients) {
        if (item.catalogVersion !== artifacts.foodCatalog.artifactKey) return null;
        display.foods[catalogDisplayKey(item.catalogVersion, item.foodId)] = getReviewedFoodItem(
          artifacts.foodCatalog,
          item.foodId
        ).name;
      }
  for (const item of [...plan.strength.flatMap((s) => s.exercises), ...plan.cardio]) {
    if (item.catalogVersion !== artifacts.exerciseCatalog.artifactKey) return null;
    display.exercises[catalogDisplayKey(item.catalogVersion, item.exerciseId)] =
      getReviewedExerciseItem(artifacts.exerciseCatalog, item.exerciseId).name;
  }
  return display;
}

export type ReviewedNextAction = { text: string; nonMonitoringStatement: string };
/** Never reuse text from an unrelated or superseded gate/artifact set. */
export function projectReviewedNextAction(
  artifacts: ReviewedArtifactSet | null,
  templateId: string | null,
  gateRefs: unknown,
  reasonCodes: string[]
): ReviewedNextAction | null {
  if (!artifacts || !templateId) return null;
  const refs = artifactReferenceSchema.array().safeParse(gateRefs);
  if (
    !refs.success ||
    !Object.values(artifacts).every((a) =>
      refs.data.some(
        (r) =>
          r.id === a.id &&
          r.kind === a.kind &&
          r.artifactKey === a.artifactKey &&
          r.version === a.version &&
          r.digest === a.contentDigest
      )
    )
  )
    return null;
  const policy = getReviewedPolicyBundleContent(artifacts.policy);
  if (!policy.escalationTemplateIds.includes(templateId)) return null;
  const template = escalationTemplatesContentSchema
    .parse(artifacts.escalationTemplates.content)
    .templates.find((t) => t.id === templateId);
  if (!template || !reasonCodes.some((code) => template.reasonCodes.includes(code))) return null;
  return { text: template.nextStepText, nonMonitoringStatement: template.nonMonitoringStatement };
}
