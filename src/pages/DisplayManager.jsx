import React, { useEffect, useState } from "react";
import "./DisplayManager.css";
import { FaTrash } from "react-icons/fa";
import {
    FiMonitor,
    FiGlobe,
    FiUsers,
    FiShield,
    FiMenu,
} from "react-icons/fi";
import {
    buildPlaylistPages,
    getDurationWarning,
} from "../utils/playlistPageDurations";

function SummaryCard({ icon, label, value, helper, tone }) {
    return (
        <article className="display-manager-summary-card">
            <span
                className={`display-manager-summary-card__icon display-manager-summary-card__icon--${tone}`}
            >
                {icon}
            </span>

            <div>
                <span>{label}</span>
                <strong>{Number(value || 0).toLocaleString()}</strong>
                <small>{helper}</small>
            </div>
        </article>
    );
}

function formatPlaylistDuration(totalSeconds) {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    if (hours > 0) {
        return `${hours} hr ${minutes} min ${seconds} sec`;
    }
    if (minutes > 0) {
        return `${minutes} min ${seconds} sec`;
    }
    return `${seconds} sec`;
}

async function loadProjectPages(projectId) {
    const response = await fetch(`http://localhost:5000/api/canvases/${projectId}`, {
        credentials: "include",
    });
    const data = await response.json();

    if (!response.ok || !data.success || !Array.isArray(data.project?.pages)) {
        throw new Error(data.message || "Unable to load project pages.");
    }

    return data.project.pages;
}

function DisplayManager() {
    const [displays, setDisplays] = useState([]);
    const [newDisplayName, setNewDisplayName] = useState("");
    const [selectedCategory, setSelectedCategory] = useState("environmental");
    const [loading, setLoading] = useState(true);
    const [lastRefreshed, setLastRefreshed] = useState(null);
    const [refreshError, setRefreshError] = useState("");

    const [selectedMonitor, setSelectedMonitor] = useState(null);
    const [availableProjects, setAvailableProjects] = useState([]);
    const [playlistItems, setPlaylistItems] = useState([]);
    const [playlistLoading, setPlaylistLoading] = useState(false);
    const [durationResolutionLoading, setDurationResolutionLoading] = useState(false);
    const [playlistDurationWarnings, setPlaylistDurationWarnings] = useState([]);
    const [playlistStep, setPlaylistStep] = useState(1);
    const [draggedPlaylistProjectId, setDraggedPlaylistProjectId] = useState(null);
    const [playlistDropTarget, setPlaylistDropTarget] = useState(null);
    const [fallbackProjects, setFallbackProjects] = useState([]);
    const [fallbackProjectId, setFallbackProjectId] = useState("");
    const [fallbackSettingsLoading, setFallbackSettingsLoading] = useState(true);
    const [fallbackSaving, setFallbackSaving] = useState(false);
    const [fallbackError, setFallbackError] = useState("");
    const [fallbackWarning, setFallbackWarning] = useState("");
    const [fallbackSuccess, setFallbackSuccess] = useState("");

    const totalPlaylistSeconds = playlistItems.reduce(
        (total, item) =>
            total +
            item.pages.reduce((projectTotal, page) => {
                const duration = Number(page.durationSeconds);
                return projectTotal + (
                    Number.isFinite(duration) && duration > 0 ? duration : 0
                );
            }, 0),
        0
    );

    const loadDisplays = async (showLoading = true) => {
    try {
        if (showLoading) setLoading(true);

        const res = await fetch("http://localhost:5000/monitors", {
            method: "GET",
            credentials: "include",
        });

        if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
        }

        const data = await res.json();

        if (!data.success || !Array.isArray(data.monitors)) {
            throw new Error(data.message || "Failed to load monitors");
        }

        setDisplays(data.monitors);
        setLastRefreshed(new Date());
        setRefreshError("");
    } catch (err) {
        console.error("Display refresh failed:", err);
        setRefreshError("Unable to refresh display status.");
    } finally {
        if (showLoading) setLoading(false);
    }
};


    const loadFallbackSettings = async () => {
        setFallbackSettingsLoading(true);
        setFallbackError("");
        try {
            const res = await fetch("http://localhost:5000/api/admin/display-fallback", {
                method: "GET",
                credentials: "include",
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.message || "Unable to load fallback project settings.");
            }

            setFallbackProjects(Array.isArray(data.projects) ? data.projects : []);
            setFallbackProjectId(
                data.fallbackProjectId ? String(data.fallbackProjectId) : ""
            );
            setFallbackWarning(data.warning || "");
        } catch (err) {
            console.error("Load fallback project settings error:", err);
            setFallbackError(err.message || "Unable to load fallback project settings.");
        } finally {
            setFallbackSettingsLoading(false);
        }
    };

    useEffect(() => {
        loadDisplays();
        loadFallbackSettings();

        const interval = setInterval(() => {
            if (!document.hidden) {
                loadDisplays(false);
            }
        }, 10000);

        return () => clearInterval(interval);
    }, []);

    const saveFallbackProject = async () => {
        if (!fallbackProjectId) {
            setFallbackError("Select a published Default project first.");
            return;
        }

        setFallbackSaving(true);
        setFallbackError("");
        setFallbackWarning("");
        setFallbackSuccess("");
        try {
            const res = await fetch("http://localhost:5000/api/admin/display-fallback", {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                },
                credentials: "include",
                body: JSON.stringify({ projectId: Number(fallbackProjectId) }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.message || "Unable to save fallback project settings.");
            }
            setFallbackSuccess(data.message || "Fallback project saved.");
        } catch (err) {
            console.error("Save fallback project settings error:", err);
            setFallbackError(err.message || "Unable to save fallback project settings.");
        } finally {
            setFallbackSaving(false);
        }
    };

    const handleCreateDisplay = async () => {
        try {
            const res = await fetch("http://localhost:5000/monitors", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                credentials: "include",
                body: JSON.stringify({
                    category: selectedCategory,
                    displayName: newDisplayName.trim() || undefined,
                }),
            });

            const data = await res.json();

            if (!res.ok || !data.success) {
                alert(data.message || "Failed to create display.");
                return;
            }

            setNewDisplayName("");
            loadDisplays();
        } catch (err) {
            console.error("Create display error:", err);
            alert("Server error while creating display.");
        }
    };

    const renameDisplay = async (display) => {
        const displayName = window.prompt(
            `Enter a new name for ${display.monitor_name}:`,
            display.monitor_name
        );
        if (displayName === null) return;

        try {
            const res = await fetch(
                `http://localhost:5000/api/admin/monitors/${display.monitor_id}/name`,
                {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    credentials: "include",
                    body: JSON.stringify({ displayName }),
                }
            );
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.message || "Unable to rename display.");
            }
            await loadDisplays(false);
        } catch (err) {
            console.error("Rename display error:", err);
            alert(err.message || "Unable to rename display.");
        }
    };

    const deleteDisplay = async (monitorId) => {
        const confirmDelete = window.confirm(
            "Are you sure you want to delete this display?"
        );

        if (!confirmDelete) return;

        try {
            const res = await fetch(
                `http://localhost:5000/monitors/${monitorId}`,
                {
                    method: "DELETE",
                    credentials: "include",
                }
            );

            const data = await res.json();

            if (!data.success) {
                alert(data.message || "Failed to delete display.");
                return;
            }

            alert("Display deleted successfully.");

            loadDisplays();
        } catch (err) {
            console.error("Delete display error:", err);
            alert("Server error while deleting display.");
        }
    };

    const openPlaylistManager = async (monitor) => {
        try {
            setSelectedMonitor(monitor);
            setPlaylistStep(1);
            setAvailableProjects([]);
            setPlaylistItems([]);
            setPlaylistDurationWarnings([]);
            setPlaylistLoading(true);

            const projectsRes = await fetch(
                `http://localhost:5000/api/display-manager/projects?category=${monitor.monitor_category}`,
                {
                    method: "GET",
                    credentials: "include",
                }
            );

            const projectsData = await projectsRes.json();

            const playlistRes = await fetch(
                `http://localhost:5000/api/monitors/${monitor.monitor_id}/playlist`,
                {
                    method: "GET",
                    credentials: "include",
                }
            );

            const playlistData = await playlistRes.json();

            if (projectsData.success) {
                setAvailableProjects(projectsData.projects);
            }

            if (playlistData.success) {
                const warnings = [];
                const resolvedItems = await Promise.all(
                    playlistData.playlist.map(async (item) => {
                        const savedPages = item.pages.map((page) => ({
                            canvasId: page.canvas_id,
                            pageOrder: page.page_order,
                            durationSeconds: page.duration_seconds || 10,
                            name: page.name,
                        }));
                        let pages = savedPages;

                        try {
                            const projectPages = await loadProjectPages(item.project_id);
                            pages = await buildPlaylistPages(projectPages, savedPages);
                            const warning = getDurationWarning(item.name, pages);
                            if (warning) warnings.push(warning);
                        } catch (error) {
                            console.error("Load playlist video durations error:", error);
                            warnings.push(
                                `${item.name}: unable to load video details. Saved page times were retained.`
                            );
                        }

                        return {
                            projectId: Number(item.project_id),
                            projectName: item.name,
                            displayOrder: item.display_order,
                            pages,
                        };
                    })
                );

                setPlaylistItems(resolvedItems);
                setPlaylistDurationWarnings(warnings);
            }
        } catch (err) {
            console.error("Open playlist error:", err);
            alert("Unable to load playlist.");
        } finally {
            setPlaylistLoading(false);
        }
    };

    const closePlaylistManager = () => {
        setSelectedMonitor(null);
        setPlaylistStep(1);
        setDraggedPlaylistProjectId(null);
        setPlaylistDropTarget(null);
        setAvailableProjects([]);
        setPlaylistItems([]);
        setPlaylistDurationWarnings([]);
        setDurationResolutionLoading(false);
    };

    const isProjectSelected = (projectId) => {
        return playlistItems.some(
            (item) => Number(item.projectId) === Number(projectId)
        );
    };

    const getPlaylistItem = (projectId) => {
        return playlistItems.find((item) => item.projectId === projectId);
    };

    const toggleProject = async (project) => {
        const projectId = Number(project.project_id);
        if (!Number.isInteger(projectId) || projectId <= 0) {
            alert("This project has no valid ID. Refresh the project list and try again.");
            return;
        }

        const alreadySelected = isProjectSelected(projectId);

        if (alreadySelected) {
            setPlaylistItems((currentItems) =>
                currentItems.filter((item) => Number(item.projectId) !== projectId)
            );
            setPlaylistDurationWarnings((currentWarnings) =>
                currentWarnings.filter(
                    (warning) => !warning.startsWith(`${project.name}:`)
                )
            );
            return;
        }

        if (durationResolutionLoading) return;

        setDurationResolutionLoading(true);
        try {
            const projectPages = await loadProjectPages(projectId);
            const pages = await buildPlaylistPages(projectPages);
            const warning = getDurationWarning(project.name, pages);

            setPlaylistItems((currentItems) => [
                ...currentItems,
                {
                    projectId,
                    projectName: project.name,
                    displayOrder: currentItems.length + 1,
                    pages,
                },
            ]);
            if (warning) {
                setPlaylistDurationWarnings((currentWarnings) => [
                    ...currentWarnings,
                    warning,
                ]);
            }
        } catch (error) {
            console.error("Load project video durations error:", error);
            alert(error.message || "Unable to load project pages.");
        } finally {
            setDurationResolutionLoading(false);
        }
    };

    const updatePageDuration = (
        projectId,
        pageIndex,
        value
    ) => {

        const numberValue = Number.parseInt(value, 10);

        setPlaylistItems(prev =>
            prev.map(item => {

                if (item.projectId !== projectId)
                    return item;


                return {
                    ...item,
                    pages: item.pages.map((page, index) =>
                        index === pageIndex
                            ? {
                                ...page,
                                durationSource: "manual",
                                durationSeconds:
                                    Number.isInteger(numberValue) && numberValue > 0
                                        ? numberValue
                                        : 10
                            }
                            : page
                    )
                };

            })
        );

    };

    const getPlaylistDropPosition = (event) => {
        const bounds = event.currentTarget.getBoundingClientRect();
        return event.clientY < bounds.top + bounds.height / 2 ? "before" : "after";
    };

    const handlePlaylistDragOver = (event, projectId) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        const position = getPlaylistDropPosition(event);
        setPlaylistDropTarget({
            projectId,
            position,
        });

        const draggedProjectId =
            Number(event.dataTransfer.getData("text/plain")) || draggedPlaylistProjectId;
        if (!draggedProjectId || draggedProjectId === projectId) return;

        setPlaylistItems((currentItems) => {
            const sourceIndex = currentItems.findIndex(
                (item) => item.projectId === draggedProjectId
            );
            const targetIndex = currentItems.findIndex(
                (item) => item.projectId === projectId
            );

            if (sourceIndex < 0 || targetIndex < 0) return currentItems;

            let insertIndex = targetIndex + (position === "after" ? 1 : 0);
            if (sourceIndex < insertIndex) insertIndex -= 1;
            if (sourceIndex === insertIndex) return currentItems;

            const updatedItems = [...currentItems];
            const [draggedItem] = updatedItems.splice(sourceIndex, 1);
            updatedItems.splice(insertIndex, 0, draggedItem);
            return updatedItems;
        });
    };

    const handlePlaylistDrop = (event, targetProjectId) => {
        event.preventDefault();
        handlePlaylistDragOver(event, targetProjectId);

        setDraggedPlaylistProjectId(null);
        setPlaylistDropTarget(null);
    };

    const handlePlaylistDragStart = (event, projectId) => {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", String(projectId));
        const row = event.currentTarget.closest(".dm-summary-row");
        if (row && event.dataTransfer.setDragImage) {
            event.dataTransfer.setDragImage(row, 28, 24);
        }
        setDraggedPlaylistProjectId(projectId);
    };

    const handlePlaylistDragEnd = () => {
        setDraggedPlaylistProjectId(null);
        setPlaylistDropTarget(null);
    };

    const savePlaylist = async () => {
        if (!selectedMonitor) return;

        const normalizedItems = playlistItems.map((item) => ({
            ...item,
            projectId: Number(item.projectId),
        }));
        if (normalizedItems.some((item) =>
            !Number.isInteger(item.projectId) || item.projectId <= 0
        )) {
            alert("A selected project has an invalid ID. Close and reopen the playlist, then try again.");
            return;
        }

        try {
            const res = await fetch(
                `http://localhost:5000/api/monitors/${selectedMonitor.monitor_id}/playlist`,
                {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    credentials: "include",
                    body: JSON.stringify({
                        items: normalizedItems.map((item, index) => ({
                            projectId: item.projectId,
                            displayOrder: index + 1,
                            projectLoopCount: 1,
                            pages: item.pages.map(page => ({
                                canvasId: page.canvasId,
                                pageOrder: page.pageOrder,
                                durationSeconds: page.durationSeconds
                            }))
                        })),
                    }),
                }
            );

            const data = await res.json();

            if (!data.success) {
                alert(data.message || "Unable to save playlist.");
                return;
            }

            alert("Playlist saved successfully.");
            closePlaylistManager();
            loadDisplays();
        } catch (err) {
            console.error("Save playlist error:", err);
            alert("Server error while saving playlist.");
        }
    };

    const totalDisplays = displays.length;

    const environmentalCount = displays.filter(
        (display) => display.monitor_category === "environmental"
    ).length;

    const socialCount = displays.filter(
        (display) => display.monitor_category === "social"
    ).length;

    const governanceCount = displays.filter(
        (display) => display.monitor_category === "governance"
    ).length;

    return (
        <div className="display-manager-page">
            <header className="display-manager-header">
                <div>
                    <span className="display-manager-eyebrow">Administrator workspace</span>
                    <h1>Display Manager</h1>
                    <p>Manage display playlists, project loops and screen assignments.</p>
                    <span className="display-manager-count-pill">
                        {totalDisplays} display{totalDisplays === 1 ? "" : "s"}
                    </span>

                    <div className="dm-refresh-info">
                        {lastRefreshed
                            ? `Last refreshed: ${lastRefreshed.toLocaleTimeString("en-SG")}`
                            : "Waiting for first update..."}
                        {refreshError && <p role="alert">{refreshError}</p>}
                    </div>
                </div>

                <div className="display-manager-header__actions">
                    <button 
                        type="button"
                        className="display-manager-button display-manager-button--refresh"
                        onClick={() => loadDisplays(false)}
                    >
                        Refresh Now
                    </button>

                    <select
                        value={selectedCategory}
                        onChange={(e) => setSelectedCategory(e.target.value)}
                        className="dm-category-select"
                    >
                        <option value="environmental">Environmental</option>
                        <option value="social">Social</option>
                        <option value="governance">Governance</option>
                    </select>

                    <input
                        type="text"
                        className="dm-display-name-input"
                        aria-label="New display name (optional)"
                        placeholder="New display name (optional)"
                        maxLength={150}
                        value={newDisplayName}
                        onChange={(event) => setNewDisplayName(event.target.value)}
                    />

                    <button
                        type="button"
                        className="display-manager-button display-manager-button--primary"
                        onClick={handleCreateDisplay}
                    >
                        + Create Display
                    </button>
                </div>
            </header>

            <section
                className="display-manager-summary-grid"
                aria-label="Display statistics"
            >
                <SummaryCard
                    icon={<FiMonitor />}
                    label="Total Displays"
                    value={totalDisplays}
                    helper="All registered displays"
                    tone="green"
                />

                <SummaryCard
                    icon={<FiGlobe />}
                    label="Environmental"
                    value={environmentalCount}
                    helper="🌱 Environmental displays"
                    tone="green"
                />

                <SummaryCard
                    icon={<FiUsers />}
                    label="Social"
                    value={socialCount}
                    helper="👥 Social displays"
                    tone="blue"
                />

                <SummaryCard
                    icon={<FiShield />}
                    label="Governance"
                    value={governanceCount}
                    helper="🏛️ Governance displays"
                    tone="purple"
                />

            </section>

            <section className="dm-fallback-settings" aria-labelledby="dm-fallback-title">
                <div className="dm-fallback-copy">
                    <span>Default display content</span>
                    <h2 id="dm-fallback-title">Fallback project</h2>
                    <p>
                        Choose a published Default-category project. It is shown when a display
                        has no assigned playlist and no active scheduled project.
                    </p>
                </div>
                <div className="dm-fallback-controls">
                    <label htmlFor="dm-fallback-project">Published Default project</label>
                    <div className="dm-fallback-control-row">
                        <select
                            id="dm-fallback-project"
                            value={fallbackProjectId}
                            onChange={(event) => {
                                setFallbackProjectId(event.target.value);
                                setFallbackError("");
                                setFallbackSuccess("");
                            }}
                            disabled={fallbackSettingsLoading || fallbackSaving || fallbackProjects.length === 0}
                        >
                            <option value="">
                                {fallbackSettingsLoading
                                    ? "Loading fallback projects..."
                                    : "Choose a fallback project"}
                            </option>
                            {fallbackProjects.map((project) => (
                                <option key={project.project_id} value={project.project_id}>
                                    {project.name}
                                </option>
                            ))}
                        </select>
                        <button
                            type="button"
                            className="display-manager-button display-manager-button--primary"
                            onClick={saveFallbackProject}
                            disabled={
                                fallbackSettingsLoading ||
                                fallbackSaving ||
                                fallbackProjects.length === 0 ||
                                !fallbackProjectId
                            }
                        >
                            {fallbackSaving ? "Saving..." : "Save fallback"}
                        </button>
                    </div>
                    {fallbackError && <p className="dm-fallback-message error" role="alert">{fallbackError}</p>}
                    {!fallbackError && fallbackWarning && (
                        <p className="dm-fallback-message warning" role="status">{fallbackWarning}</p>
                    )}
                    {!fallbackError && !fallbackWarning && fallbackSuccess && (
                        <p className="dm-fallback-message success" role="status">{fallbackSuccess}</p>
                    )}
                    {!fallbackSettingsLoading && fallbackProjects.length === 0 && !fallbackError && (
                        <p className="dm-fallback-message warning" role="status">
                            No published Default-category projects are available.
                        </p>
                    )}
                </div>
            </section>

            <div className="dm-info-card">
                <h3>Playlist logic</h3>
                <p>
                    Each display can contain multiple projects. A project plays all its
                    slides, then moves to the next project. After the last project, it
                    loops back to the first project.
                </p>
            </div>

            <div className="table-wrapper">
                <table className="users-table">
                    <thead>
                        <tr>
                            <th>#</th>
                            <th>Display Name</th>
                            <th>Category</th>
                            <th>Token ID</th>
                            <th>Token Code</th>
                            <th>Status</th>
                            <th>Last Connected</th>
                            <th>Playlist</th>
                            <th>Action</th>
                            <th>Delete</th>
                        </tr>
                    </thead>

                    <tbody>
                        {loading ? (
                            <tr>
                                <td colSpan="10">Loading displays...</td>
                            </tr>
                        ) : displays.length === 0 ? (
                            <tr>
                                <td colSpan="10">No displays found.</td>
                            </tr>
                        ) : (
                            displays.map((display, index) => (
                                <tr key={display.monitor_id}>
                                    <td>{index + 1}</td>

                                    <td>
                                        <div className="dm-display-name-cell">
                                            <span>{display.monitor_name}</span>
                                            <button
                                                type="button"
                                                className="dm-rename-btn"
                                                onClick={() => renameDisplay(display)}
                                            >
                                                Rename
                                            </button>
                                        </div>
                                    </td>

                                    <td>
                                        <span
                                            className={`category-badge ${String(display.monitor_category || "").trim().toLowerCase()}`}
                                        >
                                            {display.monitor_category === "default"
                                                ? "Default"
                                                : display.monitor_category}
                                        </span>
                                    </td>

                                    <td>{display.monitor_key}</td>

                                    <td>
                                        <span className="dm-token-code">
                                            {display.pairing_code || "Not set"}
                                        </span>
                                    </td>

                                    <td>
                                        <span className={`dm-status ${display.status}`}>
                                            {display.status === "sleeping" ? "Asleep" : display.status}
                                        </span>
                                    </td>

                                    <td>    
                                        {display.last_connected_at
                                            ? new Date(display.last_connected_at).toLocaleString("en-SG", {
                                                dateStyle: "medium",
                                                timeStyle: "short",
                                             })
                                            : "Never connected"}
                                    </td>

            
                                    <td>
                                        {Number(display.playlist_count) > 0 ? (
                                            <div className="dm-playlist-summary">
                                                <strong>{display.playlist_count} project(s)</strong>
                                                <span>
                                                    {display.assigned_projects || "Project names unavailable"}
                                                </span>
                                            </div>
                                        ) : "No projects"}
                                    </td>

                                    <td>
                                        <button onClick={() => openPlaylistManager(display)}>
                                            Manage
                                        </button>
                                    </td>

                                    <td>
                                        <button
                                            className="dm-delete-btn"
                                            onClick={() => deleteDisplay(display.monitor_id)}
                                        >
                                            <FaTrash />
                                        </button>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {selectedMonitor && (
                <div className="dm-modal-overlay">
                    <div className="dm-modal wide">
                        <div className="dm-modal-header">
                            <div>
                                <h2>{playlistStep === 1 ? "Choose Projects" : "Arrange Playlist"}</h2>
                                <p>{selectedMonitor.monitor_name} - Step {playlistStep} of 2</p>
                            </div>

                            <button className="dm-close-btn" onClick={closePlaylistManager}>
                                ✕
                            </button>
                        </div>

                        {playlistDurationWarnings.length > 0 && (
                            <div className="dm-duration-warning" role="alert">
                                {playlistDurationWarnings.map((warning) => (
                                    <p key={warning}>{warning}</p>
                                ))}
                            </div>
                        )}

                        {playlistLoading ? (
                            <p>Loading playlist...</p>
                        ) : playlistStep === 1 ? (
                            <div className="dm-modal-content single">
                                <div className="dm-project-list full">
                                    <h3>
                                        Available Projects
                                        {playlistItems.length > 0 && ` (${playlistItems.length} selected)`}
                                    </h3>

                                    {availableProjects.length === 0 ? (
                                        <p>
                                            {selectedMonitor?.monitor_category === "default"
                                                ? "Default-category displays use the selected fallback project when no project is assigned."
                                                : "No published projects found for this category."}
                                        </p>
                                    ) : (
                                        availableProjects.map((project) => {
                                            const selected = isProjectSelected(project.project_id);
                                            const playlistItem = getPlaylistItem(project.project_id);

                                            return (
                                                <div
                                                    key={project.project_id}
                                                    className={`dm-project-card ${selected ? "selected" : ""}`}
                                                    onClick={() => toggleProject(project)}
                                                    aria-busy={durationResolutionLoading}
                                                >
                                                    <div className="dm-project-thumb">
                                                        {project.name.charAt(0).toUpperCase()}
                                                    </div>

                                                    <div className="dm-project-main">
                                                        <strong>{project.name}</strong>
                                                        {durationResolutionLoading && !selected && (
                                                            <small>Reading video durations...</small>
                                                        )}

                                                        <div className="dm-project-meta">
                                                            <span>{project.page_count} page(s)</span>

                                                            <span className={`dm-mini-category ${project.category}`}>
                                                                {project.category}
                                                            </span>
                                                        </div>

                                                    </div>

                                                    {selected && (
                                                        <div
                                                            className="dm-duration-panel"
                                                            onClick={(e) => e.stopPropagation()}
                                                        >

                                                            <h4>
                                                                Page Duration
                                                            </h4>

                                                            <div className="dm-duration-grid">

                                                                {playlistItem?.pages.map((page, index) => (
                                                                    <div
                                                                        className="dm-duration-box"
                                                                        key={index}
                                                                    >

                                                                        <span>
                                                                            Page {page.pageOrder}
                                                                            {page.durationSource === "video" && " · Video"}
                                                                        </span>


                                                                        <div className="dm-duration-input">

                                                                            <input
                                                                                type="number"
                                                                                min="1"
                                                                                value={page.durationSeconds}
                                                                                disabled={page.durationSource === "video"}
                                                                                aria-label={`Page ${page.pageOrder} duration in seconds`}
                                                                                onChange={(e) =>
                                                                                    updatePageDuration(
                                                                                        project.project_id,
                                                                                        index,
                                                                                        e.target.value
                                                                                    )
                                                                                }
                                                                            />

                                                                            <small>
                                                                                sec
                                                                            </small>

                                                                        </div>


                                                                    </div>
                                                                ))}

                                                            </div>

                                                        </div>
                                                    )}
                                                    <div
                                                        className={`dm-check-box ${selected ? "checked" : ""}`}
                                                    >
                                                        {selected ? "✓" : ""}
                                                    </div>
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            </div>
                        ) : (
                            <div className="dm-modal-content single">
                                <div className="dm-selected-summary">
                                    <h3>Playlist Order</h3>
                                    <div className="dm-playlist-runtime" role="status" aria-live="polite">
                                        <span>Total playlist length</span>
                                        <strong>{formatPlaylistDuration(totalPlaylistSeconds)}</strong>
                                    </div>
                                    {playlistItems.length > 0 && (
                                        <p className="dm-reorder-instructions">
                                            Drag the grip to reorder; projects shift as you move. Top plays first, bottom plays last.
                                        </p>
                                    )}

                                    {playlistItems.length > 0 && playlistItems.map((item, index) => (
                                        <div
                                            className={[
                                                "dm-summary-row",
                                                draggedPlaylistProjectId === item.projectId && "is-dragging",
                                                playlistDropTarget?.projectId === item.projectId &&
                                                    `drop-${playlistDropTarget.position}`,
                                            ].filter(Boolean).join(" ")}
                                            key={item.projectId}
                                            onDragOver={(event) =>
                                                handlePlaylistDragOver(event, item.projectId)
                                            }
                                            onDrop={(event) =>
                                                handlePlaylistDrop(event, item.projectId)
                                            }
                                        >
                                            <div className="dm-summary-project">
                                                <button
                                                    type="button"
                                                    className="dm-drag-handle"
                                                    draggable="true"
                                                    aria-label={`Drag ${item.projectName} to reorder`}
                                                    title="Drag to reorder"
                                                    onDragStart={(event) =>
                                                        handlePlaylistDragStart(event, item.projectId)
                                                    }
                                                    onDragEnd={handlePlaylistDragEnd}
                                                >
                                                    <FiMenu aria-hidden="true" />
                                                </button>
                                                <span>
                                                    {index + 1}. {item.projectName}
                                                </span>
                                            </div>

                                            <p>
                                                {item.pages.length} pages
                                            </p>
                                            <div className="dm-order-buttons horizontal">
                                                <button
                                                    type="button"
                                                    className="dm-remove-playlist-item"
                                                    aria-label={`Remove ${item.projectName} from playlist`}
                                                    title="Remove from playlist"
                                                    onClick={() =>
                                                        setPlaylistItems((currentItems) =>
                                                            currentItems.filter(
                                                                (currentItem) =>
                                                                    Number(currentItem.projectId) !==
                                                                    Number(item.projectId)
                                                            )
                                                        )
                                                    }
                                                >
                                                    ×
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                    {playlistItems.length === 0 && (
                                        <p>
                                            No projects selected. Go back to choose projects, or save to clear this playlist.
                                        </p>
                                    )}
                                </div>

                                <div className="dm-loop-note">
                                    <strong>How it plays:</strong> Project 1 plays all slides
                                    using the selected time, then moves to Project 2. After the
                                    last project, it loops back to the first project.
                                </div>
                            </div>
                        )}

                        <div className="dm-modal-footer">
                            {playlistStep === 1 ? (
                                <>
                                    <button className="dm-cancel-btn" onClick={closePlaylistManager}>
                                        Cancel
                                    </button>
                                    <button
                                        className="dm-save-btn"
                                        onClick={() => setPlaylistStep(2)}
                                        disabled={durationResolutionLoading}
                                    >
                                        {durationResolutionLoading ? "Reading video durations..." : "Set Playlist Order"}
                                    </button>
                                </>
                            ) : (
                                <>
                                    <button
                                        className="dm-cancel-btn"
                                        onClick={() => setPlaylistStep(1)}
                                    >
                                        Back
                                    </button>
                                    <button className="dm-save-btn" onClick={savePlaylist}>
                                        Save Playlist
                                    </button>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default DisplayManager;