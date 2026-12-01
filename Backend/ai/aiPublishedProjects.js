const MAX_PUBLISHED_PROJECTS = 50;

function isPublishedProjectsRequest(message) {
  if (typeof message !== "string") return false;

  const mentionsProjects = /\bprojects?\b/i.test(message);
  const mentionsPublishedState = /\b(?:published|live|available)\b/i.test(message);
  const asksForProjectInfo =
    /\b(?:what|which|list|show|tell|find|see|have|are|count|how many)\b/i.test(
      message
    ) || /\b(?:published|live|available)\s+projects?\b/i.test(message);

  return mentionsProjects && mentionsPublishedState && asksForProjectInfo;
}

async function loadPublishedProjects(db) {
  const [rows] = await db.query(`
    SELECT project_id, name, category
    FROM projects
    WHERE is_template = FALSE
      AND status = 'published'
    ORDER BY updated_at DESC, project_id DESC
    LIMIT ${MAX_PUBLISHED_PROJECTS + 1}
  `);
  return rows;
}

function formatPublishedProjects(rows) {
  const projects = rows.slice(0, MAX_PUBLISHED_PROJECTS).map((row) => ({
    projectId: row.project_id,
    name: row.name,
    category: row.category,
  }));
  const truncated = rows.length > MAX_PUBLISHED_PROJECTS;

  if (!projects.length) {
    return {
      message: "There are no published projects available right now.",
      projects,
      truncated,
    };
  }

  const details = projects.map((project) => {
    const name = String(project.name || "Untitled project")
      .replace(/[\r\n`]/g, " ")
      .trim();
    const category = String(project.category || "uncategorized")
      .replace(/[\r\n`]/g, " ")
      .trim();
    return `- \`${name}\` (${category})`;
  });

  return {
    message: `Published projects${truncated ? " (showing the first 50)" : ""}:\n${details.join("\n")}`,
    projects,
    truncated,
  };
}

module.exports = {
  formatPublishedProjects,
  isPublishedProjectsRequest,
  loadPublishedProjects,
};
