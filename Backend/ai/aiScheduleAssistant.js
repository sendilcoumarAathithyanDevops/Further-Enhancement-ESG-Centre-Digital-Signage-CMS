const { isValidTimeZone, parseRepeatDays } = require("../scheduleRecurrence");

const MAX_UPCOMING_SCHEDULES = 50;

function isUpcomingSchedulesRequest(message) {
  return (
    typeof message === "string" &&
    /\b(?:schedule|schedules|scheduled)\b/i.test(message) &&
    /\b(?:upcoming|coming up|next|future|all|what|show|list)\b/i.test(message)
  );
}

function isScheduleCancellationRequest(message) {
  return (
    typeof message === "string" &&
    /\b(?:schedule|schedules|scheduled)\b/i.test(message) &&
    /\b(?:cancel|stop|end)\b/i.test(message)
  );
}

function isScheduleEditRequest(message) {
  return (
    typeof message === "string" &&
    /\b(?:schedule|schedules|scheduled)\b/i.test(message) &&
    /\b(?:edit(?:ing)?|change(?:s|d)?|update|modify|reschedule|move)\b/i.test(
      message
    )
  );
}

function findRequestedScheduleDisplay(message, displays) {
  const normalizedMessage = String(message || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  const namedMatches = displays
    .filter((display) => {
      const normalizedName = String(display.monitor_name || "")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
      return normalizedName && normalizedMessage.includes(normalizedName);
    })
    .map((display) => ({
      display,
      nameLength: String(display.monitor_name || "")
        .replace(/[^a-z0-9]/gi, "").length,
    }));
  const longestMatchLength = Math.max(
    0,
    ...namedMatches.map((match) => match.nameLength)
  );
  const longestMatches = namedMatches.filter(
    (match) => match.nameLength === longestMatchLength
  );
  const hasDisplayChangeIntent =
    /\b(?:change|switch|move|set|use|assign|put)\b[\s\S]{0,60}\b(?:display|monitor|screen)\b[\s\S]{0,40}\b(?:to|as|onto)\b/i.test(
      message
    );
  const isExactDisplayReply = longestMatches.some(
    (match) =>
      normalizedMessage ===
      String(match.display.monitor_name || "")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "")
  );
  const requested =
    hasDisplayChangeIntent ||
    (longestMatches.length > 0 &&
      /\b(?:change|switch|move|set|use|assign|put)\b/i.test(message)) ||
    isExactDisplayReply;

  if (!requested) return { requested: false, display: null, matches: [] };
  if (longestMatches.length === 1) {
    return {
      requested: true,
      display: longestMatches[0].display,
      matches: [longestMatches[0].display],
    };
  }
  return {
    requested: true,
    display: null,
    matches: longestMatches.map((match) => match.display),
  };
}

function isCancellableSchedule(schedule) {
  return (
    schedule.status === "scheduled" ||
    (schedule.status === "active" &&
      (parseRepeatDays(schedule.repeat_days) || []).length > 0)
  );
}

async function loadUpcomingSchedules(db) {
  const [rows] = await db.query(`
    SELECT
      ms.schedule_id,
      ms.status,
      ms.repeat_days,
      ms.time_zone,
      DATE_FORMAT(ms.start_at, '%Y-%m-%dT%H:%i:%sZ') AS start_at_iso,
      DATE_FORMAT(ms.end_at, '%Y-%m-%dT%H:%i:%sZ') AS end_at_iso,
      m.monitor_name,
      p.name AS project_name
    FROM monitor_schedules ms
    JOIN monitors m ON m.monitor_id = ms.monitor_id
    JOIN projects p ON p.project_id = ms.project_id
    WHERE (
      (ms.status = 'scheduled' AND ms.start_at >= UTC_TIMESTAMP())
      OR (ms.status = 'active' AND ms.end_at >= UTC_TIMESTAMP())
    )
    ORDER BY ms.start_at ASC, ms.schedule_id ASC
    LIMIT 51
  `);
  return rows;
}

function formatScheduleDateTime(value, timeZone) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "time unavailable";
  return new Intl.DateTimeFormat("en-SG", {
    timeZone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function formatUpcomingSchedules(rows, viewerTimeZone) {
  const fallbackTimeZone = isValidTimeZone(viewerTimeZone)
    ? viewerTimeZone
    : "UTC";
  const schedules = rows.slice(0, MAX_UPCOMING_SCHEDULES).map((row) => {
    const timeZone = isValidTimeZone(row.time_zone)
      ? row.time_zone
      : fallbackTimeZone;
    const repeatDays = parseRepeatDays(row.repeat_days) || [];
    return {
      scheduleId: row.schedule_id,
      project: row.project_name,
      display: row.monitor_name,
      status: row.status,
      startAt: row.start_at_iso,
      endAt: row.end_at_iso,
      start: formatScheduleDateTime(row.start_at_iso, timeZone),
      end: formatScheduleDateTime(row.end_at_iso, timeZone),
      timeZone,
      repeatDays,
    };
  });
  const truncated = rows.length > MAX_UPCOMING_SCHEDULES;

  if (schedules.length === 0) {
    return {
      message: "There are no upcoming or currently active content schedules.",
      schedules,
      truncated,
    };
  }

  const details = schedules.map((schedule) => {
    const recurrence = schedule.repeatDays.length
      ? `; weekly on ${schedule.repeatDays
          .map((day) => day[0].toUpperCase() + day.slice(1))
          .join(", ")}`
      : "";
    return `- ${schedule.project} on ${schedule.display}: ${schedule.start} to ${schedule.end} (${schedule.status}${recurrence}; ${schedule.timeZone})`;
  });

  return {
    message: `Upcoming and active content schedules${truncated ? " (showing the first 50)" : ""}:\n${details.join("\n")}`,
    schedules,
    truncated,
  };
}

module.exports = {
  formatUpcomingSchedules,
  findRequestedScheduleDisplay,
  isCancellableSchedule,
  isScheduleCancellationRequest,
  isScheduleEditRequest,
  isUpcomingSchedulesRequest,
  loadUpcomingSchedules,
};
