import { useEffect, useRef, useState } from "react";

/**
 * DRAG A PART ONTO THE BOARD.
 *
 * Mitchell, 26 Dec 2026: the pickers in all three apps should look
 * professional and be fast, and what is done to one app is done to the others.
 * ThePrints3D's Place now lets you pull an item out of the list onto the plan;
 * this is the same thing for the component reel. Pull a card sideways out of
 * the reel and the part follows your finger on the board, and lands where you
 * let go. A tap still adds it the old way (held at the centre, tap the board to
 * drop it).
 *
 * The board is a separate frame, and a frame takes no pointer events from the
 * page around it, so for the length of the drag this layer covers the screen,
 * follows the finger, and tells the frame where the held part should be. The
 * part's name rides beside the finger, above and to the left, so the finger
 * never sits on it.
 */
type Props = {
  label: string;
  start: { x: number; y: number };
  frame: HTMLIFrameElement | null;
  onMove: (at: { x: number; y: number }) => void;
  onDrop: (at: { x: number; y: number } | null) => void;
};

export function PartDragLayer({ label, start, frame, onMove, onDrop }: Props) {
  const [at, setAt] = useState(start);
  const raf = useRef<number | null>(null);
  const last = useRef(start);

  // In the frame's own pixels, or null when the point is off the board.
  const inFrame = (x: number, y: number) => {
    const r = frame?.getBoundingClientRect();
    if (!r || x < r.left || y < r.top || x > r.right || y > r.bottom) return null;
    return { x: x - r.left, y: y - r.top };
  };

  useEffect(() => () => { if (raf.current !== null) cancelAnimationFrame(raf.current); }, []);

  return (
    <div
      className="part-drag-layer"
      onPointerMove={(e) => {
        last.current = { x: e.clientX, y: e.clientY };
        if (raf.current !== null) return;
        raf.current = requestAnimationFrame(() => {
          raf.current = null;
          setAt(last.current);
          const p = inFrame(last.current.x, last.current.y);
          if (p) onMove(p);
        });
      }}
      onPointerUp={(e) => onDrop(inFrame(e.clientX, e.clientY))}
      onPointerCancel={() => onDrop(null)}
    >
      <span className="part-drag-label" style={{ left: at.x - 12, top: at.y - 44 }}>
        {label}
      </span>
    </div>
  );
}
