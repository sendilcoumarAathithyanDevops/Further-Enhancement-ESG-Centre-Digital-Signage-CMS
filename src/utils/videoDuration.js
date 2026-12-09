import { resolveMediaUrl } from "./media";

const VIDEO_METADATA_TIMEOUT_MS = 15000;

export function loadVideoDurationSeconds(filePath) {
  if (!filePath || typeof document === "undefined") {
    return Promise.reject(new Error("A video source is required to read its duration."));
  }

  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    let settled = false;
    const timeoutId = window.setTimeout(
      () => finish(new Error("Timed out while reading the video duration.")),
      VIDEO_METADATA_TIMEOUT_MS
    );

    const finish = (error, duration) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      video.removeEventListener("loadedmetadata", handleLoadedMetadata);
      video.removeEventListener("error", handleError);
      video.removeAttribute("src");

      if (error) {
        reject(error);
      } else {
        resolve(duration);
      }
    };

    const handleLoadedMetadata = () => {
      if (!Number.isFinite(video.duration) || video.duration <= 0) {
        finish(new Error("The video duration is unavailable."));
        return;
      }
      finish(null, video.duration);
    };

    const handleError = () => {
      finish(new Error("Unable to load video metadata."));
    };

    video.preload = "metadata";
    video.addEventListener("loadedmetadata", handleLoadedMetadata);
    video.addEventListener("error", handleError);
    video.src = resolveMediaUrl(filePath);
    try {
      video.load();
    } catch (error) {
      finish(error);
    }
  });
}

export async function getAutoplayVideoPageDuration(components, getDuration = loadVideoDurationSeconds) {
  const videos = (Array.isArray(components) ? components : []).filter(
    (component) =>
      component?.type === "video" &&
      component.filePath &&
      component.style?.autoPlay !== false
  );

  if (videos.length === 0) return null;

  const playbackDurations = await Promise.all(
    videos.map(async (component) => {
      const duration = Number(await getDuration(component.filePath));
      if (!Number.isFinite(duration) || duration <= 0) {
        throw new Error("The video duration is unavailable.");
      }

      const delay = Math.min(
        300,
        Math.max(0, Number(component.style?.delaySeconds) || 0)
      );
      return duration + delay;
    })
  );

  return Math.ceil(Math.max(...playbackDurations));
}
