import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import "./ManageTemplates.css";
import CanvasPreview from "../components/CanvasPreview";
import {
    FiChevronLeft,
    FiChevronRight,
    FiPlus,
    FiRefreshCw,
    FiTrash2,
} from "react-icons/fi";

const API_BASE_URL =
    process.env.REACT_APP_API_BASE_URL || "http://localhost:5000";

function TemplateCardPreview({ template }) {
    const pages = Array.isArray(template.pages) ? template.pages : [];
    const [selectedPageIndex, setSelectedPageIndex] = useState(0);
    const pageIndex = Math.min(selectedPageIndex, Math.max(0, pages.length - 1));

    if (pages.length === 0) {
        return (
            <div className="template-management-preview-empty">
                No preview available
            </div>
        );
    }

    return (
        <>
            <CanvasPreview
                page={pages[pageIndex]}
                pageNumber={pageIndex + 1}
                projectName={template.name}
                category={template.category}
                compact
            />
            {pages.length > 1 && (
                <div
                    className="template-preview-pagination"
                    aria-label={`${template.name} preview pages`}
                >
                    <button
                        type="button"
                        aria-label={`Previous page of ${template.name}`}
                        onClick={() => setSelectedPageIndex(Math.max(0, pageIndex - 1))}
                        disabled={pageIndex === 0}
                    >
                        <FiChevronLeft aria-hidden="true" />
                    </button>
                    <span aria-live="polite">
                        Page {pageIndex + 1} of {pages.length}
                    </span>
                    <button
                        type="button"
                        aria-label={`Next page of ${template.name}`}
                        onClick={() =>
                            setSelectedPageIndex(Math.min(pages.length - 1, pageIndex + 1))
                        }
                        disabled={pageIndex === pages.length - 1}
                    >
                        <FiChevronRight aria-hidden="true" />
                    </button>
                </div>
            )}
        </>
    );
}

function ManageTemplates() {
    const navigate = useNavigate();
    const location = useLocation();

    const [templates, setTemplates] = useState([]);
    const [loading, setLoading] = useState(true);
    const [errorMessage, setErrorMessage] = useState("");
    const [refreshing, setRefreshing] = useState(false);
    const [deletingTemplateId, setDeletingTemplateId] = useState(null);
    const [successMessage, setSuccessMessage] = useState(
        location.state?.successMessage || ""
    );

    const loadTemplates = useCallback(
        async ({ refresh = false } = {}) => {
            if (refresh) {
                setRefreshing(true);
            } else {
                setLoading(true);
            }

            setErrorMessage("");

            try {
                const response = await fetch(
                    `${API_BASE_URL}/api/templates/admin`,
                    {
                        credentials: "include",
                        headers: {
                            Accept: "application/json",
                        },
                    }
                );

                const data = await response.json();

                if (!response.ok) {
                    throw new Error(data.message || "Unable to load templates.");
                }

                setTemplates(Array.isArray(data.templates) ? data.templates : []);
            } catch (error) {
                setErrorMessage(error.message || "Unable to load templates.");
            } finally {
                setLoading(false);
                setRefreshing(false);
            }
        },
        []
    );

    useEffect(() => {
        loadTemplates();
    }, [loadTemplates]);

    const getCategoryLabel = (category) => {
        switch (category) {
            case "environmental":
                return "Environmental";

            case "social":
                return "Social";

            case "governance":
                return "Governance";

            case "default":
                return "Default";

            case "general":
            default:
                return "General";
        }
    };

    const handleDeleteTemplate = async (template) => {
        if (deletingTemplateId !== null) return;
        if (
            !window.confirm(
                `Permanently delete "${template.name}"? It will no longer be available when creating a canvas.`
            )
        ) {
            return;
        }

        setDeletingTemplateId(template.templateId);
        setErrorMessage("");
        setSuccessMessage("");

        try {
            const response = await fetch(
                `${API_BASE_URL}/api/templates/admin/${template.templateId}`,
                {
                    method: "DELETE",
                    credentials: "include",
                    headers: {
                        Accept: "application/json",
                    },
                }
            );
            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "Unable to delete template.");
            }

            setTemplates((currentTemplates) =>
                currentTemplates.filter(
                    (item) => item.templateId !== template.templateId
                )
            );
            setSuccessMessage(
                data.message || `Template "${template.name}" deleted successfully.`
            );
        } catch (error) {
            console.error("Delete template error:", error);
            setErrorMessage(error.message || "Unable to delete template.");
        } finally {
            setDeletingTemplateId(null);
        }
    };

    if (loading) {
        return (
            <div className="manage-templates-page">
                <div className="manage-templates-loading">
                    Loading templates…
                </div>
            </div>
        );
    }

    return (
        <div className="page manage-templates-page">
            <header className="manage-templates-header">
                <div>
                    <span className="manage-templates-eyebrow">
                        Administrator workspace
                    </span>

                    <h1>Manage Templates</h1>

                    <p>
                        Create reusable Environmental, Social, and Governance display templates for your team.
                    </p>

                    <span className="manage-templates-count-pill">
                        {templates.length} template{templates.length === 1 ? "" : "s"}
                    </span>
                </div>

                <div className="manage-templates-header__actions">
                    <button
                        type="button"
                        className="manage-templates-button manage-templates-button--create"
                        onClick={() => navigate("/manage-templates/new")}
                    >
                        <FiPlus />
                        Create ESG Template
                    </button>
                    <button
                        type="button"
                        className="manage-templates-button manage-users-button--secondary"
                        onClick={() => loadTemplates({ refresh: true })}
                        disabled={refreshing}
                    >
                        <FiRefreshCw
                            className={refreshing ? "manage-templates-spin" : ""}
                        />
                        {refreshing ? "Refreshing..." : "Refresh"}
                    </button>
                </div>
            </header>

            {successMessage && (
                <div className="manage-templates-message manage-templates-message--success" role="status">
                    {successMessage}
                </div>
            )}

            {errorMessage && (
                <div
                    className="manage-templates-message manage-templates-message--error"
                    role="alert"
                >
                    {errorMessage}
                </div>
            )}

            {!errorMessage && templates.length === 0 && (
                <div className="manage-templates-empty">
                    <h2>No templates found</h2>
                    <p>
                        There are currently no canvas templates in the
                        database.
                    </p>
                </div>
            )}

            <div className="manage-templates-grid">
                {templates.map((template) => (
                    <article
                        className="template-management-card"
                        key={template.templateId}
                    >
                        <div
                            className={`template-management-preview template-management-preview--${template.category}`}
                        >
                            <TemplateCardPreview template={template} />
                        </div>

                        <div className="template-management-content">
                            <div className="template-management-title-row">
                                <h2>{template.name}</h2>

                                <span
                                    className={`template-status ${template.isActive
                                        ? "template-status--active"
                                        : "template-status--inactive"
                                        }`}
                                >
                                    {template.isActive ? "Active" : "Inactive"}
                                </span>
                            </div>

                            <p className="template-management-description">
                                {template.description || "No template description provided."}
                            </p>

                            <div className="template-management-footer">
                                <div className="template-management-details">
                                    <span>
                                        Category:{" "}
                                        <strong>{getCategoryLabel(template.category)}</strong>
                                    </span>

                                    <span>
                                        Pages:{" "}
                                        <strong>
                                            {Array.isArray(template.pages)
                                                ? template.pages.length
                                                : 0}
                                        </strong>
                                    </span>
                                </div>

                                <div className="template-management-actions">
                                    <button
                                        type="button"
                                        className="template-edit-button"
                                        onClick={() =>
                                            navigate(`/manage-templates/edit/${template.templateId}`)
                                        }
                                        disabled={deletingTemplateId === template.templateId}
                                    >
                                        Edit Template
                                    </button>
                                    <button
                                        type="button"
                                        className="template-delete-button"
                                        onClick={() => handleDeleteTemplate(template)}
                                        disabled={deletingTemplateId !== null}
                                        aria-label={`Delete ${template.name}`}
                                    >
                                        <FiTrash2 aria-hidden="true" />
                                        {deletingTemplateId === template.templateId
                                            ? "Deleting…"
                                            : "Delete"}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </article>
                ))}
            </div>
        </div>
    );
}

export default ManageTemplates;