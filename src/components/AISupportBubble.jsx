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
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleSaving, setScheduleSaving] = useState(false);
  const [scheduleError, setScheduleError] = useState("");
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

  const selectedScheduleMonitor = scheduleOptions.monitors.find(
    (monitor) => String(monitor.monitor_id) === scheduleDraft.monitorId
  );
  const compatibleScheduleProjects = scheduleOptions.projects.filter(
    (project) =>
      project.category !== "default" &&
      selectedScheduleMonitor?.monitor_category !== "default" &&
      project.category === selectedScheduleMonitor?.monitor_category
  );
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
    setScheduleError("");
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

      setScheduleOptions({
        monitors: Array.isArray(monitorData.monitors) ? monitorData.monitors : [],
        projects: Array.isArray(projectData) ? projectData : [],
      });
      setScheduleDraft(getEmptyScheduleDraft());
      setScheduleFlow(true);
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content:
            "Choose a display and published project, set the schedule times, and optionally add notes.",
          scheduleForm: true,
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

  const updateScheduleDraft = (field, value) => {
    setScheduleDraft((current) => ({
      ...current,
      [field]: value,
      ...(field === "monitorId" ? { projectId: "" } : {}),
    }));
    setScheduleError("");
  };

  const cancelScheduleFlow = () => {
    setScheduleFlow(false);
    setScheduleError("");
    setMessages((current) =>
      current.map((message) =>
        message.scheduleForm
          ? {
              ...message,
              content: "Schedule setup cancelled.",
              scheduleForm: false,
            }
          : message
      )
    );
  };

  const createSchedule = async (event) => {
    event.preventDefault();
    if (scheduleSaving) return;

    let payload = {
      monitorId: Number(scheduleDraft.monitorId),
      projectId: Number(scheduleDraft.projectId),
      notes: scheduleDraft.notes.trim(),
    };

    if (scheduleDraft.scheduleType === "weekly") {
      if (!scheduleDraft.repeatDays.length) {
        setScheduleError("Choose at least one day for the weekly schedule.");
        return;
      }
      if (scheduleDraft.endTime <= scheduleDraft.startTime) {
        setScheduleError("The end time must be after the start time.");
        return;
      }
      payload = {
        ...payload,
        scheduleType: "weekly",
        startDate: scheduleDraft.startDate,
        startTime: scheduleDraft.startTime,
        endTime: scheduleDraft.endTime,
        repeatDays: scheduleDraft.repeatDays,
        timeZone: scheduleDraft.timeZone,
      };
    } else {
      const startAt = new Date(scheduleDraft.startAt);
      const endAt = new Date(scheduleDraft.endAt);
      if (
        Number.isNaN(startAt.getTime()) ||
        Number.isNaN(endAt.getTime()) ||
        endAt <= startAt
      ) {
        setScheduleError("The end time must be after the start time.");
        return;
      }
      payload = {
        ...payload,
        startAt: startAt.toISOString(),
        endAt: endAt.toISOString(),
      };
    }

    setScheduleSaving(true);
    setScheduleError("");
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
        (option) => String(option.monitor_id) === scheduleDraft.monitorId
      );
      const project = scheduleOptions.projects.find(
        (option) => String(option.project_id) === scheduleDraft.projectId
      );
      setScheduleFlow(false);
      setMessages((current) => [
        ...current.map((message) =>
          message.scheduleForm
            ? {
                ...message,
                content: "Schedule details submitted.",
                scheduleForm: false,
              }
            : message
        ),
        {
          role: "assistant",
          content: `Schedule created for ${monitor?.monitor_name || "the selected display"} using ${project?.name || "the selected project"}.`,
          tool: { label: "Schedule created" },
        },
      ]);
    } catch (error) {
      setScheduleError(error.message || "Unable to create the schedule.");
    } finally {
      setScheduleSaving(false);
    }
  };

  const sendMessage = async (event) => {
    event.preventDefault();
    const text = input.trim();
    if (!text || loading) return;

    const nextMessages = [...messages, { role: "user", content: text }];
    setMessages(nextMessages);
    setInput("");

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
                {message.scheduleForm && scheduleFlow && (
                  <form
                    className="ai-support-schedule-form"
                    onSubmit={createSchedule}
                  >
                    <label>
                      Display
                      <select
                        value={scheduleDraft.monitorId}
                        onChange={(event) =>
                          updateScheduleDraft("monitorId", event.target.value)
                        }
                        required
                        disabled={scheduleSaving}
                      >
                        <option value="">Select a display</option>
                        {scheduleOptions.monitors.map((monitor) => (
                          <option key={monitor.monitor_id} value={monitor.monitor_id}>
                            {monitor.monitor_name}
                          </option>
                        ))}
                      </select>
                      {scheduleOptions.monitors.length === 0 && (
                        <small>No displays are available to schedule.</small>
                      )}
                    </label>
                    <label>
                      Project
                      <select
                        value={scheduleDraft.projectId}
                        onChange={(event) =>
                          updateScheduleDraft("projectId", event.target.value)
                        }
                        required
                        disabled={scheduleSaving || !scheduleDraft.monitorId}
                      >
                        <option value="">Select a project</option>
                        {compatibleScheduleProjects.map((project) => (
                          <option key={project.project_id} value={project.project_id}>
                            {project.name}
                          </option>
                        ))}
                      </select>
                      {scheduleDraft.monitorId &&
                        compatibleScheduleProjects.length === 0 && (
                          <small>
                            No published projects are available for this display category.
                          </small>
                        )}
                    </label>
                    <label className="ai-support-schedule-repeat">
                      <input
                        type="checkbox"
                        checked={scheduleDraft.scheduleType === "weekly"}
                        onChange={(event) =>
                          updateScheduleDraft(
                            "scheduleType",
                            event.target.checked ? "weekly" : "once"
                          )
                        }
                        disabled={scheduleSaving}
                      />
                      Repeat weekly
                    </label>
                    {scheduleDraft.scheduleType === "weekly" ? (
                      <>
                        <label>
                          First occurrence date
                          <input
                            type="date"
                            value={scheduleDraft.startDate}
                            onChange={(event) =>
                              updateScheduleDraft("startDate", event.target.value)
                            }
                            required
                            disabled={scheduleSaving}
                          />
                        </label>
                        <div className="ai-support-schedule-grid">
                          <label>
                            Starts
                            <input
                              type="time"
                              value={scheduleDraft.startTime}
                              onChange={(event) =>
                                updateScheduleDraft("startTime", event.target.value)
                              }
                              required
                              disabled={scheduleSaving}
                            />
                          </label>
                          <label>
                            Ends
                            <input
                              type="time"
                              value={scheduleDraft.endTime}
                              onChange={(event) =>
                                updateScheduleDraft("endTime", event.target.value)
                              }
                              required
                              disabled={scheduleSaving}
                            />
                          </label>
                        </div>
                        <fieldset className="ai-support-schedule-weekdays">
                          <legend>Repeat on</legend>
                          <div>
                            {WEEKDAY_OPTIONS.map((day) => {
                              const selected = scheduleDraft.repeatDays.includes(
                                day.value
                              );
                              return (
                                <button
                                  key={day.value}
                                  type="button"
                                  aria-pressed={selected}
                                  className={selected ? "is-selected" : ""}
                                  onClick={() =>
                                    updateScheduleDraft(
                                      "repeatDays",
                                      selected
                                        ? scheduleDraft.repeatDays.filter(
                                            (value) => value !== day.value
                                          )
                                        : [...scheduleDraft.repeatDays, day.value]
                                    )
                                  }
                                  disabled={scheduleSaving}
                                >
                                  {day.label}
                                </button>
                              );
                            })}
                          </div>
                        </fieldset>
                        <small>
                          Repeats every selected day with no end date. Times use{" "}
                          {scheduleDraft.timeZone}.
                        </small>
                      </>
                    ) : (
                      <div className="ai-support-schedule-grid">
                        <label>
                          Starts
                          <input
                            type="datetime-local"
                            value={scheduleDraft.startAt}
                            onChange={(event) =>
                              updateScheduleDraft("startAt", event.target.value)
                            }
                            required
                            disabled={scheduleSaving}
                          />
                        </label>
                        <label>
                          Ends
                          <input
                            type="datetime-local"
                            value={scheduleDraft.endAt}
                            onChange={(event) =>
                              updateScheduleDraft("endAt", event.target.value)
                            }
                            required
                            disabled={scheduleSaving}
                          />
                        </label>
                      </div>
                    )}
                    <label>
                      Notes <span>(optional)</span>
                      <textarea
                        value={scheduleDraft.notes}
                        onChange={(event) =>
                          updateScheduleDraft("notes", event.target.value)
                        }
                        maxLength={500}
                        rows={2}
                        disabled={scheduleSaving}
                      />
                    </label>
                    {scheduleError && (
                      <p className="ai-support-schedule-error" role="alert">
                        {scheduleError}
                      </p>
                    )}
                    <div className="ai-support-confirmation">
                      <button type="submit" disabled={scheduleSaving}>
                        {scheduleSaving ? "Creating..." : "Create schedule"}
                      </button>
                      <button
                        type="button"
                        className="ai-support-confirmation-cancel"
                        onClick={cancelScheduleFlow}
                        disabled={scheduleSaving}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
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
                    : "Ask for help..."
              }
              aria-label="Support message"
              maxLength={2000}
              disabled={
                loading ||
                scheduleLoading ||
                scheduleFlow ||
                templateFlow?.step === "confirm" ||
                Boolean(pendingTemplateUse)
              }
            />
            <button
              type="submit"
              disabled={
                loading ||
                scheduleLoading ||
                scheduleFlow ||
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
