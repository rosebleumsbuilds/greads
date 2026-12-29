import { useId, useRef, useState } from 'react';
import type { Profile } from '../backend/types';
import { Avatar } from '../ui';

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The one member that typed text stands for: an @username, a name nobody else has, or a username without its @. */
export function memberFor(text: string, profiles: Profile[]): Profile | undefined {
  const t = text.trim();
  if (!t) return undefined;
  const username = (u: string) => profiles.find((p) => same(p.username, u));
  if (t.startsWith('@')) return username(t.slice(1));
  const named = profiles.filter((p) => same(p.displayName, t));
  return named.length ? (named.length === 1 ? named[0] : undefined) : username(t);
}

/** A text box with a list of members under it. Any text is allowed, so a guest can be named too. */
export function MemberPicker({ label, hint, value, chosen, profiles, onChange }: {
  label: string; hint: string; value: string; chosen: string | null; profiles: Profile[]; onChange: (text: string, uid: string | null) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [typing, setTyping] = useState(false); // until then the list shows everyone, not just whoever is already in the box
  const [active, setActive] = useState(-1);
  const find = value.trim().toLowerCase();
  const matches = [...profiles].sort((a, b) => a.displayName.localeCompare(b.displayName))
    .filter((p) => !typing || (find.startsWith('@') ? `@${p.username}`.toLowerCase().startsWith(find) : `${p.displayName} ${p.username}`.toLowerCase().includes(find)));
  const show = () => { setTyping(false); setActive(-1); setOpen(true); };
  const pick = (p: Profile) => { onChange(p.displayName, p.uid); setOpen(false); };
  const move = (by: number) => {
    if (!open) return show();
    if (!matches.length) return;
    const next = active < 0 ? (by > 0 ? 0 : matches.length - 1) : (active + by + matches.length) % matches.length;
    setActive(next);
    document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: 'nearest' });
  };
  const listed = open && matches.length > 0;
  return (
    <div className="field member-picker">
      <label htmlFor={id}>{label}</label>
      <div>
        <input ref={input} id={id} role="combobox" aria-expanded={listed} aria-controls={`${id}-list`} aria-autocomplete="list" aria-describedby={`${id}-hint`}
          aria-activedescendant={listed && active >= 0 ? `${id}-${active}` : undefined} autoComplete="off" autoCapitalize="words" maxLength={100} placeholder="Name or @username" value={value}
          onClick={() => { if (!open) show(); }} onBlur={() => setOpen(false)}
          onChange={(e) => { onChange(e.target.value, null); setTyping(!!e.target.value.trim()); setActive(-1); setOpen(true); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); move(e.key === 'ArrowDown' ? 1 : -1); }
            else if (e.key === 'Enter' && listed) { e.preventDefault(); if (matches[active]) pick(matches[active]); else setOpen(false); }
            else if (e.key === 'Escape' && open) { e.preventDefault(); setOpen(false); }
          }} />
        {/* Keeping the focus in the box stops the list closing before a tap lands. */}
        <button type="button" tabIndex={-1} aria-label="Show members" onMouseDown={(e) => e.preventDefault()} onClick={() => { if (open) setOpen(false); else { show(); input.current?.focus(); } }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg></button>
        <ul id={`${id}-list`} role="listbox" aria-label="Members" hidden={!listed} onMouseDown={(e) => e.preventDefault()}>{matches.map((p, i) => (
          <li key={p.uid} id={`${id}-${i}`} role="option" aria-selected={p.uid === chosen} className={i === active ? 'active' : ''} onClick={() => pick(p)}>
            <Avatar profile={p} size={36} /><div>{p.displayName}<small>@{p.username}</small></div></li>))}</ul>
      </div>
      <small id={`${id}-hint`}>{hint}</small>
    </div>
  );
}
