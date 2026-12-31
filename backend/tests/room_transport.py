"""In-memory transport for the v2 reader and guarded writes."""

from backend.app.room_state import ACTIVE, BATCH, SEAL, digest, empty_fields, encode_room, manifest, room_field


class MemoryRooms:
    def __init__(self, rooms=None):
        self.fields = empty_fields()
        self.receipt = digest(self.fields[BATCH]).encode()
        self.writes = []
        self.seal = b""
        self.failure = None
        if rooms:
            hashes = {}
            for code, room in rooms.items():
                payload = encode_room(room)
                self.fields[room_field(code)] = payload
                hashes[code] = digest(payload)
            self.fields[ACTIVE] = manifest(self.fields[BATCH], 1, hashes)

    async def hgetall(self, key):
        if self.failure:
            raise self.failure
        return self.fields.copy()

    async def get(self, key):
        return self.seal if key == SEAL else self.receipt

    async def eval(
        self, script, count, key, cutover, seal, batch, previous, size,
        marker, changed, receipt, expected_seal, next_seal, *args,
    ):
        if (self.receipt != receipt.encode() or self.fields.get(BATCH) != batch or self.fields.get(ACTIVE) != previous
                or len(self.fields) != size or self.seal != expected_seal):
            return 0
        updates = dict(zip(args[:changed * 2:2], args[1:changed * 2:2]))
        removed = set(args[changed * 2:])
        self.writes.append((set(updates), removed))
        self.fields.update(updates)
        for field in removed:
            self.fields.pop(field, None)
        self.fields[ACTIVE] = marker
        self.seal = next_seal
        return 1
