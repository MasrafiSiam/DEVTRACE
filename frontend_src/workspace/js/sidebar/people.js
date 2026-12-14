
const ACTIVITY_PRIORITY = {
  typing: 3,
  active: 2,
  idle: 1,
  away: 0,
};

const ACTIVITY_TEXT = {
  typing: "typing",
  active: "",
  idle: "idle",
  away: "away",
};

const MAX_TOPBAR_AVATARS = 4;

const ROLE_RANK = {
  viewer: 0,
  editor: 1,
  owner: 2,
};

const ROLE_LABEL = {
  viewer: "Viewer",
  editor: "Editor",
  owner: "Owner",
};

export function initializePeople({
  collaborativeEditor,
}) {
  const peopleList = document.getElementById("people-list");
  const peopleCount = document.getElementById("people-count");
  const peopleBadge = document.getElementById("people-badge");

  const presencePanel = document.getElementById(
    "collaborator-presence"
  );

  const topbarPresence = document.getElementById("topbar-presence");
  const activityStatus = document.getElementById("activity-status");

  let latestCollaborators = [];
  let lastPresenceSignature = "";

  function createAvatar(user, extraClass = "") {
    const avatar = document.createElement("span");

    avatar.className = `presence-avatar ${extraClass}`.trim();
    avatar.style.setProperty("--user-color", user.color);
    avatar.textContent = (user.name.charAt(0) || "?").toUpperCase();

    return avatar;
  }

  function groupCollaboratorsByUser(collaborators) {
    const people = new Map();

    collaborators.forEach((entry) => {
      let person = people.get(entry.user.id);

      if (!person) {
        person = {
          user: entry.user,
          isSelf: false,
          activity: entry.activity,
          role: entry.user.role,
          joinedAt: entry.user.joinedAt,
          cursorClientId: null,
          cursor: null,
          tabs: 0,
        };

        people.set(entry.user.id, person);
      }

      person.tabs += 1;
      person.isSelf = person.isSelf || entry.isSelf;

      if (
        ACTIVITY_PRIORITY[entry.activity] >
        ACTIVITY_PRIORITY[person.activity]
      ) {
        person.activity = entry.activity;
      }

      if (
        ROLE_RANK[entry.user.role] >
        ROLE_RANK[person.role]
      ) {
        person.role = entry.user.role;
      }

      if (
        entry.user.joinedAt &&
        (!person.joinedAt ||
          entry.user.joinedAt < person.joinedAt)
      ) {
        person.joinedAt = entry.user.joinedAt;
      }

      if (entry.cursor && !person.cursor) {
        person.cursor = entry.cursor;
      }

      if (
        entry.cursor &&
        !entry.isSelf &&
        !person.cursorClientId
      ) {
        person.cursorClientId = entry.clientId;
        person.cursor = entry.cursor;
      }
    });

    return Array.from(people.values()).sort((a, b) => {
      if (a.isSelf !== b.isSelf) {
        return a.isSelf ? -1 : 1;
      }

      return a.user.name.localeCompare(b.user.name);
    });
  }

  function describePerson(person) {
    const parts = [person.user.name];

    if (person.isSelf) parts.push("(you)");

    const activity = ACTIVITY_TEXT[person.activity];

    if (activity) parts.push(`— ${activity}`);

    if (person.cursor) {
      parts.push(
        `· Ln ${person.cursor.line}, Col ${person.cursor.column}`
      );
    }

    if (person.cursorClientId) {
      parts.push("· click to jump to their cursor");
    }

    return parts.join(" ");
  }

  function jumpToCursor(clientId) {
    if (collaborativeEditor && clientId) {
      collaborativeEditor.jumpToCollaborator(clientId);
    }
  }

  function renderPresenceBar(people) {
    if (!presencePanel) return;

    presencePanel.replaceChildren();

    const heading = document.createElement("span");

    heading.className = "presence-heading";
    heading.textContent = `ONLINE · ${people.length}`;

    presencePanel.appendChild(heading);

    people.forEach((person) => {
      const chip = document.createElement("button");

      chip.type = "button";
      chip.className = "presence-chip";
      chip.dataset.activity = person.activity;
      chip.style.setProperty("--user-color", person.user.color);
      chip.title = describePerson(person);

      if (person.isSelf) {
        chip.classList.add("is-self");
      }

      const avatar = createAvatar(person.user);

      const dot = document.createElement("span");
      dot.className = "presence-activity-dot";
      avatar.appendChild(dot);

      const name = document.createElement("span");

      name.className = "presence-name";
      name.textContent = person.isSelf
        ? `${person.user.name} (you)`
        : person.user.name;

      chip.append(avatar, name);

      if (person.role === "viewer") {
        const badge = document.createElement("span");

        badge.className = "presence-badge";
        badge.textContent = "viewer";
        chip.appendChild(badge);
      }

      if (person.activity === "typing") {
        const typing = document.createElement("span");

        typing.className = "presence-typing";
        typing.setAttribute("aria-label", "typing");
        typing.innerHTML = "<i></i><i></i><i></i>";

        chip.appendChild(typing);

      } else if (ACTIVITY_TEXT[person.activity]) {
        const state = document.createElement("span");

        state.className = "presence-state";
        state.textContent = ACTIVITY_TEXT[person.activity];

        chip.appendChild(state);
      }

      if (person.cursor && !person.isSelf) {
        const line = document.createElement("span");

        line.className = "presence-line";
        line.textContent = `Ln ${person.cursor.line}`;

        chip.appendChild(line);
      }

      if (person.cursorClientId) {
        chip.addEventListener("click", () => {
          jumpToCursor(person.cursorClientId);
        });
      } else {
        chip.classList.add("no-cursor");
      }

      presencePanel.appendChild(chip);
    });

    if (people.length <= 1) {
      const empty = document.createElement("span");

      empty.className = "presence-empty";
      empty.textContent = "Only you are here right now.";

      presencePanel.appendChild(empty);
    }
  }

  function renderTopbarPresence(people) {
    if (!topbarPresence) return;

    topbarPresence.replaceChildren();

    if (people.length === 0) {
      topbarPresence.hidden = true;
      return;
    }

    topbarPresence.hidden = false;

    const stack = document.createElement("span");
    stack.className = "presence-stack";

    people.slice(0, MAX_TOPBAR_AVATARS).forEach((person) => {
      const avatar = createAvatar(person.user);

      avatar.dataset.activity = person.activity;
      avatar.title = describePerson(person);

      stack.appendChild(avatar);
    });

    if (people.length > MAX_TOPBAR_AVATARS) {
      const more = document.createElement("span");

      more.className = "presence-avatar presence-more";
      more.textContent = `+${people.length - MAX_TOPBAR_AVATARS}`;

      stack.appendChild(more);
    }

    const count = document.createElement("span");

    count.className = "presence-count";
    count.textContent =
      people.length === 1
        ? "1 active"
        : `${people.length} active`;

    topbarPresence.append(stack, count);
  }

  function renderActivityStatus(people) {
    if (!activityStatus) return;

    const typingNames = people
      .filter(
        (person) =>
          !person.isSelf && person.activity === "typing"
      )
      .map((person) => person.user.name);

    if (typingNames.length === 0) {
      activityStatus.textContent = "";
      activityStatus.hidden = true;
      return;
    }

    let message;

    if (typingNames.length === 1) {
      message = `${typingNames[0]} is typing…`;
    } else if (typingNames.length === 2) {
      message = `${typingNames[0]} and ${typingNames[1]} are typing…`;
    } else {
      message = `${typingNames.length} people are typing…`;
    }

    activityStatus.textContent = message;
    activityStatus.hidden = false;
  }

  function formatDuration(since) {
    if (!since) return "—";

    const minutes = Math.max(
      0,
      Math.floor((Date.now() - since) / 60000)
    );

    if (minutes < 1) return "just joined";
    if (minutes < 60) return `${minutes} min`;

    const hours = Math.floor(minutes / 60);

    return `${hours} h ${minutes % 60} min`;
  }

  function renderPeopleCards(people) {
    if (peopleCount) {
      peopleCount.textContent = people.length
        ? `${people.length} online`
        : "";
    }

    if (peopleBadge) {
      peopleBadge.hidden = people.length === 0;
      peopleBadge.textContent = String(people.length);
    }

    if (!peopleList) return;

    peopleList.replaceChildren();

    if (people.length === 0) {
      const empty = document.createElement("p");

      empty.className = "empty-state";
      empty.textContent = "Nobody is connected right now.";

      peopleList.appendChild(empty);
      return;
    }

    people.forEach((person) => {
      const card = document.createElement("article");

      card.className = "person-card";
      card.dataset.activity = person.activity;
      card.style.setProperty("--user-color", person.user.color);

      if (person.isSelf) {
        card.classList.add("is-self");
      }

      const head = document.createElement("div");
      head.className = "person-head";

      const avatar = createAvatar(
        person.user,
        "person-avatar"
      );

      const who = document.createElement("div");
      who.className = "person-who";

      const name = document.createElement("div");
      name.className = "person-name";
      name.textContent = person.user.name;

      if (person.isSelf) {
        const you = document.createElement("span");

        you.className = "person-you";
        you.textContent = "you";

        name.appendChild(you);
      }

      const role = document.createElement("span");

      role.className = `role-badge role-${person.role}`;
      role.textContent = ROLE_LABEL[person.role] || "Editor";

      who.append(name, role);

      const status = document.createElement("span");

      status.className = "person-status";
      status.textContent =
        person.activity === "active"
          ? "online"
          : person.activity;

      head.append(avatar, who, status);

      const details = document.createElement("dl");
      details.className = "person-details";

      const addDetail = (label, value, extraClass = "") => {
        const row = document.createElement("div");
        const dt = document.createElement("dt");
        const dd = document.createElement("dd");

        dt.textContent = label;
        dd.textContent = value;

        if (extraClass) dd.className = extraClass;

        row.append(dt, dd);
        details.appendChild(row);
      };

      addDetail(
        "Cursor",
        person.cursor
          ? `Ln ${person.cursor.line}, Col ${person.cursor.column}`
          : "—",
        person.isSelf ? "person-cursor" : ""
      );

      addDetail("Online for", formatDuration(person.joinedAt));
      addDetail("Open tabs", String(person.tabs));

      card.append(head, details);

      if (person.cursorClientId) {
        const jump = document.createElement("button");

        jump.type = "button";
        jump.className = "secondary-button person-jump";
        jump.textContent = "Go to cursor";

        jump.addEventListener("click", () => {
          jumpToCursor(person.cursorClientId);
        });

        card.appendChild(jump);
      }

      peopleList.appendChild(card);
    });
  }

  function presenceSignature(people) {
    return JSON.stringify(
      people.map((person) => [
        person.user.id,
        person.user.name,
        person.role,
        person.activity,
        person.tabs,
        person.isSelf ? null : person.cursor,
        formatDuration(person.joinedAt),
      ])
    );
  }

  function renderPresence(collaborators) {
    latestCollaborators = collaborators;

    const people = groupCollaboratorsByUser(collaborators);

    renderActivityStatus(people);

    const signature = presenceSignature(people);

    if (signature === lastPresenceSignature) return;

    lastPresenceSignature = signature;

    renderPresenceBar(people);
    renderTopbarPresence(people);
    renderPeopleCards(people);
  }

  // Keep the online duration labels fresh.
  const durationInterval = setInterval(() => {
    if (latestCollaborators.length) {
      lastPresenceSignature = "";
      renderPresence(latestCollaborators);
    }
  }, 30000);

  function destroy() {
    clearInterval(durationInterval);
  }

  return {
    renderPresence,
    destroy,
    jumpToCursor,
  };
}
