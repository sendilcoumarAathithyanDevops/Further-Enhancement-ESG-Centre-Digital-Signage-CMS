import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import ManageTemplates from "./ManageTemplates";

const mockNavigate = jest.fn();

jest.mock(
  "react-router-dom",
  () => ({
    useLocation: () => ({ state: null }),
    useNavigate: () => mockNavigate,
  }),
  { virtual: true }
);

const template = {
  templateId: 7,
  name: "Community Welcome",
  description: "A reusable welcome layout.",
  category: "social",
  isActive: true,
  pages: [],
};

function jsonResponse(body, ok = true) {
  return {
    ok,
    json: async () => body,
  };
}

describe("ManageTemplates deletion", () => {
  const originalFetch = global.fetch;
  const originalConfirm = window.confirm;

  afterEach(() => {
    global.fetch = originalFetch;
    window.confirm = originalConfirm;
    mockNavigate.mockClear();
    jest.restoreAllMocks();
  });

  it("confirms and removes a template after the API deletes it", async () => {
    global.fetch = jest.fn()
      .mockResolvedValueOnce(jsonResponse({ templates: [template] }))
      .mockResolvedValueOnce(jsonResponse({
        success: true,
        message: "Template deleted successfully.",
      }));
    window.confirm = jest.fn(() => true);

    render(<ManageTemplates />);

    fireEvent.click(await screen.findByRole("button", {
      name: "Delete Community Welcome",
    }));

    expect(window.confirm).toHaveBeenCalledWith(
      'Permanently delete "Community Welcome"? It will no longer be available when creating a canvas.'
    );
    await waitFor(() => {
      expect(global.fetch).toHaveBeenNthCalledWith(
        2,
        "http://localhost:5000/api/templates/admin/7",
        expect.objectContaining({
          method: "DELETE",
          credentials: "include",
        })
      );
    });
    expect(await screen.findByText("Template deleted successfully.")).toBeTruthy();
    expect(screen.queryByText("Community Welcome")).toBeNull();
  });

  it("keeps the template and reports an API deletion error", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    global.fetch = jest.fn()
      .mockResolvedValueOnce(jsonResponse({ templates: [template] }))
      .mockResolvedValueOnce(jsonResponse({
        message: "Unable to delete the template.",
      }, false));
    window.confirm = jest.fn(() => true);

    render(<ManageTemplates />);

    fireEvent.click(await screen.findByRole("button", {
      name: "Delete Community Welcome",
    }));

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Unable to delete the template."
    );
    expect(screen.getByText("Community Welcome")).toBeTruthy();
  });

  it("navigates through every page in a multi-page template preview", async () => {
    const multiPageTemplate = {
      ...template,
      pages: [
        { name: "Introduction", components: [] },
        { name: "Community Projects", components: [] },
      ],
    };
    global.fetch = jest.fn().mockResolvedValueOnce(
      jsonResponse({ templates: [multiPageTemplate] })
    );

    render(<ManageTemplates />);

    expect(await screen.findByText("Page 1 of 2")).toBeTruthy();
    expect(screen.getByLabelText("Preview of Introduction")).toBeTruthy();
    expect(screen.getByRole("button", {
      name: "Previous page of Community Welcome",
    }).disabled).toBe(true);

    fireEvent.click(screen.getByRole("button", {
      name: "Next page of Community Welcome",
    }));

    expect(screen.getByText("Page 2 of 2")).toBeTruthy();
    expect(screen.getByLabelText("Preview of Community Projects")).toBeTruthy();
    expect(screen.getByRole("button", {
      name: "Next page of Community Welcome",
    }).disabled).toBe(true);
  });
});
