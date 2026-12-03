import { useState } from "react";
import CanvasPreview from "./CanvasPreview";

function CanvasPagePreviewModal({
  pages,
  selectedPageId,
  projectName,
  description,
  category,
  onClose,
}) {
  const [previewPageId, setPreviewPageId] = useState(
    () =>
      pages.find((page) => page.clientId === selectedPageId)?.clientId ||
      pages[0]?.clientId
  );
  const pageIndex = Math.max(
    0,
    pages.findIndex((page) => page.clientId === previewPageId)
  );
  const page = pages[pageIndex];

  if (!page) return null;

  return (
    <div className="preview-overlay" onClick={onClose}>
      <div
        className="preview-modal preview-modal--single"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          className="preview-close"
          onClick={onClose}
          aria-label="Close preview"
        >
          ×
        </button>

        <div className="preview-grid preview-grid--single">
          <div className="preview-grid-item">
            <CanvasPreview
              page={page}
              pageNumber={pageIndex + 1}
              projectName={projectName}
              description={description}
              category={category}
              compact
            />
            <div className="preview-page-navigation" role="group" aria-label="Preview pages">
              <button
                type="button"
                onClick={() => setPreviewPageId(pages[pageIndex - 1]?.clientId)}
                disabled={pageIndex === 0}
                aria-label="Previous preview page"
              >
                Previous
              </button>
              <span aria-live="polite">
                Page {pageIndex + 1} of {pages.length}
              </span>
              <button
                type="button"
                onClick={() => setPreviewPageId(pages[pageIndex + 1]?.clientId)}
                disabled={pageIndex === pages.length - 1}
                aria-label="Next preview page"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default CanvasPagePreviewModal;
