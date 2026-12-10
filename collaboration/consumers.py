
import asyncio

from channels.db import database_sync_to_async
from pycrdt import Doc, Text
from pycrdt.websocket.django_channels_consumer import YjsConsumer

from projects.models import ProjectFile, Membership


# One shared Yjs document per file, within this ASGI worker.
_documents = {}

# Protect document creation and incoming updates.
_document_lock = asyncio.Lock()


class ProjectFileConsumer(YjsConsumer):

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

        await super().connect()

    def make_room_name(self):
        return f"project_file_{self.file_id}"

    async def make_ydoc(self):
        async with _document_lock:

            if self.file_id not in _documents:
                file_data = await self.load_document_data()

                doc = Doc()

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

        # A valid Yjs sync message needs at least its message type
        # and sync subtype.
        if len(bytes_data) < 2:
            await self.close(code=4400)
            return

        message_type = bytes_data[0]
        message_subtype = bytes_data[1]

        # Viewers may request synchronization, but cannot submit
        # document updates.
        #
        # Yjs message type 0 = SYNC
        # Sync subtype 0 = SYNC_STEP1
        # Sync subtype 1 = SYNC_STEP2
        # Sync subtype 2 = UPDATE
        #
        # A read-only browser must also be configured on the frontend.
        if (
            not self.can_edit
            and message_type == 0
            and message_subtype in (1, 2)
        ):
            return

        async with _document_lock:
            await super().receive(
                text_data=text_data,
                bytes_data=bytes_data,
            )

    # Important:
    # There is intentionally no database persistence here.
    # The HTTP Save endpoint is the only place that saves
    # document content and Yjs state to the database.
