import { validateSurveyAnswers } from "./survey-answer-validation";

const questions = [
  { id: "r", type: "Rating" },
  { id: "t", type: "Text" },
];
const codes = (e: { code: string }[]) => e.map((x) => x.code);

describe("validateSurveyAnswers", () => {
  it("accepts valid answers", () => {
    expect(validateSurveyAnswers(questions, [{ questionId: "r", ratingValue: 5 }, { questionId: "t", textValue: "ok" }])).toEqual([]);
  });
  it("rejects out-of-scale and non-integer ratings", () => {
    expect(codes(validateSurveyAnswers(questions, [{ questionId: "r", ratingValue: 100 }, { questionId: "t" }]))).toEqual(["OUT_OF_RANGE"]);
    expect(codes(validateSurveyAnswers(questions, [{ questionId: "r", ratingValue: 2.5 }]))).toEqual(["OUT_OF_RANGE"]);
    expect(codes(validateSurveyAnswers(questions, [{ questionId: "r", ratingValue: 0 }]))).toEqual(["OUT_OF_RANGE"]);
  });
  it("rejects type mismatches, oversize text, unknown and duplicate questions", () => {
    expect(codes(validateSurveyAnswers(questions, [{ questionId: "r", textValue: "x" }]))).toEqual(["TYPE_MISMATCH"]);
    expect(codes(validateSurveyAnswers(questions, [{ questionId: "t", ratingValue: 3 }]))).toEqual(["TYPE_MISMATCH"]);
    expect(codes(validateSurveyAnswers(questions, [{ questionId: "t", textValue: "x".repeat(2001) }]))).toEqual(["TOO_LONG"]);
    expect(codes(validateSurveyAnswers(questions, [{ questionId: "zzz" }]))).toEqual(["UNKNOWN_QUESTION"]);
    expect(codes(validateSurveyAnswers(questions, [{ questionId: "t" }, { questionId: "t" }]))).toEqual(["DUPLICATE_ANSWER"]);
  });
});
