/** The lists the add page can show when nothing is searched. */
export const LISTS = [
  { key: "recent", label: "Zuletzt gegessen" },
  { key: "frequent", label: "Häufig gegessen" },
  { key: "favorites", label: "Favoriten" },
] as const;

export type ListKey = (typeof LISTS)[number]["key"];

/** „Zuletzt zum Frühstück“ etc.: the recent list is filtered by the meal being added to. */
export const RECENT_FOR_MEAL: Record<string, string> = {
  breakfast: "Zuletzt zum Frühstück",
  lunch: "Zuletzt zum Mittagessen",
  dinner: "Zuletzt zum Abendessen",
  snack: "Zuletzt als Snack",
};
