// Raf sahnesi: bir bölümün katını gösterir. Görsel ve etkileşimler 6. adımda gelecek.
export function renderShelf(element, { route, content }) {
  const section = content.sections.find((item) => item.id === route.sectionId);
  element.textContent = `Raf: ${section.title} (kat ${section.floor})`;
}
