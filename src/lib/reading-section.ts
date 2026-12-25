/** Id of the section being read: the last one whose top has passed the reading line. Empty above the first. */
export function readingSection() {
  // The last section can be too short to reach the line, so the end of the page counts too.
  const atEnd = window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
  const line = window.innerHeight * (atEnd ? 1 : 0.4);
  const passed = [...document.querySelectorAll<HTMLElement>("main section[id]")].filter((section) => section.getBoundingClientRect().top <= line);
  return passed.at(-1)?.id ?? "";
}

/** Id of the project or job being read, or of the section when none is. What is at the top of the screen counts first, whatever has come into view below it. */
export function readingPlace() {
  // On low windows the header scrolls away, and the top of the screen takes its place.
  const edge = Math.max(0, document.querySelector("header")!.getBoundingClientRect().bottom);
  const box = (el: Element) => el.getBoundingClientRect();
  const items = [...document.querySelectorAll('main :is([id^="project-"], [id^="role-"])')].filter((item) => box(item).top <= window.innerHeight * 0.4);

  /** The row that opens and closes. On wide screens some items show in full, and have none. */
  const row = (item: Element) => [...item.querySelectorAll<HTMLDetailsElement>(":scope > details")].find((el) => el.offsetParent);

  // Right under the header, as a link leaves it, unless the visitor has closed it.
  const there = items.filter((item) => Math.abs(box(item).top - edge) < 40);
  const landed = there.find((item) => `#${item.id}` === window.location.hash && row(item)?.open !== false);
  // An open row is being read, even with a closed one above it.
  const open = items.find((item) => row(item)?.open && box(item).bottom > edge + 80);
  const top = landed ?? open ?? there[0];
  if (top) return top.id;

  // With the start of the section in view, that is the place.
  const section = readingSection();
  if (!section || box(document.getElementById(section)!).top >= 0) return section;
  const passed = items.filter((item) => item.closest(`#${section}`));
  // Several short rows can stand above the line: the first that starts below the header.
  return (passed.find((item) => box(item).top > edge) ?? passed.at(-1))?.id ?? section;
}
