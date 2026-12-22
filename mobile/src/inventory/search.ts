// Search for My Food. Runs on the phone: the screen already has the whole list, so results
// change with every letter and need no request. GET /items?q= can take over if lists ever
// get too long to load at once.

import type { Item } from '@/api/client';

// "Crème Fraîche, Kellogg's" -> ["creme", "fraiche", "kelloggs"]
function words(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD') // splits "é" into "e" plus an accent mark, which is then dropped
    .replace(/[\u0300-\u036f'’]/g, '')
    .split(/[\s\-–—/&+,.:;!()"“”]+/)
    .filter(Boolean);
}

// Items where every typed word starts some word of the item's name, or its product's name or
// brand: "gre yog" finds Greek yogurt. Starts only, so "egg" doesn't find Veggie burgers.
// Keeps the order, and an empty search keeps everything.
export function searchItems(items: Item[], query: string): Item[] {
  const typed = words(query);
  if (typed.length === 0) return items;
  return items.filter((item) => {
    const own = words([item.name, item.product?.name, item.product?.brand].join(' '));
    return typed.every((start) => own.some((word) => word.startsWith(start)));
  });
}
