/** Id of the section being read: the last one whose top has passed the reading line. Empty above the first. */
export function readingSection() {
  // The last section can be too short to reach the line, so the end of the page counts too.
  const atEnd = window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
  const line = window.innerHeight * (atEnd ? 1 : 0.4);
  const passed = [...document.querySelectorAll<HTMLElement>("main section[id]")].filter((section) => section.getBoundingClientRect().top <= line);
  return passed.at(-1)?.id ?? "";
}
