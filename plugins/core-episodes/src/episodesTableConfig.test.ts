import { describe, expect, it } from "vitest";

import type { AppConfig } from "@oc-mui/ui-config";

import {
  filterScheduledEpisodes,
  getEpisodesColumnLabelOverrides,
  getEpisodesTableConfig,
  getEpisodesVisibilityDefaults,
  resolveColumnLabel,
  resolveColumnMeta,
  resolveEpisodesViewConfig,
} from "./episodesTableConfig";

import type { EpisodesTable as EpisodesTableConfig } from "./config";

describe("episodesTableConfig", () => {
  it("resolves defaultLayout, falling back to the list", () => {
    const withTable = (episodesTable: EpisodesTableConfig) =>
      ({ plugins: { episodes: { episodesTable } } }) as unknown as AppConfig;

    expect(getEpisodesTableConfig(withTable({})).defaultLayout).toBe("list");
    expect(getEpisodesTableConfig(withTable({ defaultLayout: "gallery" })).defaultLayout).toBe(
      "gallery",
    );
  });

  it("reuses legacy columns config for both list and gallery views", () => {
    const tableConfig: EpisodesTableConfig = {
      columns: [
        { title: { show: true, labelKey: "episodes:episodesTable.heading.title" } },
        { seriesName: { show: false } },
      ],
    };

    expect(resolveEpisodesViewConfig(tableConfig, "list")).toEqual({
      enabled: true,
      columns: [
        { key: "title", show: true, labelKey: "episodes:episodesTable.heading.title" },
        { key: "seriesName", show: false },
      ],
    });

    expect(resolveEpisodesViewConfig(tableConfig, "gallery")).toEqual({
      enabled: true,
      columns: [
        { key: "title", show: true, labelKey: "episodes:episodesTable.heading.title" },
        { key: "seriesName", show: false },
      ],
    });
  });

  it("prefers view-specific gallery config and supports disabling the gallery view", () => {
    const tableConfig: EpisodesTableConfig = {
      columns: [{ title: { show: true } }],
      views: {
        gallery: {
          enabled: false,
          columns: [
            { title: { show: true, labelKey: "episodes:episodesTable.heading.video" } },
            { startDate: { show: true, label: "Termin" } },
          ],
        },
      },
    };

    expect(resolveEpisodesViewConfig(tableConfig, "gallery")).toEqual({
      enabled: false,
      columns: [
        { key: "title", show: true, labelKey: "episodes:episodesTable.heading.video" },
        { key: "startDate", show: true, label: "Termin" },
      ],
    });

    expect(resolveEpisodesViewConfig(tableConfig, "list")).toEqual({
      enabled: true,
      columns: [{ key: "title", show: true }],
    });
  });

  it("builds and resolves label overrides from configured columns", () => {
    const overrides = getEpisodesColumnLabelOverrides([
      { key: "title", show: true, labelKey: "episodes:episodesTable.heading.video" },
      { key: "startDate", show: true, label: "Termin" },
      { key: "seriesName", show: true },
    ]);

    expect(overrides).toEqual({
      title: { labelKey: "episodes:episodesTable.heading.video" },
      startDate: { label: "Termin" },
    });

    expect(
      resolveColumnLabel(overrides, "title", "episodes:episodesTable.heading.title", (key) => key),
    ).toBe("episodes:episodesTable.heading.video");
    expect(
      resolveColumnLabel(
        overrides,
        "startDate",
        "episodes:episodesTable.heading.startDate",
        (key) => key,
      ),
    ).toBe("Termin");

    expect(resolveColumnMeta(overrides, "title", "episodes:episodesTable.heading.title")).toEqual({
      translatedTitle: "episodes:episodesTable.heading.video",
    });
    expect(
      resolveColumnMeta(overrides, "startDate", "episodes:episodesTable.heading.startDate"),
    ).toEqual({
      resolvedTitle: "Termin",
    });
  });
});

describe("getEpisodesVisibilityDefaults", () => {
  it("maps only the configured columns, keeping their show flag verbatim", () => {
    const defaults = getEpisodesVisibilityDefaults([
      { key: "title", show: true },
      { key: "seriesName", show: false },
    ]);

    // `location` is deliberately absent: an unconfigured column keeps the
    // table's own default rather than being forced either way.
    expect(defaults).toEqual({ title: true, seriesName: false });
  });

  it("yields no defaults for an empty column config", () => {
    expect(getEpisodesVisibilityDefaults([])).toEqual({});
  });
});

describe("showScheduled", () => {
  const events = [
    { id: "a", eventStatus: "EVENTS.EVENTS.STATUS.SCHEDULED" },
    { id: "b", eventStatus: "EVENTS.EVENTS.STATUS.PROCESSED" },
    { id: "c", eventStatus: "EVENTS.EVENTS.STATUS.PROCESSING_FAILURE" },
    { id: "d", eventStatus: "EVENTS.EVENTS.STATUS.RECORDING" },
    { id: "e", eventStatus: null },
  ];

  it("defaults to showing scheduled events", () => {
    expect(getEpisodesTableConfig(undefined).showScheduled).toBe(true);
  });

  it("reads the configured value", () => {
    const config = {
      plugins: { episodes: { episodesTable: { showScheduled: false } } },
    } as unknown as AppConfig;
    expect(getEpisodesTableConfig(config).showScheduled).toBe(false);
  });

  it("keeps every event when scheduled events are shown", () => {
    expect(filterScheduledEpisodes(events, true)).toBe(events);
  });

  it("drops only SCHEDULED events when they are hidden", () => {
    expect(filterScheduledEpisodes(events, false).map((e) => e.id)).toEqual([
      "b",
      "c",
      "d",
      "e",
    ]);
  });
});
