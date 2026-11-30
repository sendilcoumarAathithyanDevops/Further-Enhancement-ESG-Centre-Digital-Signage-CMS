import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import CanvasCard from "../components/CanvasCard";
import TemplateSelectionModal from "../components/TemplateSelectionModal";
import CollaboratorsModal from "../components/editor/CollaboratorsModal";
import LayoutValidationModal from "../components/editor/LayoutValidationModal";
import { API_BASE_URL } from "../utils/media";
import "./MyCanvas.css";

function getStoredUserRole() {
  try {
    return JSON.parse(localStorage.getItem("user") || "{}").role || "";
  } catch {
    return "";
  }
}

function MyCanvas() {
  const navigate = useNavigate();
  const location = useLocation();
  const isAdmin = getStoredUserRole() === "admin";
  const [projects, setProjects] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [publishingProjectId, setPublishingProjectId] = useState(null);
  const [checkingLayoutProjectId, setCheckingLayoutProjectId] = useState(null);
  const [layoutReview, setLayoutReview] = useState(null);
  const [successMessage, setSuccessMessage] = useState(
    location.state?.successMessage || ""
  );
  const [sharingProjectId, setSharingProjectId] = useState(null);

  const loadProjects = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(`${API_BASE_URL}/api/canvases`, {
        credentials: "include",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to load your canvas projects.");
      }

      setProjects((data.projects || []).filter((project) => isAdmin || project.isOwner));
    } catch (requestError) {
      setError(requestError.message || "Unable to load your canvas projects.");
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  useEffect(() => {
    if (!location.state?.successMessage) return;

    navigate(location.pathname, {
      replace: true,
      state: null,
    });
  }, [location.pathname, location.state, navigate]);

  useEffect(() => {
    const projectId = location.state?.reopenPublishReview;
    if (!projectId) return undefined;

    let active = true;
    setCheckingLayoutProjectId(projectId);
    setError("");

    const restorePublishReview = async () => {
      try {
        const response = await fetch(
          `${API_BASE_URL}/api/canvases/${projectId}/layout-validation`,
          { credentials: "include" }
        );
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Unable to validate this project layout.");
        }

        if (active) {
          setLayoutReview({
            projectId,
            projectName: location.state.projectName || "",
            report: data,
          });
        }
      } catch (requestError) {
        if (active) {
          console.error(requestError);
          setError(requestError.message || "Unable to validate this project layout.");
        }
      } finally {
        if (active) {
          setCheckingLayoutProjectId(null);
          navigate(location.pathname, { replace: true, state: null });
        }
      }
    };

    restorePublishReview();
    return () => {
      active = false;
    };
  }, [location.pathname, location.state, navigate]);

  useEffect(() => {
    if (!successMessage) return undefined;

    const timer = window.setTimeout(() => setSuccessMessage(""), 4500);
    return () => window.clearTimeout(timer);
  }, [successMessage]);

  const handleTemplateSelect = (template) => {
    setIsModalOpen(false);

    navigate("/canvas/new", {
      state: {
        template,
      },
    });
  };

  const publishProject = async (projectId) => {
    if (publishingProjectId === projectId) return;
    setPublishingProjectId(projectId);
    setError("");

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/canvases/${projectId}/publish`,
        {
          method: "POST",
          credentials: "include",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        if (Array.isArray(data.issues)) {
          setLayoutReview({
            projectId,
            projectName:
              projects.find((project) => project.projectId === projectId)?.name || "",
            report: data,
          });
          return;
        }
        throw new Error(data.message || "Failed to publish project.");
      }
      if (data.status !== "published" && data.status !== "draft") {
        throw new Error("The server returned an invalid project status.");
      }

      setProjects((currentProjects) =>
        currentProjects.map((project) =>
          project.projectId === projectId
            ? { ...project, status: data.status }
            : project
        )
      );

      setSuccessMessage(
        data.status === "published"
          ? "Project published successfully!"
          : "Project unpublished successfully!"
      );
      setLayoutReview(null);
    } catch (err) {
      console.error(err);
      setError(err.message || "Failed to update project status.");
    } finally {
      setPublishingProjectId(null);
    }
  };

  const handlePublish = async (projectId) => {
    if (
      publishingProjectId === projectId ||
      checkingLayoutProjectId === projectId
    ) return;
    const project = projects.find((item) => item.projectId === projectId);

    if (project?.status === "published") {
      await publishProject(projectId);
      return;
    }

    setCheckingLayoutProjectId(projectId);
    setError("");
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/canvases/${projectId}/layout-validation`,
        { credentials: "include" }
      );
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to validate this project layout.");
      }

      setLayoutReview({
        projectId,
        projectName: project?.name || "",
        report: data,
      });
    } catch (err) {
      console.error(err);
      setError(err.message || "Unable to validate this project layout.");
    } finally {
      setCheckingLayoutProjectId(null);
    }
  };

  const handlePublishAfterReview = () => {
    if (!layoutReview) return;
    publishProject(layoutReview.projectId);
  };

  const handlePreviewBeforePublish = () => {
    if (!layoutReview) return;
    navigate(`/canvas/view/${layoutReview.projectId}`, {
      state: {
        from: "/canvas",
        returnToPublishReview: true,
        projectName: layoutReview.projectName,
      },
    });
  };

  // =========================
  // DELETE PROJECT ✅ NEW
  // =========================
  const handleDelete = async (projectId) => {
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/canvases/${projectId}`,
        {
          method: "DELETE",
          credentials: "include",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to delete project.");
      }

      // remove from UI instantly (no reload needed)
      setProjects((prev) =>
        prev.filter((p) => p.projectId !== projectId)
      );

      setSuccessMessage("Project deleted successfully!");
    } catch (err) {
      console.error(err);
      setError(err.message);
    }
  };

  return (
    <div className="page my-canvas-page">
      <header className="my-canvas-header">
        <div>
          <span className="my-canvas-eyebrow">
            {isAdmin ? "Administrator workspace" : "Producer workspace"}
          </span>
          <h1>My Canvas</h1>
          <p>
            {isAdmin
              ? "Review and manage all digital signage projects across the ESG Centre."
              : "Create and manage digital signage projects for the ESG Centre."}
          </p>
          <span className="my-canvas-count-pill">
            {projects.length} project{projects.length === 1 ? "" : "s"}
          </span>
        </div>
      </header>

      {successMessage && (
        <div className="canvas-alert canvas-alert--success" role="status">
          {successMessage}
        </div>
      )}

      {error && (
        <div className="canvas-alert canvas-alert--error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={loadProjects}>
            Try again
          </button>
        </div>
      )}

      <section className="my-canvas-panel">
        <div className="my-canvas-panel__heading">
          <div>
            <span>Your library</span>
            <h2>Canvas Projects</h2>
          </div>
        </div>

        <div className="canvas-gallery" aria-label="Canvas projects">
          <button
            type="button"
            className="add-canvas-card"
            onClick={() => setIsModalOpen(true)}
          >
            <span className="add-canvas-card__preview" aria-hidden="true">
              <span className="add-canvas-card__plus">+</span>
            </span>
            <span className="add-canvas-card__label">Add New Canvas</span>
            <span className="add-canvas-card__hint">Choose a template to get started</span>
          </button>

          {!loading &&
            projects.map((project) => (
              <CanvasCard
                key={project.projectId}
                project={project}
                onView={(projectId) =>
                  navigate(`/canvas/view/${projectId}`, {
                    state: { from: "/canvas" },
                  })
                }
                onEdit={(projectId) => navigate(`/canvas/edit/${projectId}`)}
                onPublish={handlePublish}
                onDelete={handleDelete}
                onShare={setSharingProjectId}
                showOwner={isAdmin}
                publishing={publishingProjectId === project.projectId}
                checkingLayout={checkingLayoutProjectId === project.projectId}
              />
            ))}

          {loading &&
            Array.from({ length: 3 }).map((_, index) => (
              <div className="canvas-card-skeleton" key={index} aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
            ))}
        </div>

        {!loading && !error && projects.length === 0 && (
          <div className="canvas-empty-state">
            <h2>No canvas projects yet</h2>
            <p>Select "Add New Canvas" to create your first digital signage project.</p>
          </div>
        )}
      </section>

      <TemplateSelectionModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSelect={handleTemplateSelect}
      />
      {sharingProjectId !== null && (
        <CollaboratorsModal
          canvasId={sharingProjectId}
          onClose={() => setSharingProjectId(null)}
        />
      )}
      {layoutReview && (
        <LayoutValidationModal
          projectName={layoutReview.projectName}
          report={layoutReview.report}
          publishing={publishingProjectId === layoutReview.projectId}
          onClose={() => setLayoutReview(null)}
          onEdit={() => {
            const projectId = layoutReview.projectId;
            setLayoutReview(null);
            navigate(`/canvas/edit/${projectId}`);
          }}
          onPreview={handlePreviewBeforePublish}
          onPublish={handlePublishAfterReview}
        />
      )}
    </div>
  );
}

export default MyCanvas;
