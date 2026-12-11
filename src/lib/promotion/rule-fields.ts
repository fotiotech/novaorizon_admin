// lib/promotion/rule-fields.ts

export type RuleFieldType = "number" | "string" | "boolean" | "array";

/** Fields available to promotion eligibility rules. */
export const PROMOTION_RULE_FIELDS = [
  { value: "price", label: "Price", type: "number" },
  { value: "listPrice", label: "List price", type: "number" },
  { value: "tags", label: "Tags", type: "array" },
  { value: "ratingAverage", label: "Rating average", type: "number" },
  { value: "ratingCount", label: "Rating count", type: "number" },
  { value: "stats.views", label: "Views", type: "number" },
  { value: "stats.cartAdds", label: "Cart adds", type: "number" },
  { value: "stats.purchases", label: "Purchases", type: "number" },
  { value: "stats.likes", label: "Likes", type: "number" },
  { value: "stats.revenue", label: "Revenue", type: "number" },
  { value: "isFeatured", label: "Featured", type: "boolean" },
  { value: "isTrending", label: "Trending", type: "boolean" },
  { value: "isBestseller", label: "Bestseller", type: "boolean" },
  { value: "newArrival", label: "New arrival", type: "boolean" },
  { value: "status", label: "Status", type: "string" },
  { value: "name", label: "Name", type: "string" },
  { value: "promotion.calculationType", label: "Promotion type", type: "string" },
  { value: "promotion.name", label: "Promotion name", type: "string" },
  { value: "promotion.propertyValues.percentage", label: "Discount percentage", type: "number" },
  { value: "promotion.propertyValues.amount", label: "Discount amount", type: "number" },
  { value: "promotion.propertyValues.buyQuantity", label: "Buy quantity", type: "number" },
  { value: "promotion.propertyValues.getQuantity", label: "Get quantity", type: "number" },
  { value: "promotion.propertyValues.bundleQuantity", label: "Bundle quantity", type: "number" },
  { value: "promotion.propertyValues.discountAmount", label: "Bundle discount amount", type: "number" },
] as const;

const OPERATORS_BY_TYPE: Record<RuleFieldType, string[]> = {
  number: ["$eq", "$ne", "$gt", "$gte", "$lt", "$lte", "$in", "$nin", "$exists"],
  string: ["$eq", "$ne", "$contains", "$in", "$nin", "$exists"],
  boolean: ["$eq", "$ne", "$exists"],
  array: ["$contains", "$in", "$nin", "$exists"],
};

export function fieldType(field: string): RuleFieldType {
  return (
    PROMOTION_RULE_FIELDS.find((entry) => entry.value === field)?.type ??
    "string"
  );
}

export function operatorsForField(field: string): string[] {
  return OPERATORS_BY_TYPE[fieldType(field)];
}
