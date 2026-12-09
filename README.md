# RP ESG Centre Digital Signage CMS

This version includes the administrator **Display Scheduler**, Windows **Display Agent**, remote kiosk Chrome control, Windows sleep, and experimental Wake-on-WLAN.

The Windows Display Agent reports suspend events so sleeping laptops appear as **Asleep** rather than **Offline** in display status views. Restart the Display Agent after updating it.

Start with:

- `SCHEDULER_SLEEP_WAKE_NOTES.md`
- `database/20260703_scheduler_sleep_wake_migration.sql`
- `display-agent/README.md`

The supplied ZIP intentionally excludes real `.env` files, uploaded media, `node_modules`, and the production build directory.

---

## Test Accounts

Use the following fallback database accounts to test the application:

| Role | Username | Password |
| --- | --- | --- |
| Administrator | `admin` | `admin` |
| Producer | `producer` | `producer` |
| Test administrator | `testadmin` | `Test123!` |

Open the login page at [http://localhost:3000](http://localhost:3000).

## Reusable ESG templates

Administrators can open **Manage Templates** and choose **Create ESG Template** to design a reusable display layout. Select Environmental, Social, or Governance, add pages and widgets in the template editor, then save it. The active template is available to the team from **My Canvas → Add New Canvas**.

Administrators see and can manage all non-template projects in **My Canvas**. Producers see projects they own or that have been shared with them.

## Pre-publish layout validation

When publishing a draft from **My Canvas**, the CMS checks for missing pages or widget content/media, invalid widget geometry, and widgets outside the display canvas. These blocking issues must be fixed in the editor before publishing. Potential overlaps, text that may be too small, safe-area conflicts, and empty pages are shown as warnings; review them and confirm **Publish anyway** when intentional. Choose **Preview content** to inspect each saved page, then return to the publish review to continue. The backend repeats the blocking checks during publishing, so the validation cannot be bypassed by calling the publish endpoint directly. Unpublishing is unchanged.

## MySQL configuration and local failover

The backend reads database settings from `Backend/.env`. The primary connection can point to Railway or another MySQL server. To use a local MySQL database when the primary is unavailable, add these optional settings:

```env
DB_FALLBACK_HOST=localhost
DB_FALLBACK_PORT=3306
DB_FALLBACK_USER=root
DB_FALLBACK_PASSWORD=your-local-mysql-password
DB_FALLBACK_NAME=fyp_cms
DB_FALLBACK_SSL=false
```

Create the local database and import `FYP CMS System Database.sql` into it before starting the backend. The backend first checks the primary, then the local SQL fallback, and uses its JSON file store only if neither SQL database is available. If it switches to the local database after startup, it stays on that database until the backend restarts.

The base SQL dump does not include the reusable canvas-template table. After importing it, apply `Backend/migrations/create-canvas-templates.sql` and seed the starter templates with `node Backend/scripts/seedCanvasTemplates.js`.

Before updating an existing database, back it up. From the project root, run these additive migrations for project previews, the display power scheduler, the Default display category, and the configurable fallback project:

```powershell
node Backend/migrations/add-monitor-playlist-pages.js
node Backend/migrations/add-display-power-schedules.js
node Backend/migrations/add-default-monitor-category.js
node Backend/migrations/add-display-fallback-project.js
```

They use the SQL connection in `Backend/.env` and are safe to re-run. Do not re-import `FYP CMS System Database.sql` over a database containing data; the dump includes `DROP TABLE` statements.
The fallback-project migration seeds the published Default-category “Welcome Page” when available. Administrators can change the fallback project in Display Manager.

When using MySQL, run the additive media catalog and audit log migration before using the Media Library or performing uploads. The JSON fallback store creates these records automatically.

```powershell
node Backend/migrations/add-media-catalog-and-audit.js
```

Administrators can use **Media Library** to search and filter image/video uploads, assign Environmental, Social, or Governance tags, and inspect the canvases where each file is used. The Admin Dashboard shows recent administrator changes and a seven-day change count. Successful administrator changes are recorded with the account, HTTP action, resource path, IP address, and time; request bodies and credentials are not stored.

Administrators can retrieve up to 100 audit entries with `GET /api/admin/audit-logs?limit=50`.

The read-only internal endpoints require an authenticated administrator session:

| Endpoint | Information |
| --- | --- |
| `GET /api/internal/displays` | Display status and category |
| `GET /api/internal/playlists` | Active playlist items and page assignments |
| `GET /api/internal/schedules` | Content schedules with display/project details |
| `GET /api/internal/media` | Uploaded media, category tags, and canvas usage |

Media results can be filtered with `search`, `category`, and `kind` query parameters. For example, `/api/internal/media?category=social&kind=images`.

The two SQL databases are **not automatically synchronized**. The local database must be populated and kept current separately; this connection failover alone does not replicate data or copy writes back to Railway. Keep all database passwords in the ignored `Backend/.env` file and never commit them.

## AI Support with Ollama

AI Support runs locally through Ollama; the browser sends requests to the CMS backend, which connects to Ollama at `http://localhost:11434`. The default model is `qwen3.6:latest`.

1. Install [Ollama](https://ollama.com/download) on the computer running the CMS.
2. Pull the model:

   ```sh
   ollama pull qwen3.6:latest
   ```

   Ollama normally runs as a desktop service. If it is not running, start it with `ollama serve`.
3. Optionally set these values in `Backend/.env` (they are the defaults):

   ```env
   OLLAMA_URL=http://localhost:11434
   OLLAMA_SUPPORT_MODEL=qwen3.6:latest
   OLLAMA_KEEP_ALIVE=10m
   ```

4. Start the backend with `npm run start:backend`, then the React app with `npm start`.
5. Sign in as a producer or administrator and open AI Support.

AI requests use CPU inference because the installed Ollama CUDA runtime fails on this machine; keeping CPU inference avoids GPU-generation errors. The selected `qwen3.6:latest` model uses about 22 GB on disk and may respond more slowly on CPU. Support replies are capped at 384 generated tokens, template generation at 2048 tokens, and only the latest 12 chat messages are sent to reduce unnecessary generation and prompt-processing time. The model stays loaded for 10 minutes by default to avoid repeated cold starts; adjust `OLLAMA_KEEP_ALIVE` if you need to trade memory use for load time. For faster responses, a smaller local model can be pulled with `ollama pull <model>` and selected with `OLLAMA_SUPPORT_MODEL`.

### AI assistant tools and permissions

The assistant provides a small, server-enforced tool set inspired by MCP: read-only published-project and display-status queries, dashboard-summary queries for administrators, ESG title/caption suggestions for producers and administrators, guided schedule creation for administrators, and template drafting. Published-project queries list only published, non-template projects. Schedule creation uses published projects compatible with the selected display, supports one-time or weekly schedules, and leaves notes blank unless provided. The backend validates schedule permissions, time ranges, category compatibility, and display conflicts. Dashboard summaries refresh when the backend starts and every five minutes; answers include the snapshot time. The snapshot contains aggregate counts and recent projects/displays, not recent users' personal details. Display status is read from the CMS monitor records; AI does not control screens. Saving an AI-generated shared template and opening it in a new canvas both require explicit confirmation. Delete operations are not available through the AI assistant.

---

## Getting Started with Create React App

This project was bootstrapped with [Create React App](https://github.com/facebook/create-react-app).

## Available Scripts

In the project directory, you can run:

### `npm start`

Runs the app in the development mode.\
Open [http://localhost:3000](http://localhost:3000) to view it in your browser.

The page will reload when you make changes.\
You may also see any lint errors in the console.

### `npm test`

Launches the test runner in the interactive watch mode.\
See the section about [running tests](https://facebook.github.io/create-react-app/docs/running-tests) for more information.

### `npm run build`

Builds the app for production to the `build` folder.\
It correctly bundles React in production mode and optimizes the build for the best performance.

The build is minified and the filenames include the hashes.\
Your app is ready to be deployed!

See the section about [deployment](https://facebook.github.io/create-react-app/docs/deployment) for more information.

### `npm run eject`

**Note: this is a one-way operation. Once you `eject`, you can't go back!**

If you aren't satisfied with the build tool and configuration choices, you can `eject` at any time. This command will remove the single build dependency from your project.

Instead, it will copy all the configuration files and the transitive dependencies (webpack, Babel, ESLint, etc) right into your project so you have full control over them. All of the commands except `eject` will still work, but they will point to the copied scripts so you can tweak them. At this point you're on your own.

You don't have to ever use `eject`. The curated feature set is suitable for small and middle deployments, and you shouldn't feel obligated to use this feature. However we understand that this tool wouldn't be useful if you couldn't customize it when you are ready for it.

## Learn More

You can learn more in the [Create React App documentation](https://facebook.github.io/create-react-app/docs/getting-started).

To learn React, check out the [React documentation](https://reactjs.org/).

### Code Splitting

This section has moved here: [https://facebook.github.io/create-react-app/docs/code-splitting](https://facebook.github.io/create-react-app/docs/code-splitting)

### Analyzing the Bundle Size

This section has moved here: [https://facebook.github.io/create-react-app/docs/analyzing-the-bundle-size](https://facebook.github.io/create-react-app/docs/analyzing-the-bundle-size)

### Making a Progressive Web App

This section has moved here: [https://facebook.github.io/create-react-app/docs/making-a-progressive-web-app](https://facebook.github.io/create-react-app/docs/making-a-progressive-web-app)

### Advanced Configuration

This section has moved here: [https://facebook.github.io/create-react-app/docs/advanced-configuration](https://facebook.github.io/create-react-app/docs/advanced-configuration)

### Deployment

This section has moved here: [https://facebook.github.io/create-react-app/docs/deployment](https://facebook.github.io/create-react-app/docs/deployment)

### `npm run build` fails to minify

This section has moved here: [https://facebook.github.io/create-react-app/docs/troubleshooting#npm-run-build-fails-to-minify](https://facebook.github.io/create-react-app/docs/troubleshooting#npm-run-build-fails-to-minify)
