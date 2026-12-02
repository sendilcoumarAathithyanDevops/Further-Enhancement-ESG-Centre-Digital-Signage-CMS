import { fireEvent, render, screen } from "@testing-library/react";
import CanvasPagePreviewModal from "./CanvasPagePreviewModal";

jest.mock("./CanvasPreview", () => ({ page, pageNumber }) => (
  <div data-testid="canvas-preview">
    {page.name} - Page {pageNumber}
  </div>
));

const pages = [
  { clientId: "page-1", name: "Welcome" },
  { clientId: "page-2", name: "Projects" },
  { clientId: "page-3", name: "Contact" },
];

describe("CanvasPagePreviewModal", () => {
  it("starts on the selected page and navigates between pages", () => {
    render(
      <CanvasPagePreviewModal
        pages={pages}
        selectedPageId="page-2"
        projectName="Community"
        category="social"
        onClose={jest.fn()}
      />
    );

    expect(screen.getByTestId("canvas-preview").textContent).toBe(
      "Projects - Page 2"
    );
    expect(screen.getByText("Page 2 of 3")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Next preview page" }));
    expect(screen.getByTestId("canvas-preview").textContent).toBe(
      "Contact - Page 3"
    );
    expect(screen.getByRole("button", { name: "Next preview page" }).disabled).toBe(
      true
    );

    fireEvent.click(screen.getByRole("button", { name: "Previous preview page" }));
    expect(screen.getByTestId("canvas-preview").textContent).toBe(
      "Projects - Page 2"
    );
  });
});
