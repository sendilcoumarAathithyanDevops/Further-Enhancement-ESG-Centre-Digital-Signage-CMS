import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { HiOutlineChatBubbleLeftRight, HiPaperAirplane, HiXMark } from "react-icons/hi2";
import AIMessageContent from "./AIMessageContent";
import "./AISupportBubble.css";

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || "http://localhost:5000";
const TEMPLATE_CHOICES = [
  { label: "Environmental project", category: "environmental" },
  { label: "Community or social impact", category: "social" },
  { label: "Governance or policy", category: "governance" },
  { label: "Event announcement", category: "general" },
  { label: "Video presentation", category: "general" },
];
const PROMPT_STARTERS = {
  content:
    "Help me create concise digital-signage content for [topic or campaign], with a headline, short body, and call to action.",
  format:
    "Format this for a digital-signage slide with a short headline, concise body, and clear call to action: [paste content]",
};

const WEEKDAY_OPTIONS = [
  { value: "monday", label: "Mon" },
  { value: "tuesday", label: "Tue" },
  { value: "wednesday", label: "Wed" },
  { value: "thursday", label: "Thu" },
  { value: "friday", label: "Fri" },
  { value: "saturday", label: "Sat" },
  { value: "sunday", label: "Sun" },
];

function getEmptyScheduleDraft() {
  return {
    monitorId: "",
    projectId: "",
    scheduleType: "once",
    startAt: "",
    endAt: "",
    startDate: "",
    startTime: "",
    endTime: "",
    repeatDays: [],
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    notes: "",
  };
}

function normalizeScheduleChoice(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function findScheduleOption(options, value, idField, nameField) {
  const normalizedValue = normalizeScheduleChoice(value);
  if (!normalizedValue) return null;

  const matches = options.filter(
    (option) =>
      String(option[idField]) === String(value).trim() ||
      normalizeScheduleChoice(option[nameField]) === normalizedValue
  );
  return matches.length === 1 ? matches[0] : null;
}

function findScheduleFromList(schedules, value) {
  const reply = value.trim();
  const listNumber = /^\d+$/.test(reply) ? Number(reply) : null;
  const scheduleId = /^(?:id\s*|#)(\d+)$/i.exec(reply)?.[1];
  if (listNumber && listNumber <= schedules.length) {
    return [schedules[listNumber - 1]];
  }
  if (scheduleId) {
    return schedules.filter(
      (schedule) => String(schedule.scheduleId) === scheduleId
    );
  }

  const normalizedReply = normalizeScheduleChoice(reply);
  if (!normalizedReply) return [];
  return schedules.filter((schedule) =>
    [schedule.project, schedule.display].some((item) => {
      const normalizedItem = normalizeScheduleChoice(item);
      return (
        normalizedItem &&
        (normalizedItem.includes(normalizedReply) ||
          normalizedReply.includes(normalizedItem))
      );
    })
  );
}

function getPlaylistProjectName(item) {
  return item.projectName || item.name || `Project ${item.projectId}`;
}

function getPlaylistTimingSummary(items) {
  return items
    .flatMap((item) =>
      (item.pages || []).map(
        (page) =>
          `- ${getPlaylistProjectName(item)}, page ${page.pageOrder} (${page.pageName || page.name || `Page ${page.pageOrder}`}): ${page.durationSeconds || 10} seconds`
      )
    )
    .join("\n");
}

function getPlaylistPageOptions(items) {
  return items.flatMap((item) =>
    (item.pages || []).map((page) => ({
      projectId: Number(item.projectId),
      projectName: getPlaylistProjectName(item),
      pageOrder: Number(page.pageOrder),
      pageName: page.pageName || page.name || `Page ${page.pageOrder}`,
      durationSeconds: Number(page.durationSeconds) || 10,
    }))
  );
}

function getPlaylistOrderFromReply(reply, items) {
  const mentions = items.map((item) => {
    const projectName = getPlaylistProjectName(item);
    const namePosition = reply.toLowerCase().indexOf(projectName.toLowerCase());
    const idPattern = new RegExp(
      `\\b(?:project|id)\\s*#?${Number(item.projectId)}\\b`,
      "i"
    );
    const idMatch = idPattern.exec(reply);
    const bareIdMatch = new RegExp(
      `\\b${Number(item.projectId)}\\b`
    ).exec(reply);
    const position =
      namePosition >= 0
        ? namePosition
        : idMatch
          ? idMatch.index
          : bareIdMatch
            ? bareIdMatch.index
            : -1;
    return { item, position, projectName };
  });
  if (mentions.some((mention) => mention.position < 0)) return null;

  const positions = mentions.map((mention) => mention.position);
  if (new Set(positions).size !== positions.length) return null;

  return mentions
    .sort((left, right) => left.position - right.position)
    .map((mention) => mention.item);
}

function extractScheduleDate(value) {
  const datePattern =
    /\b(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[./-]\d{1,2}[./-]\d{4}|\d{1,2}(?:st|nd|rd|th)?\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{4}|(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4})\b/i;
  const match = datePattern.exec(value);
  if (!match) return null;

  const matchedDate = match[0].replace(/(\d)(st|nd|rd|th)\b/gi, "$1");
  let year;
  let month;
  let day;
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(matchedDate);
  const numericMatch = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(
    matchedDate
  );
  const dayMonthMatch =
    /^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/i.exec(matchedDate);
  const monthDayMatch =
    /^([a-z]+)\s+(\d{1,2}),?\s+(\d{4})$/i.exec(matchedDate);
  const monthNames = [
    "january",
    "february",
    "march",
    "april",
    "may",
    "june",
    "july",
    "august",
    "september",
    "october",
    "november",
    "december",
  ];

  if (isoMatch) {
    [, year, month, day] = isoMatch;
  } else if (numericMatch) {
    [, day, month, year] = numericMatch;
  } else if (dayMonthMatch) {
    const monthName = dayMonthMatch[2].toLowerCase();
    month =
      monthNames.findIndex((name) => name.startsWith(monthName)) + 1;
    [, day, , year] = dayMonthMatch;
  } else if (monthDayMatch) {
    const monthName = monthDayMatch[1].toLowerCase();
    month =
      monthNames.findIndex((name) => name.startsWith(monthName)) + 1;
    [, , day, year] = monthDayMatch;
  } else {
    return null;
  }

  year = Number(year);
  month = Number(month);
  day = Number(day);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() + 1 !== month ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return {
    date: `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    index: match.index,
    length: match[0].length,
  };
}

function parseLocalScheduleDateTime(value) {
  const parsedDate = extractScheduleDate(value);
  if (!parsedDate) return null;

  const remainingText = [
    value.slice(0, parsedDate.index),
    value.slice(parsedDate.index + parsedDate.length),
  ]
    .join(" ")
    .replace(/\bin the morning\b/i, "am")
    .replace(/\bin the afternoon\b|\bin the evening\b/i, "pm")
    .replace(/\bnoon\b/i, "12 pm")
    .replace(/\bmidnight\b/i, "12 am");
  const timeMatch =
    /\b(\d{1,2})(?:(?::|\.)([0-5]\d))?\s*(a\.?m\.?|p\.?m\.?)?\b/i.exec(
      remainingText
    );
  if (!timeMatch || (!timeMatch[2] && !timeMatch[3])) {
    return null;
  }

  const hourInput = Number(timeMatch[1]);
  const minute = Number(timeMatch[2] || 0);
  const meridiem = timeMatch[3]?.replace(/\./g, "").toLowerCase();
  if (
    (meridiem && (hourInput < 1 || hourInput > 12)) ||
    (!meridiem && hourInput > 23)
  ) {
    return null;
  }
  const hour = meridiem
    ? (hourInput % 12) + (meridiem === "pm" ? 12 : 0)
    : hourInput;
  const [year, month, day] = parsedDate.date.split("-").map(Number);
  const date = new Date(year, month - 1, day, hour, minute);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day ||
    date.getHours() !== hour ||
    date.getMinutes() !== minute
  ) {
    return null;
  }
  return date.toISOString();
}

function parseScheduleDate(value) {
  return extractScheduleDate(value)?.date || null;
}

function parseScheduleTime(value) {
  return typeof value === "string" &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(value.trim())
    ? value.trim()
    : null;
}

function parseRequestedScheduleTimes(value) {
  const pattern =
    /\b(\d{1,2})(?::([0-5]\d))?\s*(a\.?m\.?|p\.?m\.?)\b|\b([01]?\d|2[0-3]):([0-5]\d)\b/gi;
  return Array.from(value.matchAll(pattern), (match) => {
    let hour;
    let minute;
    if (match[1]) {
      const hourInput = Number(match[1]);
      if (hourInput < 1 || hourInput > 12) return null;
      const meridiem = match[3].replace(/\./g, "").toLowerCase();
      hour = (hourInput % 12) + (meridiem === "pm" ? 12 : 0);
      minute = Number(match[2] || 0);
    } else {
      hour = Number(match[4]);
      minute = Number(match[5]);
    }
    return {
      minutes: hour * 60 + minute,
      formatted: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
    };
  }).filter(Boolean);
}

function formatScheduleMinutes(minutes) {
  if (minutes < 0 || minutes >= 24 * 60) return null;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

function scheduleLocalDateTimeToIso(date, time, timeZone) {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const desiredTimestamp = Date.UTC(year, month - 1, day, hour, minute);
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  let timestamp = desiredTimestamp;

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = Object.fromEntries(
      formatter
        .formatToParts(new Date(timestamp))
        .filter((part) =>
          ["year", "month", "day", "hour", "minute"].includes(part.type)
        )
        .map((part) => [part.type, Number(part.value)])
    );
    const observedTimestamp = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute
    );
    const adjustment = desiredTimestamp - observedTimestamp;
    if (adjustment === 0) return new Date(timestamp).toISOString();
    timestamp += adjustment;
  }
  return null;
}

function scheduleDateInTimeZone(value, timeZone) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(new Date(value))
      .filter((part) => ["year", "month", "day"].includes(part.type))
      .map((part) => [part.type, part.value])
  );
  return parts.year && parts.month && parts.day
    ? `${parts.year}-${parts.month}-${parts.day}`
    : null;
}

function parseRequestedScheduleDate(value, timeZone) {
  const explicitDate = extractScheduleDate(value);
  if (explicitDate) return explicitDate.date;

  const months =
    "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
  const dayMonth = new RegExp(
    `\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${months})\\b`,
    "i"
  ).exec(value);
  const monthDay = new RegExp(
    `\\b(${months})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`,
    "i"
  ).exec(value);
  if (!dayMonth && !monthDay) return null;

  const monthName = (dayMonth ? dayMonth[2] : monthDay[1]).toLowerCase();
  const month = [
    "january",
    "february",
    "march",
    "april",
    "may",
    "june",
    "july",
    "august",
    "september",
    "october",
    "november",
    "december",
  ].findIndex((name) => name.startsWith(monthName)) + 1;
  const day = Number(dayMonth ? dayMonth[1] : monthDay[2]);
  const today = scheduleDateInTimeZone(new Date(), timeZone);
  if (!today) return null;

  let year = Number(today.slice(0, 4));
  let date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const parsedDate = new Date(`${date}T00:00:00Z`);
  if (
    parsedDate.getUTCFullYear() !== year ||
    parsedDate.getUTCMonth() + 1 !== month ||
    parsedDate.getUTCDate() !== day
  ) {
    return null;
  }
  if (date < today) {
    year += 1;
    date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  return date;
}

function applyExplicitScheduleDate(changeRequest, schedule, payload) {
  if (!/\b(?:start(?:ing)?\s+date|date)\b/i.test(changeRequest)) {
    return { payload, applied: false };
  }
  const timeZone =
    schedule.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const startDate = parseRequestedScheduleDate(changeRequest, timeZone);
  if (!startDate) return { payload, applied: false };

  if (payload.scheduleType === "weekly") {
    return {
      payload: { ...payload, startDate },
      applied: true,
    };
  }

  const startParts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(payload.startAt));
  const startTimeParts = Object.fromEntries(
    startParts
      .filter((part) => ["hour", "minute"].includes(part.type))
      .map((part) => [part.type, part.value])
  );
  if (!startTimeParts.hour || !startTimeParts.minute) {
    return {
      error: "I couldn't read the schedule's current start time. Please try again.",
    };
  }
  const startTime = `${startTimeParts.hour}:${startTimeParts.minute}`;
  const startAt = scheduleLocalDateTimeToIso(startDate, startTime, timeZone);
  const duration =
    new Date(payload.endAt).getTime() - new Date(payload.startAt).getTime();
  if (!startAt || !Number.isFinite(duration) || duration <= 0) {
    return {
      error: "I couldn't apply that date while preserving the schedule duration.",
    };
  }
  return {
    payload: {
      ...payload,
      startAt,
      endAt: new Date(new Date(startAt).getTime() + duration).toISOString(),
    },
    applied: true,
  };
}

function applyExplicitScheduleTimes(changeRequest, schedule, payload) {
  const times = parseRequestedScheduleTimes(changeRequest);
  if (times.length === 0) return { payload, applied: false };

  const changesStart = /\b(?:start|starting|begin|beginning)\b/i.test(
    changeRequest
  );
  const changesEnd = /\b(?:end|ending|finish|finishing)\b/i.test(
    changeRequest
  );
  let startTime = null;
  let endTime = null;
  if (times.length > 1 && changesStart && !changesEnd) {
    startTime = times[times.length - 1].formatted;
  } else if (times.length > 1 && changesEnd && !changesStart) {
    endTime = times[times.length - 1].formatted;
  } else if (times.length > 1) {
    startTime = times[0].formatted;
    endTime = times[times.length - 1].formatted;
  } else if (changesEnd && !changesStart) {
    endTime = times[0].formatted;
  } else {
    startTime = times[0].formatted;
  }

  if (payload.scheduleType === "weekly") {
    const updatedPayload = { ...payload };
    const existingStartMinutes = parseScheduleTime(payload.startTime)
      ?.split(":")
      .reduce((hours, minutes) => Number(hours) * 60 + Number(minutes));
    const existingEndMinutes = parseScheduleTime(payload.endTime)
      ?.split(":")
      .reduce((hours, minutes) => Number(hours) * 60 + Number(minutes));
    if (startTime) {
      updatedPayload.startTime = startTime;
      if (!endTime && existingStartMinutes !== undefined && existingEndMinutes !== undefined) {
        updatedPayload.endTime =
          formatScheduleMinutes(
            existingEndMinutes +
              (times.find((time) => time.formatted === startTime).minutes -
                existingStartMinutes)
          ) || payload.endTime;
      }
    }
    if (endTime) updatedPayload.endTime = endTime;
    return { payload: updatedPayload, applied: true };
  }

  const scheduleDuration =
    new Date(schedule.endAt).getTime() - new Date(schedule.startAt).getTime();
  const parseAtLocalTime = (dateTimeValue, time) => {
    const timeZone =
      schedule.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone;
    const date = scheduleDateInTimeZone(dateTimeValue, timeZone);
    return date
    ? scheduleLocalDateTimeToIso(date, time, timeZone)
    : null;
  };
  const updatedPayload = { ...payload };
  if (startTime) {
    const startAt = parseAtLocalTime(payload.startAt, startTime);
    if (!startAt) {
      return {
        error: "I couldn't apply that time to the schedule date. Please include the date and time you want.",
      };
    }
    updatedPayload.startAt = startAt;
    if (
      !endTime &&
      Number.isFinite(scheduleDuration) &&
      scheduleDuration > 0
    ) {
      updatedPayload.endAt = new Date(
        new Date(startAt).getTime() + scheduleDuration
      ).toISOString();
    }
  }
  if (endTime) {
    const endAt = parseAtLocalTime(payload.endAt, endTime);
    if (!endAt) {
      return {
        error: "I couldn't apply that time to the schedule date. Please include the date and time you want.",
      };
    }
    updatedPayload.endAt = endAt;
  }
  return { payload: updatedPayload, applied: true };
}

function parseScheduleWeekdays(value) {
  const text = value.toLowerCase();
  if (/\bweekdays?\b/.test(text)) {
    return WEEKDAY_OPTIONS.slice(0, 5).map((day) => day.value);
  }
  if (/\bweekends?\b/.test(text)) {
    return WEEKDAY_OPTIONS.slice(5).map((day) => day.value);
  }
  return WEEKDAY_OPTIONS.filter((day) =>
    new RegExp(`\\b(?:${day.value}|${day.label})\\b`, "i").test(value)
  ).map((day) => day.value);
}

function getFollowUpPrompt(text) {
  if (/\b(?:content|caption|headline|title|copy|format)\b/i.test(text)) {
    return "Revise your previous draft to be clearer and more concise for a digital-signage slide.";
  }
  return "Please continue with the next step from your previous answer.";
}

function isDisplayPlaylistAssignmentRequest(text) {
  const normalizedText = text.replace(/[^a-z0-9]+/gi, " ");
  return (
    /\b(?:assign(?:s|ed|ing)?|add|put|set|configure|update|edit|reorder|remove)\b/i.test(
      normalizedText
    ) &&
    /\b(?:displays?|monitors?|screens?)\b/i.test(normalizedText) &&
    !/\bschedule(?:s|d)?\b/i.test(normalizedText)
  );
}

function isDisplayPlaylistEditRequest(text) {
  const normalizedText = text.replace(/[^a-z0-9]+/gi, " ");
  return (
    /\b(?:edit(?:ing)?|reorder|change|adjust|move|remove)\b/i.test(
      normalizedText
    ) &&
    /\b(?:displays?|monitors?|screens?)\b/i.test(normalizedText) &&
    !/\bschedule(?:s|d)?\b/i.test(normalizedText)
  );
}

function isTemplateCreationRequest(text) {
  const mentionsTemplate = /\b(?:templates?|layouts?)\b/i.test(text);
  const asksToCreate =
    /\b(?:creat(?:e|es|ed|ing)|mak(?:e|es|ing)|build(?:s|ing)?|design(?:s|ing)?|generat(?:e|es|ed|ing)|start|new|want|need|help|how|can|could|would)\b/i.test(
      text
    );

  return mentionsTemplate && asksToCreate;
}

function getStoredUserRole() {
  try {
    return JSON.parse(localStorage.getItem("user") || "{}").role || "";
  } catch {
    return "";
  }
}

export default function AISupportBubble() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [templateFlow, setTemplateFlow] = useState(null);
  const [pendingTemplateUse, setPendingTemplateUse] = useState(null);
  const [scheduleFlow, setScheduleFlow] = useState(false);
  const [scheduleStep, setScheduleStep] = useState(null);
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleSaving, setScheduleSaving] = useState(false);
  const [scheduleCancellation, setScheduleCancellation] = useState(null);
  const [scheduleCancellationSaving, setScheduleCancellationSaving] =
    useState(false);
  const [scheduleEdit, setScheduleEdit] = useState(null);
  const [scheduleEditSaving, setScheduleEditSaving] = useState(false);
  const [playlistAssignment, setPlaylistAssignment] = useState(null);
  const [playlistAssignmentSaving, setPlaylistAssignmentSaving] = useState(false);
  const [fallbackChange, setFallbackChange] = useState(null);
  const [fallbackChangeSaving, setFallbackChangeSaving] = useState(false);
  const [scheduleOptions, setScheduleOptions] = useState({
    monitors: [],
    projects: [],
  });
  const [scheduleDraft, setScheduleDraft] = useState(getEmptyScheduleDraft);
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      content: "Hi! I’m your CMS support assistant. How can I help?",
    },
  ]);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading, open]);

  const supportToolsDisabled =
    loading ||
    scheduleLoading ||
    scheduleSaving ||
    scheduleCancellationSaving ||
    scheduleEditSaving ||
    playlistAssignmentSaving ||
    fallbackChangeSaving ||
    scheduleFlow ||
    Boolean(scheduleCancellation) ||
    Boolean(scheduleEdit) ||
    Boolean(playlistAssignment) ||
    Boolean(fallbackChange) ||
    Boolean(templateFlow) ||
    Boolean(pendingTemplateUse);

  const startScheduleFlow = async () => {
    setScheduleLoading(true);
    try {
      const [monitorResponse, projectResponse] = await Promise.all([
        fetch(`${API_BASE_URL}/api/content-scheduler/monitors`, {
          credentials: "include",
          headers: { Accept: "application/json" },
        }),
        fetch(`${API_BASE_URL}/api/content-scheduler/projects`, {
          credentials: "include",
          headers: { Accept: "application/json" },
        }),
      ]);
      const monitorData = await monitorResponse.json();
      const projectData = await projectResponse.json();
      if (!monitorResponse.ok) {
        throw new Error(monitorData?.message || "Unable to load displays.");
      }
      if (!projectResponse.ok) {
        throw new Error(projectData?.message || "Unable to load projects.");
      }

      const monitors = Array.isArray(monitorData.monitors)
        ? monitorData.monitors
        : [];
      const projects = Array.isArray(projectData.projects)
        ? projectData.projects
        : [];
      if (monitors.length === 0 || projects.length === 0) {
        setMessages((current) => [
          ...current,
          {
            role: "assistant",
            content:
              monitors.length === 0
                ? "There are no displays available to schedule."
                : "There are no published projects available to schedule.",
          },
        ]);
        return;
      }

      setScheduleOptions({ monitors, projects });
      setScheduleDraft(getEmptyScheduleDraft());
      setScheduleFlow(true);
      setScheduleStep("display");
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: `Which display should run the schedule? Reply with its name or ID:\n${monitors
            .map((monitor) => `- ${monitor.monitor_name} (ID ${monitor.monitor_id})`)
            .join("\n")}\n\nYou can type "cancel" at any time.`,
        },
      ]);
    } catch (error) {
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: error.message || "Unable to start schedule setup.",
        },
      ]);
    } finally {
      setScheduleLoading(false);
    }
  };

  const handleScheduleReply = (text) => {
    const reply = text.trim();
    const addAssistantMessage = (content) =>
      setMessages((current) => [...current, { role: "assistant", content }]);

    if (/^(?:cancel|stop)(?:\s+schedule)?[.!]?$/i.test(reply)) {
      cancelScheduleFlow();
      return;
    }

    if (scheduleStep === "display") {
      const monitor = findScheduleOption(
        scheduleOptions.monitors,
        reply,
        "monitor_id",
        "monitor_name"
      );
      if (!monitor) {
        addAssistantMessage(
          "I couldn't match that display. Reply with one of the display names or IDs listed above."
        );
        return;
      }

      const projects = scheduleOptions.projects.filter(
        (project) =>
          project.category !== "default" &&
          monitor.monitor_category !== "default" &&
          project.category === monitor.monitor_category
      );
      if (projects.length === 0) {
        addAssistantMessage(
          `There are no published projects compatible with ${monitor.monitor_name}. Please choose another display.`
        );
        return;
      }

      setScheduleDraft((current) => ({
        ...current,
        monitorId: String(monitor.monitor_id),
        projectId: "",
      }));
      setScheduleStep("project");
      addAssistantMessage(
        `Which published project should play on ${monitor.monitor_name}? Reply with its name or ID:\n${projects
          .map((project) => `- ${project.name} (ID ${project.project_id})`)
          .join("\n")}`
      );
      return;
    }

    if (scheduleStep === "project") {
      const monitor = scheduleOptions.monitors.find(
        (option) => String(option.monitor_id) === scheduleDraft.monitorId
      );
      const projects = scheduleOptions.projects.filter(
        (project) =>
          project.category !== "default" &&
          monitor?.monitor_category !== "default" &&
          project.category === monitor?.monitor_category
      );
      const project = findScheduleOption(
        projects,
        reply,
        "project_id",
        "name"
      );
      if (!project) {
        addAssistantMessage(
          "I couldn't match that project to the selected display. Reply with one of the compatible project names or IDs listed above."
        );
        return;
      }

      setScheduleDraft((current) => ({
        ...current,
        projectId: String(project.project_id),
      }));
      setScheduleStep("type");
      addAssistantMessage(
        "Should this schedule run once or repeat weekly? Reply with \"once\" or \"weekly\"."
      );
      return;
    }

    if (scheduleStep === "type") {
      const isWeekly = /\b(?:weekly|every week|each week|repeat weekly)\b/i.test(
        reply
      );
      const isOnce = /\b(?:once|one[\s-]?time|single|one[\s-]?off)\b/i.test(
        reply
      );
      if (isWeekly === isOnce) {
        addAssistantMessage(
          "Please choose one schedule type: \"once\" or \"weekly\"."
        );
        return;
      }

      const nextDraft = {
        ...scheduleDraft,
        scheduleType: isWeekly ? "weekly" : "once",
      };
      setScheduleDraft(nextDraft);
      if (isWeekly) {
        setScheduleStep("weeklyDate");
        addAssistantMessage(
          "What is the first date this weekly schedule should run? Use DD/MM/YYYY (day/month/year), for example 12/12/2026 or 12 Dec 2026."
        );
      } else {
        setScheduleStep("onceStart");
        addAssistantMessage(
          `When should it start? Use day-month-year, for example 12 Dec 2026 at 10 am. You can also use DD/MM/YYYY HH:mm. Times use ${nextDraft.timeZone}.`
        );
      }
      return;
    }

    if (scheduleStep === "onceStart") {
      const startAt = parseLocalScheduleDateTime(reply);
      if (!startAt) {
        addAssistantMessage(
          `Please include a valid day-month-year date and time, such as 12 Dec 2026 at 10 am or 12/12/2026 10:00. Times use ${scheduleDraft.timeZone}.`
        );
        return;
      }
      const nextDraft = { ...scheduleDraft, startAt };
      setScheduleDraft(nextDraft);
      setScheduleStep("onceEnd");
      addAssistantMessage(
        `When should it end? Use day-month-year, for example 12 Dec 2026 at 11 am. You can also use DD/MM/YYYY HH:mm. Times use ${nextDraft.timeZone}.`
      );
      return;
    }

    if (scheduleStep === "onceEnd") {
      const endAt = parseLocalScheduleDateTime(reply);
      if (!endAt || new Date(endAt) <= new Date(scheduleDraft.startAt)) {
        addAssistantMessage(
          "Please enter a valid end date and time after the start time, such as 12 Dec 2026 at 11 am or 12/12/2026 11:00."
        );
        return;
      }
      submitSchedule({ ...scheduleDraft, endAt });
      return;
    }

    if (scheduleStep === "weeklyDate") {
      const startDate = parseScheduleDate(reply);
      if (!startDate) {
        addAssistantMessage(
          "Please enter a valid first occurrence date as DD/MM/YYYY (day/month/year), for example 12/12/2026 or 12 Dec 2026."
        );
        return;
      }
      setScheduleDraft((current) => ({ ...current, startDate }));
      setScheduleStep("weeklyStart");
      addAssistantMessage(
        `What time should the schedule start? Use 24-hour HH:mm in ${scheduleDraft.timeZone}.`
      );
      return;
    }

    if (scheduleStep === "weeklyStart") {
      const startTime = parseScheduleTime(reply);
      if (!startTime) {
        addAssistantMessage(
          "Please enter a valid start time using 24-hour HH:mm, for example 09:00."
        );
        return;
      }
      setScheduleDraft((current) => ({ ...current, startTime }));
      setScheduleStep("weeklyEnd");
      addAssistantMessage(
        "What time should the schedule end? Use 24-hour HH:mm."
      );
      return;
    }

    if (scheduleStep === "weeklyEnd") {
      const endTime = parseScheduleTime(reply);
      if (!endTime || endTime <= scheduleDraft.startTime) {
        addAssistantMessage(
          "Please enter an end time after the start time, using 24-hour HH:mm."
        );
        return;
      }
      setScheduleDraft((current) => ({ ...current, endTime }));
      setScheduleStep("weeklyDays");
      addAssistantMessage(
        "Which days should it repeat? List weekdays such as Mon, Wed, Fri, or say \"weekdays\" or \"weekends\"."
      );
      return;
    }

    if (scheduleStep === "weeklyDays") {
      const repeatDays = parseScheduleWeekdays(reply);
      if (repeatDays.length === 0) {
        addAssistantMessage(
          "I couldn't find any weekdays in that answer. List days such as Mon, Wed, Fri, or say \"weekdays\" or \"weekends\"."
        );
        return;
      }
      submitSchedule({ ...scheduleDraft, repeatDays });
    }
  };

  const submitSchedule = async (draft) => {
    if (scheduleSaving) return;

    const payload = {
      monitorId: Number(draft.monitorId),
      projectId: Number(draft.projectId),
      notes: draft.notes.trim(),
    };

    if (draft.scheduleType === "weekly") {
      payload.scheduleType = "weekly";
      payload.startDate = draft.startDate;
      payload.startTime = draft.startTime;
      payload.endTime = draft.endTime;
      payload.repeatDays = draft.repeatDays;
      payload.timeZone = draft.timeZone;
    } else {
      payload.startAt = draft.startAt;
      payload.endAt = draft.endAt;
    }

    setScheduleSaving(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/admin/schedules`, {
        method: "POST",
        credentials: "include",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.message || "Unable to create the schedule.");
      }

      const monitor = scheduleOptions.monitors.find(
        (option) => String(option.monitor_id) === draft.monitorId
      );
      const project = scheduleOptions.projects.find(
        (option) => String(option.project_id) === draft.projectId
      );
      setScheduleFlow(false);
      setScheduleStep(null);
      setScheduleDraft(getEmptyScheduleDraft());
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: `Schedule created for ${monitor?.monitor_name || "the selected display"} using ${project?.name || "the selected project"}.`,
          tool: { label: "Schedule created" },
        },
      ]);
    } catch (error) {
      setScheduleFlow(false);
      setScheduleStep(null);
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: `I couldn't confirm that the schedule was created. ${error.message || "Please check the schedule list before retrying."}`,
        },
      ]);
    } finally {
      setScheduleSaving(false);
    }
  };

  const cancelScheduleFlow = () => {
    setScheduleFlow(false);
    setScheduleStep(null);
    setMessages((current) => [
      ...current,
      {
        role: "assistant",
        content: "Schedule setup cancelled. Nothing was created.",
      },
    ]);
  };

  const handleScheduleCancellationReply = (text) => {
    const reply = text.trim();

    if (/^(?:cancel|stop|no|never mind)[.!]?$/i.test(reply)) {
      setScheduleCancellation(null);
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: "Schedule cancellation cancelled. Nothing was changed.",
        },
      ]);
      return;
    }

    const schedules = scheduleCancellation?.schedules || [];
    const matches = findScheduleFromList(schedules, reply);

    if (matches.length !== 1) {
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content:
            matches.length > 1
              ? "That matches more than one schedule. Reply with its list number or # followed by its schedule ID."
              : "I couldn't match that schedule. Reply with one of the list numbers or # followed by a schedule ID shown above.",
        },
      ]);
      return;
    }

    const schedule = matches[0];
    const recurrence = schedule.repeatDays?.length
      ? `; weekly on ${schedule.repeatDays.join(", ")}`
      : "";
    setScheduleCancellation({ step: "confirm", schedule });
    setMessages((current) => [
      ...current,
      {
        role: "assistant",
        content: `You selected schedule ID ${schedule.scheduleId}: ${schedule.project} on ${schedule.display}, ${schedule.start} to ${schedule.end} (${schedule.status}${recurrence}; ${schedule.timeZone}). Is this the schedule you want to cancel?`,
        confirmation: "cancel-schedule",
      },
    ]);
  };

  const cancelScheduleCancellation = () => {
    if (scheduleCancellationSaving) return;
    setScheduleCancellation(null);
    setMessages((current) => [
      ...current,
      {
        role: "assistant",
        content: "Schedule cancellation cancelled. Nothing was changed.",
      },
    ]);
  };

  const handleScheduleEditReply = (text) => {
    const reply = text.trim();
    if (/^(?:cancel|stop|never mind)[.!]?$/i.test(reply)) {
      setScheduleEdit(null);
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: "Schedule editing cancelled. No changes were made.",
        },
      ]);
      return;
    }

    const schedules = scheduleEdit?.schedules || [];
    const matches = findScheduleFromList(schedules, reply);
    if (matches.length !== 1) {
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content:
            matches.length > 1
              ? "That matches more than one schedule. Reply with its list number or # followed by its schedule ID."
              : "I couldn't match that schedule. Reply with one of the list numbers or # followed by a schedule ID shown above.",
        },
      ]);
      return;
    }

    const schedule = matches[0];
    setScheduleEdit({
      step: "request",
      schedule,
      changeRequest: "",
    });
    setMessages((current) => [
      ...current,
      {
        role: "assistant",
        content: `What would you like to change in schedule ID ${schedule.scheduleId} (${schedule.project} on ${schedule.display})? Describe the change to its display, project, date/time, repeat pattern, or notes.`,
      },
    ]);
  };

  const confirmScheduleEditProposal = () => {
    if (scheduleEdit?.step !== "moreChanges") return;
    setScheduleEdit({ ...scheduleEdit, step: "confirm" });
    setMessages((current) => [
      ...current,
      {
        role: "assistant",
        content: `Here is the validated schedule update:\n${scheduleEdit.summary}\n\nDo you want to save these changes?`,
        confirmation: "edit-schedule",
      },
    ]);
  };

  const handleAdditionalScheduleEditReply = (text) => {
    const reply = text.trim();
    if (/^(?:cancel|stop|never mind)[.!]?$/i.test(reply)) {
      discardScheduleEdit();
      return;
    }
    if (
      /^(?:no|no thanks|nope|no more(?: changes)?|no other changes?|that's all|thats all|that's it|thats it|done|nothing else(?: to change)?|nothing more|all good|that's everything)(?:[,. ]+(?:that's all|thats all|that's it|thats it|no more(?: changes)?|no other changes?|nothing else|nothing more|thanks))?[.! ]*$/i.test(
        reply
      )
    ) {
      confirmScheduleEditProposal();
      return;
    }
    if (/^(?:yes|yes please|yep|yeah|sure|another change)[.! ]*$/i.test(reply)) {
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: "What other change would you like to add?",
        },
      ]);
      return;
    }
    proposeScheduleEdit(reply);
  };

  const proposeScheduleEdit = async (text) => {
    const reply = text.trim();
    if (/^(?:cancel|stop|never mind)[.!]?$/i.test(reply)) {
      setScheduleEdit(null);
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: "Schedule editing cancelled. No changes were made.",
        },
      ]);
      return;
    }

    const { schedule } = scheduleEdit;
    const changeRequest = [scheduleEdit.changeRequest, reply]
      .filter(Boolean)
      .join("\n");
    setScheduleEdit({
      ...scheduleEdit,
      step: "request",
      changeRequest,
    });
    setScheduleEditSaving(true);
    try {
      const proposalResponse = await fetch(
        `${API_BASE_URL}/ai-support/schedules/${schedule.scheduleId}/propose-edit`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            changeRequest,
            timeZone: schedule.timeZone,
          }),
        }
      );
      const proposalData = await proposalResponse.json();
      if (!proposalResponse.ok) {
        throw new Error(
          proposalData?.message || "Unable to interpret the requested changes."
        );
      }

      const candidatePayload = {
        ...(proposalData.payload || {}),
        ...(proposalData.clarification ? scheduleEdit.payload || {} : {}),
        ...(proposalData.appliedChanges || {}),
      };

      const datedProposal = applyExplicitScheduleDate(
        changeRequest,
        schedule,
        candidatePayload
      );
      if (datedProposal.error) {
        throw new Error(datedProposal.error);
      }
      const timedProposal = applyExplicitScheduleTimes(
        changeRequest,
        schedule,
        datedProposal.payload
      );
      if (timedProposal.error) {
        throw new Error(timedProposal.error);
      }

      if (
        proposalData.clarification &&
        !datedProposal.applied &&
        !timedProposal.applied &&
        !Object.keys(proposalData.appliedChanges || {}).length
      ) {
        setMessages((current) => [
          ...current,
          { role: "assistant", content: proposalData.clarification },
        ]);
        return;
      }

      const validationResponse = await fetch(
        `${API_BASE_URL}/api/admin/schedules/${schedule.scheduleId}/preview`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            ...timedProposal.payload,
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          }),
        }
      );
      const validationData = await validationResponse.json();
      if (!validationResponse.ok) {
        throw new Error(
          validationData?.message ||
            "Those changes are not valid for this schedule."
        );
      }

      setScheduleEdit({
        step: "moreChanges",
        schedule,
        changeRequest,
        payload: validationData.payload,
        summary: validationData.summary,
      });
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: `That change passed schedule validation:\n${validationData.summary}\n\nWould you like to add another change? Tell me what to change, or reply "no" to review and confirm.`,
        },
      ]);
    } catch (error) {
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: `${error.message || "Unable to validate those changes."} Please describe a different or more specific change, or type "cancel".`,
        },
      ]);
    } finally {
      setScheduleEditSaving(false);
    }
  };

  const confirmScheduleEdit = async () => {
    if (scheduleEditSaving || scheduleEdit?.step !== "confirm") return;

    const { schedule, payload } = scheduleEdit;
    setScheduleEditSaving(true);
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/admin/schedules/${schedule.scheduleId}`,
        {
          method: "PUT",
          credentials: "include",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        }
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.message || "Unable to update the schedule.");
      }

      setScheduleEdit(null);
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: data.message || "Schedule updated successfully.",
          tool: { label: "Confirmed schedule update" },
        },
      ]);
    } catch (error) {
      setScheduleEdit(null);
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: `${error.message || "Unable to update the schedule."} Check the Content Scheduler for its current state.`,
        },
      ]);
    } finally {
      setScheduleEditSaving(false);
    }
  };

  const discardScheduleEdit = () => {
    if (scheduleEditSaving) return;
    setScheduleEdit(null);
    setMessages((current) => [
      ...current,
      {
        role: "assistant",
        content: "Schedule edit discarded. No changes were made.",
      },
    ]);
  };

  const finalizePlaylistProposal = (assignment) => {
    const pageTimings = getPlaylistTimingSummary(assignment.proposal.items);
    const summary = pageTimings
      ? `${assignment.summary}\n\nPage timings:\n${pageTimings}`
      : assignment.summary;
    const confirmation = { ...assignment, step: "confirm", summary };
    setPlaylistAssignment(confirmation);
    setMessages((current) => [
      ...current,
      {
        role: "assistant",
        content: `Please confirm this Display Manager change:\n${summary}`,
        confirmation: "display-playlist",
      },
    ]);
  };

  const askPlaylistTimingOrConfirm = (assignment) => {
    if (getPlaylistPageOptions(assignment.proposal.items).length === 0) {
      finalizePlaylistProposal(assignment);
      return;
    }

    setPlaylistAssignment({ ...assignment, step: "timing_offer" });
    setMessages((current) => [
      ...current,
      {
        role: "assistant",
        content: `Here's the playlist I prepared:\n${assignment.summary}\n\nEach page is 10 seconds by default. Would you like to change the timing for any page? Reply yes or no.`,
      },
    ]);
  };

  const handlePlaylistConflictReply = (text) => {
    const reply = text.trim();
    if (playlistAssignment.step === "replace_or_add") {
      if (/\b(?:replace|overwrite|start fresh)\b/i.test(reply)) {
        askPlaylistTimingOrConfirm({
          ...playlistAssignment,
          mode: "assign",
        });
        return;
      }
      if (/\b(?:add|append|keep existing)\b/i.test(reply)) {
        const existingIds = new Set(
          playlistAssignment.playlistConflict.items.map((item) =>
            Number(item.projectId)
          )
        );
        const combinedItems = [
          ...playlistAssignment.playlistConflict.items,
          ...playlistAssignment.proposal.items.filter(
            (item) => !existingIds.has(Number(item.projectId))
          ),
        ];
        setPlaylistAssignment({
          ...playlistAssignment,
          step: "add_order",
          combinedItems,
        });
        setMessages((current) => [
          ...current,
          {
            role: "assistant",
            content: `What order should the full playlist play in? Include every project once, from first to last. Reply with project names or IDs:\n${combinedItems
              .map(
                (item, index) =>
                  `${index + 1}. ${getPlaylistProjectName(item)} (ID ${item.projectId})`
              )
              .join("\n")}`,
          },
        ]);
        return;
      }
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content:
            'Would you like to "replace" the current playlist or "add" the new project(s) to it?',
        },
      ]);
      return;
    }

    if (playlistAssignment.step !== "add_order") return;
    const orderedItems = getPlaylistOrderFromReply(
      reply,
      playlistAssignment.combinedItems
    );
    if (!orderedItems) {
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content:
            "Please list every project exactly once in the order you want, using the names or IDs shown above.",
        },
      ]);
      return;
    }

    const existingIds = new Set(
      playlistAssignment.playlistConflict.items.map((item) =>
        Number(item.projectId)
      )
    );
    const hasNewProjects = orderedItems.some(
      (item) => !existingIds.has(Number(item.projectId))
    );
    const summary = `Display ${playlistAssignment.playlistConflict.displayName} will play:\n${orderedItems
      .map(
        (item, index) =>
          `${index + 1}. ${getPlaylistProjectName(item)}`
      )
      .join("\n")}\n\n${
        hasNewProjects
          ? "The new project(s) will be added to the existing playlist."
          : "The requested project(s) were already assigned; no duplicates will be added."
      }`;
    askPlaylistTimingOrConfirm({
      ...playlistAssignment,
      mode: "update",
      proposal: {
        ...playlistAssignment.proposal,
        items: orderedItems,
      },
      summary,
    });
  };

  const handlePlaylistTimingReply = (text) => {
    const reply = text.trim();
    const finishTiming = /^(?:no|nope|done|finished|that'?s all|that is all)[.!]?$/i.test(
      reply
    );

    if (playlistAssignment.step === "timing_offer") {
      if (finishTiming) {
        finalizePlaylistProposal(playlistAssignment);
        return;
      }
      if (/^(?:yes|yeah|yep|sure|change|edit)[.!]?$/i.test(reply)) {
        const pages = getPlaylistPageOptions(
          playlistAssignment.proposal.items
        );
        if (pages.length === 0) {
          finalizePlaylistProposal(playlistAssignment);
          return;
        }
        setPlaylistAssignment({ ...playlistAssignment, step: "timing_edit" });
        setMessages((current) => [
          ...current,
          {
            role: "assistant",
            content: `Which page timing would you like to change? Each page defaults to 10 seconds. Reply with a project, page number, and new duration (for example, "Water Project page 2 to 15 seconds"). You can change multiple pages, then say "done".\n\n${pages
              .map(
                (page) =>
                  `- ${page.projectName}, page ${page.pageOrder} (${page.pageName}): ${page.durationSeconds} seconds`
              )
              .join("\n")}`,
          },
        ]);
        return;
      }
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content:
            "Would you like to change any page timing? Reply yes or no. Each page defaults to 10 seconds.",
        },
      ]);
      return;
    }

    if (playlistAssignment.step !== "timing_edit") return;
    if (finishTiming) {
      finalizePlaylistProposal(playlistAssignment);
      return;
    }

    const pages = getPlaylistPageOptions(playlistAssignment.proposal.items);
    const normalizedReply = normalizeScheduleChoice(reply);
    const projectMatches = pages
      .map((page) => page.projectName)
      .filter(
        (name, index, names) =>
          names.indexOf(name) === index &&
          normalizedReply.includes(normalizeScheduleChoice(name))
      )
      .sort((left, right) => right.length - left.length);
    const projectName = projectMatches[0];
    const pageNumber = /\b(?:page|slide)\s*(\d+)\b/i.exec(reply);
    const requestedDuration =
      /\b(\d+)\s*(?:seconds?|secs?|s)\b/i.exec(reply);

    if (!projectName || !pageNumber || !requestedDuration) {
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content:
            "Please include the project name, page number, and new duration in seconds (for example, \"Water Project page 2 to 15 seconds\"). Say \"done\" when finished.",
        },
      ]);
      return;
    }

    const durationSeconds = Number(requestedDuration[1]);
    if (!Number.isInteger(durationSeconds) || durationSeconds < 1 || durationSeconds > 86400) {
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: "Enter a page duration between 1 and 86400 seconds, or say \"done\".",
        },
      ]);
      return;
    }

    const pageOrder = Number(pageNumber[1]);
    const matchedPage = pages.find(
      (page) =>
        page.projectName === projectName && page.pageOrder === pageOrder
    );
    if (!matchedPage) {
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: `I couldn't find page ${pageOrder} in ${projectName}. Choose a page from the list above, or say "done".`,
        },
      ]);
      return;
    }

    const updatedItems = playlistAssignment.proposal.items.map((item) =>
      Number(item.projectId) !== matchedPage.projectId
        ? item
        : {
            ...item,
            pages: item.pages.map((page) =>
              Number(page.pageOrder) === pageOrder
                ? { ...page, durationSeconds }
                : page
            ),
          }
    );
    setPlaylistAssignment({
      ...playlistAssignment,
      proposal: {
        ...playlistAssignment.proposal,
        items: updatedItems,
      },
    });
    setMessages((current) => [
      ...current,
      {
        role: "assistant",
        content: `Set ${projectName}, page ${pageOrder} to ${durationSeconds} seconds. You can change another page or say "done" to review the playlist.`,
      },
    ]);
  };

  const proposePlaylistAssignment = async (request, options = {}) => {
    setPlaylistAssignmentSaving(true);
    try {
      const response = await fetch(
        `${API_BASE_URL}/ai-support/display-playlists/propose`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ request, ...options }),
        }
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(
          data?.message || "Unable to prepare the display assignment."
        );
      }

      if (data.currentPlaylist) {
        setPlaylistAssignment({
          step: "edit_request",
          request,
          monitorId: data.currentPlaylist.monitorId,
          action: data.action || null,
        });
        setMessages((current) => [
          ...current,
          { role: "assistant", content: data.clarification },
        ]);
        return;
      }

      if (data.clarification) {
        setPlaylistAssignment({
          step: "clarify",
          request,
          clarificationType: data.clarificationType || null,
          mode: options.mode,
          monitorId: options.monitorId,
          change: options.change,
          action: data.action || options.action,
        });
        setMessages((current) => [
          ...current,
          { role: "assistant", content: data.clarification },
        ]);
        return;
      }

      if (!data.proposal || !Array.isArray(data.proposal.items)) {
        throw new Error("The assistant returned an invalid playlist proposal.");
      }
      const proposal = {
        ...data.proposal,
        items: data.proposal.items.map((item) => ({
          ...item,
          pages: Array.isArray(item.pages)
            ? item.pages.map((page) => ({
                ...page,
                durationSeconds: Number(page.durationSeconds) || 10,
              }))
            : [],
        })),
      };
      const assignment = {
        step: "timing_offer",
        proposal,
        summary: data.summary,
        mode: data.mode || options.mode,
      };
      if (data.playlistConflict) {
        setPlaylistAssignment({
          ...assignment,
          step: "replace_or_add",
          playlistConflict: data.playlistConflict,
        });
        setMessages((current) => [
          ...current,
          {
            role: "assistant",
            content: `There is already a playlist on ${data.playlistConflict.displayName}:\n${data.playlistConflict.items
              .map(
                (item, index) =>
                  `${index + 1}. ${getPlaylistProjectName(item)}`
              )
              .join("\n")}\n\nWould you like to replace it with the requested project(s), or add the new project(s) to the current playlist?`,
          },
        ]);
      } else {
        askPlaylistTimingOrConfirm(assignment);
      }
    } catch (error) {
      setPlaylistAssignment(null);
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: error.message || "Unable to prepare the display assignment.",
        },
      ]);
    } finally {
      setPlaylistAssignmentSaving(false);
    }
  };

  const confirmPlaylistAssignment = async () => {
    if (playlistAssignmentSaving || playlistAssignment?.step !== "confirm") {
      return;
    }
    const { proposal } = playlistAssignment;
    setPlaylistAssignmentSaving(true);
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/monitors/${proposal.monitorId}/playlist`,
        {
          method: "PUT",
          credentials: "include",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ items: proposal.items }),
        }
      );
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data?.message || "Unable to save the display playlist.");
      }
      setPlaylistAssignment(null);
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: data.message || "Display playlist updated successfully.",
          tool: { label: "Confirmed Display Manager update" },
        },
      ]);
    } catch (error) {
      setPlaylistAssignment(null);
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: `${error.message || "Unable to save the display playlist."} Check Display Manager before retrying.`,
        },
      ]);
    } finally {
      setPlaylistAssignmentSaving(false);
    }
  };

  const cancelPlaylistAssignment = () => {
    if (playlistAssignmentSaving) return;
    setPlaylistAssignment(null);
    setMessages((current) => [
      ...current,
      {
        role: "assistant",
        content: "Display playlist update cancelled. Nothing was changed.",
      },
    ]);
  };

  const proposeFallbackChange = async (request) => {
    setFallbackChangeSaving(true);
    try {
      const response = await fetch(
        `${API_BASE_URL}/ai-support/display-fallback/propose`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ request }),
        }
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.message || "Unable to prepare the fallback project change.");
      }

      if (data.clarification) {
        setFallbackChange({ step: "clarify", request });
        setMessages((current) => [
          ...current,
          { role: "assistant", content: data.clarification },
        ]);
        return;
      }

      if (data.message) {
        setFallbackChange(null);
        setMessages((current) => [
          ...current,
          { role: "assistant", content: data.message },
        ]);
        return;
      }

      const proposal = data.proposal;
      if (!proposal || !Number.isInteger(Number(proposal.projectId)) || !proposal.projectName) {
        throw new Error("The assistant returned an invalid fallback proposal.");
      }

      setFallbackChange({ step: "confirm", proposal });
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: data.summary || `Change the fallback project to ${proposal.projectName}?`,
          confirmation: "display-fallback",
        },
      ]);
    } catch (error) {
      setFallbackChange(null);
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: error.message || "Unable to prepare the fallback project change.",
        },
      ]);
    } finally {
      setFallbackChangeSaving(false);
    }
  };

  const confirmFallbackChange = async () => {
    if (fallbackChangeSaving || fallbackChange?.step !== "confirm") return;
    setFallbackChangeSaving(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/admin/display-fallback`, {
        method: "PUT",
        credentials: "include",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ projectId: fallbackChange.proposal.projectId }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data?.message || "Unable to save the fallback project.");
      }

      setFallbackChange(null);
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: data.message || "Fallback project changed successfully.",
          tool: { label: "Confirmed fallback project change" },
        },
      ]);
    } catch (error) {
      setFallbackChange(null);
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: `${error.message || "Unable to change the fallback project."} Check Display Manager before retrying.`,
        },
      ]);
    } finally {
      setFallbackChangeSaving(false);
    }
  };

  const cancelFallbackChange = () => {
    if (fallbackChangeSaving) return;
    setFallbackChange(null);
    setMessages((current) => [
      ...current,
      {
        role: "assistant",
        content: "Fallback project change cancelled. Nothing was changed.",
      },
    ]);
  };

  const confirmScheduleCancellation = async () => {
    if (
      scheduleCancellationSaving ||
      scheduleCancellation?.step !== "confirm"
    ) {
      return;
    }

    const { schedule } = scheduleCancellation;
    setScheduleCancellationSaving(true);
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/admin/schedules/${schedule.scheduleId}/cancel`,
        {
          method: "POST",
          credentials: "include",
          headers: { Accept: "application/json" },
        }
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.message || "Unable to cancel the schedule.");
      }

      setScheduleCancellation(null);
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: data.message || "Schedule cancelled.",
          tool: { label: "Confirmed schedule cancellation" },
        },
      ]);
    } catch (error) {
      setScheduleCancellation(null);
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content:
            error.message ||
            "I couldn't confirm whether the schedule was cancelled. Check the Content Scheduler before retrying.",
        },
      ]);
    } finally {
      setScheduleCancellationSaving(false);
    }
  };

  const sendMessage = async (event) => {
    event.preventDefault();
    const text = input.trim();
    if (
      !text ||
      loading ||
      scheduleSaving ||
      scheduleEditSaving ||
      playlistAssignmentSaving ||
      fallbackChangeSaving
    ) {
      return;
    }

    const nextMessages = [...messages, { role: "user", content: text }];
    setMessages(nextMessages);
    setInput("");

    if (scheduleFlow) {
      handleScheduleReply(text);
      return;
    }

    if (scheduleCancellation?.step === "select") {
      handleScheduleCancellationReply(text);
      return;
    }

    if (scheduleEdit?.step === "select") {
      handleScheduleEditReply(text);
      return;
    }

    if (scheduleEdit?.step === "request") {
      proposeScheduleEdit(text);
      return;
    }

    if (scheduleEdit?.step === "moreChanges") {
      handleAdditionalScheduleEditReply(text);
      return;
    }

    if (fallbackChange?.step === "clarify") {
      if (/^(?:cancel|stop|never mind)[.!]?$/i.test(text)) {
        cancelFallbackChange();
        return;
      }
      proposeFallbackChange(`${fallbackChange.request}\n${text}`);
      return;
    }

    if (
      playlistAssignment?.step === "timing_offer" ||
      playlistAssignment?.step === "timing_edit"
    ) {
      if (/^(?:cancel|stop|never mind)[.!]?$/i.test(text)) {
        cancelPlaylistAssignment();
        return;
      }
      handlePlaylistTimingReply(text);
      return;
    }

    if (
      playlistAssignment?.step === "replace_or_add" ||
      playlistAssignment?.step === "add_order"
    ) {
      if (/^(?:cancel|stop|never mind)[.!]?$/i.test(text)) {
        cancelPlaylistAssignment();
        return;
      }
      handlePlaylistConflictReply(text);
      return;
    }

    if (playlistAssignment?.step === "clarify") {
      if (/^(?:cancel|stop|never mind)[.!]?$/i.test(text)) {
        cancelPlaylistAssignment();
        return;
      }
      if (playlistAssignment.mode === "edit") {
        proposePlaylistAssignment(
          `${playlistAssignment.request}\n${text}`,
          { mode: "edit" }
        );
        return;
      }
      if (
        playlistAssignment.mode === "reorder" ||
        playlistAssignment.mode === "update"
      ) {
        proposePlaylistAssignment(
          `${playlistAssignment.request}\n${text}`,
          {
            mode: playlistAssignment.mode,
            monitorId: playlistAssignment.monitorId,
            change: `${playlistAssignment.change || ""}\n${text}`.trim(),
            ...(playlistAssignment.action
              ? { action: playlistAssignment.action }
              : {}),
          }
        );
        return;
      }
      const clarificationReply =
        playlistAssignment.clarificationType === "project_order"
          ? `${text} first`
          : text;
      proposePlaylistAssignment(
        `${playlistAssignment.request}\n${clarificationReply}`
      );
      return;
    }

    if (playlistAssignment?.step === "edit_request") {
      if (/^(?:cancel|stop|never mind)[.!]?$/i.test(text)) {
        cancelPlaylistAssignment();
        return;
      }
      proposePlaylistAssignment(
        `${playlistAssignment.request}\n${text}`,
        {
          mode: "update",
          monitorId: playlistAssignment.monitorId,
          change: text,
          ...(playlistAssignment.action
            ? { action: playlistAssignment.action }
            : {}),
        }
      );
      return;
    }

    if (isDisplayPlaylistEditRequest(text)) {
      if (getStoredUserRole() !== "admin") {
        setMessages((current) => [
          ...current,
          {
            role: "assistant",
            content: "Only administrators can edit display playlists.",
          },
        ]);
        return;
      }
      proposePlaylistAssignment(text, { mode: "edit" });
      return;
    }

    if (isDisplayPlaylistAssignmentRequest(text)) {
      if (getStoredUserRole() !== "admin") {
        setMessages((current) => [
          ...current,
          {
            role: "assistant",
            content: "Only administrators can assign projects to displays.",
          },
        ]);
        return;
      }
      proposePlaylistAssignment(text);
      return;
    }

    if (!templateFlow && isTemplateCreationRequest(text)) {
      setTemplateFlow({ step: "kind" });
      setMessages([
        ...nextMessages,
        {
          role: "assistant",
          content: "What kind of template would you like to use?",
          choices: TEMPLATE_CHOICES,
        },
      ]);
      return;
    }

    if (templateFlow?.step === "kind") {
      setTemplateFlow({ step: "details", kind: text });
      setMessages([
        ...nextMessages,
        {
          role: "assistant",
          content:
            `Great choice: ${text}. What should the template include? Describe its purpose, key text or sections, preferred colors, and whether you want image or video placeholders.`,
        },
      ]);
      return;
    }

    if (templateFlow?.step === "details") {
      setTemplateFlow({
        step: "confirm",
        kind: templateFlow.kind,
        details: text,
      });
      setMessages([
        ...nextMessages,
        {
          role: "assistant",
          content:
            "This will create and save a shared reusable template. Confirm to continue; nothing is saved if you cancel.",
          confirmation: "create-template",
        },
      ]);
      return;
    }

    if (templateFlow?.step === "confirm") return;

    setLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/ai-support/chat`, {
        method: "POST",
        credentials: "include",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messages: nextMessages,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.message || "Unable to contact the support assistant.");
      }
      if (data.tool?.name === "display_fallback_change_request") {
        await proposeFallbackChange(data.data?.request || text);
        return;
      }
      if (data.tool?.name === "display_playlist_assignment_request") {
        const options =
          data.data?.mode === "edit" ? { mode: "edit" } : {};
        await proposePlaylistAssignment(data.data?.request || text, options);
        return;
      }
      if (data.tool?.name === "schedule_cancellation_options") {
        setScheduleCancellation(
          data.data?.schedules?.length
            ? { step: "select", schedules: data.data.schedules }
            : null
        );
      }
      if (data.tool?.name === "schedule_edit_options") {
        setScheduleEdit(
          data.data?.schedules?.length
            ? { step: "select", schedules: data.data.schedules }
            : null
        );
      }
      setMessages((current) => [
        ...current,
        { role: "assistant", content: data.message, tool: data.tool },
      ]);
      setInput(
        ["schedule_cancellation_options", "schedule_edit_options"].includes(
          data.tool?.name
        )
          ? ""
          : getFollowUpPrompt(text)
      );
    } catch (error) {
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: error.message || "The support assistant is unavailable.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const confirmTemplateCreation = async () => {
    if (loading || templateFlow?.step !== "confirm") return;

    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/templates/ai-generated`, {
        method: "POST",
        credentials: "include",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          kind: templateFlow.kind,
          details: templateFlow.details,
          confirmed: true,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.message || "Unable to create the template.");
      }
      setTemplateFlow(null);
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: data.message,
          template: data.template,
          tool: { label: "Confirmed template creation" },
        },
      ]);
      setInput("Create matching signage content for the template I just made.");
    } catch (error) {
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: error.message || "Unable to create the template.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const cancelTemplateCreation = () => {
    if (loading || templateFlow?.step !== "confirm") return;
    setTemplateFlow(null);
    setMessages((current) => [
      ...current,
      {
        role: "assistant",
        content: "Template creation cancelled. Nothing was saved.",
      },
    ]);
  };

  const confirmTemplateUse = () => {
    if (!pendingTemplateUse) return;
    const template = pendingTemplateUse;
    setPendingTemplateUse(null);
    navigate("/canvas/new", { state: { template } });
  };

  const cancelTemplateUse = () => {
    setPendingTemplateUse(null);
    setMessages((current) => [
      ...current,
      {
        role: "assistant",
        content: "Opening a canvas was cancelled. No changes were made.",
      },
    ]);
  };

  const chooseTemplateKind = (choice) => {
    if (loading) return;
    const nextMessages = [
      ...messages,
      { role: "user", content: choice.label },
      {
        role: "assistant",
        content: `Great choice: ${choice.label}. What should the template include? Describe its purpose, key text or sections, preferred colors, and whether you want image or video placeholders.`,
      },
    ];
    setMessages(nextMessages);
    setTemplateFlow({ step: "details", kind: `${choice.label} (${choice.category})` });
  };

  const handleUseGeneratedTemplate = (template) => {
    const userRole = getStoredUserRole();
    if (userRole === "admin") {
      navigate("/manage-templates");
      return;
    }

    setPendingTemplateUse(template);
    setMessages((current) => [
      ...current,
      {
        role: "assistant",
        content: `Open a new canvas using "${template.name}"? You can review it in the editor before saving.`,
        confirmation: "use-template",
      },
    ]);
  };

  return (
    <div className={`ai-support ${open ? "ai-support--open" : ""}`}>
      {open && (
        <section className="ai-support-panel" aria-label="AI support chat">
          <header className="ai-support-header">
            <div>
              <strong>AI Support</strong>
              <span>CMS assistant</span>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close support chat">
              <HiXMark size={20} />
            </button>
          </header>

          <nav className="ai-support-tools" aria-label="Available AI tools">
            <button
              type="button"
              onClick={startScheduleFlow}
              disabled={supportToolsDisabled}
            >
              Make a schedule
            </button>
            <button
              type="button"
              onClick={() => setInput("Create a template")}
              disabled={supportToolsDisabled}
            >
              Make a template
            </button>
            <button
              type="button"
              onClick={() => setInput(PROMPT_STARTERS.content)}
              disabled={supportToolsDisabled}
            >
              Make content draft
            </button>
            <button
              type="button"
              onClick={() => setInput(PROMPT_STARTERS.format)}
              disabled={supportToolsDisabled}
            >
              Format content
            </button>
            {getStoredUserRole() === "admin" && (
              <>
                <button
                  type="button"
                  onClick={() => setInput("Which screens need attention?")}
                  disabled={supportToolsDisabled}
                >
                  Display status
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setInput("Summarise the admin dashboard and recent project activity.")
                  }
                  disabled={supportToolsDisabled}
                >
                  Dashboard summary
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() =>
                setInput(
                  "Suggest three concise ESG captions for an environmental sustainability project."
                )
              }
              disabled={supportToolsDisabled}
            >
              ESG captions
            </button>
            <button
              type="button"
              onClick={() =>
                setInput("Suggest three short title options for an ESG campaign.")
              }
              disabled={supportToolsDisabled}
            >
              ESG titles
            </button>
          </nav>

          <div className="ai-support-messages" aria-live="polite">
            {messages.map((message, index) => (
              <div
                className={`ai-support-message ai-support-message--${message.role}`}
                key={`${message.role}-${index}`}
              >
                {message.tool?.label && (
                  <span className="ai-support-tool-badge">
                    {message.tool.label}
                    {message.tool.syncedAt &&
                      ` · synced ${new Date(message.tool.syncedAt).toLocaleTimeString()}`}
                  </span>
                )}
                {message.role === "assistant" ? (
                  <AIMessageContent content={message.content} />
                ) : (
                  message.content
                )}
                {message.choices && (
                  <div className="ai-support-choices">
                    {message.choices.map((choice) => (
                      <button
                        key={choice.label}
                        type="button"
                        onClick={() => chooseTemplateKind(choice)}
                        disabled={loading || templateFlow?.step !== "kind"}
                      >
                        {choice.label}
                      </button>
                    ))}
                  </div>
                )}
                {message.confirmation === "create-template" && (
                  <div className="ai-support-confirmation">
                    <button
                      type="button"
                      onClick={confirmTemplateCreation}
                      disabled={loading}
                    >
                      Confirm and create
                    </button>
                    <button
                      type="button"
                      className="ai-support-confirmation-cancel"
                      onClick={cancelTemplateCreation}
                      disabled={loading}
                    >
                      Cancel
                    </button>
                  </div>
                )}
                {message.confirmation === "use-template" && (
                  <div className="ai-support-confirmation">
                    <button
                      type="button"
                      onClick={confirmTemplateUse}
                      disabled={!pendingTemplateUse}
                    >
                      Confirm and open
                    </button>
                    <button
                      type="button"
                      className="ai-support-confirmation-cancel"
                      onClick={cancelTemplateUse}
                      disabled={!pendingTemplateUse}
                    >
                      Cancel
                    </button>
                  </div>
                )}
                {message.confirmation === "cancel-schedule" && (
                  <div className="ai-support-confirmation">
                    <button
                      type="button"
                      onClick={confirmScheduleCancellation}
                      disabled={scheduleCancellationSaving}
                    >
                      Confirm and cancel
                    </button>
                    <button
                      type="button"
                      className="ai-support-confirmation-cancel"
                      onClick={cancelScheduleCancellation}
                      disabled={scheduleCancellationSaving}
                    >
                      Keep schedule
                    </button>
                  </div>
                )}
                {message.confirmation === "edit-schedule" && (
                  <div className="ai-support-confirmation">
                    <button
                      type="button"
                      onClick={confirmScheduleEdit}
                      disabled={scheduleEditSaving}
                    >
                      Confirm and save
                    </button>
                    <button
                      type="button"
                      className="ai-support-confirmation-cancel"
                      onClick={discardScheduleEdit}
                      disabled={scheduleEditSaving}
                    >
                      Discard changes
                    </button>
                  </div>
                )}
                {message.confirmation === "display-playlist" && (
                  <div className="ai-support-confirmation">
                    <button
                      type="button"
                      onClick={confirmPlaylistAssignment}
                      disabled={playlistAssignmentSaving}
                    >
                      {playlistAssignment?.mode === "reorder"
                        ? "Confirm and save order"
                        : playlistAssignment?.mode === "update"
                          ? "Confirm playlist changes"
                          : "Confirm and assign"}
                    </button>
                    <button
                      type="button"
                      className="ai-support-confirmation-cancel"
                      onClick={cancelPlaylistAssignment}
                      disabled={playlistAssignmentSaving}
                    >
                      Cancel
                    </button>
                  </div>
                )}
                {message.confirmation === "display-fallback" && (
                  <div className="ai-support-confirmation">
                    <button
                      type="button"
                      onClick={confirmFallbackChange}
                      disabled={fallbackChangeSaving}
                    >
                      Confirm and change
                    </button>
                    <button
                      type="button"
                      className="ai-support-confirmation-cancel"
                      onClick={cancelFallbackChange}
                      disabled={fallbackChangeSaving}
                    >
                      Cancel
                    </button>
                  </div>
                )}
                {message.template && (
                  <button
                    type="button"
                    className="ai-support-template-action"
                    onClick={() => handleUseGeneratedTemplate(message.template)}
                    disabled={Boolean(pendingTemplateUse)}
                  >
                    {getStoredUserRole() === "admin"
                      ? "View in Manage Templates"
                      : "Use this template"}
                  </button>
                )}
              </div>
            ))}
            {loading && (
              <div className="ai-support-message ai-support-message--assistant ai-support-message--typing">
                Thinking...
              </div>
            )}
            {scheduleLoading && (
              <div className="ai-support-message ai-support-message--assistant ai-support-message--typing">
                Loading display and project options...
              </div>
            )}
            {scheduleSaving && (
              <div className="ai-support-message ai-support-message--assistant ai-support-message--typing">
                Creating schedule...
              </div>
            )}
            {scheduleCancellationSaving && (
              <div className="ai-support-message ai-support-message--assistant ai-support-message--typing">
                Cancelling schedule...
              </div>
            )}
            {scheduleEditSaving && (
              <div className="ai-support-message ai-support-message--assistant ai-support-message--typing">
                Checking schedule changes...
              </div>
            )}
            {playlistAssignmentSaving && (
              <div className="ai-support-message ai-support-message--assistant ai-support-message--typing">
                Preparing display playlist...
              </div>
            )}
            {fallbackChangeSaving && (
              <div className="ai-support-message ai-support-message--assistant ai-support-message--typing">
                Preparing fallback project change...
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <form className="ai-support-form" onSubmit={sendMessage}>
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={
                templateFlow?.step === "kind"
                  ? "Or type a template type..."
                  : templateFlow?.step === "details"
                    ? "Describe your template..."
                    : scheduleFlow
                      ? "Answer the schedule question..."
                      : scheduleCancellation?.step === "select"
                        ? "Enter the schedule number or #ID..."
                        : scheduleEdit?.step === "select"
                          ? "Enter the schedule number or #ID..."
                          : scheduleEdit?.step === "request"
                            ? "Describe the changes you want..."
                            : scheduleEdit?.step === "moreChanges"
                              ? "Add another change or reply no..."
                              : fallbackChange?.step === "clarify"
                                ? "Enter a published Default project name..."
                                : playlistAssignment?.step === "replace_or_add"
                                  ? "Reply replace or add..."
                                  : playlistAssignment?.step === "add_order"
                                    ? "List every project in playback order..."
                                    : playlistAssignment?.step === "timing_offer"
                                      ? "Reply yes or no about page timing..."
                                      : playlistAssignment?.step === "timing_edit"
                                        ? "Name a project, page, and duration..."
                                        : playlistAssignment?.step === "clarify"
                                          ? "Clarify the display or projects..."
                      : "Ask for help..."
              }
              aria-label="Support message"
              maxLength={2000}
              disabled={
                loading ||
                scheduleLoading ||
                scheduleSaving ||
                scheduleCancellationSaving ||
                scheduleEditSaving ||
                playlistAssignmentSaving ||
                fallbackChangeSaving ||
                scheduleCancellation?.step === "confirm" ||
                scheduleEdit?.step === "confirm" ||
                fallbackChange?.step === "confirm" ||
                playlistAssignment?.step === "confirm" ||
                templateFlow?.step === "confirm" ||
                Boolean(pendingTemplateUse)
              }
            />
            <button
              type="submit"
              disabled={
                loading ||
                scheduleLoading ||
                scheduleSaving ||
                scheduleCancellationSaving ||
                scheduleEditSaving ||
                playlistAssignmentSaving ||
                fallbackChangeSaving ||
                scheduleCancellation?.step === "confirm" ||
                scheduleEdit?.step === "confirm" ||
                fallbackChange?.step === "confirm" ||
                playlistAssignment?.step === "confirm" ||
                templateFlow?.step === "confirm" ||
                Boolean(pendingTemplateUse) ||
                !input.trim()
              }
              aria-label="Send message"
            >
              <HiPaperAirplane size={18} />
            </button>
          </form>
        </section>
      )}

      {!open && (
        <button
          type="button"
          className="ai-support-launcher"
          onClick={() => setOpen(true)}
          aria-label="Open AI support chat"
        >
          <HiOutlineChatBubbleLeftRight size={27} />
        </button>
      )}
    </div>
  );
}
