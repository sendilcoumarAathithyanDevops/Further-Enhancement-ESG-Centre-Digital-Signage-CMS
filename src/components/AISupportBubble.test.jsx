import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import AISupportBubble from "./AISupportBubble";

const originalFetch = global.fetch;
const originalScrollIntoView = Element.prototype.scrollIntoView;
const originalUser = localStorage.getItem("user");
const mockNavigate = jest.fn();

jest.mock(
  "react-router-dom",
  () => ({ useNavigate: () => mockNavigate }),
  { virtual: true }
);

describe("AI support chat", () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = jest.fn();
    mockNavigate.mockClear();
  });

  afterEach(() => {
    if (originalFetch) {
      global.fetch = originalFetch;
    } else {
      delete global.fetch;
    }
    if (originalScrollIntoView) {
      Element.prototype.scrollIntoView = originalScrollIntoView;
    } else {
      delete Element.prototype.scrollIntoView;
    }
    if (originalUser === null) {
      localStorage.removeItem("user");
    } else {
      localStorage.setItem("user", originalUser);
    }
  });

  it.each([
    "How do I create templates?",
    "I'm creating a new layout, can you help?",
    "Can you make me an environmental template?",
  ])("offers template choices for varied request: %s", async (request) => {
    global.fetch = jest.fn();
    render(<AISupportBubble />);
    fireEvent.click(screen.getByRole("button", { name: "Open AI support chat" }));

    const input = screen.getByRole("textbox", { name: "Support message" });
    fireEvent.change(input, { target: { value: request } });
    fireEvent.submit(input.closest("form"));

    expect(
      await screen.findByText("What kind of template would you like to use?")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Environmental project" })
    ).toBeInTheDocument();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("offers template choices and saves the selected design", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        message: 'Created the reusable "Sustainability Showcase" template.',
        template: {
          templateId: 7,
          name: "Sustainability Showcase",
          category: "environmental",
          pages: [{ name: "Overview", components: [] }],
        },
      }),
    });

    localStorage.setItem("user", JSON.stringify({ role: "producer" }));
    render(<AISupportBubble />);
    fireEvent.click(screen.getByRole("button", { name: "Open AI support chat" }));

    const input = screen.getByRole("textbox", { name: "Support message" });
    fireEvent.change(input, { target: { value: "Please create a template" } });
    fireEvent.submit(input.closest("form"));

    expect(
      await screen.findByText("What kind of template would you like to use?")
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Environmental project" })
    );
    expect(
      screen.getByText(/What should the template include\?/i)
    ).toBeInTheDocument();

    fireEvent.change(input, {
      target: {
        value: "A sustainability showcase with a title, metrics, and image placeholders.",
      },
    });
    fireEvent.submit(input.closest("form"));

    expect(
      await screen.findByText(/Confirm to continue; nothing is saved if you cancel\./i)
    ).toBeInTheDocument();
    expect(global.fetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Confirm and create" }));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "http://localhost:5000/api/templates/ai-generated",
        expect.objectContaining({
          method: "POST",
          credentials: "include",
          body: JSON.stringify({
            kind: "Environmental project (environmental)",
            details:
              "A sustainability showcase with a title, metrics, and image placeholders.",
            confirmed: true,
          }),
        })
      );
    });
    expect(
      await screen.findByText(
        'Created the reusable "Sustainability Showcase" template.'
      )
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Use this template" }));
    expect(
      screen.getByText(/Open a new canvas using "Sustainability Showcase"\?/i)
    ).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Confirm and open" }));
    expect(mockNavigate).toHaveBeenCalledWith("/canvas/new", {
      state: {
        template: {
          templateId: 7,
          name: "Sustainability Showcase",
          category: "environmental",
          pages: [{ name: "Overview", components: [] }],
        },
      },
    });
  });

  it("does not create a template when the confirmation is cancelled", async () => {
    global.fetch = jest.fn();
    localStorage.setItem("user", JSON.stringify({ role: "producer" }));
    render(<AISupportBubble />);
    fireEvent.click(screen.getByRole("button", { name: "Open AI support chat" }));

    const input = screen.getByRole("textbox", { name: "Support message" });
    fireEvent.change(input, { target: { value: "Please create a template" } });
    fireEvent.submit(input.closest("form"));
    fireEvent.click(
      await screen.findByRole("button", { name: "Environmental project" })
    );
    fireEvent.change(input, {
      target: { value: "A sustainability project with a title and caption." },
    });
    fireEvent.submit(input.closest("form"));

    expect(
      await screen.findByRole("button", { name: "Confirm and create" })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(
      await screen.findByText("Template creation cancelled. Nothing was saved.")
    ).toBeInTheDocument();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("requires schedule selection and confirmation before cancelling", async () => {
    localStorage.setItem("user", JSON.stringify({ role: "producer" }));
    global.fetch = jest.fn((url) => {
      if (url.endsWith("/ai-support/chat")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            message:
              "Which schedule do you want to cancel? Reply with its list number or schedule ID.",
            tool: {
              name: "schedule_cancellation_options",
              label: "Schedule cancellation",
            },
            data: {
              schedules: [
                {
                  scheduleId: 7,
                  project: "Water Conservation",
                  display: "Lobby Display",
                  start: "29 Nov 2026, 10:00 am",
                  end: "29 Nov 2026, 12:00 pm",
                  status: "scheduled",
                  timeZone: "Asia/Singapore",
                  repeatDays: [],
                },
                {
                  scheduleId: 8,
                  project: "Community Garden",
                  display: "Atrium Display",
                  start: "30 Nov 2026, 10:00 am",
                  end: "30 Nov 2026, 12:00 pm",
                  status: "scheduled",
                  timeZone: "Asia/Singapore",
                  repeatDays: [],
                },
              ],
            },
          }),
        });
      }

      return Promise.resolve({
        ok: true,
        json: async () => ({
          success: true,
          message: "Schedule cancelled.",
        }),
      });
    });

    render(<AISupportBubble />);
    fireEvent.click(screen.getByRole("button", { name: "Open AI support chat" }));

    const input = screen.getByRole("textbox", { name: "Support message" });
    fireEvent.change(input, { target: { value: "Cancel a schedule" } });
    fireEvent.submit(input.closest("form"));

    expect(
      await screen.findByText(/Which schedule do you want to cancel\?/i)
    ).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledTimes(1);

    fireEvent.change(input, { target: { value: "3" } });
    fireEvent.submit(input.closest("form"));
    expect(
      await screen.findByText(/I couldn't match that schedule/i)
    ).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledTimes(1);

    fireEvent.change(input, { target: { value: "2" } });
    fireEvent.submit(input.closest("form"));
    expect(
      await screen.findByText(/You selected schedule ID 8: Community Garden/i)
    ).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Confirm and cancel" }));
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "http://localhost:5000/api/admin/schedules/8/cancel",
        expect.objectContaining({
          method: "POST",
          credentials: "include",
        })
      );
    });
    expect(await screen.findByText("Schedule cancelled.")).toBeInTheDocument();
  });

  it("collects multiple valid changes before asking for confirmation", async () => {
    localStorage.setItem("user", JSON.stringify({ role: "producer" }));
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const originalStartAt = "2026-12-12T02:00:00.000Z";
    const originalEndAt = "2026-12-12T04:00:00.000Z";
    const scheduleDateTime = (value) =>
      new Intl.DateTimeFormat("en-SG", {
        timeZone,
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(value));
    const localDate = Object.fromEntries(
      new Intl.DateTimeFormat("en", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      })
        .formatToParts(new Date(originalStartAt))
        .filter((part) => ["year", "month", "day"].includes(part.type))
        .map((part) => [part.type, Number(part.value)])
    );
    const expectedStartAt = new Date(
      localDate.year,
      localDate.month - 1,
      localDate.day,
      13,
      30
    ).toISOString();
    const expectedEndAt = new Date(
      new Date(expectedStartAt).getTime() + 2 * 60 * 60 * 1000
    ).toISOString();
    const todayDate = Object.fromEntries(
      new Intl.DateTimeFormat("en", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      })
        .formatToParts(new Date())
        .filter((part) => ["year", "month", "day"].includes(part.type))
        .map((part) => [part.type, part.value])
    );
    let targetYear = Number(todayDate.year);
    if (`${targetYear}-12-14` < `${todayDate.year}-${todayDate.month}-${todayDate.day}`) {
      targetYear += 1;
    }
    const requestedStartDate = `${targetYear}-12-14`;
    const proposedPayload = {
      scheduleType: "once",
      monitorId: 11,
      projectId: 9,
      notes: "",
      startAt: expectedStartAt,
      endAt: expectedEndAt,
    };
    let proposalCount = 0;
    global.fetch = jest.fn((url, options = {}) => {
      if (url.endsWith("/ai-support/chat")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            message:
              "Which upcoming schedule do you want to edit? Reply with its list number.",
            tool: {
              name: "schedule_edit_options",
              label: "Schedule editing",
            },
            data: {
              schedules: [
                {
                  scheduleId: 7,
                  project: "Water Conservation",
                  display: "Lobby Display",
                  startAt: originalStartAt,
                  endAt: originalEndAt,
                  start: scheduleDateTime(originalStartAt),
                  end: scheduleDateTime(originalEndAt),
                  status: "scheduled",
                  timeZone,
                  repeatDays: [],
                },
              ],
            },
          }),
        });
      }
      if (url.endsWith("/propose-edit")) {
        proposalCount += 1;
        if (proposalCount === 3) {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              success: true,
              clarification: "I will use the next upcoming 14 December.",
              payload: {
                scheduleType: "once",
                monitorId: 11,
                projectId: 9,
                notes: "",
                startAt: originalStartAt,
                endAt: originalEndAt,
                timeZone,
              },
            }),
          });
        }
        if (proposalCount === 4) {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              success: true,
              clarification: "I matched the requested display.",
              payload: {
                scheduleType: "once",
                monitorId: 11,
                projectId: 9,
                notes: "",
                startAt: originalStartAt,
                endAt: originalEndAt,
                timeZone,
              },
              appliedChanges: { monitorId: 14 },
            }),
          });
        }
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            payload: {
              ...proposedPayload,
              projectId: proposalCount > 1 ? 12 : proposedPayload.projectId,
              startAt: originalStartAt,
              endAt: originalEndAt,
            },
          }),
        });
      }
      if (url.endsWith("/preview")) {
        const requestPayload = JSON.parse(options.body);
        delete requestPayload.timeZone;
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            payload: requestPayload,
            summary:
              `Display: Lobby Display\nProject ID ${requestPayload.projectId}\nRuns: ${scheduleDateTime(requestPayload.startAt)} to ${scheduleDateTime(requestPayload.endAt)} (${timeZone})`,
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          success: true,
          message: "Schedule updated successfully.",
        }),
      });
    });

    render(<AISupportBubble />);
    fireEvent.click(screen.getByRole("button", { name: "Open AI support chat" }));

    const input = screen.getByRole("textbox", { name: "Support message" });
    fireEvent.change(input, { target: { value: "Edit an upcoming schedule" } });
    fireEvent.submit(input.closest("form"));
    expect(
      await screen.findByText(/Which upcoming schedule do you want to edit\?/i)
    ).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledTimes(1);

    fireEvent.change(input, { target: { value: "1" } });
    fireEvent.submit(input.closest("form"));
    expect(
      await screen.findByText(/What would you like to change in schedule ID 7/i)
    ).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledTimes(1);

    fireEvent.change(input, {
      target: { value: "Change the start time to 1:30 pm." },
    });
    fireEvent.submit(input.closest("form"));
    expect(
      await screen.findByText(/Would you like to add another change/i)
    ).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledTimes(3);
    expect(
      screen.queryByRole("button", { name: "Confirm and save" })
    ).not.toBeInTheDocument();
    expect(global.fetch.mock.calls[2][0]).toBe(
      "http://localhost:5000/api/admin/schedules/7/preview"
    );
    const previewPayload = JSON.parse(global.fetch.mock.calls[2][1].body);
    expect(previewPayload.startAt).toBe(expectedStartAt);
    expect(previewPayload.endAt).toBe(expectedEndAt);

    fireEvent.change(input, {
      target: { value: "Also change the project to Community Garden." },
    });
    fireEvent.submit(input.closest("form"));
    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(5));
    const secondProposal = JSON.parse(global.fetch.mock.calls[3][1].body);
    expect(secondProposal.changeRequest).toContain(
      "Change the start time to 1:30 pm."
    );
    expect(secondProposal.changeRequest).toContain(
      "Also change the project to Community Garden."
    );
    await waitFor(() => {
      expect(
        screen.getAllByText(/Would you like to add another change/i)
      ).toHaveLength(2);
    });
    expect(
      screen.queryByRole("button", { name: "Confirm and save" })
    ).not.toBeInTheDocument();

    fireEvent.change(input, {
      target: { value: "Change the start date to 14 Dec." },
    });
    fireEvent.submit(input.closest("form"));
    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(7));
    const datePreviewPayload = JSON.parse(
      global.fetch.mock.calls[6][1].body
    );
    const datePreviewParts = Object.fromEntries(
      new Intl.DateTimeFormat("en", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      })
        .formatToParts(new Date(datePreviewPayload.startAt))
        .filter((part) =>
          ["year", "month", "day", "hour", "minute"].includes(part.type)
        )
        .map((part) => [part.type, part.value])
    );
    expect(
      `${datePreviewParts.year}-${datePreviewParts.month}-${datePreviewParts.day}`
    ).toBe(requestedStartDate);
    expect(datePreviewParts.hour).toBe("13");
    expect(datePreviewParts.minute).toBe("30");
    expect(
      new Date(datePreviewPayload.endAt).getTime() -
        new Date(datePreviewPayload.startAt).getTime()
    ).toBe(2 * 60 * 60 * 1000);
    await waitFor(() => {
      expect(
        screen.getAllByText(/Would you like to add another change/i)
      ).toHaveLength(3);
    });
    expect(
      screen.queryByRole("button", { name: "Confirm and save" })
    ).not.toBeInTheDocument();

    fireEvent.change(input, {
      target: {
        value: "Change the display to Environmental Monitor 4.",
      },
    });
    fireEvent.submit(input.closest("form"));
    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(9));
    const displayPreviewPayload = JSON.parse(
      global.fetch.mock.calls[8][1].body
    );
    expect(displayPreviewPayload.monitorId).toBe(14);
    await waitFor(() => {
      expect(
        screen.getAllByText(/Would you like to add another change/i)
      ).toHaveLength(4);
    });
    expect(
      screen.queryByRole("button", { name: "Confirm and save" })
    ).not.toBeInTheDocument();

    fireEvent.change(input, { target: { value: "No" } });
    fireEvent.submit(input.closest("form"));
    expect(
      await screen.findByText(/Here is the validated schedule update/i)
    ).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledTimes(9);

    const expectedUpdatePayload = JSON.parse(
      global.fetch.mock.calls[8][1].body
    );
    delete expectedUpdatePayload.timeZone;
    fireEvent.click(screen.getByRole("button", { name: "Confirm and save" }));
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "http://localhost:5000/api/admin/schedules/7",
        expect.objectContaining({
          method: "PUT",
          credentials: "include",
          body: JSON.stringify(expectedUpdatePayload),
        })
      );
    });
    expect(
      await screen.findByText("Schedule updated successfully.")
    ).toBeInTheDocument();
  });

  it("proposes ordered projects for a display and saves only after confirmation", async () => {
    localStorage.setItem("user", JSON.stringify({ role: "admin" }));
    global.fetch = jest.fn((url) => {
      if (url.endsWith("/ai-support/display-playlists/propose")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            proposal: {
              monitorId: 2,
              items: [
                {
                  projectId: 2,
                  projectLoopCount: 1,
                  slideDurationSeconds: 10,
                  pages: [],
                },
                {
                  projectId: 1,
                  projectLoopCount: 1,
                  slideDurationSeconds: 10,
                  pages: [],
                },
              ],
            },
            summary:
              "Display Environmental Monitor 2 (ID 2) will play:\n1. Project Two\n2. Project One\n\nThis will replace the current playlist (Old Project).",
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          success: true,
          message: "Playlist saved successfully.",
        }),
      });
    });

    render(<AISupportBubble />);
    fireEvent.click(screen.getByRole("button", { name: "Open AI support chat" }));

    const input = screen.getByRole("textbox", { name: "Support message" });
    fireEvent.change(input, {
      target: {
        value:
        "I want to assign project 1 and 2 to display 2 with project 2 showing first.",
      },
    });
    fireEvent.submit(input.closest("form"));

    const firstProject = await screen.findByText("Project Two");
    const secondProject = screen.getByText("Project One");
    expect(
      firstProject.compareDocumentPosition(secondProject) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      screen.getByText(/replace the current playlist/i)
    ).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch.mock.calls[0][0]).toBe(
      "http://localhost:5000/ai-support/display-playlists/propose"
    );
    expect(
      screen.getByRole("button", { name: "Confirm and assign" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Cancel" })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Confirm and assign" }));
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "http://localhost:5000/api/monitors/2/playlist",
        expect.objectContaining({
          method: "PUT",
          credentials: "include",
          body: JSON.stringify({
            items: [
              {
                projectId: 2,
                projectLoopCount: 1,
                slideDurationSeconds: 10,
                pages: [],
              },
              {
                projectId: 1,
                projectLoopCount: 1,
                slideDurationSeconds: 10,
                pages: [],
              },
            ],
          }),
        })
      );
    });
    expect(
      await screen.findByText("Playlist saved successfully.")
    ).toBeInTheDocument();
  });

  it("recognizes assignment requests that use a project name without saying project", async () => {
    localStorage.setItem("user", JSON.stringify({ role: "admin" }));
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        proposal: {
          monitorId: 4,
          items: [
            {
              projectId: 11,
              projectLoopCount: 1,
              slideDurationSeconds: 10,
              pages: [],
            },
          ],
        },
        summary:
          "Display Environmental Monitor 4 (ID 4) will play:\n1. Climate Risk\n\nThis display currently has no assigned projects.",
      }),
    });

    render(<AISupportBubble />);
    fireEvent.click(screen.getByRole("button", { name: "Open AI support chat" }));
    const input = screen.getByRole("textbox", { name: "Support message" });
    fireEvent.change(input, {
      target: {
        value: "I want to assign climate risk to environmental_monitor_4",
      },
    });
    fireEvent.submit(input.closest("form"));

    expect(await screen.findByText("Climate Risk")).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch.mock.calls[0][0]).toBe(
      "http://localhost:5000/ai-support/display-playlists/propose"
    );
    expect(
      screen.getByRole("button", { name: "Confirm and assign" })
    ).toBeInTheDocument();
  });

  it("offers page timing changes after preparing a playlist and saves the chosen duration", async () => {
    localStorage.setItem("user", JSON.stringify({ role: "admin" }));
    const proposalItems = [
      {
        projectId: 7,
        projectName: "Water Project",
        projectLoopCount: 1,
        slideDurationSeconds: 10,
        pages: [
          {
            canvasId: 70,
            pageOrder: 1,
            pageName: "Welcome",
            durationSeconds: 10,
          },
          {
            canvasId: 71,
            pageOrder: 2,
            pageName: "Results",
            durationSeconds: 10,
          },
        ],
      },
    ];
    global.fetch = jest.fn((url) => {
      if (url.endsWith("/ai-support/display-playlists/propose")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            proposal: { monitorId: 2, items: proposalItems },
            summary: "Display Lobby will play Water Project.",
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          success: true,
          message: "Playlist saved successfully.",
        }),
      });
    });

    render(<AISupportBubble />);
    fireEvent.click(screen.getByRole("button", { name: "Open AI support chat" }));
    const input = screen.getByRole("textbox", { name: "Support message" });
    fireEvent.change(input, {
      target: { value: "Add Water Project to display 2" },
    });
    fireEvent.submit(input.closest("form"));

    expect(
      await screen.findByText(/Each page is 10 seconds by default/)
    ).toBeInTheDocument();
    const reply = (value) => {
      fireEvent.change(input, { target: { value } });
      fireEvent.submit(input.closest("form"));
    };
    reply("yes");
    expect(await screen.findByText(/page 2 \(Results\): 10 seconds/)).toBeInTheDocument();
    reply("Water Project page 2 to 25 seconds");
    expect(
      await screen.findByText(/Set Water Project, page 2 to 25 seconds/)
    ).toBeInTheDocument();
    reply("done");
    fireEvent.click(
      await screen.findByRole("button", { name: "Confirm and assign" })
    );

    await waitFor(() => {
      const saveCall = global.fetch.mock.calls.find(
        ([url, options]) =>
          url.endsWith("/api/monitors/2/playlist") && options.method === "PUT"
      );
      expect(saveCall).toBeDefined();
      expect(JSON.parse(saveCall[1].body)).toEqual({
        items: [
          {
            ...proposalItems[0],
            pages: [
              proposalItems[0].pages[0],
              { ...proposalItems[0].pages[1], durationSeconds: 25 },
            ],
          },
        ],
      });
    });
  });

  it("asks whether to replace or add, then collects the full playlist order", async () => {
    localStorage.setItem("user", JSON.stringify({ role: "admin" }));
    const newItem = {
      projectId: 7,
      projectName: "Water Project",
      projectLoopCount: 1,
      slideDurationSeconds: 10,
      pages: [
        {
          canvasId: 70,
          pageOrder: 1,
          pageName: "Welcome",
          durationSeconds: 10,
        },
      ],
    };
    const existingItem = {
      projectId: 5,
      name: "Community Project",
      projectLoopCount: 1,
      slideDurationSeconds: 10,
      pages: [
        {
          canvasId: 50,
          pageOrder: 1,
          pageName: "Overview",
          durationSeconds: 10,
        },
      ],
    };
    global.fetch = jest.fn((url) => {
      if (url.endsWith("/ai-support/display-playlists/propose")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            proposal: { monitorId: 2, items: [newItem] },
            playlistConflict: {
              displayName: "Lobby Display",
              items: [existingItem],
            },
            summary:
              "Display Lobby Display will play:\n1. Water Project\n\nThis will replace the current playlist.",
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          success: true,
          message: "Playlist saved successfully.",
        }),
      });
    });

    render(<AISupportBubble />);
    fireEvent.click(screen.getByRole("button", { name: "Open AI support chat" }));
    const input = screen.getByRole("textbox", { name: "Support message" });
    const reply = (value) => {
      fireEvent.change(input, { target: { value } });
      fireEvent.submit(input.closest("form"));
    };
    reply("Add Water Project to display 2");
    expect(await screen.findByText(/There is already a playlist/i)).toBeInTheDocument();

    reply("add");
    expect(await screen.findByText(/What order should the full playlist play in/i)).toBeInTheDocument();
    reply("Water Project, then Community Project");
    expect(await screen.findByText(/Each page is 10 seconds by default/)).toBeInTheDocument();
    reply("no");
    fireEvent.click(
      await screen.findByRole("button", { name: "Confirm playlist changes" })
    );

    await waitFor(() => {
      const saveCall = global.fetch.mock.calls.find(
        ([url, options]) =>
          url.endsWith("/api/monitors/2/playlist") && options.method === "PUT"
      );
      expect(saveCall).toBeDefined();
      expect(JSON.parse(saveCall[1].body)).toEqual({
        items: [newItem, existingItem],
      });
    });
  });

  it("replaces the existing playlist when the user chooses replace", async () => {
    localStorage.setItem("user", JSON.stringify({ role: "admin" }));
    const newItem = {
      projectId: 7,
      projectName: "Water Project",
      projectLoopCount: 1,
      slideDurationSeconds: 10,
      pages: [],
    };
    global.fetch = jest.fn((url) => {
      if (url.endsWith("/ai-support/display-playlists/propose")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            proposal: { monitorId: 2, items: [newItem] },
            playlistConflict: {
              displayName: "Lobby Display",
              items: [
                {
                  projectId: 5,
                  name: "Community Project",
                  projectLoopCount: 1,
                  slideDurationSeconds: 10,
                  pages: [],
                },
              ],
            },
            summary:
              "Display Lobby Display will play:\n1. Water Project\n\nThis will replace the current playlist.",
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ success: true, message: "Playlist saved successfully." }),
      });
    });

    render(<AISupportBubble />);
    fireEvent.click(screen.getByRole("button", { name: "Open AI support chat" }));
    const input = screen.getByRole("textbox", { name: "Support message" });
    const reply = (value) => {
      fireEvent.change(input, { target: { value } });
      fireEvent.submit(input.closest("form"));
    };
    reply("Add Water Project to display 2");
    await screen.findByText(/There is already a playlist/i);
    reply("replace");
    fireEvent.click(
      await screen.findByRole("button", { name: "Confirm and assign" })
    );

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "http://localhost:5000/api/monitors/2/playlist",
        expect.objectContaining({
          method: "PUT",
          body: JSON.stringify({ items: [newItem] }),
        })
      );
    });
  });

  it("shows a display's current playlist before collecting and saving an order edit", async () => {
    localStorage.setItem("user", JSON.stringify({ role: "admin" }));
    const reorderedItems = [
      {
        projectId: 11,
        projectLoopCount: 2,
        slideDurationSeconds: 15,
        pages: [{ canvasId: 7, pageOrder: 1, durationSeconds: 12 }],
      },
      {
        projectId: 22,
        projectLoopCount: 1,
        slideDurationSeconds: 10,
        pages: [],
      },
    ];
    global.fetch = jest.fn((url, options = {}) => {
      if (url.endsWith("/ai-support/display-playlists/propose")) {
        const body = JSON.parse(options.body);
        if (body.mode === "edit") {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              success: true,
              currentPlaylist: {
                monitorId: 4,
                displayName: "Environmental Monitor 4",
                items: [
                  { projectId: 22, name: "Testing 2" },
                  { projectId: 11, name: "Climate Risk" },
                ],
              },
              clarification:
                "The current playlist on Environmental Monitor 4 is:\n1. Testing 2\n2. Climate Risk\n\nWhat would you like to change?",
            }),
          });
        }
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            proposal: { monitorId: 4, items: reorderedItems },
            summary:
              "Environmental Monitor 4 will play Climate Risk first, then Testing 2.",
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          success: true,
          message: "Playlist order saved.",
        }),
      });
    });

    render(<AISupportBubble />);
    fireEvent.click(screen.getByRole("button", { name: "Open AI support chat" }));
    const input = screen.getByRole("textbox", { name: "Support message" });
    fireEvent.change(input, {
      target: { value: "Edit environmental_monitor_4" },
    });
    fireEvent.submit(input.closest("form"));

    expect(await screen.findByText("What would you like to change?")).toBeInTheDocument();
    expect(screen.getByText("Testing 2")).toBeInTheDocument();
    expect(screen.getByText("Climate Risk")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Confirm and save order" })
    ).not.toBeInTheDocument();
    expect(JSON.parse(global.fetch.mock.calls[0][1].body)).toEqual({
      request: "Edit environmental_monitor_4",
      mode: "edit",
    });

    fireEvent.change(input, { target: { value: "Move Climate Risk first" } });
    fireEvent.submit(input.closest("form"));
    expect(
      await screen.findByText(/Climate Risk first, then Testing 2/i)
    ).toBeInTheDocument();
    expect(JSON.parse(global.fetch.mock.calls[1][1].body)).toEqual({
      request: "Edit environmental_monitor_4\nMove Climate Risk first",
      mode: "update",
      monitorId: 4,
      change: "Move Climate Risk first",
    });
    fireEvent.change(input, { target: { value: "no" } });
    fireEvent.submit(input.closest("form"));
    fireEvent.click(
      screen.getByRole("button", { name: "Confirm playlist changes" })
    );
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "http://localhost:5000/api/monitors/4/playlist",
        expect.objectContaining({
          method: "PUT",
          body: JSON.stringify({ items: reorderedItems }),
        })
      );
    });
  });

  it("proposes removing a project and saves only after confirmation", async () => {
    localStorage.setItem("user", JSON.stringify({ role: "admin" }));
    const remainingItem = {
      projectId: 22,
      projectLoopCount: 2,
      slideDurationSeconds: 15,
      pages: [{ canvasId: 7, pageOrder: 1, durationSeconds: 12 }],
    };
    global.fetch = jest.fn((url, options = {}) => {
      if (url.endsWith("/ai-support/display-playlists/propose")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            mode: "update",
            proposal: {
              monitorId: 20,
              items: [remainingItem],
            },
            summary:
              "Display Environmental Monitor 4 will play:\n1. Testing 2\n\nThis will remove: Climate Risk.",
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          success: true,
          message: "Playlist updated successfully.",
        }),
      });
    });

    render(<AISupportBubble />);
    fireEvent.click(screen.getByRole("button", { name: "Open AI support chat" }));
    const input = screen.getByRole("textbox", { name: "Support message" });
    fireEvent.change(input, {
      target: {
        value: "Remove Climate Risk from Environmental Monitor 4",
      },
    });
    fireEvent.submit(input.closest("form"));
    expect(await screen.findByText(/This will remove: Climate Risk/i)).toBeInTheDocument();
    expect(JSON.parse(global.fetch.mock.calls[0][1].body)).toEqual({
      request: "Remove Climate Risk from Environmental Monitor 4",
      mode: "edit",
    });
    fireEvent.change(input, { target: { value: "no" } });
    fireEvent.submit(input.closest("form"));
    fireEvent.click(
      screen.getByRole("button", { name: "Confirm playlist changes" })
    );
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "http://localhost:5000/api/monitors/20/playlist",
        expect.objectContaining({
          method: "PUT",
          body: JSON.stringify({ items: [remainingItem] }),
        })
      );
    });
  });

  it("keeps the remove action when the user answers which project to remove", async () => {
    localStorage.setItem("user", JSON.stringify({ role: "admin" }));
    const remainingItem = {
      projectId: 11,
      projectLoopCount: 1,
      slideDurationSeconds: 10,
      pages: [],
    };
    global.fetch = jest.fn((url, options = {}) => {
      if (url.endsWith("/ai-support/display-playlists/propose")) {
        const body = JSON.parse(options.body);
        if (body.mode === "edit") {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              success: true,
              action: "remove",
              currentPlaylist: {
                monitorId: 20,
                displayName: "Environmental Monitor 4",
                items: [
                  { projectId: 22, name: "Testing 2" },
                  { projectId: 11, name: "Climate Risk" },
                ],
              },
              clarification:
                "Which project would you like to remove?\n1. Testing 2\n2. Climate Risk",
            }),
          });
        }
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            mode: "update",
            proposal: { monitorId: 20, items: [remainingItem] },
            summary:
              "Environmental Monitor 4 will play Climate Risk.\n\nThis will remove: Testing 2.",
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          success: true,
          message: "Playlist updated successfully.",
        }),
      });
    });

    render(<AISupportBubble />);
    fireEvent.click(screen.getByRole("button", { name: "Open AI support chat" }));
    const input = screen.getByRole("textbox", { name: "Support message" });
    fireEvent.change(input, {
      target: { value: "Remove a project from Environmental Monitor 4" },
    });
    fireEvent.submit(input.closest("form"));
    expect(await screen.findByText(/Which project would you like to remove/i)).toBeInTheDocument();

    fireEvent.change(input, { target: { value: "Testing 2" } });
    fireEvent.submit(input.closest("form"));
    expect(await screen.findByText(/This will remove: Testing 2/i)).toBeInTheDocument();
    expect(JSON.parse(global.fetch.mock.calls[1][1].body)).toEqual({
      request:
        "Remove a project from Environmental Monitor 4\nTesting 2",
      mode: "update",
      monitorId: 20,
      change: "Testing 2",
      action: "remove",
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Confirm playlist changes" })
    );
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "http://localhost:5000/api/monitors/20/playlist",
        expect.objectContaining({
          method: "PUT",
          body: JSON.stringify({ items: [remainingItem] }),
        })
      );
    });
  });

  it("asks for playlist order when multiple projects were requested without one", async () => {
    localStorage.setItem("user", JSON.stringify({ role: "admin" }));
    global.fetch = jest.fn((url, options = {}) => {
      if (url.endsWith("/ai-support/display-playlists/propose")) {
        const request = JSON.parse(options.body).request;
        if (!request.includes("Climate Risk first")) {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              success: true,
              clarification:
                'Which project should play first? Reply with its name.',
              clarificationType: "project_order",
            }),
          });
        }
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            proposal: {
              monitorId: 2,
              items: [
                {
                  projectId: 2,
                  projectLoopCount: 1,
                  slideDurationSeconds: 10,
                  pages: [],
                },
                {
                  projectId: 1,
                  projectLoopCount: 1,
                  slideDurationSeconds: 10,
                  pages: [],
                },
              ],
            },
            summary: "Project Two first, then Project One.",
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          success: true,
          message: "Playlist saved successfully.",
        }),
      });
    });

    render(<AISupportBubble />);
    fireEvent.click(screen.getByRole("button", { name: "Open AI support chat" }));
    const input = screen.getByRole("textbox", { name: "Support message" });
    fireEvent.change(input, {
      target: {
        value: "I want to assign Testing 2 and Climate Risk to Environmental Monitor 4",
      },
    });
    fireEvent.submit(input.closest("form"));

    expect(await screen.findByText(/Which project should play first/i)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Confirm and assign" })
    ).not.toBeInTheDocument();

    fireEvent.change(input, { target: { value: "Climate Risk" } });
    fireEvent.submit(input.closest("form"));
    expect(await screen.findByText(/Project Two first, then Project One/i)).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(global.fetch.mock.calls[1][1].body).request).toContain(
      "Climate Risk first"
    );
    expect(
      screen.getByRole("button", { name: "Confirm and assign" })
    ).toBeInTheDocument();
  });

  it("shows display status as an admin-only tool", () => {
    localStorage.setItem("user", JSON.stringify({ role: "admin" }));
    const { unmount } = render(<AISupportBubble />);
    fireEvent.click(screen.getByRole("button", { name: "Open AI support chat" }));
    expect(screen.getByRole("button", { name: "Display status" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Dashboard summary" })).toBeInTheDocument();
    unmount();

    localStorage.setItem("user", JSON.stringify({ role: "producer" }));
    render(<AISupportBubble />);
    fireEvent.click(screen.getByRole("button", { name: "Open AI support chat" }));
    expect(screen.queryByRole("button", { name: "Display status" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Dashboard summary" })).not.toBeInTheDocument();
  });

  it("prefills editable prompts for templates and content", () => {
    localStorage.setItem("user", JSON.stringify({ role: "producer" }));
    render(<AISupportBubble />);
    fireEvent.click(screen.getByRole("button", { name: "Open AI support chat" }));

    const input = screen.getByRole("textbox", { name: "Support message" });
    fireEvent.click(screen.getByRole("button", { name: "Format content" }));
    expect(input.value).toContain("digital-signage slide");

    fireEvent.click(screen.getByRole("button", { name: "Make a template" }));
    expect(input).toHaveValue("Create a template");
  });

  it("collects missing schedule details in chat and creates a weekly schedule", async () => {
    localStorage.setItem("user", JSON.stringify({ role: "admin" }));
    global.fetch = jest.fn((url, options = {}) => {
      if (url.endsWith("/api/content-scheduler/monitors")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            monitors: [
              {
                monitor_id: 11,
                monitor_name: "Lobby Display",
                monitor_category: "environmental",
              },
            ],
          }),
        });
      }
      if (url.endsWith("/api/content-scheduler/projects")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            projects: [{
              project_id: 7,
              name: "Water Conservation",
              category: "environmental",
            }],
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ success: true, message: "Schedule created." }),
      });
    });

    render(<AISupportBubble />);
    fireEvent.click(screen.getByRole("button", { name: "Open AI support chat" }));
    fireEvent.click(screen.getByRole("button", { name: "Make a schedule" }));

    const reply = (value) => {
      const input = screen.getByRole("textbox", { name: "Support message" });
      fireEvent.change(input, { target: { value } });
      fireEvent.submit(input.closest("form"));
    };

    expect(await screen.findByText(/Which display should run the schedule/)).toBeInTheDocument();
    expect(document.querySelector(".ai-support-schedule-form")).not.toBeInTheDocument();

    reply("Conference Display");
    expect(await screen.findByText(/I couldn't match that display/)).toBeInTheDocument();
    expect(
      global.fetch.mock.calls.some(
        ([url, options]) =>
          url.endsWith("/api/admin/schedules") && options?.method === "POST"
      )
    ).toBe(false);

    reply("Lobby Display");
    expect(await screen.findByText(/Which published project should play/)).toBeInTheDocument();
    reply("Water Conservation");
    expect(await screen.findByText(/run once or repeat weekly/)).toBeInTheDocument();
    reply("weekly");
    expect(await screen.findByText(/first date this weekly schedule should run/)).toBeInTheDocument();
    reply("07/01/2030");
    expect(await screen.findByText(/What time should the schedule start/)).toBeInTheDocument();
    reply("09:00");
    expect(await screen.findByText(/What time should the schedule end/)).toBeInTheDocument();
    reply("10:00");
    expect(await screen.findByText(/Which days should it repeat/)).toBeInTheDocument();
    reply("Mon and Wed");

    expect(
      await screen.findByText("Schedule created for Lobby Display using Water Conservation.")
    ).toBeInTheDocument();
    const createCall = global.fetch.mock.calls.find(
      ([url, options]) =>
        url.endsWith("/api/admin/schedules") && options.method === "POST"
    );
    expect(createCall).toBeDefined();
    expect(JSON.parse(createCall[1].body)).toEqual(
      expect.objectContaining({
        monitorId: 11,
        projectId: 7,
        scheduleType: "weekly",
        startDate: "2030-01-07",
        startTime: "09:00",
        endTime: "10:00",
        repeatDays: ["monday", "wednesday"],
        notes: "",
      })
    );
  });

  it("creates a one-time schedule from local chat date and time answers", async () => {
    localStorage.setItem("user", JSON.stringify({ role: "producer" }));
    global.fetch = jest.fn((url) => {
      if (url.endsWith("/api/content-scheduler/monitors")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            monitors: [
              {
                monitor_id: 11,
                monitor_name: "Lobby Display",
                monitor_category: "environmental",
              },
            ],
          }),
        });
      }
      if (url.endsWith("/api/content-scheduler/projects")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            projects: [{
              project_id: 7,
              name: "Water Conservation",
              category: "environmental",
            }],
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ success: true, message: "Schedule created." }),
      });
    });

    render(<AISupportBubble />);
    fireEvent.click(screen.getByRole("button", { name: "Open AI support chat" }));
    fireEvent.click(screen.getByRole("button", { name: "Make a schedule" }));
    const reply = (value) => {
      const input = screen.getByRole("textbox", { name: "Support message" });
      fireEvent.change(input, { target: { value } });
      fireEvent.submit(input.closest("form"));
    };

    await screen.findByText(/Which display should run the schedule/);
    reply("11");
    await screen.findByText(/Which published project should play/);
    reply("7");
    await screen.findByText(/run once or repeat weekly/);
    reply("once");
    await screen.findByText(/When should it start/);
    reply("12 dec 2030 at 10 am");
    await screen.findByText(/When should it end/);
    reply("12 December 2030 at 11 am");

    expect(
      await screen.findByText("Schedule created for Lobby Display using Water Conservation.")
    ).toBeInTheDocument();
    const createCall = global.fetch.mock.calls.find(
      ([url, options]) =>
        url.endsWith("/api/admin/schedules") && options.method === "POST"
    );
    expect(JSON.parse(createCall[1].body)).toEqual(
      expect.objectContaining({
        monitorId: 11,
        projectId: 7,
        startAt: new Date("2030-12-12T10:00").toISOString(),
        endAt: new Date("2030-12-12T11:00").toISOString(),
      })
    );
  });

  it("prefills a contextual follow-up after the assistant replies", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        message: "Here is a concise campaign caption.",
      }),
    });
    render(<AISupportBubble />);
    fireEvent.click(screen.getByRole("button", { name: "Open AI support chat" }));

    const input = screen.getByRole("textbox", { name: "Support message" });
    fireEvent.change(input, {
      target: { value: "Write content for a water conservation campaign." },
    });
    fireEvent.submit(input.closest("form"));

    expect(await screen.findByText("Here is a concise campaign caption.")).toBeInTheDocument();
    expect(input).toHaveValue(
      "Revise your previous draft to be clearer and more concise for a digital-signage slide."
    );
  });

  it("renders assistant Markdown formatting and headings safely", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        message:
          "## **For Digital Signage**\n\n1. **Bold**, *italic*, <u>underlined</u>, and `code`.\n2. <img src=x onerror=alert(1)>",
      }),
    });
    render(<AISupportBubble />);
    fireEvent.click(screen.getByRole("button", { name: "Open AI support chat" }));

    const input = screen.getByRole("textbox", { name: "Support message" });
    fireEvent.change(input, { target: { value: "Format signage content." } });
    fireEvent.submit(input.closest("form"));

    expect(
      await screen.findByRole("heading", { level: 2, name: "For Digital Signage" })
    ).toBeInTheDocument();
    expect(screen.getByText("Bold", { selector: "strong" })).toBeInTheDocument();
    expect(screen.getByText("italic", { selector: "em" })).toBeInTheDocument();
    expect(screen.getByText("underlined", { selector: "u" })).toBeInTheDocument();
    expect(screen.getByText("code", { selector: "code" })).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeInTheDocument();
  });

  it("allows producers to ask about upcoming schedules in chat", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        message: "Upcoming and active content schedules:\n- Water Conservation",
        tool: {
          name: "upcoming_content_schedules",
          label: "Upcoming schedules",
        },
      }),
    });
    localStorage.setItem("user", JSON.stringify({ role: "producer" }));
    render(<AISupportBubble />);
    fireEvent.click(screen.getByRole("button", { name: "Open AI support chat" }));
    expect(
      screen.queryByRole("button", { name: "Upcoming schedules" })
    ).not.toBeInTheDocument();

    const input = screen.getByRole("textbox", { name: "Support message" });
    fireEvent.change(input, {
      target: { value: "Show me all upcoming content schedules." },
    });
    fireEvent.submit(input.closest("form"));

    expect(await screen.findByText(/Water Conservation/)).toBeInTheDocument();
    expect(
      screen.getByText("Upcoming schedules", { selector: ".ai-support-tool-badge" })
    ).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledWith(
      "http://localhost:5000/ai-support/chat",
      expect.objectContaining({
        credentials: "include",
        body: expect.stringContaining("Show me all upcoming content schedules."),
      })
    );
    const requestBody = JSON.parse(global.fetch.mock.calls[0][1].body);
    expect(requestBody.timeZone).toEqual(expect.any(String));
  });

  it("proposes and saves a fallback project change only after admin confirmation", async () => {
    localStorage.setItem("user", JSON.stringify({ role: "admin" }));
    global.fetch = jest.fn((url) => {
      if (url.endsWith("/ai-support/chat")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            tool: { name: "display_fallback_change_request" },
            data: { request: "Change the fallback project to Climate Welcome" },
          }),
        });
      }
      if (url.endsWith("/ai-support/display-fallback/propose")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            proposal: {
              projectId: 34,
              projectName: "Climate Welcome",
              currentProjectName: "Welcome Page",
            },
            summary: "Change the fallback project from Welcome Page to Climate Welcome?",
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          success: true,
          message: "Fallback project saved.",
        }),
      });
    });

    render(<AISupportBubble />);
    fireEvent.click(screen.getByRole("button", { name: "Open AI support chat" }));
    const input = screen.getByRole("textbox", { name: "Support message" });
    fireEvent.change(input, {
      target: { value: "Change the fallback project to Climate Welcome" },
    });
    fireEvent.submit(input.closest("form"));

    expect(
      await screen.findByText(/Change the fallback project from Welcome Page/)
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Confirm and change" })
    ).toBeInTheDocument();
    expect(
      global.fetch.mock.calls.some(
        ([url]) => url.endsWith("/api/admin/display-fallback")
      )
    ).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Confirm and change" }));
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "http://localhost:5000/api/admin/display-fallback",
        expect.objectContaining({
          method: "PUT",
          credentials: "include",
          body: JSON.stringify({ projectId: 34 }),
        })
      );
    });
    expect(await screen.findByText("Fallback project saved.")).toBeInTheDocument();
  });

  it("does not allow producers to change the fallback project", async () => {
    localStorage.setItem("user", JSON.stringify({ role: "producer" }));
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      json: async () => ({
        success: false,
        message: "Only administrators can change the fallback project.",
      }),
    });

    render(<AISupportBubble />);
    fireEvent.click(screen.getByRole("button", { name: "Open AI support chat" }));
    const input = screen.getByRole("textbox", { name: "Support message" });
    fireEvent.change(input, {
      target: { value: "Change the fallback project to Climate Welcome" },
    });
    fireEvent.submit(input.closest("form"));

    expect(
      await screen.findByText("Only administrators can change the fallback project.")
    ).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch.mock.calls[0][0]).toBe("http://localhost:5000/ai-support/chat");
  });

  it("sends admin display questions and identifies the read-only tool result", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        message: "1 of 2 registered screens need attention:\n- Lobby (ID 2): offline",
        tool: { name: "display_status", label: "Display status (read-only)" },
      }),
    });
    localStorage.setItem("user", JSON.stringify({ role: "admin" }));
    render(<AISupportBubble />);
    fireEvent.click(screen.getByRole("button", { name: "Open AI support chat" }));
    fireEvent.click(screen.getByRole("button", { name: "Display status" }));
    fireEvent.submit(screen.getByRole("textbox", { name: "Support message" }).closest("form"));

    expect(await screen.findByText(/Lobby \(ID 2\): offline/)).toBeInTheDocument();
    expect(screen.getByText("Display status (read-only)")).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledWith(
      "http://localhost:5000/ai-support/chat",
      expect.objectContaining({
        body: expect.stringContaining("Which screens need attention?"),
      })
    );
  });

  it("sends admin dashboard questions and displays snapshot metadata", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        message: "There are 12 projects, and this snapshot is current.",
        tool: {
          name: "dashboard_summary",
          label: "Admin dashboard summary",
          syncedAt: "2026-11-16T07:00:00.000Z",
        },
      }),
    });
    localStorage.setItem("user", JSON.stringify({ role: "admin" }));
    render(<AISupportBubble />);
    fireEvent.click(screen.getByRole("button", { name: "Open AI support chat" }));
    fireEvent.click(screen.getByRole("button", { name: "Dashboard summary" }));
    fireEvent.submit(screen.getByRole("textbox", { name: "Support message" }).closest("form"));

    expect(
      await screen.findByText("There are 12 projects, and this snapshot is current.")
    ).toBeInTheDocument();
    expect(screen.getByText(/Admin dashboard summary · synced/)).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledWith(
      "http://localhost:5000/ai-support/chat",
      expect.objectContaining({
        body: expect.stringContaining("Summarise the admin dashboard"),
      })
    );
  });
});
