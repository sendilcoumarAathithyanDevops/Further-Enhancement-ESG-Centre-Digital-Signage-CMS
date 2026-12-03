const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  findRequestedScheduleDisplay,
  formatUpcomingSchedules,
  isCancellableSchedule,
  isScheduleCancellationRequest,
  isScheduleEditRequest,
  isUpcomingSchedulesRequest,
  loadUpcomingSchedules,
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
    { monitor_id: 4, monitor_name: "Environmental Monitor 4" },
    { monitor_id: 5, monitor_name: "Monitor 4" },
    { monitor_id: 6, monitor_name: "Lobby Display" },
  ];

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
