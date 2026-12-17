/** Coarse, candidate-safe view of an internal application stage. Never exposes rejection reasons or offer detail. */
export function toPublicStatus(stage: string): "Applied" | "In Review" | "Decision Made" {
  switch (stage) {
    case "Applied":
      return "Applied";
    case "Hired":
    case "Rejected":
      return "Decision Made";
    default:
      return "In Review";
  }
}
