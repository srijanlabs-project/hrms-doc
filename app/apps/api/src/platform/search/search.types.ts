export interface SearchResultRow {
  type: "Employee" | "Department" | "Announcement";
  id: string;
  label: string;
  snippet: string;
  /** Employee results only: the directory fields a colleague may see — never salary, exit or contact data. */
  code?: string;
  designation?: string | null;
  department?: string | null;
}
