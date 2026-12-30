export const CATEGORIES = ["Type_1", "Type_2", "Type_3", "Type_4", "Type_5", "Type_6", "Type_7"] as const;
export type CategoryName = (typeof CATEGORIES)[number];
export const DEFAULT_CATEGORY_LABELS: Record<CategoryName, string> = {
  Type_1: "Type 1", Type_2: "Type 2", Type_3: "Type 3", Type_4: "Type 4",
  Type_5: "Type 5", Type_6: "Type 6", Type_7: "Type 7",
};
export const CURVE_LABELS = { linear: "Linear", front_loaded: "Front-Loaded 60/25/15" } as const;
