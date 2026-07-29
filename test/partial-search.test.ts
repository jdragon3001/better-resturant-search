import { describe, expect, it } from "vitest";
import {
  expandQuery,
  highlightAll,
  textMatches,
  tokenize,
  termWeightFor,
} from "../lib/text";
import { cleanReviewText } from "../lib/reviews/scrape";

const q = (s: string) => expandQuery(tokenize(s));

const REVIEW =
  "I ordered 1 uni nigiri, miso edamame soup and 16 piece sashimi entree.";

describe("partial (prefix) review search", () => {
  it("matches a word the user has only part-typed", () => {
    // The reported bug: "edamam" found nothing while "edamame" found 10.
    for (const partial of ["eda", "edam", "edamam", "edamame"]) {
      expect(textMatches(REVIEW, q(partial)), partial).toBe(true);
    }
  });

  it("highlights the whole word, not just the typed part", () => {
    expect(highlightAll(REVIEW, q("edamam"))).toContain("«edamame»");
  });

  it("still rejects words that genuinely aren't there", () => {
    expect(textMatches(REVIEW, q("carbonara"))).toBe(false);
    expect(textMatches(REVIEW, q("parking"))).toBe(false);
  });

  it("ignores prefixes under three characters so short words don't match everything", () => {
    // "so" is 2 chars — must not match "soup".
    expect(termWeightFor("soup", new Map([["so", 1]]))).toBeNull();
    expect(termWeightFor("soup", new Map([["sou", 1]]))).not.toBeNull();
  });

  it("scores an exact hit above a prefix hit", () => {
    const expanded = new Map([["roll", 1]]);
    const exact = termWeightFor("roll", expanded)!.weight;
    const prefix = termWeightFor("rolled", expanded)!.weight;
    expect(exact).toBeGreaterThan(prefix);
  });

  it("credits the query term that matched, not the text's word", () => {
    expect(termWeightFor("edamame", q("edamam"))?.term).toBe("edamam");
  });
});

describe("cleanReviewText", () => {
  it("turns Google's literal <br> tags into real line breaks", () => {
    expect(cleanReviewText("Fish was old,<br>rice was bland")).toBe(
      "Fish was old,\nrice was bland",
    );
    expect(cleanReviewText("a<br><br>b")).toBe("a\n\nb");
    expect(cleanReviewText("a<BR />b")).toBe("a\nb");
  });

  it("strips any other stray markup", () => {
    expect(cleanReviewText("<b>Great</b> place")).toBe("Great place");
  });

  it("decodes the entities Google escapes", () => {
    expect(cleanReviewText("fish &amp; chips")).toBe("fish & chips");
    expect(cleanReviewText("it&#39;s good")).toBe("it's good");
  });

  it("leaves ordinary text alone", () => {
    expect(cleanReviewText("Best sushi in town.")).toBe("Best sushi in town.");
    expect(cleanReviewText("")).toBe("");
  });
});
