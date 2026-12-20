import L from "leaflet";
import bounds from "./bounds.json";

const artwork = L.latLngBounds(bounds);

// Use the destination Leaflet applies to the parent layer in CSS. The
// map's own zoom may already have advanced by the next animation frame.
export function zoomTarget(map, event) {
  const to = map._latLngBoundsToNewLayerBounds(artwork, event.zoom, event.center).min;
  return { to, scale:map.getZoomScale(event.zoom) };
}

// Keep the image at its last settled layout size while the camera is moving.
// Leaflet projects and rounds *both* corners independently. A single scale
// derived from the zoom level would drift from the water at fractional zoom.
export const ProjectedImage = L.ImageOverlay.extend({
  _initImage() {
    L.ImageOverlay.prototype._initImage.call(this);
    // Keep the full-resolution terrain decode off the first animated paint.
    this._image.decoding = "async";
  },

  getEvents() {
    const events = L.ImageOverlay.prototype.getEvents.call(this);
    // A new gesture may interrupt flyTo before it fires zoomend.
    events.movestart = events.moveend = events.zoomend = this._settleProjection;
    return events;
  },

  _settleProjection() {
    if (this._projection) this._reset();
  },

  _reset(event) {
    if (!this._zoomAnimated || !(event?.pinch || event?.flyTo)) {
      this._projection = null;
      L.ImageOverlay.prototype._reset.call(this);
      return;
    }
    // Inline sizes come from ImageOverlay._reset and require no layout read.
    const {style} = this._image;
    const size = this._projection ??= {
      width: parseFloat(style.width),
      height: parseFloat(style.height),
    };
    if (!size.width || !size.height) return this._reset();
    const origin = this._map.latLngToLayerPoint(this._bounds.getNorthWest());
    const end = this._map.latLngToLayerPoint(this._bounds.getSouthEast());
    size.x = (end.x - origin.x) / size.width;
    size.y = (end.y - origin.y) / size.height;
    // Keep DomUtil.getPosition accurate without setPosition writing a second transform.
    this._image._leaflet_pos = origin;
    this._transformProjection(origin, 1);
  },

  _animateZoom(event) {
    if (!this._projection) return L.ImageOverlay.prototype._animateZoom.call(this, event);
    // On pinch release Leaflet animates the last fractional view to the
    // snapped zoom. Apply its extra scale to our still-uncommitted size.
    const origin = this._map._latLngBoundsToNewLayerBounds(this._bounds, event.zoom, event.center).min;
    this._transformProjection(origin, this._map.getZoomScale(event.zoom));
  },

  _transformProjection(origin, scale) {
    const {x, y} = this._projection;
    this._image.style.transform = `translate3d(${origin.x}px,${origin.y}px,0) scale(${x * scale},${y * scale})`;
  },
});
