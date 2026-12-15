import { describe, expect, it } from "vitest";

import { isSeriesTitleTooLong, SERIES_TITLE_MAX_LENGTH } from "./seriesTitle";

describe("isSeriesTitleTooLong", () => {
  it("accepts a title of exactly the maximum length", () => {
    expect(isSeriesTitleTooLong("a".repeat(SERIES_TITLE_MAX_LENGTH))).toBe(false);
  });

  it("refuses one character more", () => {
    expect(isSeriesTitleTooLong("a".repeat(SERIES_TITLE_MAX_LENGTH + 1))).toBe(true);
  });

  it("counts an emoji as one character, as the database does", () => {
    // 254 letters + one emoji = 255 characters, but 256 UTF-16 units.
    const title = `${"a".repeat(SERIES_TITLE_MAX_LENGTH - 1)}🎓`;
    expect(title.length).toBe(SERIES_TITLE_MAX_LENGTH + 1);
    expect(isSeriesTitleTooLong(title)).toBe(false);
  });
});
