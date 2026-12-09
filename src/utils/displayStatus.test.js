import { getDisplayState } from "./displayStatus";

describe("getDisplayState", () => {
  it("shows a sleeping monitor as sleeping", () => {
    expect(getDisplayState({ status: "sleeping" })).toBe("sleeping");
  });

  it("keeps updating distinct from offline", () => {
    expect(getDisplayState({ status: "updating" })).toBe("updating");
  });

  it("keeps the existing wake and sleep command states", () => {
    expect(
      getDisplayState({
        status: "offline",
        latest_command: {
          command_type: "wake_pc",
          status: "waiting_for_reconnect",
        },
      })
    ).toBe("waking");
    expect(
      getDisplayState({
        status: "offline",
        latest_command: {
          command_type: "sleep_pc",
          status: "completed",
        },
      })
    ).toBe("sleeping");
  });
});
