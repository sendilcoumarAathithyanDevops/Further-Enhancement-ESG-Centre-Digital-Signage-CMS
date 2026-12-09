import { buildPlaylistPages, getDurationWarning } from "./playlistPageDurations";

describe("buildPlaylistPages", () => {
  it("uses video duration while preserving configured durations for other pages", async () => {
    const projectPages = [
      { canvasId: 1, order: 1, name: "Video", components: [{ type: "video" }] },
      { canvasId: 2, order: 2, name: "Text", components: [{ type: "text" }] },
    ];
    const savedPages = [
      { canvasId: 1, durationSeconds: 10 },
      { canvasId: 2, durationSeconds: 25 },
    ];
    const getVideoDuration = jest.fn(async (components) =>
      components[0]?.type === "video" ? 42 : null
    );

    await expect(
      buildPlaylistPages(projectPages, savedPages, getVideoDuration)
    ).resolves.toEqual([
      expect.objectContaining({
        canvasId: 1,
        pageOrder: 1,
        durationSeconds: 42,
        durationSource: "video",
      }),
      expect.objectContaining({
        canvasId: 2,
        pageOrder: 2,
        durationSeconds: 25,
        durationSource: "manual",
      }),
    ]);
  });

  it("retains the saved duration and warns when video metadata is unavailable", async () => {
    const pages = await buildPlaylistPages(
      [{ canvasId: 8, order: 3, components: [{ type: "video" }] }],
      [{ canvasId: 8, durationSeconds: 17 }],
      () => Promise.reject(new Error("metadata failed"))
    );

    expect(pages[0]).toEqual(expect.objectContaining({
      canvasId: 8,
      pageOrder: 3,
      durationSeconds: 17,
      durationSource: "video-unavailable",
    }));
    expect(getDurationWarning("Project", pages)).toContain("Page 3");
  });
});
