export function getDisplayState(monitor) {
  const command = monitor.latest_command;
  if (monitor.status === "online") return "online";
  if (monitor.status === "sleeping") return "sleeping";
  if (monitor.status === "updating") return "updating";
  if (
    command?.command_type === "wake_pc" &&
    command.status === "waiting_for_reconnect"
  ) {
    return "waking";
  }
  if (
    command?.command_type === "sleep_pc" &&
    ["sent", "acknowledged", "completed"].includes(command.status)
  ) {
    return "sleeping";
  }
  return "offline";
}
