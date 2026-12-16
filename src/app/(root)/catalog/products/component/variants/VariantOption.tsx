"use client";

import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  memo,
} from "react";
import VariantImageUploader from "../VariantImageUpload";
import Select from "react-select";
import { Layers, Info } from "@mui/icons-material";

interface Attribute {
  id: string;
  code: string;
  name: string;
  options?: string[];
  type: string;
  isOffer?: boolean;
  isVariant?: boolean;
  isVariantAttribute?: boolean;
  isRequired?: boolean;
}
interface Variant {
  [key: string]: string | number | string[] | null | undefined;
  sku?: string;
  price?: number;
  quantity?: number;
}
interface VariantsManagerProps {
  productId: string;
  product?: any;
  /** Category attributes flagged isVariant (available themes). */
  attributes?: Attribute[];
  /** All per-variant fields (forced fields + row attribute candidates). */
  variantFields?: Attribute[];
  /** isVariantAttribute fields that can be added and filled per row. */
  rowAttributeFields?: Attribute[];
  sellerMode?: boolean;
  onUpdate: (field: string, value: any) => void;
}

const normalizeCode = (code?: string): string =>
  !code ? "" : code.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

const readProductValue = (obj: any, ...keys: string[]) => {
  if (!obj) return undefined;
  for (const key of keys) if (obj[key] !== undefined) return obj[key];
  return undefined;
};

const cartesian = (arrays: string[][]): string[][] =>
  arrays.reduce<string[][]>(
    (acc, curr) => acc.flatMap((a) => curr.map((c) => [...a, c])),
    [[]],
  );

const builtInVariantFields: Attribute[] = [
  { id: "sku", code: "sku", name: "SKU", type: "text", options: [] },
  { id: "price", code: "price", name: "Price", type: "number", options: [] },
  {
    id: "listPrice",
    code: "listPrice",
    name: "List price",
    type: "number",
    options: [],
  },
  {
    id: "quantity",
    code: "quantity",
    name: "Quantity",
    type: "number",
    options: [],
  },
  {
    id: "lowStockThreshold",
    code: "lowStockThreshold",
    name: "Low stock",
    type: "number",
    options: [],
  },
  {
    id: "images",
    code: "images",
    name: "Images",
    type: "file",
    options: [],
  },
];

// ------------------------------------------------------------------
// Shared class tokens
// ------------------------------------------------------------------
const INPUT_SM =
  "w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-sm text-foreground shadow-sm transition placeholder:text-muted-foreground/70 focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/40";
const LABEL_CLASS = "mb-1.5 block text-xs font-medium text-muted-foreground";

function VariantFieldInput({
  value,
  type,
  onCommit,
}: {
  value: string | number | undefined;
  type: string;
  onCommit: (next: string | number) => void;
}) {
  const external = value === undefined || value === null ? "" : String(value);
  const [draft, setDraft] = useState(external);
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current && draft !== external) setDraft(external);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [external]);

  return (
    <input
      type={type === "number" ? "number" : "text"}
      className={INPUT_SM}
      value={draft}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onBlur={() => {
        focusedRef.current = false;
        if (type === "number" && draft.trim() === "") {
          setDraft("0");
          onCommit(0);
        }
      }}
      onChange={(e) => {
        const next = e.target.value;
        setDraft(next);
        onCommit(type === "number" ? (next === "" ? 0 : Number(next)) : next);
      }}
    />
  );
}

const SELECT_STYLES = {
  control: (provided: any, state: any) => ({
    ...provided,
    backgroundColor: "hsl(var(--background))",
    borderColor: state.isFocused ? "hsl(var(--ring))" : "hsl(var(--input))",
    borderRadius: "0.5rem",
    boxShadow: state.isFocused ? "0 0 0 2px hsl(var(--ring) / 0.25)" : "none",
    minHeight: "38px",
    fontSize: "0.875rem",
    transition: "border-color 150ms ease, box-shadow 150ms ease",
    "&:hover": {
      borderColor: state.isFocused ? "hsl(var(--ring))" : "hsl(var(--border))",
    },
  }),
  menu: (provided: any) => ({
    ...provided,
    backgroundColor: "hsl(var(--popover))",
    color: "hsl(var(--popover-foreground))",
    border: "1px solid hsl(var(--border))",
    borderRadius: "0.5rem",
    overflow: "hidden",
    boxShadow: "0 8px 24px hsl(var(--foreground) / 0.08)",
  }),
  menuPortal: (provided: any) => ({ ...provided, zIndex: 9999 }),
  menuList: (provided: any) => ({ ...provided, padding: 4 }),
  option: (provided: any, state: any) => ({
    ...provided,
    fontSize: "0.875rem",
    backgroundColor: state.isSelected
      ? "hsl(var(--primary))"
      : state.isFocused
        ? "hsl(var(--accent))"
        : "hsl(var(--popover))",
    color: state.isSelected
      ? "hsl(var(--primary-foreground))"
      : "hsl(var(--popover-foreground))",
    cursor: "pointer",
    borderRadius: "0.375rem",
  }),
  multiValue: (p: any) => ({
    ...p,
    backgroundColor: "hsl(var(--secondary))",
    borderRadius: "0.375rem",
  }),
  multiValueLabel: (p: any) => ({
    ...p,
    color: "hsl(var(--secondary-foreground))",
    fontSize: "0.8125rem",
  }),
  multiValueRemove: (p: any) => ({
    ...p,
    color: "hsl(var(--secondary-foreground))",
    "&:hover": {
      backgroundColor: "hsl(var(--destructive))",
      color: "hsl(var(--destructive-foreground))",
    },
  }),
  placeholder: (p: any) => ({ ...p, color: "hsl(var(--muted-foreground))" }),
  input: (p: any) => ({ ...p, color: "hsl(var(--foreground))" }),
  singleValue: (p: any) => ({ ...p, color: "hsl(var(--foreground))" }),
  indicatorSeparator: (p: any) => ({
    ...p,
    backgroundColor: "hsl(var(--border))",
  }),
  dropdownIndicator: (p: any) => ({
    ...p,
    color: "hsl(var(--muted-foreground))",
    "&:hover": { color: "hsl(var(--foreground))" },
  }),
  clearIndicator: (p: any) => ({
    ...p,
    color: "hsl(var(--muted-foreground))",
    "&:hover": { color: "hsl(var(--foreground))" },
  }),
  noOptionsMessage: (p: any) => ({
    ...p,
    color: "hsl(var(--muted-foreground))",
    fontSize: "0.875rem",
  }),
} as const;

const parseCommaInput = (s: string): string[] =>
  s
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);

const ImagePreviewGrid: React.FC<{ files: string[] }> = ({ files }) => {
  if (!files.length) return null;
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      {files.map((url, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={`${url}-${i}`}
          src={url}
          alt={`Variant ${i + 1}`}
          className="h-10 w-10 rounded-md border border-border object-cover"
        />
      ))}
    </div>
  );
};

const isEmptyVariantValue = (value: any): boolean => {
  if (value === undefined || value === null) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === "object") {
    if ("value" in value) return isEmptyVariantValue(value.value);
    return Object.keys(value).length === 0;
  }
  return false;
};

const emptyVariantValueFor = (field: Attribute): any => {
  if (field.type === "number") return 0;
  if (field.type === "file" || normalizeCode(field.code) === "images") return [];
  if (field.type === "boolean") return false;
  return "";
};

const VariantsManager: React.FC<VariantsManagerProps> = memo(
  ({
    productId,
    product,
    attributes = [],
    variantFields = [],
    rowAttributeFields = [],
    sellerMode = false,
    onUpdate,
  }) => {
    const visibleVariantFields = useMemo(
      () => variantFields.filter((field) => field.isOffer !== true),
      [variantFields],
    );

    // isVariantAttribute fields that can be added and filled per variant row.
    const rowAttributeOptions = useMemo<Attribute[]>(() => {
      const source =
        rowAttributeFields.length > 0
          ? rowAttributeFields
          : variantFields.filter((field) => field.isVariantAttribute === true);
      const map = new Map<string, Attribute>();
      source.forEach((field) => {
        if (field.isOffer === true) return;
        const code = normalizeCode(field.code);
        if (!code) return;
        map.set(code, { ...field, code, isVariantAttribute: true });
      });
      return Array.from(map.values());
    }, [rowAttributeFields, variantFields]);

    const rowAttributeCodes = useMemo(
      () => new Set(rowAttributeOptions.map((field) => normalizeCode(field.code))),
      [rowAttributeOptions],
    );

    const requiredRowAttributeCodes = useMemo(
      () =>
        rowAttributeOptions
          .filter((field) => field.isRequired === true)
          .map((field) => normalizeCode(field.code)),
      [rowAttributeOptions],
    );

    // Built-ins plus forced per-variant fields (inventory, product code, ...).
    const allVariantFields = useMemo(() => {
      const map = new Map<string, Attribute>();
      const builtIns = sellerMode ? [] : builtInVariantFields;
      [...builtIns, ...visibleVariantFields].forEach((field) => {
        const code = normalizeCode(field.code);
        if (!code) return;
        map.set(code, {
          ...field,
          code,
          // The image field is always an uploader, even when the category
          // property defines it as a text attribute.
          type: code === "images" ? "file" : field.type,
        });
      });
      return Array.from(map.values());
    }, [sellerMode, visibleVariantFields]);

    const forcedVariantFields = useMemo(
      () =>
        allVariantFields.filter(
          (field) =>
            !rowAttributeCodes.has(normalizeCode(field.code)) &&
            field.isVariant !== true,
        ),
      [allVariantFields, rowAttributeCodes],
    );

    // ---- Variants straight from the product (no local mirror) ----------
    const savedVariants = useMemo<any[]>(() => {
      return Array.isArray(product?.variants) ? product.variants : [];
    }, [product]);

    // Local editing mirror. Parent updates (draft save, product reload,
    // regeneration) must not replace the row while a field is focused.
    const [draftVariants, setDraftVariants] = useState<any[]>(savedVariants);
    const editingRef = useRef(false);
    useEffect(() => {
      if (!editingRef.current) setDraftVariants(savedVariants);
    }, [savedVariants]);

    // Per-row selected isVariantAttribute field codes, keyed by row identity.
    const [rowSelectedFields, setRowSelectedFields] = useState<
      Record<string, string[]>
    >({});

    // ---- Theme codes: union of declared + inferred from variants -------
    const productThemes = useMemo<string[]>(() => {
      const raw = readProductValue(product, "variantThemes", "variant_themes");
      if (!Array.isArray(raw)) return [];
      return raw.map((c) => normalizeCode(c)).filter(Boolean);
    }, [product]);

    const themesFromVariants = useMemo<string[]>(() => {
      if (!savedVariants.length) return [];
      const attrCodes = new Set(attributes.map((a) => normalizeCode(a.code)));
      const reserved = new Set([
        "sku",
        "price",
        "quantity",
        "reserved",
        "variantId",
        "productCode",
        "normalizedBarcode",
        "type",
        "value",
        "images",
        "mainImage",
        "attributes",
        "_id",
      ]);
      const axisCodes = new Set(
        attributes.map((attribute) => normalizeCode(attribute.code)),
      );
      visibleVariantFields.forEach((field) => {
        const code = normalizeCode(field.code);
        if (!axisCodes.has(code)) reserved.add(code);
      });
      const seen = new Set<string>();
      savedVariants.forEach((v) => {
        if (!v || typeof v !== "object") return;
        Object.keys(v).forEach((k) => {
          const key = normalizeCode(k);
          if (!key || reserved.has(key)) return;
          if (attrCodes.size > 0 && !attrCodes.has(key)) return;
          const val = (v as any)[key];
          if (typeof val === "string" && val) seen.add(key);
        });
      });
      return Array.from(seen);
    }, [savedVariants, attributes, visibleVariantFields]);

    const selectedThemeCodes = useMemo<string[]>(() => {
      const attrCodes = new Set(attributes.map((a) => normalizeCode(a.code)));
      const union = new Set<string>();
      productThemes.forEach((c) => {
        if (attrCodes.size === 0 || attrCodes.has(c)) union.add(c);
      });
      themesFromVariants.forEach((c) => {
        if (attrCodes.size === 0 || attrCodes.has(c)) union.add(c);
      });
      return Array.from(union);
    }, [productThemes, themesFromVariants, attributes]);

    // ---- Theme value lists: variantValues, with fallback to variants ----
    const savedValues = useMemo<Record<string, string[]>>(() => {
      const raw = readProductValue(product, "variantValues", "variant_values");
      const out: Record<string, string[]> = {};

      const absorbObject = (obj: Record<string, any>) => {
        Object.entries(obj).forEach(([k, v]) => {
          const key = normalizeCode(k);
          if (!key) return;
          out[key] = Array.isArray(v)
            ? v.filter((x): x is string => typeof x === "string")
            : v != null
              ? [String(v)]
              : [];
        });
      };

      if (Array.isArray(raw)) {
        const isKvArray =
          raw.length > 0 &&
          raw.every(
            (x: any) => x && typeof x === "object" && "k" in x && "v" in x,
          );
        if (isKvArray) {
          raw.forEach((entry: any) => {
            const key = normalizeCode(entry.k);
            if (!key) return;
            out[key] = Array.isArray(entry.v)
              ? entry.v
              : entry.v != null
                ? [String(entry.v)]
                : [];
          });
        } else if (raw.length === 1 && raw[0] && typeof raw[0] === "object") {
          absorbObject(raw[0]);
        }
      } else if (raw && typeof raw === "object") {
        absorbObject(raw);
      }

      selectedThemeCodes.forEach((theme) => {
        if (Object.prototype.hasOwnProperty.call(out, theme)) return;

        const uniq = new Set<string>();
        savedVariants.forEach((v: any) => {
          const val = v?.[theme];
          if (val != null && val !== "") uniq.add(String(val));
        });
        // Seed from a product-level value the user may have filled before
        // enabling variants.
        if (uniq.size === 0) {
          const productValue = product?.[theme];
          if (productValue != null && productValue !== "") {
            uniq.add(String(productValue));
          }
        }
        out[theme] = Array.from(uniq);
      });

      return out;
    }, [product, savedVariants, selectedThemeCodes]);

    const themesReady =
      selectedThemeCodes.length > 0 &&
      selectedThemeCodes.every((code) => (savedValues[code] ?? []).length > 0);

    // ---- Raw text buffer for the "X values" inputs ---------------------
    const [themeValueInputs, setThemeValueInputs] = useState<
      Record<string, string>
    >({});

    useEffect(() => {
      setThemeValueInputs((prev) => {
        let next = prev;
        for (const [k, v] of Object.entries(savedValues)) {
          const incoming = v.join(", ");
          const currentRaw = prev[k];
          const currentParsed =
            currentRaw !== undefined
              ? parseCommaInput(currentRaw).join(", ")
              : "";
          if (currentParsed !== incoming) {
            if (next === prev) next = { ...prev };
            next[k] = incoming;
          }
        }
        for (const k of Object.keys(next)) {
          if (!(k in savedValues)) {
            if (next === prev) next = { ...prev };
            delete next[k];
          }
        }
        return next;
      });
    }, [savedValues]);

    // Default shape for a variant row: forced fields (SKU, images, stock,
    // product code, ...) and required row attributes only. Optional row
    // attributes are added and filled per row by the user.
    const createEmptyVariantRow = useCallback((): Record<string, any> => {
      const variant: Record<string, any> = {};
      forcedVariantFields.forEach((field) => {
        const code = normalizeCode(field.code);
        if (code) variant[code] = emptyVariantValueFor(field);
      });
      rowAttributeOptions.forEach((field) => {
        if (field.isRequired !== true) return;
        const code = normalizeCode(field.code);
        if (code) variant[code] = emptyVariantValueFor(field);
      });
      return variant;
    }, [forcedVariantFields, rowAttributeOptions]);

    // ---------------------------------------------------------------------
    // Regenerator - with POSITIONAL PATCHING for legacy variants
    //
    // Only run when the theme configuration changes. Running this on every
    // product edit (e.g. typing a variant field) rebuilds the rows and steals
    // focus/value from the inputs.
    // ---------------------------------------------------------------------
    const generationSignature = useMemo(
      () =>
        JSON.stringify({
          themes: selectedThemeCodes,
          values: selectedThemeCodes.map((code) => savedValues[code] || []),
        }),
      [selectedThemeCodes, savedValues],
    );
    const lastGenerationRef = useRef<string>("");

    useEffect(() => {
      if (generationSignature === lastGenerationRef.current) return;
      lastGenerationRef.current = generationSignature;
      if (selectedThemeCodes.length === 0) return;
      const valueArrays = selectedThemeCodes.map((c) => savedValues[c] || []);
      if (valueArrays.some((a) => a.length === 0)) return;

      const combinations = cartesian(valueArrays);
      const desiredKeys = combinations.map((combo) => combo.join("|"));
      const desiredKeySet = new Set(desiredKeys);

      // ---- Pass 1: positional patch of missing theme keys ----
      let anyPatched = false;
      const patchedSaved = savedVariants.map((v, i) => {
        const missing = selectedThemeCodes.some(
          (c) => v?.[c] === undefined || v?.[c] === null || v?.[c] === "",
        );
        if (!missing) return v;
        const combo = combinations[i];
        if (!combo) return v;
        const patched = { ...v };
        selectedThemeCodes.forEach((c, j) => {
          const cur = patched[c];
          if (cur === undefined || cur === null || cur === "") {
            patched[c] = combo[j];
          }
        });
        anyPatched = true;
        return patched;
      });

      // ---- Pass 2: key-based lookup over the (possibly patched) set ----
      const existingByKey = new Map<string, any>();
      patchedSaved.forEach((v) => {
        const key = selectedThemeCodes.map((c) => v?.[c] ?? "").join("|");
        existingByKey.set(key, v);
      });

      const existingKeys = Array.from(existingByKey.keys());
      const sameSet =
        existingKeys.length === desiredKeys.length &&
        existingKeys.every((k) => desiredKeySet.has(k));

      if (sameSet && !anyPatched) return;

      // ---- Pass 3: add missing, drop orphans, preserve by reference ----
      const nextVariants = desiredKeys.map((key, i) => {
        const existing = existingByKey.get(key);
        if (existing) return existing;
        const combo = combinations[i];
        const variant: any = createEmptyVariantRow();
        selectedThemeCodes.forEach((c, j) => (variant[c] = combo[j]));
        return variant;
      });

      setDraftVariants(nextVariants);
      onUpdate("variants", nextVariants);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [generationSignature, onUpdate]);

    // ---- Refs for debounced / race-free writes -------------------------
    const savedValuesRef = useRef(savedValues);
    useEffect(() => {
      savedValuesRef.current = savedValues;
    }, [savedValues]);

    const savedVariantsRef = useRef<any[]>(savedVariants);
    useEffect(() => {
      savedVariantsRef.current = savedVariants;
    }, [savedVariants]);

    const valuesDebounceRef = useRef<
      Record<string, ReturnType<typeof setTimeout>>
    >({});

    useEffect(() => {
      const timers = valuesDebounceRef.current;
      return () => {
        Object.values(timers).forEach(clearTimeout);
      };
    }, []);

    // ---- Handlers -----------------------------------------------------
    const handleThemeSelect = useCallback(
      (selectedOptions: any) => {
        const codes = Array.isArray(selectedOptions)
          ? selectedOptions.map((o: any) => normalizeCode(o.value))
          : [];
        onUpdate("variantThemes", codes);
      },
      [onUpdate],
    );

    const handleThemeValuesChange = useCallback(
      (themeCode: string, valuesString: string) => {
        const key = normalizeCode(themeCode);
        setThemeValueInputs((prev) => ({ ...prev, [key]: valuesString }));

        const timers = valuesDebounceRef.current;
        if (timers[key]) clearTimeout(timers[key]);
        timers[key] = setTimeout(() => {
          delete timers[key];
          const parsed = parseCommaInput(valuesString);
          const next = { ...savedValuesRef.current, [key]: parsed };
          onUpdate("variantValues", next);
        }, 400);
      },
      [onUpdate],
    );

    const handleVariantChange = useCallback(
      (index: number, field: string, value: any) => {
        const key = normalizeCode(field);
        const current = savedVariantsRef.current;
        if (index < 0 || index >= current.length) return;
        const updated = current.map((v, i) =>
          i === index ? { ...v, [key]: value } : v,
        );
        savedVariantsRef.current = updated;
        setDraftVariants(updated);
        onUpdate("variants", updated);
        if (rowAttributeCodes.has(key)) {
          // Editing an attribute keeps it selected for this row even if the
          // value is temporarily cleared while typing.
          const updatedRow = updated[index];
          const rowKey =
            selectedThemeCodes.length > 0
              ? selectedThemeCodes
                  .map((code) =>
                    String(updatedRow?.[normalizeCode(code)] ?? ""),
                  )
                  .join("|")
              : String(
                  updatedRow?.variantId ?? updatedRow?._id ?? `row-${index}`,
                );
          setRowSelectedFields((previous) => {
            const existing = previous[rowKey] ?? [];
            if (existing.includes(key)) return previous;
            return { ...previous, [rowKey]: [...existing, key] };
          });
        }
      },
      [onUpdate, rowAttributeCodes, selectedThemeCodes],
    );

    const rowKeyFor = useCallback(
      (variant: any, index: number) => {
        if (selectedThemeCodes.length > 0) {
          return selectedThemeCodes
            .map((code) => String(variant?.[normalizeCode(code)] ?? ""))
            .join("|");
        }
        return String(variant?.variantId ?? variant?._id ?? `row-${index}`);
      },
      [selectedThemeCodes],
    );

    const addRowField = useCallback((rowKey: string, code: string) => {
      setRowSelectedFields((previous) => {
        const current = new Set(previous[rowKey] ?? []);
        current.add(code);
        return { ...previous, [rowKey]: Array.from(current) };
      });
    }, []);

    const removeRowField = useCallback(
      (rowKey: string, index: number, code: string) => {
        const normalized = normalizeCode(code);
        setRowSelectedFields((previous) => ({
          ...previous,
          [rowKey]: (previous[rowKey] ?? []).filter(
            (entry) => entry !== normalized,
          ),
        }));
        const current = savedVariantsRef.current;
        if (index < 0 || index >= current.length) return;
        const updated = current.map((variant, variantIndex) => {
          if (variantIndex !== index) return variant;
          const next = { ...variant };
          delete next[normalized];
          return next;
        });
        savedVariantsRef.current = updated;
        setDraftVariants(updated);
        onUpdate("variants", updated);
      },
      [onUpdate],
    );

    const addManualVariant = useCallback(() => {
      const variant: Record<string, any> = {
        variantId:
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `variant-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        ...createEmptyVariantRow(),
      };
      const next = [...draftVariants, variant];
      savedVariantsRef.current = next;
      setDraftVariants(next);
      onUpdate("variants", next);
    }, [createEmptyVariantRow, draftVariants, onUpdate]);

    const removeManualVariant = useCallback(
      (index: number) => {
        if (draftVariants.length <= 1) return;
        const next = draftVariants.filter(
          (_variant, rowIndex) => rowIndex !== index,
        );
        savedVariantsRef.current = next;
        setDraftVariants(next);
        onUpdate("variants", next);
      },
      [draftVariants, onUpdate],
    );

    const renderFieldInput = useCallback(
      (field: Attribute, variant: Variant, index: number) => {
        const fieldCode = normalizeCode(field.code);
        const value = variant?.[fieldCode] ?? "";
        switch (field.type) {
          case "number":
            return (
              <VariantFieldInput
                value={value as any}
                type="number"
                onCommit={(next) =>
                  handleVariantChange(index, fieldCode, next)
                }
              />
            );
          case "select":
            return (
              <select
                className={INPUT_SM}
                value={value as any}
                onChange={(e) =>
                  handleVariantChange(index, field.code, e.target.value)
                }
              >
                <option value="">Select...</option>
                {(field.options || []).map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            );
          case "file": {
            const raw = variant?.[fieldCode];
            const files: string[] = Array.isArray(raw) ? raw : [];
            return (
              <div className="flex flex-col gap-2">
                <VariantImageUploader
                  index={index}
                  fieldCode={fieldCode}
                  productId={productId}
                  initialFiles={files}
                  handleVariantChange={handleVariantChange}
                />
              </div>
            );
          }
          default:
            return (
              <VariantFieldInput
                value={value as any}
                type="text"
                onCommit={(next) =>
                  handleVariantChange(index, fieldCode, next)
                }
              />
            );
        }
      },
      [handleVariantChange, productId],
    );

    const themeOptions = useMemo(
      () =>
        attributes.map((attr) => ({
          value: normalizeCode(attr.code),
          label: attr.name || attr.code,
        })),
      [attributes],
    );

    const selectedOptions = useMemo(
      () => themeOptions.filter((o) => selectedThemeCodes.includes(o.value)),
      [themeOptions, selectedThemeCodes],
    );

    const manualMode = attributes.length === 0;
    const showRows =
      manualMode || (selectedThemeCodes.length > 0 && themesReady);

    return (
      <div className="flex w-full flex-col gap-5">
        {/* Theme selector */}
        <div className="rounded-lg border border-border bg-muted/30 p-4">
          {attributes.length > 0 ? (
            <>
              <label className={LABEL_CLASS}>Variant themes</label>
              <Select
                isMulti
                options={themeOptions}
                value={selectedOptions}
                onChange={handleThemeSelect}
                placeholder="Select themes to generate variants..."
                styles={SELECT_STYLES}
                classNamePrefix="react-select"
                menuPortalTarget={
                  typeof document !== "undefined" ? document.body : undefined
                }
                menuPosition="fixed"
                menuShouldScrollIntoView={false}
              />
              <p className="mt-2 text-xs text-muted-foreground">
                Choose the attributes flagged as variant themes in the
                category, then enter their values. Combinations are generated
                from the selected themes.
              </p>
            </>
          ) : (
            <>
              <p className="text-sm font-semibold text-foreground">
                Manual variants
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                This category has no attributes flagged as variant themes. Add
                the variant rows you need below.
              </p>
            </>
          )}
        </div>

        {/* Theme value inputs */}
        {selectedThemeCodes.length > 0 && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {selectedThemeCodes.map((code) => {
              const attr = attributes.find(
                (a) => normalizeCode(a.code) === code,
              );
              const displayName = attr?.name || code;
              return (
                <div key={code}>
                  <label className={LABEL_CLASS}>
                    <span className="capitalize">{displayName}</span> values
                  </label>
                  <input
                    type="text"
                    className={INPUT_SM}
                    placeholder={`e.g. ${attr?.options?.slice(0, 3).join(", ") || "comma, separated, values"}`}
                    value={themeValueInputs[code] ?? ""}
                    onChange={(e) =>
                      handleThemeValuesChange(code, e.target.value)
                    }
                  />
                  {attr?.options && attr.options.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="text-xs text-muted-foreground">
                        Suggested:
                      </span>
                      {attr.options.slice(0, 6).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => {
                            const current = parseCommaInput(
                              themeValueInputs[code] ?? "",
                            );
                            if (current.includes(opt)) return;
                            const next = [...current, opt].join(", ");
                            handleThemeValuesChange(code, next);
                          }}
                          className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground transition hover:bg-accent hover:text-foreground"
                        >
                          + {opt}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {selectedThemeCodes.length > 0 && !themesReady && (
          <div className="rounded-lg border border-dashed border-border px-4 py-3 text-xs text-muted-foreground">
            Enter at least one value for every selected theme to generate the
            variant combinations.
          </div>
        )}

        {/* Variant rows */}
        {showRows && (
          <>
            {manualMode && (
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">
                  {draftVariants.length}{" "}
                  {draftVariants.length === 1 ? "variant" : "variants"}
                </p>
                <button
                  type="button"
                  onClick={addManualVariant}
                  className="rounded-md border border-border px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-muted"
                >
                  Add variant
                </button>
              </div>
            )}
            {manualMode && draftVariants.length === 0 && (
              <div className="rounded-lg border border-dashed border-border px-4 py-5 text-center text-sm text-muted-foreground">
                Add a variant to start filling its fields.
              </div>
            )}
            {draftVariants.map((variant, index) => {
              const rowKey = rowKeyFor(variant, index);
              const selectedCodes = new Set<string>(requiredRowAttributeCodes);
              (rowSelectedFields[rowKey] ?? []).forEach((code) =>
                selectedCodes.add(code),
              );
              rowAttributeOptions.forEach((field) => {
                const code = normalizeCode(field.code);
                if (!isEmptyVariantValue(variant?.[code])) {
                  selectedCodes.add(code);
                }
              });
              const selectedRowFields = rowAttributeOptions.filter((field) =>
                selectedCodes.has(normalizeCode(field.code)),
              );
              const availableRowFields = rowAttributeOptions.filter(
                (field) => !selectedCodes.has(normalizeCode(field.code)),
              );
              return (
                <div
                  key={rowKey}
                  className="rounded-xl border border-border bg-card p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {selectedThemeCodes.length > 0 ? (
                        selectedThemeCodes.map((code) => {
                          const attr = attributes.find(
                            (a) => normalizeCode(a.code) === code,
                          );
                          return (
                            <span
                              key={code}
                              className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground"
                            >
                              <span className="text-muted-foreground">
                                {attr?.name || code}:
                              </span>
                              {(variant?.[normalizeCode(code)] as string) ??
                                "-"}
                            </span>
                          );
                        })
                      ) : (
                        <span className="text-sm font-semibold text-foreground">
                          Variant {index + 1}
                        </span>
                      )}
                    </div>
                    {manualMode && (
                      <button
                        type="button"
                        disabled={draftVariants.length <= 1}
                        onClick={() => removeManualVariant(index)}
                        className="text-xs font-medium text-destructive disabled:opacity-40"
                      >
                        Remove
                      </button>
                    )}
                  </div>

                  {forcedVariantFields.length > 0 && (
                    <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                      {forcedVariantFields.map((field) => {
                        const code = normalizeCode(field.code);
                        const wide =
                          field.type === "file" || code === "images";
                        return (
                          <div
                            key={code}
                            className={wide ? "md:col-span-2" : ""}
                          >
                            <label className={LABEL_CLASS}>
                              {field.name || code}
                              {field.isRequired ? " *" : ""}
                            </label>
                            {renderFieldInput(field, variant, index)}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {rowAttributeOptions.length > 0 && (
                    <div className="mt-4 rounded-lg border border-border/70 bg-muted/20 p-3">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="text-xs font-semibold text-foreground">
                          Variant attributes
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Add the attributes you want to fill for this variant.
                        </p>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {selectedRowFields.map((field) => {
                          const code = normalizeCode(field.code);
                          return (
                            <span
                              key={code}
                              className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary"
                            >
                              {field.name || code}
                              {field.isRequired ? (
                                <span className="text-[10px] font-normal opacity-70">
                                  (required)
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    removeRowField(rowKey, index, code)
                                  }
                                  aria-label={`Remove ${field.name || code}`}
                                  className="ml-0.5 rounded-full px-1 text-primary/70 transition hover:bg-primary/20 hover:text-primary"
                                >
                                  x
                                </button>
                              )}
                            </span>
                          );
                        })}
                        {availableRowFields.map((field) => {
                          const code = normalizeCode(field.code);
                          return (
                            <button
                              key={code}
                              type="button"
                              onClick={() => addRowField(rowKey, code)}
                              className="rounded-full border border-dashed border-border px-2.5 py-1 text-xs font-medium text-muted-foreground transition hover:border-primary/60 hover:text-foreground"
                            >
                              + {field.name || code}
                            </button>
                          );
                        })}
                      </div>
                      {selectedRowFields.length > 0 && (
                        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                          {selectedRowFields.map((field) => {
                            const code = normalizeCode(field.code);
                            const wide =
                              field.type === "file" || code === "images";
                            return (
                              <div
                                key={code}
                                className={wide ? "md:col-span-2" : ""}
                              >
                                <label className={LABEL_CLASS}>
                                  {field.name || code}
                                  {field.isRequired ? " *" : ""}
                                </label>
                                {renderFieldInput(field, variant, index)}
                              </div>
                            );
                          })}
                        </div>
                      )}
                      {selectedRowFields.length === 0 &&
                        availableRowFields.length === 0 && (
                          <p className="mt-2 text-xs text-muted-foreground">
                            No additional variant attributes are configured for
                            this category.
                          </p>
                        )}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Summary */}
            {draftVariants.length > 0 && (
              <div className="rounded-lg border border-border bg-muted/30 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Layers fontSize="small" className="text-muted-foreground" />
                    <span className="text-sm font-semibold text-foreground">
                      Variant summary
                    </span>
                  </div>
                  <span className="inline-flex items-center rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-medium text-primary">
                    {draftVariants.length}{" "}
                    {draftVariants.length === 1 ? "variant" : "variants"}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {draftVariants.map((v, idx) => {
                    const label =
                      selectedThemeCodes.length > 0
                        ? selectedThemeCodes
                            .map((code) => v?.[code] as string)
                            .join(" / ")
                        : String(v?.variantId ?? `Variant ${idx + 1}`);
                    return (
                      <span
                        key={idx}
                        className="inline-flex items-center rounded-md bg-background px-2 py-1 text-xs font-medium text-foreground ring-1 ring-inset ring-border"
                      >
                        {label || "(unlabeled)"}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    );
  },
);

export default VariantsManager;
