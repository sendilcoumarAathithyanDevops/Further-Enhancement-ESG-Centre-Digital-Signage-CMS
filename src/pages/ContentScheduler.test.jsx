import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import ContentScheduler from "./ContentScheduler";

jest.mock("socket.io-client", () => ({
  io: () => ({ on: jest.fn(), disconnect: jest.fn() }),
}));

const schedule = {
  schedule_id: 1,
  project_name: "Producer project",
  monitor_name: "Display 1",
  monitor_category: "environmental",
  location: "Lobby",
  start_at_iso: "2030-01-01T10:00:00Z",
  end_at_iso: "2030-01-01T11:00:00Z",
  status: "scheduled",
  repeat_days: null,
};

beforeEach(() => {
  global.fetch = jest.fn(async (url) => ({
    ok: true,
    status: 200,
    headers: { get: () => "application/json" },
    json: async () => {
      if (url.endsWith("/api/admin/schedules")) {
        return { success: true, schedules: [schedule] };
      }
      if (url.endsWith("/api/content-scheduler/monitors")) {
        return {
          success: true,
          monitors: [{
            monitor_id: 9,
            monitor_name: "Environmental Hall Display",
            monitor_category: "environmental",
            location: "Main Hall",
          }],
        };
      }
      return { success: true, projects: [] };
    },
  }));
});

it("lets producers edit or cancel schedules without offering deletion", async () => {
  render(<ContentScheduler />);

  await screen.findByText("Producer project");
  expect(
    screen.getByRole("button", { name: "Edit schedule for Producer project" })
  ).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Cancel schedule for Producer project" })
  ).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: "Delete schedule for Producer project" })
  ).toBeNull();
});

it("keeps schedule deletion available to administrators", async () => {
  render(<ContentScheduler isAdmin />);

  await screen.findByText("Producer project");
  expect(
    screen.getByRole("button", { name: "Delete schedule for Producer project" })
  ).toBeTruthy();
});

it("shows schedulable displays and their locations in the display dropdown", async () => {
  render(<ContentScheduler />);

  await screen.findByText("Producer project");
  fireEvent.click(screen.getByRole("button", { name: "New schedule" }));

  expect(
    await screen.findByRole("option", {
      name: "Environmental Hall Display · Main Hall · Environmental",
    })
  ).toBeTruthy();
});
