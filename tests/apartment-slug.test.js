import assert from "node:assert/strict";
import test from "node:test";
import { createApartmentSlug, updateApartmentName } from "../src/admin/apartmentSlug.js";

test("generates a slug from Croatian names", () => {
  assert.equal(createApartmentSlug("  Apartman Živogošće – Đuro! ", []), "apartman-zivogosce-duro");
  assert.equal(createApartmentSlug("!!", []), "");
});

test("chooses an available slug when names collide", () => {
  assert.equal(createApartmentSlug("Apartman More", ["apartman-more", "apartman-more-2"]), "apartman-more-3");
  assert.equal(createApartmentSlug("Apartman More", ["apartman-more-2"]), "apartman-more");
});

test("updates new and existing slugs from the appropriate name", () => {
  const apartments = [{ id: 1, slug: "mare" }, { id: 2, slug: "villa" }];
  const draft = { name: { hr: "", en: "", de: "" }, slug: "" };
  const english = updateApartmentName(draft, "en", "Mare", apartments, null);
  assert.equal(english.slug, "mare-2");
  const croatian = updateApartmentName(english, "hr", "Živogošće", apartments, null);
  assert.equal(croatian.slug, "zivogosce");
  const translated = updateApartmentName(croatian, "de", "Meer", apartments, null);
  assert.equal(translated.slug, "zivogosce");
  const existing = updateApartmentName({ ...draft, slug: "mare" }, "hr", "Mare", apartments, 1);
  assert.equal(existing.slug, "mare");
  assert.equal(updateApartmentName(existing, "hr", "Villa", apartments, 1).slug, "villa-2");
});

test("uses a new language for the slug when earlier names are empty", () => {
  const draft = { name: { hr: "", en: "", de: "", fr: "" }, slug: "" };
  assert.equal(updateApartmentName(draft, "fr", "Maison", [], null).slug, "maison");
});
