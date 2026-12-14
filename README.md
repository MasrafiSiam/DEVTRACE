
# DEVTRACE

### A Real-Time Collaborative Coding and Debugging Platform

DEVTRACE is a web-based collaborative coding and debugging platform designed to allow multiple developers to work together inside a shared programming environment.

The platform combines a browser-based code editor, real-time collaborative editing, project management, team communication, file version history, and AI-powered code assistance.

Built using Django, Django Channels, Redis, Yjs, pycrdt, Monaco Editor, and Google Gemini, DEVTRACE aims to provide developers with a collaborative development environment where they can write, review, discuss, and manage code together.

---

# Table of Contents

- [1. Project Overview](#1-project-overview)
- [2. Key Features](#2-key-features)
- [3. Technology Stack](#3-technology-stack)
- [4. System Architecture](#4-system-architecture)
- [5. Project Structure](#5-project-structure)
- [6. Database Architecture](#6-database-architecture)
- [7. Real-Time Collaboration](#7-real-time-collaboration)
- [8. Team Messaging](#8-team-messaging)
- [9. Code Editor and Workspace](#9-code-editor-and-workspace)
- [10. File Commit and Version History](#10-file-commit-and-version-history)
- [11. AI Code Assistant](#11-ai-code-assistant)
- [12. Authentication and Authorization](#12-authentication-and-authorization)
- [13. Prerequisites](#13-prerequisites)
- [14. Installation and Setup](#14-installation-and-setup)
- [15. Environment Configuration](#15-environment-configuration)
- [16. Running the Application](#16-running-the-application)
- [17. Application URLs and WebSocket Endpoints](#17-application-urls-and-websocket-endpoints)
- [18. How the Application Works](#18-how-the-application-works)
- [19. Troubleshooting](#19-troubleshooting)
- [20. Security Considerations](#20-security-considerations)
- [21. Future Improvements](#21-future-improvements)
- [22. Contributors](#22-contributors)

---

# 1. Project Overview

Traditional development environments are primarily designed for individual developers. When multiple developers need to work on the same codebase, they often rely on external communication platforms, separate code editors, and version-control systems.

DEVTRACE attempts to bring these development activities into one collaborative environment.

Users can create projects, invite other developers, assign roles, create files, edit code simultaneously, communicate through project-specific chat, and maintain a history of committed changes.

The application uses Conflict-Free Replicated Data Types (CRDTs) through Yjs to synchronize code changes between multiple users without requiring manual conflict resolution for ordinary concurrent editing.

The project is built around five major components:

1. Project and team management.
2. Real-time collaborative code editing.
3. Persistent project messaging.
4. File commits and version history.
5. AI-powered code assistance.

## Project Goals

- Provide a shared browser-based programming environment.
- Allow multiple developers to edit the same file simultaneously.
- Synchronize code changes in real time.
- Support project-based collaboration and permissions.
- Maintain a history of committed file versions.
- Integrate AI-powered code review and suggestions.
- Provide communication tools within each project.

---

# 2. Key Features

## 2.1 User Authentication

- User registration.
- User login and logout.
- User profiles.
- Profile editing.
- Profile avatar support.

## 2.2 Project Management

- Create programming projects.
- View owned and accessible projects.
- Maintain project descriptions.
- Manage project members.
- Invite users to collaborate.
- Accept or reject invitations.
- Cancel pending invitations.
- Change member roles.
- Remove project members.

## 2.3 Role-Based Access Control

DEVTRACE supports three project roles:

| Role | Permissions |
|---|---|
| Owner | Full project management and editing access |
| Editor | Create, edit, and commit project files |
| Viewer | View project files and participate in collaboration presence |

The project owner automatically receives full access.

## 2.4 Collaborative Code Editor

The coding environment uses Monaco Editor, the editor engine behind Visual Studio Code.

Features include:

- Browser-based code editing.
- Syntax highlighting.
- Multiple project files.
- File explorer.
- File creation and deletion.
- Real-time collaborative editing.
- Remote cursor visibility.
- Collaborator presence.
- User identification and cursor labels.
- Read-only editing for viewers.
- Side-by-side code comparison.

## 2.5 Real-Time Collaboration

The collaboration engine uses:

- Yjs on the frontend.
- y-monaco to bind Yjs documents to Monaco Editor.
- pycrdt on the backend.
- pycrdt-websocket for WebSocket integration.
- Django Channels for WebSocket communication.
- Redis as the Channels communication layer.

Multiple users can edit the same file simultaneously.

Changes are synchronized without requiring users to refresh the page.

## 2.6 Project Team Chat

Each project has its own messaging environment.

Features include:

- Real-time messaging.
- WebSocket-based communication.
- Persistent chat history.
- Username identification.
- Message timestamps.
- Maximum message length of 2,000 characters.
- Project-specific message groups.

## 2.7 File Commit and Version History

DEVTRACE separates live collaborative editing from persistent commits.

Features include:

- Commit changes with a message.
- Save committed file content.
- Maintain previous versions.
- View commit history.
- Compare file versions.
- Restore an earlier version.

A file's live collaborative state is not automatically treated as a committed version. A user must explicitly commit the file.

## 2.8 AI Code Assistant

Google Gemini integration provides two main operations:

**Code Review**

- Analyze existing code.
- Identify potential bugs.
- Explain possible improvements.
- Generate an improved replacement version.

**Code Suggestions**

- Accept a developer's instructions.
- Analyze the existing file.
- Generate modified code.
- Explain the proposed changes.
- Allow the suggested code to be imported into the editor.

---

# 3. Technology Stack

## Backend

| Technology | Purpose |
|---|---|
| Python | Main programming language |
| Django 5.2.20 | Backend web framework |
| Django Channels 4.3.2 | WebSocket communication |
| Daphne 4.2.3 | ASGI server |
| pycrdt 0.14.13 | Backend CRDT implementation |
| pycrdt-websocket 0.16.9 | Yjs-compatible WebSocket integration |
| channels-redis 4.3.0 | Redis-backed Channels layer |
| Redis 7 | Real-time message distribution |
| SQLite | Relational database |
| Google GenAI SDK | AI integration |

## Frontend

| Technology | Purpose |
|---|---|
| HTML5 | Page structure |
| CSS3 | User interface and styling |
| JavaScript ES Modules | Frontend functionality |
| Monaco Editor 0.58.0 | Code editor |
| Yjs 13.6.33 | Collaborative document synchronization |
| y-monaco 0.1.6 | Monaco and Yjs integration |
| y-websocket 3.1.0 | Frontend WebSocket provider |
| y-protocols 1.0.7 | Awareness and collaboration protocols |
| esbuild 0.28.2 | JavaScript bundling |

## Development and Infrastructure

| Technology | Purpose |
|---|---|
| Git | Version control |
| GitHub | Source-code hosting |
| Node.js | Frontend build environment |
| npm | JavaScript dependency management |
| Redis | WebSocket channel infrastructure |
| Python venv | Python dependency isolation |

---

# 4. System Architecture

DEVTRACE uses a Django-based backend with an asynchronous WebSocket communication layer.

The architecture consists of the following major components:

1. Browser frontend.
2. Django application.
3. Django Channels and Daphne.
4. Redis channel layer.
5. SQLite database.
6. Yjs and pycrdt collaboration engine.
7. Google Gemini API.

## High-Level Architecture

```text
                  CLIENT BROWSER
                       |
          +------------+------------+
          |                         |
       HTTP/HTTPS                WebSocket
          |                         |
          v                         v
     DJANGO VIEWS              DJANGO CHANNELS
          |                         |
          |                      DAPHNE
          |                         |
          |                  +------+------+
          |                  |             |
          |                  v             v
          |              REDIS       ASYNC CONSUMERS
          |                  |             |
          |                  |       +-----+------+
          |                  |       |            |
          |                  |       v            v
          |                  |    CHAT       COLLABORATION
          |                  |   CONSUMER      CONSUMER
          |                  |                    |
          |                  |                  pycrdt
          |                  |                    |
          +------------------+--------------------+
                             |
                             v
                         SQLITE DB
                             |
                     +-------+-------+
                     |               |
                     v               v
                PROJECT DATA    FILE VERSIONS

                             |
                             v
                      GOOGLE GEMINI
                       AI SERVICE
```

## HTTP Communication

Normal application operations use HTTP requests.

Examples:

- Login and registration.
- Creating projects.
- Managing invitations.
- Creating files.
- Committing files.
- Loading file history.
- Requesting AI assistance.

## WebSocket Communication

Persistent WebSocket connections are used for:

- Project chat.
- Collaborative file synchronization.
- Live collaborator awareness.

Redis acts as the channel layer that distributes Channels group messages between connected consumers.

---

# 5. Project Structure

The following structure represents the main application files and directories.

```text
DEVTRACE/
│
├── DEVTRACE/
│   ├── __init__.py
│   ├── settings.py
│   ├── urls.py
│   ├── asgi.py
│   ├── wsgi.py
│   └── routing.py
│
├── accounts/
│   ├── migrations/
│   ├── __init__.py
│   ├── admin.py
│   ├── apps.py
│   ├── forms.py
│   ├── models.py
│   ├── tests.py
│   ├── urls.py
│   └── views.py
│
├── projects/
│   ├── migrations/
│   ├── __init__.py
│   ├── admin.py
│   ├── apps.py
│   ├── forms.py
│   ├── models.py
│   ├── tests.py
│   ├── urls.py
│   └── views.py
│
├── workspace/
│   ├── migrations/
│   ├── __init__.py
│   ├── admin.py
│   ├── apps.py
│   ├── ai_service.py
│   ├── models.py
│   ├── tests.py
│   ├── urls.py
│   └── views.py
│
├── messaging/
│   ├── migrations/
│   ├── __init__.py
│   ├── admin.py
│   ├── apps.py
│   ├── consumers.py
│   ├── models.py
│   ├── tests.py
│   ├── urls.py
│   └── views.py
│
├── collaboration/
│   ├── migrations/
│   ├── __init__.py
│   ├── admin.py
│   ├── apps.py
│   ├── consumers.py
│   ├── models.py
│   ├── tests.py
│   └── views.py
│
├── frontend_src/
│   ├── collaboration/
│   │   └── collaborative_editor.js
│   │
│   └── workspace/
│       └── js/
│           ├── editor.js
│           ├── team_chat.js
│           ├── utils.js
│           │
│           └── sidebar/
│               ├── explorer.js
│               ├── index.js
│               ├── navigation.js
│               ├── people.js
│               └── source_control.js
│
├── templates/
│   ├── accounts/
│   │   ├── login.html
│   │   ├── signup.html
│   │   ├── profile.html
│   │   └── edit_profile.html
│   │
│   ├── projects/
│   │   ├── create.html
│   │   ├── detail.html
│   │   ├── list.html
│   │   └── invitations.html
│   │
│   ├── workspace/
│   │   └── editor.html
│   │
│   ├── collaboration/
│   │   └── test_editor.html
│   │
│   ├── base.html
│   └── home.html
│
├── static/
│   ├── accounts/
│   │   └── css/
│   │
│   ├── collaboration/
│   │   └── js/
│   │       ├── collaborative_editor.js
│   │       ├── collaborative_editor.css
│   │       ├── editor.worker.js
│   │       └── fonts/
│   │
│   ├── projects/
│   │   └── css/
│   │
│   ├── workspace/
│   │   ├── css/
│   │   └── js/
│   │
│   ├── css/
│   └── favicon.png
│
├── media/
│   └── avatars/
│
├── manage.py
├── requirements.txt
├── package.json
├── package-lock.json
├── .env
└── .gitignore
```

### Application Responsibilities

**accounts/**

Handles user authentication and profile management.

**projects/**

Handles project creation, memberships, invitations, and project-level permissions.

**workspace/**

Handles the code editor page, file management, commits, version history, and AI code assistance.

**messaging/**

Handles project-specific real-time chat and persistent message history.

**collaboration/**

Contains the backend WebSocket consumer responsible for collaborative file synchronization and awareness.

**DEVTRACE/**

Contains the main Django configuration, HTTP routing, ASGI configuration, and WebSocket routing.

**frontend_src/**

Contains the original frontend JavaScript modules before bundling.

**static/**

Contains frontend assets served by Django, including bundled JavaScript, CSS, Monaco workers, and fonts.

**templates/**

Contains Django HTML templates.

---

# 6. Database Architecture

DEVTRACE currently uses SQLite as its relational database.

The database is managed through Django ORM.

The main database models are distributed between the `accounts`, `projects`, and `messaging` applications.

## 6.1 UserProfile

Location:

```text
accounts/models.py
```

Stores additional user information.

| Field | Type | Description |
|---|---|---|
| user | OneToOneField | Associated Django user |
| display_name | CharField | Display name |
| avatar | ImageField | Profile image |

Each user has one associated profile.

## 6.2 WorkspaceProject

Location:

```text
projects/models.py
```

Represents a collaborative project.

| Field | Type | Description |
|---|---|---|
| owner | ForeignKey | Project owner |
| name | CharField | Project name |
| description | TextField | Project description |
| created_at | DateTimeField | Creation timestamp |
| updated_at | DateTimeField | Last update timestamp |

One user can own multiple projects.

## 6.3 ProjectFile

Represents a file inside a project.

| Field | Type | Description |
|---|---|---|
| project | ForeignKey | Associated project |
| path | CharField | File path |
| content | TextField | Persisted file content |
| collab_state | BinaryField | Serialized CRDT state |
| updated_by | ForeignKey | Last updating user |
| created_at | DateTimeField | Creation timestamp |
| updated_at | DateTimeField | Last update timestamp |

A unique constraint prevents duplicate file paths within the same project.

## 6.4 Membership

Represents the relationship between users and projects.

| Field | Type | Description |
|---|---|---|
| project | ForeignKey | Associated project |
| user | ForeignKey | Associated user |
| role | CharField | Owner, editor, or viewer |
| joined_at | DateTimeField | Membership timestamp |

A user cannot have duplicate membership records for the same project.

## 6.5 Invitation

Represents a project invitation.

| Field | Type | Description |
|---|---|---|
| project | ForeignKey | Invited project |
| sender | ForeignKey | User sending invitation |
| recipient | ForeignKey | User receiving invitation |
| role | CharField | Editor or viewer |
| status | CharField | Invitation status |
| created_at | DateTimeField | Invitation timestamp |
| responded_at | DateTimeField | Response timestamp |

Invitation statuses:

- pending
- accepted
- rejected
- cancelled

## 6.6 FileVersion

Stores committed versions of project files.

| Field | Type | Description |
|---|---|---|
| file | ForeignKey | Associated project file |
| author | ForeignKey | User creating the version |
| content | TextField | Committed file content |
| message | CharField | Commit message |
| created_at | DateTimeField | Commit timestamp |

Every committed version is associated with its original file.

## 6.7 ChatMessage

Location:

```text
messaging/models.py
```

Stores project chat messages.

| Field | Type | Description |
|---|---|---|
| project | ForeignKey | Associated project |
| sender | ForeignKey | Message author |
| content | CharField | Message content |
| created_at | DateTimeField | Message timestamp |

The maximum message length is 2,000 characters.

## Database Relationship Overview

```text
                    AUTH USER
                       |
          +------------+-------------+
          |            |             |
          v            v             v
      USERPROFILE   WORKSPACE     MEMBERSHIP
                       PROJECT        |
                          |           |
          +---------------+-----------+
          |               |           |
          v               v           v
      PROJECTFILE     INVITATION   CHATMESSAGE
          |
          |
          v
      FILEVERSION
```

The project owner is also represented through project ownership and membership records.

---

# 7. Real-Time Collaboration

Real-time collaborative editing is one of the core features of DEVTRACE.

The implementation combines Yjs, Monaco Editor, y-monaco, pycrdt, and Django Channels.

## 7.1 Technologies Involved

**Monaco Editor**

Provides the actual code editing interface.

**Yjs**

Maintains a shared CRDT document in each browser.

**y-monaco**

Connects the Yjs document to Monaco Editor.

**y-websocket**

Provides the frontend WebSocket provider.

**pycrdt**

Provides the backend CRDT document implementation.

**pycrdt-websocket**

Provides the Django Channels-compatible Yjs WebSocket consumer.

**Django Channels**

Manages WebSocket connections and broadcasts messages.

**Redis**

Provides the Channels communication layer.

## 7.2 Collaboration Workflow

Suppose two users, Alice and Bob, open the same project file.

1. Alice opens the project editor.
2. Django verifies that Alice has access to the project.
3. The frontend initializes Monaco Editor.
4. A Yjs document is created in Alice's browser.
5. A WebSocket connection is established for the selected file.
6. The backend authenticates Alice and verifies project membership.
7. The backend loads the corresponding collaborative document.
8. Bob opens the same file.
9. Bob connects to the same file-specific collaboration room.
10. Both browsers synchronize their document states.
11. Alice types some code.
12. Yjs generates a document update.
13. The update travels through the WebSocket connection.
14. The backend processes the update using pycrdt.
15. The backend broadcasts the update to other connected collaborators.
16. Bob receives the update and applies it to his Yjs document.
17. Monaco Editor displays Alice's changes in Bob's browser.

The same process happens in the opposite direction.

## 7.3 File-Specific Collaboration Rooms

Each project file has its own WebSocket endpoint.

Example:

```text
ws/collaboration/files/15/
```

The backend creates a corresponding collaboration room:

```python
def make_room_name(self):
    return f"project_file_{self.file_id}"
```

This ensures that users editing the same file share a collaboration room.

Different files use different rooms.

## 7.4 Collaborative Awareness

DEVTRACE also implements awareness information.

Awareness is used for:

- Remote cursors.
- User names.
- Cursor positions.
- Selections.
- Collaborator presence.
- Online and idle status.
- Join and leave notifications.

Awareness information is temporary and is not stored as committed file content.

The backend maintains awareness information for currently connected users and sends existing presence information to newcomers.

## 7.5 Document Persistence

The collaboration implementation distinguishes between:

**Live collaborative state**

Changes are synchronized between connected users through Yjs and pycrdt.

The backend maintains shared document instances in memory.

**Committed state**

When a user commits a file, the application saves the file content and serialized collaborative state to the database.

The collaboration consumer can load the stored state when initializing a document.

An inactive document is retained in memory for a configured period of 30 minutes after its last connection closes.

This allows short disconnections and page refreshes to reconnect without immediately discarding unsaved in-memory document state.

Important: The in-memory document cache is process-local. The current implementation should not be treated as a fully distributed multi-worker persistence system.

---

# 8. Team Messaging

DEVTRACE provides project-specific real-time chat.

Location:

```text
messaging/consumers.py
```

The application uses:

```python
AsyncJsonWebsocketConsumer
```

## WebSocket Endpoint

```text
ws/projects/<project_id>/chat/
```

Example:

```text
ws/projects/5/chat/
```

## Message Workflow

1. A user opens the project workspace.
2. The frontend establishes a WebSocket connection.
3. Django Channels authenticates the user.
4. The consumer checks project membership.
5. The user joins the corresponding chat group.
6. The user sends a message.
7. The consumer validates the message.
8. The message is saved in the database.
9. Channels broadcasts the message to the project group.
10. Connected users receive the new message.

Messages are saved before broadcasting.

## Message History

The application also provides an HTTP endpoint for loading previous messages.

```http
GET /messaging/projects/<project_id>/chat/history/
```

The endpoint returns the latest 50 messages in chronological order.

---

# 9. Code Editor and Workspace

The editor is built around Monaco Editor.

Location:

```text
frontend_src/workspace/js/editor.js
```

The editor integrates with:

- Collaborative editing.
- File explorer.
- Project members.
- Team chat.
- Source control.
- AI code assistance.

## Frontend Module Responsibilities

| File | Responsibility |
|---|---|
| editor.js | Main workspace initialization and editor coordination |
| team_chat.js | Team messaging interface |
| utils.js | Shared frontend utilities |
| sidebar/index.js | Sidebar initialization |
| sidebar/explorer.js | File explorer operations |
| sidebar/navigation.js | Sidebar navigation |
| sidebar/people.js | Project member interface |
| sidebar/source_control.js | Commit and history interface |
| collaboration/collaborative_editor.js | Monaco, Yjs, and WebSocket integration |

## File Management

The workspace supports:

- Creating files.
- Selecting files.
- Editing file content.
- Deleting files.
- Navigating between project files.

Files are associated with a project through the `ProjectFile` model.

File paths are validated by the backend to prevent invalid paths and directory traversal patterns.

---

# 10. File Commit and Version History

DEVTRACE uses an explicit commit-based persistence workflow.

Live editing and committed versions are separate operations.

## Commit Workflow

1. A developer edits a file.
2. Yjs synchronizes changes with other connected developers.
3. The developer selects the commit option.
4. The developer provides a commit message.
5. The frontend sends the file content and collaborative state to Django.
6. Django validates the request and permissions.
7. The previous committed content is stored as a `FileVersion`.
8. The new content becomes the current persisted file content.
9. The serialized collaboration state is saved.
10. The commit operation completes.

## Version History

Each commit creates a historical version containing:

- File content.
- Author.
- Commit message.
- Creation timestamp.

The history interface allows developers to inspect previous commits.

## Version Comparison

The application uses Monaco Diff Editor to display differences between two file versions.

The diff viewer is configured as read-only.

## Version Restoration

A previous version can be restored through the version management workflow.

The restored content can then be committed as the current file version.

---

# 11. AI Code Assistant

DEVTRACE integrates Google's Gemini API for code assistance.

Location:

```text
workspace/ai_service.py
```

The AI service is separated from the main workspace views to keep AI communication logic independent.

## Supported Operations

### Code Review

The review operation analyzes the submitted source code.

It can provide:

- Code explanations.
- Potential bugs.
- Readability improvements.
- Practical suggestions.
- An improved replacement version.

### Code Suggestions

The suggestion operation accepts a developer prompt and the current file content.

It generates:

- A description of the changes.
- A complete suggested replacement file.

## AI Response Structure

The service expects a JSON response with two fields:

```json
{
    "review": "Explanation of the code and proposed changes",
    "suggested_code": "Complete replacement source code"
}
```

## AI Configuration

The application uses:

```ini
AI_PROVIDER=gemini
GEMINI_API_KEY=your-api-key
GEMINI_MODEL=your-model
```

The model and API key are configured through environment variables.

---

# 12. Authentication and Authorization

DEVTRACE uses Django's built-in authentication system.

Authenticated users can access projects according to their membership and ownership.

## Permission Overview

| Operation | Owner | Editor | Viewer |
|---|---|---|---|
| View project | Yes | Yes | Yes |
| Open editor | Yes | Yes | Yes |
| Create files | Yes | Yes | No |
| Edit files | Yes | Yes | No |
| Commit files | Yes | Yes | No |
| Delete files | Yes | Yes | No |
| View chat | Yes | Yes | Yes |
| Send chat messages | Yes | Yes | Yes |
| View collaborator presence | Yes | Yes | Yes |
| Manage project members | Yes | No | No |

The project owner has automatic full access.

The backend must always enforce permissions independently of frontend UI restrictions.

---

# 13. Prerequisites

Before installing DEVTRACE, make sure the following software is available.

| Software | Recommended version |
|---|---|
| Python | 3.11 |
| Node.js | Compatible with the installed npm dependencies |
| npm | Installed with Node.js |
| Redis | 7.x |
| Git | Latest stable version |

You will also need:

- A Google Gemini API key for AI functionality.
- A terminal or command prompt.
- A code editor such as Visual Studio Code.

Python dependencies are listed in:

```text
requirements.txt
```

JavaScript dependencies are listed in:

```text
package.json
```

---

# 14. Installation and Setup

Follow the instructions below to run DEVTRACE locally.

The commands are primarily written for Windows PowerShell.

## Step 1: Clone the Repository

```bash
git clone https://github.com/MasrafiSiam/DEVTRACE.git
```

Navigate into the project directory:

```bash
cd DEVTRACE
```

## Step 2: Create a Python Virtual Environment

Using Python 3.11:

```powershell
py -3.11 -m venv .venv
```

Activate the environment:

```powershell
.venv\Scripts\Activate.ps1
```

For Command Prompt:

```cmd
.venv\Scripts\activate.bat
```

For Linux or macOS:

```bash
source .venv/bin/activate
```

Verify Python:

```bash
python --version
```

## Step 3: Install Python Dependencies

Upgrade pip:

```bash
python -m pip install --upgrade pip
```

Install the dependencies:

```bash
pip install -r requirements.txt
```

This installs Django, Channels, Daphne, Redis integration, pycrdt, the Google GenAI SDK, and the other required Python packages.

## Step 4: Install Redis

Redis is required for the Django Channels layer.

One way to run Redis locally is through Docker.

Install Docker Desktop, then execute:

```bash
docker run -d --name devtrace-redis -p 6379:6379 redis:7-alpine
```

Check that the container is running:

```bash
docker ps
```

Test Redis:

```bash
docker exec -it devtrace-redis redis-cli ping
```

Expected response:

```text
PONG
```

Redis must remain running while using DEVTRACE.

## Step 5: Configure Environment Variables

Create a `.env` file in the project root.

The project root should contain:

```text
DEVTRACE/
├── manage.py
├── .env
├── requirements.txt
└── ...
```

Add the following configuration:

```ini
DJANGO_SECRET_KEY=replace-with-a-long-random-secret-key

GEMINI_API_KEY=your-gemini-api-key

AI_PROVIDER=gemini

GEMINI_MODEL=your-supported-gemini-model
```

Important:

- Never commit your actual `.env` file.
- Never expose your Django secret key.
- Never upload your Gemini API key to GitHub.
- The Gemini API key is needed for AI functionality, but the other application features do not require it.

The current project configuration loads `.env` through `python-dotenv`.

## Step 6: Install Node.js Dependencies

DEVTRACE uses Node.js and npm to bundle its frontend JavaScript.

Install the dependencies:

```bash
npm install
```

Alternatively, when using the committed lockfile:

```bash
npm ci
```

This installs:

- esbuild
- monaco-editor
- y-monaco
- y-protocols
- y-websocket
- yjs

Node.js is used for frontend dependency management and building. It is not required to run the Django backend itself.

## Step 7: Build the Frontend

DEVTRACE uses esbuild to bundle the JavaScript modules.

Run:

```bash
npm run build
```

This command executes two builds:

```bash
npm run build:collab
npm run build:workspace
```

### Collaborative Editor Build

```bash
npm run build:collab
```

Entry point:

```text
frontend_src/collaboration/collaborative_editor.js
```

Output directory:

```text
static/collaboration/js/
```

### Workspace Build

```bash
npm run build:workspace
```

Entry point:

```text
frontend_src/workspace/js/editor.js
```

Output directory:

```text
static/workspace/js/
```

The build process bundles the required JavaScript modules and handles Monaco Editor font assets.

**Important:** Whenever you modify the frontend source files, rebuild the frontend before testing the changes.

```bash
npm run build
```

## Step 8: Apply Database Migrations

Run:

```bash
python manage.py makemigrations
```

Then:

```bash
python manage.py migrate
```

This creates the database tables required by Django and DEVTRACE.

The application currently uses SQLite.

The database file is:

```text
db.sqlite3
```

## Step 9: Create a Superuser

Run:

```bash
python manage.py createsuperuser
```

Follow the prompts to create an administrator account.

The Django administration panel will be available at:

```text
http://127.0.0.1:8000/admin/
```

## Step 10: Check the Application

Run Django's system checks:

```bash
python manage.py check
```

If everything is configured correctly, Django should report no system-check issues.

---

# 15. Environment Configuration

The current configuration is located in:

```text
DEVTRACE/settings.py
```

Important environment variables:

| Variable | Purpose |
|---|---|
| DJANGO_SECRET_KEY | Django cryptographic secret |
| GEMINI_API_KEY | Google Gemini API authentication |
| AI_PROVIDER | AI provider selection |
| GEMINI_MODEL | Gemini model selection |

The current application configuration also includes:

**Database**

```python
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": BASE_DIR / "db.sqlite3",
    }
}
```

**ASGI**

```python
ASGI_APPLICATION = "DEVTRACE.asgi.application"
```

**Redis Channel Layer**

```python
CHANNEL_LAYERS = {
    "default": {
        "BACKEND": "channels_redis.core.RedisChannelLayer",
        "CONFIG": {
            "hosts": [
                "redis://127.0.0.1:6379"
            ],
        },
    },
}
```

These settings connect Django Channels to the locally running Redis instance.

---

# 16. Running the Application

Once all dependencies are installed and Redis is running, DEVTRACE can be started.

## Step 1: Activate the Virtual Environment

```powershell
.venv\Scripts\Activate.ps1
```

## Step 2: Start Redis

If the Redis container already exists:

```bash
docker start devtrace-redis
```

Check Redis:

```bash
docker exec -it devtrace-redis redis-cli ping
```

## Step 3: Start the Django Application

Run:

```bash
python manage.py runserver
```

For an explicit Daphne launch, use:

```bash
daphne -b 127.0.0.1 -p 8000 DEVTRACE.asgi:application
```

## Step 4: Open DEVTRACE

Visit:

```text
http://127.0.0.1:8000/
```

The application should now be available locally.

## Step 5: Test Collaborative Editing

For a basic collaboration test:

1. Register two different user accounts.
2. Log in with the first account.
3. Create a project.
4. Invite the second account.
5. Accept the invitation using the second account.
6. Open the project workspace in the first browser.
7. Open the same project in a second browser or private browsing session.
8. Select the same file in both sessions.
9. Type code in one browser.
10. Verify that the changes appear in the other browser.

Make sure both users have access to the project and Redis is running.

---

# 17. Application URLs and WebSocket Endpoints

## HTTP Routes

### Authentication

| Method | Endpoint | Purpose |
|---|---|---|
| GET/POST | `/accounts/signup/` | User registration |
| GET/POST | `/accounts/login/` | User login |
| GET | `/accounts/profile/` | User profile |
| GET/POST | `/accounts/profile/edit/` | Edit profile |
| GET/POST | `/accounts/logout/` | User logout |

### Projects

| Endpoint | Purpose |
|---|---|
| `/projects/` | Project list |
| `/projects/create/` | Create project |
| `/projects/<id>/` | Project details |
| `/projects/invitations/` | Invitation list |
| `/projects/<id>/invite/` | Invite a user |
| `/projects/<id>/members/<user_id>/role/` | Change member role |
| `/projects/<id>/members/<user_id>/remove/` | Remove member |
| `/projects/invitations/<id>/cancel/` | Cancel invitation |
| `/projects/invitations/<id>/respond/` | Respond to invitation |

### Workspace

| Endpoint | Purpose |
|---|---|
| `/workspace/project/<id>/editor` | Open code editor |
| `/workspace/projects/<id>/files/create/` | Create file |
| `/workspace/projects/<id>/files/<file_id>/commit/` | Commit file |
| `/workspace/projects/<id>/files/<file_id>/history/` | Retrieve file history |
| `/workspace/projects/<id>/files/<file_id>/versions/<version_id>/` | Retrieve version details |
| `/workspace/projects/<id>/files/<file_id>/ai/` | AI assistance |
| `/workspace/projects/<id>/files/<file_id>/delete/` | Delete file |

### Messaging

```http
GET /messaging/projects/<project_id>/chat/history/
```

## WebSocket Routes

### Project Chat

```text
ws/projects/<project_id>/chat/
```

Example:

```text
ws/projects/5/chat/
```

### Collaborative Editing

```text
ws/collaboration/files/<file_id>/
```

Example:

```text
ws/collaboration/files/15/
```

The WebSocket connections use Django's authentication middleware and allowed-host origin validation.

---

# 18. How the Application Works

This section provides an overview of the major internal workflows.

## 18.1 Creating a Project

1. A logged-in user submits a project creation form.
2. Django validates the submitted data.
3. A new `WorkspaceProject` record is created.
4. The creator receives owner membership.
5. The project becomes available in the user's project list.

## 18.2 Inviting a Collaborator

1. The owner opens the project member interface.
2. The owner selects a registered user.
3. The owner selects the intended role.
4. Django creates an `Invitation`.
5. The recipient sees the invitation.
6. The recipient accepts or rejects it.
7. On acceptance, project membership is created or updated.

## 18.3 Opening the Editor

1. The user opens the project editor.
2. Django verifies project access.
3. The project files are loaded.
4. The selected file is determined.
5. The workspace template is rendered.
6. The bundled JavaScript initializes Monaco.
7. The collaborative editor establishes a WebSocket connection.

## 18.4 Editing a File Collaboratively

1. Monaco handles user input.
2. Yjs updates the shared browser document.
3. y-monaco synchronizes Monaco with Yjs.
4. y-websocket sends updates to the backend.
5. pycrdt processes the collaboration protocol.
6. Django Channels distributes updates.
7. Other connected users apply the updates.
8. Their Monaco instances reflect the changes.

## 18.5 Committing a File

1. The developer requests a commit.
2. The frontend reads the current editor content.
3. The current collaborative state is serialized.
4. The frontend sends the content and state to Django.
5. Django validates access and the commit message.
6. The previous committed content is recorded.
7. The new content is saved.
8. The commit appears in file history.

## 18.6 Requesting AI Assistance

1. The user opens the AI assistant.
2. The user selects code review or suggestion.
3. The frontend sends the current file and optional prompt.
4. Django verifies permissions.
5. The AI service constructs the Gemini request.
6. Gemini returns structured JSON.
7. Django validates the response.
8. The frontend displays the review and suggested code.
9. The developer can import the suggested replacement code.

---

# 19. Troubleshooting

## Redis Connection Error

Possible error:

```text
ConnectionError: Error connecting to Redis
```

Solution:

Check whether Redis is running:

```bash
docker ps
```

Start the container:

```bash
docker start devtrace-redis
```

Test the connection:

```bash
docker exec -it devtrace-redis redis-cli ping
```

## WebSocket Connection Failure

Check the following:

- Daphne or the ASGI development server is running.
- Redis is running.
- The user is authenticated.
- The user has project membership.
- The WebSocket URL is correct.
- The browser is connecting to the correct host and port.

Inspect browser developer tools under the Network tab and select the WebSocket connection.

## Monaco Editor Does Not Load

Check whether the frontend has been built:

```bash
npm run build
```

Verify that the generated files exist:

```text
static/workspace/js/
static/collaboration/js/
```

Also verify that Monaco worker and font assets were generated.

## Changes Are Not Synchronizing

Check:

1. Both users are opening the same project file.
2. Both WebSocket connections are established.
3. Both users have access to the project.
4. Redis is reachable.
5. The frontend bundle is up to date.
6. The backend collaboration consumer is receiving binary messages.

## AI Assistant Not Working

Check that `.env` contains:

```ini
GEMINI_API_KEY=your-api-key
AI_PROVIDER=gemini
GEMINI_MODEL=your-supported-gemini-model
```

Restart the Django server after changing environment variables.

Also verify API access, model availability, quota, and network connectivity.

## Database Migration Problems

Run:

```bash
python manage.py makemigrations
python manage.py migrate
```

Check the output for migration errors.

Do not delete an existing database if it contains important project information.

## Frontend Changes Not Appearing

Rebuild the frontend:

```bash
npm run build
```

Refresh the browser and inspect the Network and Console tabs.

---

# 20. Security Considerations

DEVTRACE includes authentication, authorization, and input validation, but the current development configuration is not production-ready.

Before deployment, the following changes are necessary:

- Set `DEBUG = False`.
- Configure production `ALLOWED_HOSTS`.
- Use a strong secret key from environment variables.
- Use HTTPS and secure WebSocket connections (`wss://`).
- Configure secure session and CSRF cookies.
- Restrict Redis access.
- Never expose Redis publicly.
- Use proper production database configuration.
- Configure static and media file serving.
- Apply rate limits to sensitive endpoints.
- Validate and limit WebSocket payload sizes.
- Ensure viewer permissions are enforced server-side.
- Review file commit and restoration transactions.
- Protect AI API credentials.
- Configure logging and error monitoring.

The current collaboration document cache is process-local. A production multi-worker deployment needs a deliberate shared persistence and synchronization strategy.

---

# 21. Future Improvements

Potential areas for future development include:

- Docker-based code execution sandbox.
- Support for executing code in isolated environments.
- More advanced debugging tools.
- Breakpoints and debugging integration.
- Git integration.
- Branch management.
- Pull request workflows.
- Advanced AI debugging.
- AI-generated test cases.
- Persistent distributed collaboration storage.
- Multi-worker collaboration support.
- PostgreSQL migration.
- Production deployment.
- Automated testing and CI/CD.
- More advanced project activity tracking.

---

# 22. Contributors

DEVTRACE is a collaborative software engineering project developed as part of an academic software engineering project.

The project is designed to demonstrate practical implementation of:

- Full-stack web development.
- Django application architecture.
- Asynchronous backend programming.
- WebSocket communication.
- Redis-based messaging.
- CRDT-based collaborative editing.
- Database design.
- Role-based access control.
- AI integration.
- Frontend modularization.

---

## License

Copyright (c) 2026 DEVTRACE Contributors. All Rights Reserved.

This project is currently not distributed under an open-source license.
Unauthorized copying, modification, distribution, or commercial use
of this project's source code is prohibited without prior permission
from the copyright holders.

---

# Acknowledgements

DEVTRACE uses several open-source technologies:

- [Django](https://www.djangoproject.com/)
- [Django Channels](https://channels.readthedocs.io/)
- [Redis](https://redis.io/)
- [Daphne](https://github.com/django/daphne)
- [Yjs](https://yjs.dev/)
- [pycrdt](https://github.com/jupyter-server/pycrdt)
- [Monaco Editor](https://microsoft.github.io/monaco-editor/)
- [esbuild](https://esbuild.github.io/)
- [Google Gemini](https://ai.google.dev/)

---

**DEVTRACE — Code Together. Debug Together. Build Together.**
