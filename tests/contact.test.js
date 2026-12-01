import assert from "node:assert/strict";
import test from "node:test";
import { googleMapsUrl, openStreetMapEmbedUrl, parseCoordinates } from "../src/lib/contact.js";

test("coordinates can be omitted but must be provided as a valid pair", () => {
  assert.deepEqual(parseCoordinates("", ""), { latitude: null, longitude: null, error: null });
  assert.equal(parseCoordinates("43.5", "").error, "pair");
  assert.equal(parseCoordinates("91", "16").error, "range");
  assert.equal(parseCoordinates("43", "-181").error, "range");
  assert.equal(parseCoordinates("abc", "16").error, "range");
});

test("Google Maps link uses the saved coordinates, including zero", () => {
  assert.equal(googleMapsUrl(0, -180), "https://www.google.com/maps/search/?api=1&query=0%2C-180");
  assert.equal(googleMapsUrl("43.5081", "16.4402"), "https://www.google.com/maps/search/?api=1&query=43.5081%2C16.4402");
  assert.equal(googleMapsUrl(null, null), null);
});

test("OpenStreetMap embed centers the marker on saved coordinates", () => {
  const url = new URL(openStreetMapEmbedUrl(43.5081, 16.4402));
  assert.equal(url.origin, "https://www.openstreetmap.org");
  assert.equal(url.searchParams.get("marker"), "43.5081,16.4402");
  assert.equal(url.searchParams.get("bbox"), "16.3902,43.4581,16.4902,43.5581");
});

test("OpenStreetMap bounds remain valid and unsupported latitudes do not generate an embed", () => {
  const url = new URL(openStreetMapEmbedUrl(0, 180));
  assert.equal(url.searchParams.get("bbox"), "179.95,-0.05,180,0.05");
  assert.equal(openStreetMapEmbedUrl(90, 0), null);
  assert.equal(openStreetMapEmbedUrl(null, null), null);
});
