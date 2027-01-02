import { matchesCatalog } from "../../core/skills/packs";

// The marketplace already filtered by category, account, description and skill.
// Prefer names over those secondary matches, retaining catalog order for ties.
export function rankSuggestions<T extends { label: string }>(query: string, items: T[]) {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  const groups: T[][] = [[], [], [], []];
  for (const item of items) {
    const name = item.label.toLowerCase();
    const rank = name === needle ? 0 : name.startsWith(needle) ? 1 : name.includes(needle) ? 2 : 3;
    groups[rank]!.push(item);
  }
  return groups.flat().slice(0, 8);
}

export const APP_CATEGORIES = [
  "Password managers", "Productivity", "Communication", "Design & media",
  "Developer tools", "Data & analytics", "Sales", "Marketing", "Finance",
  "Research", "Business & operations", "Travel & lifestyle",
] as const;

const aliases: Record<string, string> = {
  gmail: "email inbox", calendar: "gcal calender schedule meetings", slack: "chat messaging send a message",
  github: "git code pull requests", drive: "storage",
};

export interface CatalogItem {
  category: string;
  id: string;
  label: string;
  description: string;
  status?: string;
  managed?: boolean;
  pack?: boolean;
  matches: (query: string) => boolean;
}

export function catalogCategories(items: readonly CatalogItem[]) {
  const used = new Set(items.map(({ category }) => category));
  const known = APP_CATEGORIES.filter((category) => used.delete(category));
  used.delete("Skills");
  return [...known, ...[...used].sort()];
}

export function filterCatalog<T extends CatalogItem>(items: readonly T[], category: string, query: string, filter = "All apps") {
  return items.filter(item => {
    const inCategory = category === "All" || (category === "Connected" ? item.managed :
      category === "Skills" ? item.pack || item.id === "obsidian" : item.category === category);
    if (!inCategory) return false;
    if (filter === "Connected" && !item.managed) return false;
    if (filter === "Available" && (item.managed || item.status === "Unavailable")) return false;
    return item.matches(query) || matchesCatalog(query, item.label, item.category, item.description, aliases[item.id] ?? "");
  });
}
