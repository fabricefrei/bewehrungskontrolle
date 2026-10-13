// Am Handy ist eine A4-Seite in voller Breite schwer lesbar: Umschalter auf doppelte Grösse (seitlich scrollen).
export function ZoomUmschalter({ zoom, setZoom }: { zoom: boolean; setZoom: (z: boolean) => void }) {
  return (
    <div className="zoom-bar nur-handy">
      <button className="btn btn-secondary btn-48" aria-pressed={zoom} onClick={() => setZoom(!zoom)} style={{ gap: 8, padding: '0 14px', fontSize: 15 }}>
        <i className={'ph ' + (zoom ? 'ph-magnifying-glass-minus' : 'ph-magnifying-glass-plus')} style={{ fontSize: 20 }} aria-hidden />
        {zoom ? 'Ganze Seite' : 'Vergrössern'}
      </button>
    </div>
  );
}
