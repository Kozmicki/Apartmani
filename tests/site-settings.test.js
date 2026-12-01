import assert from "node:assert/strict";
import test from "node:test";
import { getLocalizedAmenities, getTranslation, mergeSiteSettings, translations } from "../src/i18n.js";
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
    active_languages: ["en", "sk", "cs", "pl", "fr", "unsupported"],
  });

  assert.deepEqual(settings.active_languages, ["en", "sk", "cs", "pl", "fr"]);
});

test("new languages use their own defaults and saved content overrides", () => {
  for (const language of ["sk", "cs", "pl", "fr"]) {
    const settings = mergeSiteSettings({ translations: { [language]: { navStay: "Custom" } } });
    assert.equal(getTranslation(language, settings.translations).navStay, "Custom");
    assert.equal(getTranslation(language, settings.translations).checkIn, translations[language].checkIn);
    assert.equal(translations[language].weekdays.length, 7);
  }
});

test("new languages fall back to Croatian amenities when not translated", () => {
  const amenities = { hr: ["Wi-Fi"], en: [], sk: [], fr: ["Piscine"] };
  assert.deepEqual(getLocalizedAmenities(amenities, "sk"), ["Wi-Fi"]);
  assert.deepEqual(getLocalizedAmenities(amenities, "pl"), ["Wi-Fi"]);
  assert.deepEqual(getLocalizedAmenities(amenities, "fr"), ["Piscine"]);
  assert.deepEqual(getLocalizedAmenities(amenities, "en"), []);
  assert.deepEqual(getLocalizedAmenities(undefined, "fr"), []);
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
