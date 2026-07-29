import { describe, it, expect } from "vitest";
import {
  deriveAspects,
  expandQuery,
  highlightAll,
  highlightSnippet,
  matchFields,
  queryTermGroups,
  stem,
  textMatches,
  textMatchesAll,
  tokenize,
} from "@/lib/text";
import type { Review } from "@/lib/types";

describe("tokenize", () => {
  it("lowercases, strips punctuation, drops stopwords", () => {
    expect(tokenize("The BEST tacos, near me!")).toEqual(["taco"]);
  });
  it("stems plurals", () => {
    expect(tokenize("noodles noodle")).toEqual(["noodle", "noodle"]);
  });
});

describe("stem", () => {
  it("handles common suffixes", () => {
    expect(stem("berries")).toBe("berry");
    expect(stem("dishes")).toBe("dish");
    expect(stem("tacos")).toBe("taco");
  });
});

describe("expandQuery", () => {
  it("expands a concept to related terms at lower weight", () => {
    const m = expandQuery(tokenize("pasta"));
    expect(m.get("pasta")).toBe(1);
    expect(m.get("carbonara")).toBe(0.5);
    expect(m.get("italian")).toBe(0.5);
  });
});

describe("matchFields", () => {
  it("scores a direct hit above a related hit", () => {
    const expanded = expandQuery(tokenize("pasta"));
    const direct = matchFields([{ text: "great pasta here", weight: 1 }], expanded);
    const related = matchFields([{ text: "the carbonara rocks", weight: 1 }], expanded);
    expect(direct.score).toBeGreaterThan(related.score);
    expect(related.score).toBeGreaterThan(0);
  });

  it("weights fields (name beats review body)", () => {
    const expanded = expandQuery(tokenize("thai"));
    const name = matchFields([{ text: "Thai House", weight: 3 }], expanded);
    const body = matchFields([{ text: "good thai", weight: 1 }], expanded);
    expect(name.score).toBeGreaterThan(body.score);
  });

  it("reports which terms matched", () => {
    const expanded = expandQuery(tokenize("sushi"));
    const r = matchFields([{ text: "fresh sushi and sashimi", weight: 1 }], expanded);
    expect(r.matchedTerms).toContain("sushi");
  });
});

describe("highlightSnippet / highlightAll", () => {
  it("wraps the matched word and windows around it", () => {
    const expanded = expandQuery(tokenize("carbonara"));
    const text = "We started slow but the carbonara was the best I've had in years.";
    const snip = highlightSnippet(text, expanded);
    expect(snip).toContain("«carbonara»");
  });

  it("returns null when nothing matches", () => {
    const expanded = expandQuery(tokenize("sushi"));
    expect(highlightSnippet("only burgers here", expanded)).toBeNull();
  });

  it("highlightAll wraps every occurrence", () => {
    const expanded = expandQuery(tokenize("taco"));
    const out = highlightAll("tacos, more tacos, all the tacos", expanded);
    expect(out.match(/«/g)?.length).toBe(3);
  });
});

describe("textMatches", () => {
  it("is true when a concept term appears", () => {
    const expanded = expandQuery(tokenize("ramen"));
    expect(textMatches("the tonkotsu broth was rich", expanded)).toBe(true);
    expect(textMatches("great burgers", expanded)).toBe(false);
  });
});

describe("deriveAspects", () => {
  const rv = (rating: number, text: string): Review => ({
    author: "A",
    rating,
    text,
    relativeTime: "",
    publishedAt: null,
  });

  it("attributes a review's rating to the aspect it discusses", () => {
    const reviews = [
      rv(5, "the food was delicious, best dish and flavor in town"),
      rv(2, "the service was slow and the waiter was rude"),
      rv(4, "cozy atmosphere, great ambiance and lighting"),
    ];
    const aspects = deriveAspects(reviews);
    expect(aspects.food?.rating).toBeGreaterThan(4);
    expect(aspects.service?.rating).toBeLessThan(3);
    expect(aspects.atmosphere?.rating).toBeGreaterThan(3.5);
  });

  it("omits aspects nobody mentioned", () => {
    const aspects = deriveAspects([rv(5, "amazing food, so tasty")]);
    expect(aspects.food).toBeDefined();
    expect(aspects.value).toBeUndefined();
  });

  it("counts mentions for confidence", () => {
    const aspects = deriveAspects([
      rv(5, "great food"),
      rv(4, "good food and tasty dish"),
    ]);
    expect(aspects.food?.mentions).toBe(2);
  });
});

describe("textMatchesAll", () => {
  const q = (s: string) => queryTermGroups(s);

  it("requires every word the user typed", () => {
    // The bug this replaced: "fried rice" matched any review saying "rice".
    const groups = q("fried rice");
    expect(textMatchesAll("the fried rice was excellent", groups)).toBe(true);
    expect(textMatchesAll("the crispy rice/avocado bite", groups)).toBe(false);
    expect(textMatchesAll("fried chicken, no rice dishes", groups)).toBe(true);
  });

  it("does not care what order the words appear in", () => {
    expect(textMatchesAll("rice, served fried", q("fried rice"))).toBe(true);
  });

  it("still matches plurals per word", () => {
    expect(textMatchesAll("fried the noodles", q("fried noodle"))).toBe(true);
    expect(textMatchesAll("fried noodle, singular", q("fried noodles"))).toBe(
      true,
    );
  });

  it("treats a single word the same as before", () => {
    expect(textMatchesAll("great rice", q("rice"))).toBe(true);
    expect(textMatchesAll("great pasta", q("rice"))).toBe(false);
  });

  it("matches everything when the query is empty or all stopwords", () => {
    expect(textMatchesAll("anything at all", q("  "))).toBe(true);
    expect(textMatchesAll("anything at all", q("the and"))).toBe(true);
  });

  it("rejects empty text once a query is set", () => {
    expect(textMatchesAll("", q("rice"))).toBe(false);
  });
});
