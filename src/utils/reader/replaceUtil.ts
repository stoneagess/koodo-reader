import ReplaceRule from "../../models/ReplaceRule";
import DatabaseService from "../storage/databaseService";

export interface ParsedRule {
  original: string;
  replacement: string;
}

const RULE_CACHE_TTL = 3000;
const ruleCache = new Map<string, { rules: ParsedRule[]; time: number }>();
const textNodeRuleState = new WeakMap<
  Text,
  { original: string; applied: string; signature: string }
>();
// Blocks that were already processed with a given rule signature. `rendered`
// can fire again after the engine splits text nodes (e.g. adding a highlight
// span) without replacing the block element; without this marker the already
// replaced text would be rewritten a second time.
const appliedBlockSignature = new WeakMap<Element, string>();

const escapeRegExp = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

class ReplaceUtil {
  /**
   * Parse multi-line rule text. Each line is `original->replacement`.
   * Invalid lines are skipped silently.
   */
  static parseRules(rulesText: string): ParsedRule[] {
    if (!rulesText || !rulesText.trim()) {
      return [];
    }
    const rules: ParsedRule[] = [];
    const lines = rulesText.split("\n");
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || !trimmed.includes("->")) continue;
      const parts = trimmed.split("->");
      if (parts.length !== 2) continue;
      const original = parts[0].trim();
      const replacement = parts[1].trim();
      if (!original) continue;
      rules.push({ original, replacement });
    }
    return rules;
  }

  static buildParsedRules(replaceRules: ReplaceRule[]): ParsedRule[] {
    const allRules: ParsedRule[] = [];
    for (const rule of replaceRules) {
      if (!rule.isEnabled) continue;
      allRules.push(...this.parseRules(rule.rules));
    }
    return allRules;
  }

  static applyRules(text: string, rules: ParsedRule[]): string {
    if (!text || rules.length === 0) {
      return text;
    }
    let result = text;
    for (const rule of rules) {
      try {
        const regex = new RegExp(escapeRegExp(rule.original), "g");
        // Replacer function keeps `$` sequences in the replacement literal.
        result = result.replace(regex, () => rule.replacement);
      } catch (error) {
        console.warn("Replace rule error:", error);
      }
    }
    return result;
  }

  static validateRules(rulesText: string): number {
    return this.parseRules(rulesText).length;
  }

  /**
   * Original terms whose replacement equals the searched text (case
   * insensitive), so searching a replaced word also finds the source word.
   */
  static reverseSearch(searchTerm: string, rules: ParsedRule[]): string[] {
    const originalTerms: string[] = [];
    const lowerSearchTerm = searchTerm.toLowerCase();
    for (const rule of rules) {
      if (rule.replacement.toLowerCase() !== lowerSearchTerm) continue;
      if (!originalTerms.includes(rule.original)) {
        originalTerms.push(rule.original);
      }
    }
    return originalTerms;
  }

  static applyRulesToSearchResult(text: string, rules: ParsedRule[]): string {
    return this.applyRules(text, rules);
  }
}

export const loadReplaceRulesForBook = async (
  bookKey: string
): Promise<ParsedRule[]> => {
  if (!bookKey) return [];
  const cached = ruleCache.get(bookKey);
  if (cached && Date.now() - cached.time < RULE_CACHE_TTL) {
    return cached.rules;
  }
  try {
    const allRules = (await DatabaseService.getAllRecords(
      "replaceRules"
    )) as ReplaceRule[];
    if (!allRules || !allRules.length) {
      ruleCache.set(bookKey, { rules: [], time: Date.now() });
      return [];
    }
    const globalRules = allRules.filter(
      (rule) => rule.scope === "all" && rule.isEnabled
    );
    const bookRules = allRules.filter(
      (rule) =>
        rule.bookKey === bookKey && rule.scope === "current" && rule.isEnabled
    );
    const rules = ReplaceUtil.buildParsedRules([...globalRules, ...bookRules]);
    ruleCache.set(bookKey, { rules, time: Date.now() });
    return rules;
  } catch (error) {
    console.error("Failed to load replace rules:", error);
    return [];
  }
};

export const invalidateReplaceRulesCache = () => {
  ruleCache.clear();
};

/**
 * Apply replacement rules to rendered iframe documents. A block already
 * processed with the same rule signature is skipped, so repeated `rendered`
 * events (page turns, annotation spans) never apply the rules twice.
 */
export const applyReplaceRulesToDocs = (
  docs: Array<Document | null | undefined>,
  rules: ParsedRule[]
) => {
  if (!rules || rules.length === 0) return;
  const signature = rules
    .map((rule) => `${rule.original}\u0000${rule.replacement}`)
    .join("\u0001");
  const compiled = rules.map((rule) => ({
    regex: new RegExp(escapeRegExp(rule.original), "g"),
    replacement: rule.replacement,
  }));
  const applyToTextNode = (textNode: Text) => {
    const current = textNode.textContent || "";
    const previous = textNodeRuleState.get(textNode);
    // If this text node was already rewritten by an earlier render, start
    // from its original text so repeated renders and rule changes never
    // compound (e.g. A->AA must not become AAAA).
    const base =
      previous && previous.applied === current ? previous.original : current;
    let replaced = base;
    for (const rule of compiled) {
      rule.regex.lastIndex = 0;
      replaced = replaced.replace(rule.regex, () => rule.replacement);
    }
    if (replaced !== current) {
      textNode.textContent = replaced;
    }
    textNodeRuleState.set(textNode, {
      original: base,
      applied: replaced,
      signature,
    });
  };
  const walkElement = (element: Element) => {
    const children = element.childNodes;
    for (let i = 0; i < children.length; i++) {
      const node = children[i];
      if (node.nodeType === 3) {
        applyToTextNode(node as Text);
        continue;
      }
      if (node.nodeType !== 1) continue;
      const child = node as Element;
      if (
        child.tagName === "SCRIPT" ||
        child.tagName === "STYLE" ||
        child.tagName === "NOSCRIPT"
      ) {
        continue;
      }
      if (appliedBlockSignature.get(child) === signature) continue;
      walkElement(child);
      appliedBlockSignature.set(child, signature);
    }
  };
  for (const doc of docs) {
    if (!doc || !doc.body) continue;
    try {
      walkElement(doc.body);
    } catch (error) {
      console.error("Failed to apply replace rules:", error);
    }
  }
};

export { ReplaceUtil };
export default ReplaceUtil;
