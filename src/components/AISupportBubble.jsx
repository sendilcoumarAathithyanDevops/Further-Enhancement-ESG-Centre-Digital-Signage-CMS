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
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value.trim()) ? value.trim() : null;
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
    scheduleFlow ||
    Boolean(templateFlow) ||
    Boolean(pendingTemplateUse);

  const startScheduleFlow = async () => {
    if (getStoredUserRole() !== "admin") {
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content:
            "Only administrators can create content schedules. Please ask an administrator to create this schedule.",
        },
      ]);
      return;
    }

    setScheduleLoading(true);
    try {
      const [monitorResponse, projectResponse] = await Promise.all([
        fetch(`${API_BASE_URL}/api/admin/scheduler/monitors`, {
          credentials: "include",
          headers: { Accept: "application/json" },
        }),
        fetch(`${API_BASE_URL}/api/projects`, {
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
      const projects = Array.isArray(projectData) ? projectData : [];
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

  const sendMessage = async (event) => {
    event.preventDefault();
    const text = input.trim();
    if (!text || loading || scheduleSaving) return;

    const nextMessages = [...messages, { role: "user", content: text }];
    setMessages(nextMessages);
    setInput("");

    if (scheduleFlow) {
      handleScheduleReply(text);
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
      setMessages((current) => [
        ...current,
        { role: "assistant", content: data.message, tool: data.tool },
      ]);
      setInput(getFollowUpPrompt(text));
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
            <button
              type="button"
              onClick={() => setInput("Show me all upcoming content schedules.")}
              disabled={supportToolsDisabled}
            >
              Upcoming schedules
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
                      : "Ask for help..."
              }
              aria-label="Support message"
              maxLength={2000}
              disabled={
                loading ||
                scheduleLoading ||
                scheduleSaving ||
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
