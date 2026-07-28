import { describe, it, expect } from "vitest";
import {
  expandQuery,
  highlightAll,
  highlightSnippet,
  matchFields,
  stem,
  textMatches,
  tokenize,
} from "@/lib/text";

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
