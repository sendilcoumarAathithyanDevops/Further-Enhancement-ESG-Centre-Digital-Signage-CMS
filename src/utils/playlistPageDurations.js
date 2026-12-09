import { getAutoplayVideoPageDuration } from "./videoDuration";

export async function buildPlaylistPages(
  projectPages,
  savedPages = [],
  getVideoDuration = getAutoplayVideoPageDuration
) {
  return Promise.all(projectPages.map(async (projectPage, index) => {
    const canvasId = Number(projectPage.canvasId ?? projectPage.canvas_id);
    const savedPage = savedPages.find(
      (page) => Number(page.canvasId ?? page.canvas_id) === canvasId
    );
    const savedDuration = Number(
      savedPage?.durationSeconds ?? savedPage?.duration_seconds
    );
    const durationSeconds =
      Number.isInteger(savedDuration) && savedDuration > 0
        ? savedDuration
        : 10;
    const pageOrder = Number(
      projectPage.order ??
      projectPage.pageOrder ??
      projectPage.canvas_order ??
      savedPage?.pageOrder ??
      savedPage?.page_order
    ) || index + 1;

    try {
      const videoDuration = await getVideoDuration(projectPage.components);
      return {
        canvasId,
        pageOrder,
        durationSeconds: videoDuration ?? durationSeconds,
        name: projectPage.name || savedPage?.name,
        durationSource: videoDuration === null ? "manual" : "video",
      };
    } catch {
      return {
        canvasId,
        pageOrder,
        durationSeconds,
        name: projectPage.name || savedPage?.name,
        durationSource: "video-unavailable",
      };
    }
  }));
}

export function getDurationWarning(projectName, pages) {
  const unavailablePages = pages
    .filter((page) => page.durationSource === "video-unavailable")
    .map((page) => `Page ${page.pageOrder}`);

  return unavailablePages.length > 0
    ? `${projectName}: unable to read video length for ${unavailablePages.join(", ")}. Set those page times manually.`
    : "";
}
