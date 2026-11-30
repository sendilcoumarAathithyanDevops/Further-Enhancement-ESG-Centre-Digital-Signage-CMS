const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  formatPublishedProjects,
  isPublishedProjectsRequest,
  loadPublishedProjects,
} = require("./aiPublishedProjects");

test("recognizes questions about published projects without matching publishing instructions", () => {
  assert.equal(isPublishedProjectsRequest("What projects are published?"), true);
  assert.equal(isPublishedProjectsRequest("List the available projects"), true);
  assert.equal(isPublishedProjectsRequest("How do I publish a project?"), false);
  assert.equal(isPublishedProjectsRequest("Create a new project"), false);
});

test("loads only published, non-template projects with a bounded query", async () => {
  let query = "";
  const expectedRows = [{ project_id: 7 }];
  const db = {
    query: async (sql) => {
      query = sql;
      return [expectedRows];
    },
  };

  assert.equal(await loadPublishedProjects(db), expectedRows);
  assert.match(query, /is_template = FALSE/);
  assert.match(query, /status = 'published'/);
  assert.match(query, /LIMIT 51/);
});

test("formats published project names and categories", () => {
  const result = formatPublishedProjects([
    {
      project_id: 7,
      name: "Water Conservation",
      category: "environmental",
    },
  ]);

  assert.match(result.message, /`Water Conservation` \(environmental\)/);
  assert.equal(result.projects[0].projectId, 7);
  assert.equal(result.truncated, false);
});

test("reports an empty result and indicates when results are truncated", () => {
  assert.equal(
    formatPublishedProjects([]).message,
    "There are no published projects available right now."
  );
  const truncated = formatPublishedProjects(
    Array.from({ length: 51 }, (_, index) => ({
      project_id: index + 1,
      name: `Project ${index + 1}`,
    }))
  );
  assert.equal(truncated.projects.length, 50);
  assert.equal(truncated.truncated, true);
  assert.match(truncated.message, /showing the first 50/);
});
