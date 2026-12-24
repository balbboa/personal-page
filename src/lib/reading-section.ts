/** Id of the section being read: the last one whose top has passed the reading line. Empty above the first. */
export function readingSection() {
  // The last section can be too short to reach the line, so the end of the page counts too.
  const atEnd = window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
  const line = window.innerHeight * (atEnd ? 1 : 0.4);
  const passed = [...document.querySelectorAll<HTMLElement>("main section[id]")].filter((section) => section.getBoundingClientRect().top <= line);
  return passed.at(-1)?.id ?? "";
}

/** Id of the project or job being read in that section, or of the section itself. */
export function readingPlace() {
  const section = readingSection();
  // With the start of the section in view, that is the place.
  if (!section || document.getElementById(section)!.getBoundingClientRect().top >= 0) return section;
  const items = document.querySelectorAll(`#${section} :is([id^="project-"], [id^="role-"])`);
  const passed = [...items].filter((item) => item.getBoundingClientRect().top <= window.innerHeight * 0.4);
  // A link leaves its item right under the header, where a short next one has already passed the line too.
  const header = document.querySelector("header")!.getBoundingClientRect().bottom;
  const landed = passed.find((item) => `#${item.id}` === window.location.hash && Math.abs(item.getBoundingClientRect().top - header) < 40);
  return (landed ?? passed.at(-1))?.id ?? section;
}
