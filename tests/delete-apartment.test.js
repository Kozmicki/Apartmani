import assert from "node:assert/strict";
import test from "node:test";
import { deleteApartment } from "../src/admin/deleteApartment.js";

function fakeSupabase({ deleteError = null, apartment = { id: "apt" }, storageError = null } = {}) {
  const removed = [];
  return {
    removed,
    client: {
      from(table) {
        if (table === "apartment_photos") {
          return { select: () => ({ eq: async () => ({ data: [{ storage_path: "apt/photo.jpg" }], error: null }) }) };
        }
        assert.equal(table, "apartments");
        return { delete: () => ({ eq: () => ({ select: () => ({ maybeSingle: async () => ({ data: apartment, error: deleteError }) }) }) }) };
      },
      storage: {
        from(bucket) {
          assert.equal(bucket, "apartment-photos");
          return { remove: async (paths) => { removed.push(paths); return { error: storageError }; } };
        },
      },
    },
  };
}

test("deleting an apartment removes its photos from storage", async () => {
  const { client, removed } = fakeSupabase();
  assert.deepEqual(await deleteApartment(client, "apt"), { deleted: true, error: null });
  assert.deepEqual(removed, [["apt/photo.jpg"]]);
});

test("bookings prevent deletion and photos are left intact", async () => {
  const { client, removed } = fakeSupabase({ deleteError: { code: "23503", message: "foreign key" } });
  const result = await deleteApartment(client, "apt");
  assert.equal(result.deleted, false);
  assert.match(result.error, /rezervacije/);
  assert.deepEqual(removed, []);
});

test("storage cleanup errors are reported after deletion with paths for recovery", async () => {
  const { client } = fakeSupabase({ storageError: { message: "Storage error" } });
  const result = await deleteApartment(client, "apt");
  assert.equal(result.deleted, true);
  assert.match(result.error, /apt\/photo\.jpg/);
});

test("a missing or unauthorized apartment is not treated as deleted", async () => {
  const { client, removed } = fakeSupabase({ apartment: null });
  const result = await deleteApartment(client, "apt");
  assert.equal(result.deleted, false);
  assert.match(result.error, /nije pronađen/);
  assert.deepEqual(removed, []);
});
