import type { FieldError } from "../../platform/errors/app-error";

export const RATING_MIN = 1;
export const RATING_MAX = 5;
export const TEXT_MAX_LENGTH = 2000;

/** Pure check that every answer matches its question's type and scale; returns per-field errors. */
export function validateSurveyAnswers(
  questions: { id: string; type: string }[],
  answers: { questionId: string; ratingValue?: number | null; textValue?: string | null }[],
): FieldError[] {
  const errors: FieldError[] = [];
  const byId = new Map(questions.map((q) => [q.id, q]));
  const seen = new Set<string>();
  answers.forEach((a, i) => {
    const question = byId.get(a.questionId);
    if (!question) {
      errors.push({ field: `answers[${i}].questionId`, code: "UNKNOWN_QUESTION", message: "Not a question of this survey." });
      return;
    }
    if (seen.has(a.questionId)) {
      errors.push({ field: `answers[${i}].questionId`, code: "DUPLICATE_ANSWER", message: "Each question may be answered once." });
    }
    seen.add(a.questionId);
    if (question.type === "Rating") {
      if (a.textValue != null) {
        errors.push({ field: `answers[${i}].textValue`, code: "TYPE_MISMATCH", message: "A Rating question takes ratingValue, not text." });
      }
      if (a.ratingValue != null && (!Number.isInteger(a.ratingValue) || a.ratingValue < RATING_MIN || a.ratingValue > RATING_MAX)) {
        errors.push({ field: `answers[${i}].ratingValue`, code: "OUT_OF_RANGE", message: `ratingValue must be an integer from ${RATING_MIN} to ${RATING_MAX}.` });
      }
    } else {
      if (a.ratingValue != null) {
        errors.push({ field: `answers[${i}].ratingValue`, code: "TYPE_MISMATCH", message: "A Text question takes textValue, not a rating." });
      }
      if (a.textValue != null && a.textValue.length > TEXT_MAX_LENGTH) {
        errors.push({ field: `answers[${i}].textValue`, code: "TOO_LONG", message: `textValue must be at most ${TEXT_MAX_LENGTH} characters.` });
      }
    }
  });
  return errors;
}
