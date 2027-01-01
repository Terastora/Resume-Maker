import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { readPhoto } from '../../import/photo';
import type { Design } from '../../model/design';
import type { Photo } from '../../model/types';
import { errorText, notify } from '../../state/app';
import { edit, editor } from '../../state/editor';
import { resolveDesign } from '../../templates';
import { Field, Segmented } from '../common/controls';
import { CancelButton, Dialog, closeDialog, openDialog } from '../common/dialog';
import { chooseFile } from '../files';

const MAX_ZOOM = 4;
const KEY_STEP = 0.04;
const clamp = (n: number) => Math.min(1, Math.max(0, n));

const pick = (onPhoto: (p: Photo) => void) =>
  chooseFile('image/*', (file) => {
    readPhoto(file)
      .then((src) => onPhoto({ src, x: 0.5, y: 0.5, zoom: 1 }))
      .catch((e: unknown) => notify(errorText(e), { kind: 'error' }));
  });

/** Opens the picture editor, asking for a file first when there is no picture yet. */
export function openPhotoDialog(): void {
  const photo = editor.get().doc?.photo;
  if (photo) openDialog(<PhotoDialog initial={photo} />);
  else pick((p) => openDialog(<PhotoDialog initial={p} />));
}

function PhotoDialog({ initial }: { initial: Photo }) {
  const [photo, setPhoto] = useState(initial);
  const [shape, setShape] = useState<Design['photoShape']>(resolveDesign(editor.get().doc!).photoShape);
  const [natural, setNatural] = useState({ w: 1, h: 1 });
  const [size, setSize] = useState(300);
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => setSize(ref.current!.clientWidth), []);
  useEffect(() => {
    const img = new Image();
    img.onload = () => setNatural({ w: img.naturalWidth, h: img.naturalHeight });
    img.src = photo.src;
  }, [photo.src]);

  // Same geometry as placePhoto() in the renderer.
  const short = Math.min(natural.w, natural.h);
  const width = (natural.w / short) * photo.zoom * size;
  const height = (natural.h / short) * photo.zoom * size;
  const shift = (dx: number, dy: number) =>
    setPhoto((p) => ({
      ...p,
      x: width > size ? clamp(p.x - dx / (width - size)) : 0.5,
      y: height > size ? clamp(p.y - dy / (height - size)) : 0.5,
    }));

  const onPointerDown = (e: PointerEvent) => {
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    let [x, y] = [e.clientX, e.clientY];
    const moved = (m: PointerEvent) => {
      shift(m.clientX - x, m.clientY - y);
      [x, y] = [m.clientX, m.clientY];
    };
    el.addEventListener('pointermove', moved);
    el.addEventListener('lostpointercapture', () => el.removeEventListener('pointermove', moved), { once: true });
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault();
    shift(d[0]! * size * KEY_STEP, d[1]! * size * KEY_STEP);
  };

  return (
    <Dialog
      title="Photograph"
      onSubmit={() => {
        edit((d) => {
          d.photo = photo;
          d.design = { ...d.design, photoShow: true, photoShape: shape };
        });
        closeDialog();
      }}
      footer={
        <>
          <button
            type="button"
            class="btn danger"
            onClick={() => {
              edit((d) => void (d.photo = null));
              closeDialog();
            }}
          >
            Remove
          </button>
          <button type="button" class="btn" onClick={() => pick(setPhoto)}>
            Replace
          </button>
          <span class="spacer" />
          <CancelButton />
          <button type="submit" class="btn primary">
            Apply
          </button>
        </>
      }
    >
      <div
        ref={ref}
        class={`crop ${shape}`}
        tabIndex={0}
        role="group"
        aria-label="Crop. Drag, or use the arrow keys, to reposition the picture."
        onPointerDown={onPointerDown}
        onKeyDown={onKeyDown}
      >
        <img
          src={photo.src}
          alt=""
          style={{
            width: `${width}px`,
            height: `${height}px`,
            left: `${(size - width) * photo.x}px`,
            top: `${(size - height) * photo.y}px`,
          }}
        />
      </div>
      <Field label="Zoom">
        {(id) => (
          <input
            id={id}
            type="range"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={photo.zoom}
            onInput={(e) => setPhoto({ ...photo, zoom: Number(e.currentTarget.value) })}
          />
        )}
      </Field>
      <div class="panel-actions">
        <Segmented
          label="Shape"
          value={shape}
          options={[
            ['square', 'Square'],
            ['rounded', 'Rounded'],
            ['circle', 'Circle'],
          ]}
          onChange={setShape}
        />
        <span class="spacer" />
        <button type="button" class="btn quiet" onClick={() => setPhoto({ ...photo, x: 0.5, y: 0.5, zoom: 1 })}>
          Reset crop
        </button>
      </div>
      <p class="small muted">
        Employers in some countries prefer resumes without a photograph. The picture is stored in this browser only;
        location and camera data are removed.
      </p>
    </Dialog>
  );
}
