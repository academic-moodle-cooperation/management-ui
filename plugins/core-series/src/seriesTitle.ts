/**
 * Opencast keeps at most 255 characters of a series title and silently drops
 * the rest when it saves. The UI refuses a longer title instead, so nothing is
 * lost without the user noticing.
 */
export const SERIES_TITLE_MAX_LENGTH = 255;

/**
 * Counted in characters (code points), as the database counts them — an emoji
 * is one character here, not the two UTF-16 units `String.length` reports.
 */
export const isSeriesTitleTooLong = (title: string): boolean =>
  [...title].length > SERIES_TITLE_MAX_LENGTH;
