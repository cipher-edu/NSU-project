"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Modal, SearchInput, Icon, Kbd, cn } from "@/components/ui";
import type { NavGroup } from "./nav";
import { globalSearch, type SearchHit } from "@/app/(admin)/_lib/search-actions";
import { shellStrings as s } from "./shellStrings";

/** ⌘K palette — navigation + global search (news/programs/leads via globalSearch, debounced). */
export function CommandPalette({ open, onClose, nav }: { open: boolean; onClose: () => void; nav: NavGroup[] }) {
  const router = useRouter();
  const listId = useId();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  useEffect(() => {
    if (open) {
      setQ("");
      setActive(0);
    }
  }, [open]);

  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    const k = q.trim();
    if (!open || k.length < 2) {
      setHits([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        const r = await globalSearch(k);
        if (!cancelled) setHits(r.ok ? r.data : []);
      } catch {
        if (!cancelled) setHits([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q, open]);

  const items = useMemo(() => {
    const all = nav.flatMap((g) => g.items.map((i) => ({ ...i, group: g.label as string })));
    const k = q.trim().toLowerCase();
    const navItems = k ? all.filter((i) => `${i.label} ${i.group}`.toLowerCase().includes(k)) : all;
    const KIND = { page: { icon: "file", group: "Sahifa" }, news: { icon: "fileText", group: "Yangilik" }, program: { icon: "calendar", group: "Ta'lim dasturi" }, lead: { icon: "inbox", group: "Ariza" } } as const;
    const found = hits.map((h) => ({ id: `${h.kind}-${h.id}`, href: h.href, label: h.sub ? `${h.label} — ${h.sub}` : h.label, group: KIND[h.kind].group, icon: KIND[h.kind].icon as (typeof all)[number]["icon"] }));
    return [...navItems, ...found];
  }, [nav, q, hits]);

  const go = (href: string) => {
    onClose();
    router.push(href);
  };

  return (
    <Modal open={open} onClose={onClose} title={s.searchTitle} description={s.searchHint} size="md">
      <div
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
          e.preventDefault();
          setActive((a) => Math.min(items.length - 1, a + 1));
        }
          else if (e.key === "ArrowUp") {
          e.preventDefault();
          setActive((a) => Math.max(0, a - 1));
        }
          else if (e.key === "Enter" && items[active]) {
          e.preventDefault();
          go(items[active].href);
        }
        }}
      >
        <SearchInput
          data-autofocus
          value={q}
          onChange={(v) => (setQ(v), setActive(0))}
          placeholder={s.search}
          size="lg"
          role="combobox"
          aria-expanded
          aria-controls={listId}
          aria-activedescendant={items[active] ? `${listId}-${active}` : undefined}
        />
        <ul id={listId} role="listbox" className="mk-scroll mt-3 max-h-80 overflow-auto">
          {items.map((it, i) => (
            <li
              key={it.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseMove={() => setActive(i)}
              onClick={() => go(it.href)}
              className={cn("flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm", i === active && "bg-hover")}
            >
              <span className="grid size-7 place-items-center rounded-md bg-sunken text-muted">
                <Icon name={it.icon} size={15} />
              </span>
              <span className="flex-1 font-medium text-fg">{it.label}</span>
              <span className="text-xs text-subtle">{it.group}</span>
              {i === active ? <Kbd>↵</Kbd> : null}
            </li>
          ))}
          {searching && <li className="px-3 py-2 text-xs text-subtle">Qidirilmoqda…</li>}
          {!searching && q.trim().length >= 2 && items.length === 0 && <li className="px-3 py-2 text-xs text-subtle">Hech narsa topilmadi</li>}
        </ul>
      </div>
    </Modal>
  );
}
