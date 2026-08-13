export interface SearchResultRow {
  type: "Employee" | "Department" | "Announcement";
  id: string;
  label: string;
  snippet: string;
}
