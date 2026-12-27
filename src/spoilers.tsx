import { useId, useRef, useState, type ReactNode } from 'react';

// A spoiler is stored as ||hidden words|| in the text itself.
const SPOILER = /\|\|([\s\S]+?)\|\|/;

/** For places that show a short plain-text extract. */
export const withoutSpoilers = (text: string) => text.replace(new RegExp(SPOILER, 'g'), '(spoiler)');

/** Shows text with its spoilers covered until each one is tapped. */
export const Spoilers = ({ text }: { text: string }) => <>{text.split(SPOILER).map((part, i) => (i % 2 ? <Spoiler key={i}>{part}</Spoiler> : part))}</>;

function Spoiler({ children }: { children: string }) {
  const [shown, setShown] = useState(false);
  return <button type="button" className={`spoiler${shown ? ' shown' : ''}`} aria-expanded={shown} title={shown ? 'Tap to hide' : undefined} onClick={() => setShown(!shown)}>{shown ? children : 'Spoiler, tap to show'}</button>;
}

/** A text box with a button that hides the selected words. `children` sit beside that button. */
export function SpoilerInput({ label, value, onChange, max, rows, children }: { label: string; value: string; onChange: (v: string) => void; max: number; rows: number; children?: ReactNode }) {
  const id = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  const hide = () => {
    const el = box.current!;
    const picked = value.slice(el.selectionStart, el.selectionEnd);
    const words = picked.replaceAll('||', '').trim() || 'type the spoiler here';
    // Spaces caught at either end of the selection stay outside the cover.
    const lead = picked.trim() ? picked.match(/^\s*/)![0] : '';
    const tail = picked.trim() ? picked.match(/\s*$/)![0] : '';
    const next = `${value.slice(0, el.selectionStart)}${lead}||${words}||${tail}${value.slice(el.selectionEnd)}`;
    if (next.length > max) return;
    const from = el.selectionStart + lead.length + 2;
    onChange(next);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(from, from + words.length); });
  };
  return (
    <div className="writer">
      <div className="field"><label htmlFor={id}>{label}</label><textarea id={id} ref={box} rows={rows} maxLength={max} value={value} onChange={(e) => onChange(e.target.value)} /></div>
      <div className="row"><button type="button" className="quiet" title="Select the words to hide first" onClick={hide}>Hide a spoiler</button>{children}</div>
    </div>
  );
}
