
import asyncio
import json

from channels.db import database_sync_to_async
from pycrdt import Doc, Text, handle_sync_message
from pycrdt.websocket.django_channels_consumer import (
    YjsConsumer,
    _WebsocketShim,
)

from projects.models import ProjectFile, Membership


# One shared Yjs document per file, within this ASGI worker.
_documents = {}

# Protect document creation.
_document_lock = asyncio.Lock()

# One lock per file, so busy files never slow down other files.
_file_locks = {}

# How many websockets are connected to each file, and the pending
# "forget this document" timers for files nobody is connected to.
_connection_counts = {}
_eviction_timers = {}

# An unsaved shared document is kept in memory this long after the last
# person leaves, so a page refresh or a short network drop loses nothing.
# After that it is dropped and the next visitor starts from the database.
DOCUMENT_KEEP_ALIVE_SECONDS = 30 * 60

# Every server process seeds an empty document with the SAME client id.
# That makes the seeded text identical on every restart, so a browser
# that reconnects after a server restart merges cleanly instead of
# ending up with the file content duplicated.
SEED_CLIENT_ID = 1

# Yjs message types
YJS_MESSAGE_SYNC = 0

# Yjs sync sub-types
YJS_SYNC_STEP1 = 0
YJS_SYNC_STEP2 = 1
YJS_SYNC_UPDATE = 2


def _file_lock(file_id):
    lock = _file_locks.get(file_id)

    if lock is None:
        lock = _file_locks[file_id] = asyncio.Lock()

    return lock


def _forget_document(file_id):
    _eviction_timers.pop(file_id, None)

    if _connection_counts.get(file_id, 0) > 0:
        return

    _documents.pop(file_id, None)
    _file_locks.pop(file_id, None)
    _connection_counts.pop(file_id, None)
    _awareness.pop(file_id, None)

# Live presence (Yjs "awareness") per file, within this ASGI worker.
#
#   _awareness[file_id][yjs_client_id] = {
#       "clock": int,
#       "state": str,          # raw JSON string sent by the browser
#       "owner": str,          # channel_name of the websocket that owns it
#   }
#
# Awareness is ephemeral: it is never written to the database. It is only
# cached so that a collaborator who joins late immediately sees everyone who
# is already online (cursors, selections, names), and so that a dropped
# connection is turned into an instant "left" event for everyone else instead
# of lingering for ~30 seconds.
_awareness = {}

# Yjs message type 1 = AWARENESS
YJS_MESSAGE_AWARENESS = 1

# Awareness updates are tiny (a name, a colour and a cursor range).
MAX_AWARENESS_BYTES = 16 * 1024


def _write_var_uint(value):
    out = bytearray()

    while value > 0x7F:
        out.append(0x80 | (value & 0x7F))
        value >>= 7

    out.append(value & 0x7F)

    return bytes(out)


def _read_var_uint(data, pos):
    result = 0
    shift = 0

    while True:
        if pos >= len(data) or shift > 63:
            raise ValueError("Malformed variable-length integer.")

        byte = data[pos]
        pos += 1
        result |= (byte & 0x7F) << shift

        if byte < 0x80:
            return result, pos

        shift += 7


def decode_awareness_message(message):
    """
    Decode a Yjs awareness message into [(client_id, clock, state_json)].

    Raises ValueError if the message is malformed.
    """
    if not message or message[0] != YJS_MESSAGE_AWARENESS:
        raise ValueError("Not an awareness message.")

    pos = 1
    length, pos = _read_var_uint(message, pos)
    end = pos + length

    if end > len(message):
        raise ValueError("Awareness payload is truncated.")

    count, pos = _read_var_uint(message, pos)

    if count > 64:
        raise ValueError("Too many awareness entries.")

    entries = []

    for _ in range(count):
        client_id, pos = _read_var_uint(message, pos)
        clock, pos = _read_var_uint(message, pos)
        size, pos = _read_var_uint(message, pos)

        if pos + size > end:
            raise ValueError("Awareness state is truncated.")

        state = message[pos:pos + size].decode("utf-8")
        pos += size

        entries.append((client_id, clock, state))

    return entries


def encode_awareness_message(entries):
    """Encode [(client_id, clock, state_json)] as a Yjs awareness message."""
    payload = bytearray(_write_var_uint(len(entries)))

    for client_id, clock, state in entries:
        raw = state.encode("utf-8")

        payload += _write_var_uint(client_id)
        payload += _write_var_uint(clock)
        payload += _write_var_uint(len(raw))
        payload += raw

    return (
        bytes([YJS_MESSAGE_AWARENESS])
        + _write_var_uint(len(payload))
        + bytes(payload)
    )


class ProjectFileConsumer(YjsConsumer):

    def _make_websocket_shim(self, path):
        # The default shim broadcasts the server's replies to EVERYONE in
        # the room. Replies belong to the one browser that asked.
        return _WebsocketShim(path, self.send_to_this_browser)

    async def send_to_this_browser(self, message):
        await self.send(bytes_data=message)

    async def send_message(self, message_wrapper):
        # Never echo a browser's own updates back to it.
        if message_wrapper.get("origin") == self.channel_name:
            return

        await self.send(bytes_data=message_wrapper["message"])

    async def broadcast_to_others(self, message):
        await self.channel_layer.group_send(
            self.room_name,
            {
                "type": "send_message",
                "message": message,
                "origin": self.channel_name,
            },
        )

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)

        # The Yjs client id of the browser tab on this websocket.
        #
        # y-websocket also re-broadcasts OTHER people's presence through
        # its own socket, so a socket may only own the one id it announced
        # about itself (always the first awareness entry a browser sends).
        self.client_id = None
        self.counted = False

    async def connect(self):
        user = self.scope["user"]

        if not user.is_authenticated:
            await self.close(code=4401)
            return

        try:
            self.file_id = int(
                self.scope["url_route"]["kwargs"]["file_id"]
            )
        except (ValueError, TypeError, KeyError):
            await self.close(code=4400)
            return

        access = await self.get_file_access(
            self.file_id,
            user.id,
        )

        if access is None:
            await self.close(code=4403)
            return

        self.user_id = user.id
        self.can_edit = access["can_edit"]

        # Someone is here, so the document must not be forgotten.
        timer = _eviction_timers.pop(self.file_id, None)

        if timer is not None:
            timer.cancel()

        _connection_counts[self.file_id] = (
            _connection_counts.get(self.file_id, 0) + 1
        )
        self.counted = True

        await super().connect()

        # Show the newcomer everyone who is already online.
        await self.send_existing_awareness()

    def make_room_name(self):
        return f"project_file_{self.file_id}"

    async def make_ydoc(self):
        async with _document_lock:

            if self.file_id not in _documents:
                file_data = await self.load_document_data()

                doc = Doc(client_id=SEED_CLIENT_ID)

                if file_data:
                    state, content = file_data

                    if state:
                        # Restore the last explicitly saved Yjs state.
                        doc.apply_update(bytes(state))

                    elif content:
                        # Initialize Yjs from existing file content.
                        ytext = doc.get("monaco", type=Text)
                        ytext.insert(0, content)

                _documents[self.file_id] = doc

            return _documents[self.file_id]

    @database_sync_to_async
    def get_file_access(self, file_id, user_id):

        project_file = ProjectFile.objects.select_related(
            "project"
        ).filter(
            pk=file_id
        ).first()

        if project_file is None:
            return None

        project = project_file.project

        # Project owner automatically has full access.
        if project.owner_id == user_id:
            return {
                "can_edit": True,
            }

        membership = Membership.objects.filter(
            project_id=project.id,
            user_id=user_id,
        ).first()

        if membership is None:
            return None

        return {
            "can_edit": membership.role in (
                Membership.Role.OWNER,
                Membership.Role.EDITOR,
            )
        }

    @database_sync_to_async
    def load_document_data(self):

        return ProjectFile.objects.filter(
            pk=self.file_id
        ).values_list(
            "collab_state",
            "content",
        ).first()

    async def receive(self, text_data=None, bytes_data=None):

        if bytes_data is None:
            return

        # A valid Yjs message needs at least its type and subtype.
        if len(bytes_data) < 2:     #ws.send(new Uint8Array([0]));
            await self.close(code=4400)
            return

        message_type = bytes_data[0]
        message_subtype = bytes_data[1]

        # PRESENCE (cursors, selections, who is typing).
        # Allowed for viewers too, so everybody can see who is online.
        if message_type == YJS_MESSAGE_AWARENESS:
            await self.receive_awareness(bytes_data)
            return

        if message_type != YJS_MESSAGE_SYNC:
            return

        is_update = message_subtype in (YJS_SYNC_STEP2, YJS_SYNC_UPDATE)

        # Viewers may ask for the document, but cannot change it.
        if is_update and not self.can_edit:
            return

        async with _file_lock(self.file_id):
            reply = handle_sync_message(bytes_data[1:], self.ydoc)

        # "What do you have?" is answered to the asker only.
        if reply is not None:
            await self.send_to_this_browser(reply)

        # Edits go to everybody else. Requests for the document do not.
        if is_update:
            await self.broadcast_to_others(bytes_data)

    async def receive_awareness(self, bytes_data):
        if len(bytes_data) > MAX_AWARENESS_BYTES:
            return

        entries = self.track_awareness(bytes_data)

        if not entries:
            return

        # A browser may only speak for itself. y-websocket also forwards
        # other people's presence through its own socket, which only
        # multiplies traffic (every cursor move would be relayed N times).
        own = [entry for entry in entries if entry[0] == self.client_id]

        if own:
            await self.broadcast_to_others(encode_awareness_message(own))

    # ------------------------------------------------------------------
    # Presence tracking (in memory only, never saved to the database)
    # ------------------------------------------------------------------

    def track_awareness(self, message):
        """
        Remember the latest presence state of the browser on this socket.

        Returns the decoded entries, or None when the message is malformed
        and must be dropped.
        """
        try:
            entries = decode_awareness_message(message)

            for _client_id, _clock, state in entries:
                json.loads(state)

        except (ValueError, UnicodeDecodeError):
            return None

        # A browser's first message describes only itself.
        if self.client_id is None and len(entries) == 1:
            self.client_id = entries[0][0]

        if self.client_id is None:
            return []

        room = _awareness.setdefault(self.file_id, {})

        for client_id, clock, state in entries:
            # Messages about other people are just relayed.
            if client_id != self.client_id:
                continue

            if state == "null":
                # The browser announced that it went offline.
                current = room.get(client_id)

                if current and current["owner"] == self.channel_name:
                    del room[client_id]

                continue

            room[client_id] = {
                "clock": clock,
                "state": state,
                "owner": self.channel_name,
            }

        return entries

    async def send_existing_awareness(self):
        """Send the current presence of everyone in the room to this socket."""
        room = _awareness.get(self.file_id)

        if not room:
            return

        entries = [
            (client_id, item["clock"], item["state"])
            for client_id, item in room.items()
            if item["owner"] != self.channel_name
        ]

        if not entries:
            return

        await self.send(bytes_data=encode_awareness_message(entries))

    async def disconnect(self, code):
        removed = []

        room = _awareness.get(getattr(self, "file_id", None))

        if room is not None and self.client_id is not None:
            item = room.get(self.client_id)

            # Skip an id that a newer websocket (a reconnect) took over.
            if item and item["owner"] == self.channel_name:
                del room[self.client_id]
                removed.append((self.client_id, item["clock"] + 1, "null"))

            if not room:
                _awareness.pop(self.file_id, None)

        if getattr(self, "counted", False):
            self.counted = False

            remaining = _connection_counts.get(self.file_id, 1) - 1
            _connection_counts[self.file_id] = max(remaining, 0)

            if remaining <= 0:
                loop = asyncio.get_running_loop()

                _eviction_timers[self.file_id] = loop.call_later(
                    DOCUMENT_KEEP_ALIVE_SECONDS,
                    _forget_document,
                    self.file_id,
                )

        if getattr(self, "room_name", None):
            await super().disconnect(code)

            # Tell everyone else immediately that this user is gone.
            if removed:
                await self.channel_layer.group_send(
                    self.room_name,
                    {
                        "type": "send_message",
                        "message": encode_awareness_message(removed),
                    },
                )


