// Ein aufgeklapptes Menü ganz unten in einer Liste läge sonst unterhalb des sichtbaren Bereichs. Als ref verwenden.
export function insBild(el: HTMLElement | null) {
  el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
