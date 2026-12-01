import assert from "node:assert/strict";
import test from "node:test";
import { getTranslation, mergeSiteSettings, translations } from "../src/i18n.js";
import { contentSections } from "../src/admin/contentSections.js";

test("site translations override edited labels and retain untouched defaults", () => {
  const settings = mergeSiteSettings({
    translations: { hr: { navStay: "Naši apartmani" } },
  });

  assert.equal(getTranslation("hr", settings.translations).navStay, "Naši apartmani");
  assert.equal(getTranslation("hr", settings.translations).navAbout, "O nama");
});

test("site settings expose only supported active languages", () => {
  const settings = mergeSiteSettings({
    active_languages: ["en", "fr"],
  });

  assert.deepEqual(settings.active_languages, ["en"]);
});

test("saved application name overrides the default brand", () => {
  assert.equal(mergeSiteSettings({ brand_name: "Moj smještaj" }).brand_name, "Moj smještaj");
});

test("content editor groups each default translation once for every language", () => {
  const groupedKeys = contentSections.flatMap((section) => section.fields.map(([key]) => key));

  assert.equal(new Set(groupedKeys).size, groupedKeys.length);
  for (const language of Object.keys(translations)) {
    assert.deepEqual([...groupedKeys].sort(), Object.keys(translations[language]).sort());
  }
});
