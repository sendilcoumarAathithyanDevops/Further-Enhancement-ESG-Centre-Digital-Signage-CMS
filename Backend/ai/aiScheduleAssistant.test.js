const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  findNamedDisplayPlaylistRequest,
  findRequestedDisplayPlaylistTarget,
  findRequestedFallbackProjects,
  findRequestedScheduleDisplay,
  findRequestedScheduleProject,
  formatUpcomingSchedules,
  hasExplicitDisplayPlaylistOrder,
  isCancellableSchedule,
  isDisplayFallbackChangeRequest,
  isDisplayFallbackCurrentRequest,
  isDisplayPlaylistAssignmentRequest,
  isDisplayPlaylistAssignmentsReadRequest,
  isDisplayPlaylistEditRequest,
  isScheduleCancellationRequest,
  isScheduleEditRequest,
  isUpcomingSchedulesRequest,
  loadUpcomingSchedules,
  parseNumericDisplayPlaylistRequest,
  resolvePlaylistRemoval,
} = require("./aiScheduleAssistant");

test("recognizes schedule cancellation requests without matching unrelated requests", () => {
  assert.equal(isScheduleCancellationRequest("Cancel my schedule"), true);
  assert.equal(isScheduleCancellationRequest("Stop the schedule on Friday"), true);
  assert.equal(isScheduleCancellationRequest("How do I cancel a schedule?"), true);
  assert.equal(isScheduleCancellationRequest("Show me upcoming schedules"), false);
  assert.equal(isScheduleCancellationRequest("Cancel my account"), false);
});

test("recognizes schedule edit requests without matching unrelated requests", () => {
  assert.equal(isScheduleEditRequest("Edit my upcoming schedule"), true);
  assert.equal(isScheduleEditRequest("Change the display for this schedule"), true);
  assert.equal(isScheduleEditRequest("Reschedule the Friday schedule"), true);
  assert.equal(isScheduleEditRequest("How do I make a schedule?"), false);
  assert.equal(isScheduleEditRequest("Update the project description"), false);
});

test("resolves an explicitly requested display by its full name", () => {
  const displays = [
    { monitor_id: 3, monitor_name: "Environmental Monitor 3" },
    { monitor_id: 4, monitor_name: "Environmental Monitor 4" },
    { monitor_id: 5, monitor_name: "Monitor 4" },
    { monitor_id: 6, monitor_name: "Lobby Display" },
  ];

  assert.equal(
    findRequestedDisplayPlaylistTarget(
      "Show me what projects are assigned to Environmental Monitor 3",
      displays
    ).monitor_id,
    3
  );
  const result = findRequestedScheduleDisplay(
    "Change the display to environmental monitor 4",
    displays
  );
  assert.equal(result.display.monitor_id, 4);
  assert.equal(
    findRequestedScheduleDisplay("Change display to Gallery", displays)
      .requested,
    true
  );
  assert.equal(
    findRequestedScheduleDisplay("Change the project to Governance", displays)
      .requested,
    false
  );
});

test("resolves renamed displays in chatbot requests", () => {
  const displays = [
    { monitor_id: 17, monitor_name: "North Lobby Signage" },
  ];

  assert.equal(
    findRequestedDisplayPlaylistTarget(
      "Show me the projects assigned to North Lobby Signage",
      displays
    ).monitor_id,
    17
  );
  assert.equal(
    findRequestedScheduleDisplay(
      "North Lobby Signage",
      displays
    ).display.monitor_id,
    17
  );
});

test("resolves an explicitly requested schedule project by its full name", () => {
  const projects = [
    { project_id: 11, name: "Climate Risk" },
    { project_id: 12, name: "Climate Risk Adaptation" },
    { project_id: 13, name: "Water Resilience" },
  ];

  assert.equal(
    findRequestedScheduleProject("Change the project to Climate Risk", projects)
      .project.project_id,
    11
  );
  assert.equal(
    findRequestedScheduleProject(
      "Change the project to Climate Risk Adaptation",
      projects
    ).project.project_id,
    12
  );
  assert.equal(
    findRequestedScheduleProject("Change the display to Lobby", projects)
      .requested,
    false
  );
});

test("recognizes display playlist assignments without matching schedule edits", () => {
  const renamedDisplays = [
    { monitor_id: 17, monitor_name: "North Lobby Signage" },
  ];

  assert.equal(
    isDisplayPlaylistAssignmentRequest(
      "Assign projects 1 and 2 to display 2, with project 2 first"
    ),
    true
  );
  assert.equal(
    isDisplayPlaylistAssignmentRequest(
      "I want to assign Climate Risk to Environmental Monitor 4"
    ),
    true
  );
  assert.equal(
    isDisplayPlaylistAssignmentRequest(
      "Assign Climate Risk to environmental_monitor_4"
    ),
    true
  );
  assert.equal(
    isDisplayPlaylistAssignmentRequest("Add project 5 to monitor 3"),
    true
  );
  assert.equal(
    isDisplayPlaylistAssignmentRequest("Update schedule 5 on display 2"),
    false
  );
  assert.equal(
    isDisplayPlaylistAssignmentRequest("Show projects on display 2"),
    false
  );
  assert.equal(
    isDisplayPlaylistEditRequest("Edit environmental_monitor_4"),
    true
  );
  assert.equal(
    isDisplayPlaylistEditRequest(
      "Remove Climate Risk from Environmental Monitor 4"
    ),
    true
  );
  assert.equal(
    isDisplayPlaylistAssignmentRequest(
      "Assign Climate Risk to North Lobby Signage",
      renamedDisplays
    ),
    true
  );
  assert.equal(
    isDisplayPlaylistEditRequest("Edit North Lobby Signage", renamedDisplays),
    true
  );
  assert.equal(
    isDisplayPlaylistEditRequest("Edit schedule 5 on display 2"),
    false
  );
});

test("recognizes read-only requests for all display playlist assignments", () => {
  assert.equal(
    isDisplayPlaylistAssignmentsReadRequest(
      "Show me all projects assigned to each display"
    ),
    true
  );
  assert.equal(
    isDisplayPlaylistAssignmentsReadRequest(
      "Show me what projects are assigned to Environmental Monitor 3"
    ),
    true
  );
  assert.equal(
    isDisplayPlaylistAssignmentsReadRequest(
      "Show me what projects are assigned to North Lobby Signage"
    ),
    true
  );
  assert.equal(
    isDisplayPlaylistAssignmentsReadRequest("What is on each screen?"),
    false
  );
  assert.equal(
    isDisplayPlaylistAssignmentsReadRequest(
      "List all monitor playlists and their projects"
    ),
    true
  );
  assert.equal(
    isDisplayPlaylistAssignmentsReadRequest(
      "Assign Climate Risk to display 2"
    ),
    false
  );
  assert.equal(
    isDisplayPlaylistAssignmentsReadRequest(
      "Remove Climate Risk from display 2"
    ),
    false
  );
});

test("recognizes fallback project changes without matching fallback questions", () => {
  assert.equal(
    isDisplayFallbackChangeRequest("Change the fallback project to Welcome"),
    true
  );
  assert.equal(
    isDisplayFallbackChangeRequest("Set the default project as the fallback"),
    true
  );
  assert.equal(isDisplayFallbackChangeRequest("Can you set the fallback to Climate?"), true);
  assert.equal(isDisplayFallbackChangeRequest("What is the fallback project?"), false);
  assert.equal(isDisplayFallbackChangeRequest("What is the fallback project set to?"), false);
  assert.equal(isDisplayFallbackChangeRequest("Change the playlist on display 2"), false);
});

test("recognizes questions about the current fallback without matching change requests", () => {
  assert.equal(isDisplayFallbackCurrentRequest("What is the fallback project?"), true);
  assert.equal(
    isDisplayFallbackCurrentRequest("Which project is currently used as the fallback?"),
    true
  );
  assert.equal(
    isDisplayFallbackCurrentRequest("What is the fallback project set to?"),
    true
  );
  assert.equal(
    isDisplayFallbackCurrentRequest("Change the fallback project to Climate Welcome"),
    false
  );
  assert.equal(isDisplayFallbackCurrentRequest("What is the current playlist?"), false);
});

test("resolves the requested fallback project by its full name", () => {
  const projects = [
    { project_id: 1, name: "Welcome" },
    { project_id: 2, name: "Climate Risk" },
    { project_id: 3, name: "Climate Risk Adaptation" },
    { project_id: 4, name: "Water Project" },
  ];

  assert.deepEqual(
    findRequestedFallbackProjects(
      "Change the fallback from Welcome to climate risk adaptation",
      projects
    ).map((project) => project.project_id),
    [3]
  );
  assert.deepEqual(
    findRequestedFallbackProjects(
      "Change the fallback project to Climate Risk\nWater Project",
      projects
    ).map((project) => project.project_id),
    [4]
  );
  assert.deepEqual(findRequestedFallbackProjects("Change fallback to unknown", projects), []);
  assert.deepEqual(
    findRequestedFallbackProjects("Change fallback from Welcome to", projects),
    []
  );
});

test("resolves project and display names even when the word project is omitted", () => {
  const result = findNamedDisplayPlaylistRequest(
    "I want to assign climate risk to environmental_monitor_4",
    [
      { monitor_id: 4, monitor_name: "Environmental Monitor 4" },
      { monitor_id: 5, monitor_name: "Social Monitor 4" },
    ],
    [
      { project_id: 11, name: "Climate Risk" },
      { project_id: 12, name: "Climate Risk Adaptation" },
    ]
  );
  assert.equal(result.display.monitor_id, 4);
  assert.equal(result.projects[0].project_id, 11);
});

test("prefers a display name over the number at the end of that name", () => {
  const displays = [
    { monitor_id: 4, monitor_name: "Lobby Display" },
    { monitor_id: 20, monitor_name: "Environmental Monitor 4" },
  ];

  assert.equal(
    findRequestedDisplayPlaylistTarget("Edit Environmental Monitor 4", displays)
      .monitor_id,
    20
  );
  assert.equal(
    findRequestedDisplayPlaylistTarget("Edit display 4", displays).monitor_id,
    4
  );
});

test("resolves only the named playlist removal target", () => {
  const playlist = [
    { projectId: 22, name: "Testing 2" },
    { projectId: 11, name: "Climate Risk" },
  ];

  assert.deepEqual(
    resolvePlaylistRemoval(
      "Remove Testing 2 from Environmental Monitor 4",
      playlist
    ),
    { projectIds: [22] }
  );
  assert.deepEqual(
    resolvePlaylistRemoval("Testing 2", playlist, false),
    { projectIds: [22] }
  );
  assert.deepEqual(
    resolvePlaylistRemoval("remove it", playlist, false),
    { projectIds: [] }
  );
});

test("resolves multiple playlist removals without regard to project-name case", () => {
  const playlist = [
    { projectId: 22, name: "Testing 2" },
    { projectId: 11, name: "Climate Risk" },
    { projectId: 12, name: "Water Resilience" },
  ];

  assert.deepEqual(
    resolvePlaylistRemoval(
      "remove climate risk and WATER RESILIENCE from Environmental Monitor 4",
      playlist
    ),
    { projectIds: [11, 12] }
  );
});

test("resolves multiple named projects in the order mentioned", () => {
  const result = findNamedDisplayPlaylistRequest(
    "Assign Climate Risk and Water Resilience to Environmental Monitor 4",
    [{ monitor_id: 4, monitor_name: "Environmental Monitor 4" }],
    [
      { project_id: 12, name: "Water Resilience" },
      { project_id: 11, name: "Climate Risk" },
    ]
  );
  assert.deepEqual(
    result.projects.map((project) => project.project_id),
    [11, 12]
  );
});

test("moves a named project to the front when the user replies with its name", () => {
  const result = findNamedDisplayPlaylistRequest(
    "I want to assign Testing 2 and Climate Risk to Environmental Monitor 4\nClimate Risk first",
    [{ monitor_id: 4, monitor_name: "Environmental Monitor 4" }],
    [
      { project_id: 22, name: "Testing 2" },
      { project_id: 11, name: "Climate Risk" },
    ]
  );
  assert.deepEqual(
    result.projects.map((project) => project.project_id),
    [11, 22]
  );
});

test("detects when a multiple-project request needs an order clarification", () => {
  assert.equal(
    hasExplicitDisplayPlaylistOrder("Assign project 1 and 2 to display 2"),
    false
  );
  assert.equal(
    hasExplicitDisplayPlaylistOrder(
      "Assign project 1 and 2 to display 2 with project 2 first"
    ),
    true
  );
});

test("parses numeric display and project IDs with explicit first-project ordering", () => {
  assert.deepEqual(
    parseNumericDisplayPlaylistRequest(
      "Can you assign project 1 and 2 to display 2 with project 2 showing first?"
    ),
    { monitorId: 2, projectIds: [2, 1] }
  );
  assert.deepEqual(
    parseNumericDisplayPlaylistRequest("Assign project 1 to display 2"),
    { monitorId: 2, projectIds: [1] }
  );
  assert.deepEqual(
    parseNumericDisplayPlaylistRequest(
      "Assign project 1 and project 2 to display 2"
    ),
    { monitorId: 2, projectIds: [1, 2] }
  );
});

test("only offers upcoming and active recurring schedules for cancellation", () => {
  assert.equal(isCancellableSchedule({ status: "scheduled" }), true);
  assert.equal(
    isCancellableSchedule({
      status: "active",
      repeat_days: '["monday"]',
    }),
    true
  );
  assert.equal(
    isCancellableSchedule({ status: "active", repeat_days: null }),
    false
  );
  assert.equal(isCancellableSchedule({ status: "completed" }), false);
});

test("recognizes upcoming schedule questions without matching unrelated requests", () => {
  assert.equal(isUpcomingSchedulesRequest("What schedules are coming up?"), true);
  assert.equal(isUpcomingSchedulesRequest("Show me what is scheduled next"), true);
  assert.equal(isUpcomingSchedulesRequest("How do I create a schedule?"), false);
  assert.equal(
    isUpcomingSchedulesRequest(
      "Help me plan a content schedule; ask me for any missing details."
    ),
    false
  );
  assert.equal(isUpcomingSchedulesRequest("What projects are published?"), false);
});

test("loads future scheduled and in-progress active schedules using a bounded query", async () => {
  let query = "";
  const expectedRows = [{ schedule_id: 7 }];
  const db = {
    query: async (sql) => {
      query = sql;
      return [expectedRows];
    },
  };

  assert.equal(await loadUpcomingSchedules(db), expectedRows);
  assert.match(query, /ms\.status = 'scheduled' AND ms\.start_at >= UTC_TIMESTAMP\(\)/);
  assert.match(query, /ms\.status = 'active' AND ms\.end_at >= UTC_TIMESTAMP\(\)/);
  assert.match(query, /LIMIT 51/);
});

test("formats live schedule details in the schedule or viewer timezone", () => {
  const result = formatUpcomingSchedules(
    [
      {
        schedule_id: 7,
        project_name: "Water Conservation",
        monitor_name: "Lobby Display",
        status: "scheduled",
        start_at_iso: "2026-11-29T02:00:00Z",
        end_at_iso: "2026-11-29T04:00:00Z",
        time_zone: "Asia/Singapore",
        repeat_days: '["monday","wednesday"]',
      },
    ],
    "UTC"
  );

  assert.match(result.message, /Water Conservation on Lobby Display/);
  assert.match(result.message, /29 Nov 2026, 10:00 am to 29 Nov 2026, 12:00 pm/);
  assert.match(result.message, /weekly on Monday, Wednesday; Asia\/Singapore/);
  assert.equal(result.schedules[0].timeZone, "Asia/Singapore");
  assert.equal(result.truncated, false);
});

test("reports when no schedules are upcoming", () => {
  const result = formatUpcomingSchedules([], "UTC");
  assert.equal(
    result.message,
    "There are no upcoming or currently active content schedules."
  );
  assert.deepEqual(result.schedules, []);
});
