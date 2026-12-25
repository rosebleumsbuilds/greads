// Loads Google Maps once, on the first screen that needs it.
let loading: Promise<typeof google.maps> | null = null;
export const mapsKey: string | undefined = import.meta.env.VITE_GOOGLE_MAPS_KEY;

export function loadMaps(): Promise<typeof google.maps> {
  loading ??= new Promise((resolve, reject) => {
    if (!mapsKey) return reject(new Error('no key'));
    const w = window as unknown as Record<string, unknown>;
    w.__greadsMaps = () => resolve(google.maps);
    // Google calls this when the key is wrong, restricted to another site, or billing is off.
    w.gm_authFailure = () => window.dispatchEvent(new Event('greads-maps-refused'));
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?${new URLSearchParams({ key: mapsKey, v: 'weekly', libraries: 'places', loading: 'async', callback: '__greadsMaps' })}`;
    script.async = true;
    script.onerror = () => { loading = null; script.remove(); reject(new Error('offline')); };
    document.head.append(script);
  });
  return loading;
}

/** A real <button> pinned to a place, so pins work with a keyboard and a screen reader. */
export function addPin(maps: typeof google.maps, map: google.maps.Map, at: google.maps.LatLngLiteral, button: HTMLButtonElement) {
  const pin = new maps.OverlayView();
  pin.onAdd = () => {
    maps.OverlayView.preventMapHitsAndGesturesFrom(button);
    pin.getPanes()!.overlayMouseTarget.append(button);
  };
  pin.draw = () => {
    const p = pin.getProjection().fromLatLngToDivPixel(new maps.LatLng(at));
    if (p) { button.style.left = `${p.x}px`; button.style.top = `${p.y}px`; }
  };
  pin.onRemove = () => button.remove();
  pin.setMap(map);
  return () => pin.setMap(null);
}
