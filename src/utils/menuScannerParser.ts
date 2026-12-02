/**
 * Pure, framework-free parsing and normalization helpers for the Gemini AI Menu Scanner.
 * Shared across server-side response parsing and client-side review normalization.
 */

const MARKET_PRICE_PATTERNS = [
  /market\s*price/i,
  /\bm\.?\s*p\.?\b/i,
  /\bas\s*per\s*actual/i,
  /\bseasonal\b/i,
  /\bask\s*(server|staff|waiter)\b/i,
  /\bon\s*request\b/i,
  /\bunknown\b/i,
  /\bn\/a\b/i,
  /\btbd\b/i,
  /^-+$/,
];

const MAX_REASONABLE_PRICE = 1_000_000;

/**
 * Converts a raw price value from Gemini (number or formatted currency string)
 * into a clean non-negative finite number, or `null` when missing / unreadable / "Market Price".
 *
 * Examples:
 *  - "₹220"      -> 220
 *  - "Rs. 220"   -> 220
 *  - "INR 220"   -> 220
 *  - "220/-"     -> 220
 *  - "1,250.50"  -> 1250.5
 *  - "Market Price" -> null
 *  - "" / null   -> null
 */
export function parseMenuPrice(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;

  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0) return null;
    const rounded = Math.round(raw * 100) / 100;
    return Math.min(MAX_REASONABLE_PRICE, rounded);
  }

  if (typeof raw !== 'string') return null;

  const trimmed = raw.trim();
  if (!trimmed) return null;

  for (const pattern of MARKET_PRICE_PATTERNS) {
    if (pattern.test(trimmed)) {
      return null;
    }
  }

  // Strip common currency prefixes/suffixes (₹, Rs., INR, USD, EUR, GBP, AED, SGD, $, €, £, /-, etc.)
  const stripped = trimmed
    .replace(/(?:rs\.?|inr|usd|eur|gbp|aed|sgd|mrp)/gi, ' ')
    .replace(/[₹$€£]/g, ' ')
    .replace(/\/-+$/g, '')
    .replace(/,-+$/g, '')
    .replace(/,/g, '')
    .trim();

  // Extract first valid numeric token (integer or decimal)
  const match = stripped.match(/^\+?(\d+(?:\.\d{1,2})?)(?:\s*\/-?)?$/);
  if (!match) {
    // Fallback: look for a standalone number if wrapped in minor punctuation like "(220)"
    const fallbackMatch = stripped.match(/(?:^|[^\d.])(\d+(?:\.\d{1,2})?)(?:[^\d.]|$)/);
    if (!fallbackMatch) return null;
    const parsedFallback = Number(fallbackMatch[1]);
    if (!Number.isFinite(parsedFallback) || parsedFallback < 0) return null;
    return Math.min(MAX_REASONABLE_PRICE, Math.round(parsedFallback * 100) / 100);
  }

  const parsed = Number(match[1]);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.min(MAX_REASONABLE_PRICE, Math.round(parsed * 100) / 100);
}

/**
 * Strips markdown code fences and extracts a valid JSON object from raw AI text output.
 * Never throws on malformed responses.
 */
export function extractJsonFromAiResponse(
  rawText: string
): { ok: true; data: Record<string, unknown> } | { ok: false; reason: string } {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return { ok: false, reason: 'Empty AI response' };
  }

  const trimmed = rawText.trim();

  // 1. Remove ```json ... ``` or ``` ... ``` fences if present
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;

  // 2. Try direct JSON.parse
  try {
    const parsed = JSON.parse(candidate) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return { ok: true, data: parsed as Record<string, unknown> };
    }
  } catch {
    // Fall through to balanced JSON object extraction
  }

  // 3. Extract outermost balanced JSON object { ... } ignoring braces inside string literals
  const startIndex = candidate.indexOf('{');
  if (startIndex === -1) {
    return { ok: false, reason: 'No JSON object found in AI response' };
  }

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = startIndex; i < candidate.length; i += 1) {
    const ch = candidate[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        const slice = candidate.slice(startIndex, i + 1);
        try {
          const parsed = JSON.parse(slice) as unknown;
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            return { ok: true, data: parsed as Record<string, unknown> };
          }
        } catch {
          return { ok: false, reason: 'Malformed JSON object in AI response' };
        }
      }
    }
  }

  return { ok: false, reason: 'Unclosed JSON object in AI response' };
}

/**
 * Checks whether a parsed Gemini menu payload contains at least one readable menu item.
 */
export function hasExtractedMenuItems(payload: Record<string, unknown>): boolean {
  const categories = Array.isArray(payload.categories) ? payload.categories : [];
  for (const rawCat of categories) {
    if (!rawCat || typeof rawCat !== 'object') continue;
    const items = (rawCat as Record<string, unknown>).items;
    if (Array.isArray(items) && items.some((it) => it && typeof it === 'object' && String((it as Record<string, unknown>).name || '').trim().length > 0)) {
      return true;
    }
  }
  return false;
}

/**
 * Merges multiple raw Gemini extraction payloads (e.g., from multi-page menu scans)
 * into a single unified menu structure while preserving category separation.
 */
export function mergeRawMenuExtractions(
  extractions: Record<string, unknown>[]
): Record<string, unknown> {
  let restaurantName = '';
  let restaurantDescription = '';
  const warnings = new Set<string>();
  const categoryOrder: string[] = [];
  const categoriesByKey = new Map<
    string,
    { name: string; description: string; items: unknown[] }
  >();

  for (const raw of extractions) {
    const topName = typeof raw.restaurantName === 'string' ? raw.restaurantName.trim() : '';
    const nestedRest =
      raw.restaurant && typeof raw.restaurant === 'object'
        ? (raw.restaurant as Record<string, unknown>)
        : null;
    const nestedName =
      nestedRest && typeof nestedRest.name === 'string' ? nestedRest.name.trim() : '';
    const nestedDesc =
      nestedRest && typeof nestedRest.description === 'string'
        ? nestedRest.description.trim()
        : '';

    if (!restaurantName && (topName || nestedName)) {
      restaurantName = topName || nestedName;
    }
    if (!restaurantDescription && nestedDesc) {
      restaurantDescription = nestedDesc;
    }

    const qw = typeof raw.qualityWarning === 'string' ? raw.qualityWarning.trim() : '';
    if (qw) {
      warnings.add(qw);
    }

    const rawCats = Array.isArray(raw.categories) ? raw.categories : [];
    for (const rawCat of rawCats) {
      if (!rawCat || typeof rawCat !== 'object') continue;
      const cat = rawCat as Record<string, unknown>;
      const catName = typeof cat.name === 'string' && cat.name.trim() ? cat.name.trim() : 'Menu';
      const catDesc = typeof cat.description === 'string' ? cat.description.trim() : '';
      const catItems = Array.isArray(cat.items) ? cat.items : [];
      const key = catName.toLowerCase();

      const existing = categoriesByKey.get(key);
      if (existing) {
        if (!existing.description && catDesc) {
          existing.description = catDesc;
        }
        existing.items.push(...catItems);
      } else {
        categoryOrder.push(key);
        categoriesByKey.set(key, {
          name: catName,
          description: catDesc,
          items: [...catItems],
        });
      }
    }
  }

  return {
    restaurantName,
    restaurant: {
      name: restaurantName,
      description: restaurantDescription,
    },
    qualityWarning: Array.from(warnings).join(' '),
    categories: categoryOrder.map((key) => categoriesByKey.get(key)!),
  };
}
