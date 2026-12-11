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

function normalizeDisplayPlaylistIntent(message) {
  return String(message || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ");
}

function isDisplayFallbackChangeRequest(message) {
  const normalizedMessage = normalizeDisplayPlaylistIntent(message);
  const mentionsFallback =
    /\bfallback\b/.test(normalizedMessage) ||
    /\bdefault\s+(?:fallback\s+)?project\b/.test(normalizedMessage);
  const asksToChange =
    /\b(?:change|switch|update|replace|select|make|use)\b/.test(
      normalizedMessage
    ) ||
    /^(?:please\s+)?set\b/.test(normalizedMessage) ||
    /\b(?:please|can you|could you|would you)\s+set\b/.test(normalizedMessage);

  return mentionsFallback && asksToChange;
}

function isDisplayFallbackCurrentRequest(message) {
  const normalizedMessage = normalizeDisplayPlaylistIntent(message);
  const mentionsFallback =
    /\bfallback\b/.test(normalizedMessage) ||
    /\bdefault\s+(?:fallback\s+)?project\b/.test(normalizedMessage);
  const asksForCurrentValue =
    /\b(?:what|which|current|currently|show|tell|using|used|is)\b/.test(
      normalizedMessage
    );

  return (
    mentionsFallback &&
    asksForCurrentValue &&
    !isDisplayFallbackChangeRequest(message)
  );
}

function findRequestedFallbackProjects(message, projects) {
  const requestLines = String(message || "").split(/\r?\n/);
  const lastReply = requestLines[requestLines.length - 1].trim();
  const explicitTarget = /\b(?:to|as|with)\b([\s\S]*)$/i.exec(lastReply);
  const targetPhrase = explicitTarget ? explicitTarget[1].trim() : lastReply;
  const normalize = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const findMatches = (text) => {
    const normalizedText = normalize(text);
    const matches = projects
      .map((project) => ({
        project,
        normalizedName: normalize(project.name),
      }))
      .filter(
        (match) =>
          match.normalizedName &&
          normalizedText.includes(match.normalizedName)
      );
    const longestMatchLength = Math.max(
      0,
      ...matches.map((match) => match.normalizedName.length)
    );
    return matches
      .filter((match) => match.normalizedName.length === longestMatchLength)
      .map((match) => match.project);
  };

  const targetMatches = targetPhrase ? findMatches(targetPhrase) : [];
  return targetMatches.length > 0
    ? targetMatches
    : explicitTarget || !targetPhrase
      ? []
      : findMatches(lastReply);
}

function isDisplayPlaylistAssignmentRequest(message, displays = []) {
  const normalizedMessage = normalizeDisplayPlaylistIntent(message);
  const mentionsDisplay =
    /\b(?:displays?|monitors?|screens?)\b/i.test(normalizedMessage) ||
    (displays.length > 0 &&
      Boolean(findRequestedDisplayPlaylistTarget(message, displays)));
  return (
    typeof message === "string" &&
    /\b(?:assign(?:s|ed|ing)?|add|put|set|configure|update|edit|reorder|remove)\b/i.test(
      normalizedMessage
    ) &&
    mentionsDisplay &&
    !/\bschedule(?:s|d)?\b/i.test(normalizedMessage)
  );
}

function isDisplayPlaylistAssignmentsReadRequest(message) {
  const normalizedMessage = normalizeDisplayPlaylistIntent(message);
  const asksToRead =
    /\b(?:what|which|show|list|tell|view|see|current|currently|all|every|assigned)\b/.test(
      normalizedMessage
    );
  const mentionsDisplay = /\b(?:displays?|monitors?|screens?)\b/.test(
    normalizedMessage
  );
  const mentionsAssignments =
    /\b(?:projects?|playlists?|assignments?|assigned)\b/.test(
      normalizedMessage
    );
  const asksAboutProjectAssignments =
    /\b(?:projects?|playlists?)\b/.test(normalizedMessage) &&
    /\b(?:assignment|assignments|assigned)\b/.test(normalizedMessage);
  const asksToChange =
    /\b(?:assign|add|put|set|configure|update|edit|reorder|change|move|remove|delete|replace)\b/.test(
      normalizedMessage
    );

  return (
    typeof message === "string" &&
    asksToRead &&
    mentionsAssignments &&
    (mentionsDisplay || asksAboutProjectAssignments) &&
    !asksToChange
  );
}

function isDisplayPlaylistEditRequest(message, displays = []) {
  const normalizedMessage = normalizeDisplayPlaylistIntent(message);
  const mentionsDisplay =
    /\b(?:displays?|monitors?|screens?)\b/i.test(normalizedMessage) ||
    (displays.length > 0 &&
      Boolean(findRequestedDisplayPlaylistTarget(message, displays)));
  return (
    typeof message === "string" &&
    /\b(?:edit(?:ing)?|reorder|change|adjust|move|remove)\b/i.test(
      normalizedMessage
    ) &&
    mentionsDisplay &&
    !/\bschedule(?:s|d)?\b/i.test(normalizedMessage)
  );
}

function hasExplicitDisplayPlaylistOrder(message) {
  return /\b(?:first|then|before|after|in order|in this order)\b/i.test(
    message
  );
}

function findNamedDisplayPlaylistRequest(message, displays, projects) {
  const normalize = (value) =>
    String(value || "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
  const normalizedMessage = normalize(message);
  const findLongestMatches = (items, nameField) => {
    const matches = items
      .filter((item) => {
        const name = normalize(item[nameField]);
        return name && normalizedMessage.includes(name);
      })
      .map((item) => ({
        item,
        name: normalize(item[nameField]),
      }));
    if (matches.length === 0) return [];
    const longestName = Math.max(...matches.map((match) => match.name.length));
    return matches
      .filter((match) => match.name.length === longestName)
      .map((match) => match.item);
  };
  const matchingDisplays = findLongestMatches(displays, "monitor_name");
  const projectMatches = projects
    .map((project) => ({
      project,
      name: normalize(project.name),
    }))
    .filter(
      (match) => match.name && normalizedMessage.includes(match.name)
    )
    .sort((left, right) => {
      const positionDifference =
        normalizedMessage.indexOf(normalize(left.project.name)) -
        normalizedMessage.indexOf(normalize(right.project.name));
      return positionDifference || right.name.length - left.name.length;
    });
  const matchingProjects = projectMatches
    .filter(
      (match) =>
        !projectMatches.some(
          (other) =>
            other !== match &&
            normalizedMessage.indexOf(match.name) ===
              normalizedMessage.indexOf(other.name) &&
            other.name.length > match.name.length
        )
    )
    .map((match) => match.project);
  const firstMarker = /\bfirst\b/i.exec(message);
  const firstProject = firstMarker
    ? matchingProjects
        .map((project) => ({
          project,
          position: normalizedMessage.lastIndexOf(normalize(project.name)),
        }))
        .filter((match) => match.position >= 0)
        .sort((left, right) => right.position - left.position)[0]?.project
    : null;
  const orderedProjects =
    firstProject && matchingProjects.some(
      (project) => Number(project.project_id) === Number(firstProject.project_id)
    )
      ? [
          firstProject,
          ...matchingProjects.filter(
            (project) =>
              Number(project.project_id) !== Number(firstProject.project_id)
          ),
        ]
      : matchingProjects;

  return {
    display: matchingDisplays.length === 1 ? matchingDisplays[0] : null,
    displayMatches: matchingDisplays,
    projects: orderedProjects,
  };
}

function findRequestedDisplayPlaylistTarget(message, displays) {
  const namedDisplay = findNamedDisplayPlaylistRequest(
    message,
    displays,
    []
  ).display;
  if (namedDisplay) return namedDisplay;

  const numericDisplayMatch =
    /\b(?:display|monitor|screen)\s*(?:id\s*)?#?(\d+)\b/i.exec(message);
  return numericDisplayMatch
    ? displays.find(
        (display) =>
          Number(display.monitor_id) === Number(numericDisplayMatch[1])
      ) || null
    : null;
}

function resolvePlaylistRemoval(message, playlistItems, requireRemovalIntent = true) {
  const normalizedMessage = normalizeDisplayPlaylistIntent(message);
  const paddedMessage = ` ${normalizedMessage.trim()} `;
  if (
    requireRemovalIntent &&
    !/\b(?:remove|delete|exclude|take off)\b/i.test(normalizedMessage)
  ) {
    return null;
  }
  if (/\b(?:all|everything|every project)\b/i.test(normalizedMessage)) {
    return {
      projectIds: playlistItems.map((item) => Number(item.projectId)),
    };
  }

  const matches = playlistItems
    .map((item) => {
      const normalizedName = normalizeDisplayPlaylistIntent(item.name).trim();
      const position = normalizedName
        ? paddedMessage.indexOf(` ${normalizedName} `)
        : -1;
      const projectId = Number(item.projectId);
      const idMentioned =
        Number.isInteger(projectId) &&
        new RegExp(`\\bprojects?\\s+(?:id\\s*)?#?${projectId}\\b`, "i").test(
          normalizedMessage
        );
      return {
        projectId,
        position,
        end: position + normalizedName.length,
        matched: position >= 0 || idMentioned,
        nameLength: normalizedName.length,
      };
    })
    .filter((match) => match.matched)
    .sort(
      (left, right) =>
        right.nameLength - left.nameLength || left.position - right.position
    );
  const selectedMatches = [];
  for (const match of matches) {
    if (
      !selectedMatches.some(
        (selected) =>
          match.position >= 0 &&
          selected.position >= 0 &&
          match.position < selected.end &&
          selected.position < match.end
      )
    ) {
      selectedMatches.push(match);
    }
  }
  return {
    projectIds: selectedMatches
      .sort((left, right) => left.position - right.position)
      .map((match) => match.projectId),
  };
}

function parseNumericDisplayPlaylistRequest(message) {
  const displayMatch =
    /\b(?:display|monitor|screen)\s*(?:id\s*)?#?(\d+)\b/i.exec(message);
  const projectMatches = Array.from(
    message.matchAll(
      /\bprojects?\s+(?:id\s*)?(#?\d+(?:(?:\s*,\s*|\s+and\s+|\s*&\s*)(?:projects?\s+)?(?:id\s*)?#?\d+)*)/gi
    ),
    (match) => match[1].match(/\d+/g).map(Number)
  );
  const projectIds = [...new Set(projectMatches.flat())];

  if (!displayMatch || projectIds.length === 0) return null;

  const firstMatch =
    /\bproject\s+(?:id\s*)?#?(\d+)\b[\s\S]{0,40}\bfirst\b/i.exec(message);
  const firstProjectId = firstMatch ? Number(firstMatch[1]) : null;
  const orderedProjectIds =
    firstProjectId && projectIds.includes(firstProjectId)
      ? [
          firstProjectId,
          ...projectIds.filter((projectId) => projectId !== firstProjectId),
        ]
      : projectIds;

  return {
    monitorId: Number(displayMatch[1]),
    projectIds: orderedProjectIds,
  };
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

function findRequestedScheduleProject(message, projects) {
  const request = String(message || "");
  const projectChangeRequests = Array.from(
    request.matchAll(
      /\b(?:change|switch|update|replace|set|use)\b[\s\S]{0,60}\bproject\b[\s\S]{0,40}\b(?:to|as|with)\b/gi
    )
  );
  if (projectChangeRequests.length === 0) {
    return { requested: false, project: null, matches: [] };
  }

  const latestRequest = projectChangeRequests[projectChangeRequests.length - 1];
  const requestedName = request
    .slice(latestRequest.index + latestRequest[0].length)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  const namedMatches = projects
    .filter((project) => {
      const name = String(project.name || "")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
      return name && requestedName.includes(name);
    })
    .map((project) => ({
      project,
      nameLength: String(project.name || "").replace(/[^a-z0-9]/gi, "").length,
    }));
  const longestMatchLength = Math.max(
    0,
    ...namedMatches.map((match) => match.nameLength)
  );
  const matches = namedMatches
    .filter((match) => match.nameLength === longestMatchLength)
    .map((match) => match.project);

  return {
    requested: true,
    project: matches.length === 1 ? matches[0] : null,
    matches,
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
  findNamedDisplayPlaylistRequest,
  findRequestedDisplayPlaylistTarget,
  findRequestedScheduleDisplay,
  findRequestedScheduleProject,
  hasExplicitDisplayPlaylistOrder,
  isCancellableSchedule,
  isDisplayFallbackChangeRequest,
  isDisplayFallbackCurrentRequest,
  findRequestedFallbackProjects,
  isDisplayPlaylistAssignmentRequest,
  isDisplayPlaylistAssignmentsReadRequest,
  isDisplayPlaylistEditRequest,
  parseNumericDisplayPlaylistRequest,
  resolvePlaylistRemoval,
  isScheduleCancellationRequest,
  isScheduleEditRequest,
  isUpcomingSchedulesRequest,
  loadUpcomingSchedules,
};
