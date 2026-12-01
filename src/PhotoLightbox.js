import { useEffect, useRef } from "react";

function PhotoLightbox({ photos, index, onIndexChange, onClose, language, apartmentName, t }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const touchStart = useRef(null);
  const photo = photos[index];

  useEffect(() => {
    const dialog = dialogRef.current;
    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (!dialog.open) dialog.showModal();
    closeRef.current.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      if (previouslyFocused instanceof HTMLElement && previouslyFocused.isConnected) previouslyFocused.focus();
    };
  }, []);

  const move = (offset) => {
    onIndexChange((current) => (current + offset + photos.length) % photos.length);
  };

  const onKeyDown = (event) => {
    if (photos.length < 2) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      move(event.key === "ArrowLeft" ? -1 : 1);
    }
  };

  const onTouchStart = (event) => {
    touchStart.current = event.touches.length === 1
      ? { x: event.touches[0].clientX, y: event.touches[0].clientY }
      : null;
  };

  const onTouchEnd = (event) => {
    if (!touchStart.current || event.touches.length > 0 || photos.length < 2) return;
    const dx = event.changedTouches[0].clientX - touchStart.current.x;
    const dy = event.changedTouches[0].clientY - touchStart.current.y;
    touchStart.current = null;
    if (Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy) * 1.5) move(dx < 0 ? 1 : -1);
  };

  return (
    <dialog
      ref={dialogRef}
      className="photo-lightbox"
      aria-label={t.photoGallery}
      onClose={onClose}
      onKeyDown={onKeyDown}
      onClick={(event) => { if (event.target === event.currentTarget) dialogRef.current.close(); }}
    >
      <div className="lightbox-header">
        <span aria-live="polite">{index + 1} / {photos.length}</span>
        <button ref={closeRef} type="button" className="lightbox-control" onClick={() => dialogRef.current.close()} aria-label={t.closeGallery}>×</button>
      </div>
      <div className="lightbox-stage" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        {photos.length > 1 && <button type="button" className="lightbox-control lightbox-previous" onClick={() => move(-1)} aria-label={t.previousPhoto}>‹</button>}
        <img src={photo.url} alt={photo.alt?.[language] || photo.alt?.hr || apartmentName} />
        {photos.length > 1 && <button type="button" className="lightbox-control lightbox-next" onClick={() => move(1)} aria-label={t.nextPhoto}>›</button>}
      </div>
    </dialog>
  );
}

export default PhotoLightbox;
