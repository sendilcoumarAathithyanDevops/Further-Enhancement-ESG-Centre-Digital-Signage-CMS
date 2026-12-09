import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import DisplayScreen from "./DisplayScreen";

jest.mock(
  "react-router-dom",
  () => ({
    useParams: () => ({ tokenCode: "display-token" }),
  }),
  { virtual: true }
);

jest.mock("socket.io-client", () => ({
  io: () => ({
    emit: jest.fn(),
    on: jest.fn(),
    disconnect: jest.fn(),
  }),
}));

jest.mock("framer-motion", () => {
  const React = require("react");
  const MotionDiv = ({ children, className, style }) =>
    React.createElement("div", { className, style }, children);

  return {
    AnimatePresence: ({ children }) => children,
    motion: { div: MotionDiv },
  };
});

describe("DisplayScreen video playback", () => {
  let originalFetch;
  let originalVideoMethods;
  let originalReadyState;

  beforeEach(() => {
    jest.useFakeTimers();
    originalFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => "application/json" },
      json: async () => ({
        success: true,
        monitor: { monitorName: "Lobby" },
        playlist: [
          {
            projectName: "Climate Project",
            pages: [
              {
                canvasId: 1,
                name: "Video page",
                durationSeconds: 1,
                components: [
                  {
                    componentId: 10,
                    type: "video",
                    filePath: "/video-one.mp4",
                    style: { autoPlay: true, loop: true },
                  },
                  {
                    componentId: 11,
                    type: "video",
                    filePath: "/video-two.mp4",
                    style: { autoPlay: true, loop: true },
                  },
                ],
              },
              {
                canvasId: 2,
                name: "Next page",
                durationSeconds: 10,
                components: [],
              },
            ],
          },
        ],
      }),
    });

    originalVideoMethods = {
      pause: Object.getOwnPropertyDescriptor(HTMLVideoElement.prototype, "pause"),
      play: Object.getOwnPropertyDescriptor(HTMLVideoElement.prototype, "play"),
    };
    Object.defineProperty(HTMLVideoElement.prototype, "pause", {
      configurable: true,
      value: jest.fn(),
    });
    Object.defineProperty(HTMLVideoElement.prototype, "play", {
      configurable: true,
      value: jest.fn().mockResolvedValue(undefined),
    });
    originalReadyState = Object.getOwnPropertyDescriptor(
      HTMLMediaElement.prototype,
      "readyState"
    );
    Object.defineProperty(HTMLMediaElement.prototype, "readyState", {
      configurable: true,
      get: () => 2,
    });
  });

  afterEach(() => {
    global.fetch = originalFetch;
    Object.entries(originalVideoMethods).forEach(([method, descriptor]) => {
      if (descriptor) {
        Object.defineProperty(HTMLVideoElement.prototype, method, descriptor);
      } else {
        delete HTMLVideoElement.prototype[method];
      }
    });
    if (originalReadyState) {
      Object.defineProperty(
        HTMLMediaElement.prototype,
        "readyState",
        originalReadyState
      );
    } else {
      delete HTMLMediaElement.prototype.readyState;
    }
    jest.useRealTimers();
  });

  it("waits for all autoplay videos to finish instead of using the page timer", async () => {
    render(<DisplayScreen />);

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    const videoElements = document.querySelectorAll("video");
    expect(videoElements).toHaveLength(2);
    expect(videoElements[0].loop).toBe(false);
    expect(videoElements[1].loop).toBe(false);

    act(() => {
      jest.advanceTimersByTime(1500);
    });
    expect(screen.getByLabelText("Preview of Video page")).toBeTruthy();

    act(() => {
      fireEvent.ended(videoElements[0]);
    });
    expect(screen.getByLabelText("Preview of Video page")).toBeTruthy();

    act(() => {
      fireEvent.ended(videoElements[1]);
    });
    expect(screen.getByLabelText("Preview of Next page")).toBeTruthy();
  });
});
