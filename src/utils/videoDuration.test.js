import { getAutoplayVideoPageDuration } from "./videoDuration";

describe("getAutoplayVideoPageDuration", () => {
  it("uses the longest autoplay video, including its configured delay", async () => {
    const components = [
      {
        type: "video",
        filePath: "/video-one.mp4",
        style: { autoPlay: true, delaySeconds: 2.2 },
      },
      {
        type: "video",
        filePath: "/video-two.mp4",
        style: { autoPlay: true, delaySeconds: 0.1 },
      },
      {
        type: "video",
        filePath: "/manual-video.mp4",
        style: { autoPlay: false },
      },
    ];
    const getDuration = jest.fn((filePath) =>
      Promise.resolve(filePath === "/video-one.mp4" ? 12.31 : 8.5)
    );

    await expect(
      getAutoplayVideoPageDuration(components, getDuration)
    ).resolves.toBe(15);
    expect(getDuration).toHaveBeenCalledTimes(2);
  });

  it("returns null when the page has no autoplay videos", async () => {
    const getDuration = jest.fn();

    await expect(
      getAutoplayVideoPageDuration(
        [{ type: "video", filePath: "/video.mp4", style: { autoPlay: false } }],
        getDuration
      )
    ).resolves.toBeNull();
    expect(getDuration).not.toHaveBeenCalled();
  });

  it("surfaces video metadata failures", async () => {
    await expect(
      getAutoplayVideoPageDuration(
        [{ type: "video", filePath: "/video.mp4", style: {} }],
        () => Promise.reject(new Error("metadata failed"))
      )
    ).rejects.toThrow("metadata failed");
  });
});
