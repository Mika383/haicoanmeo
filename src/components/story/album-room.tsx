export function AlbumRoom({ logo, openHint }: { logo: string; openHint: string }) {
  return (
    <div className="album-entrance" data-night-logo={logo} aria-hidden="true" hidden>
      <div className="night-room-poster" />
      <p className="album-entrance-hint">
        {openHint} <span>↓</span>
      </p>
    </div>
  );
}
