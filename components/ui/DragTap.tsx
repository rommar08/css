"use client";
// ════════════════════════════════════════════════════════════════════════════
// DragTap — unified drag-and-drop (mouse/PC) + tap-to-select / tap-to-place
// (touchscreens). Every hardware / cabling lab uses these primitives.
//
//   <DragTapProvider>
//     <DragItem id="ram-1" type="ram" data={{...}}>RAM</DragItem>
//     <DropTarget accepts={["ram"]} onDrop={(item) => ...}>DIMM_A2</DropTarget>
//   </DragTapProvider>
//
// PC: drag the item onto the target.   Mobile: tap item (highlights) → tap target.
// ════════════════════════════════════════════════════════════════════════════
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { cx } from "./index";

export interface DragPayload<T = unknown> {
  id: string;
  type: string;
  data?: T;
}

interface Ctx {
  selected: DragPayload | null;
  dragging: DragPayload | null;
  select: (p: DragPayload | null) => void;
  setDragging: (p: DragPayload | null) => void;
}

const DragTapCtx = createContext<Ctx | null>(null);

export function DragTapProvider({ children }: { children: ReactNode }) {
  const [selected, setSelected] = useState<DragPayload | null>(null);
  const [dragging, setDragging] = useState<DragPayload | null>(null);
  const value = useMemo(() => ({ selected, dragging, select: setSelected, setDragging }), [selected, dragging]);
  return <DragTapCtx.Provider value={value}>{children}</DragTapCtx.Provider>;
}

export function useDragTap() {
  const c = useContext(DragTapCtx);
  if (!c) throw new Error("DragTap primitives must be inside <DragTapProvider>");
  return c;
}

export function DragItem<T>({
  id,
  type,
  data,
  children,
  className,
  disabled,
  selectedClassName,
}: {
  id: string;
  type: string;
  data?: T;
  children: ReactNode;
  className?: string;
  disabled?: boolean;
  selectedClassName?: string;
}) {
  const { selected, select, setDragging } = useDragTap();
  const isSel = selected?.id === id;
  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-pressed={isSel}
      draggable={!disabled}
      onDragStart={(e) => {
        const p = { id, type, data };
        e.dataTransfer.setData("application/x-dragtap", JSON.stringify(p));
        e.dataTransfer.effectAllowed = "move";
        setDragging(p);
        select(null);
      }}
      onDragEnd={() => setDragging(null)}
      onClick={() => !disabled && select(isSel ? null : { id, type, data })}
      onKeyDown={(e) => {
        if (disabled) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          select(isSel ? null : { id, type, data });
        }
      }}
      className={cx(
        "touch-manipulation select-none",
        disabled ? "cursor-not-allowed opacity-40" : "cursor-grab active:cursor-grabbing",
        isSel && (selectedClassName ?? "dt-selected"),
        className,
      )}
    >
      {children}
    </div>
  );
}

export function DropTarget<T = unknown>({
  accepts,
  onDrop,
  children,
  className,
  activeClassName,
  disabled,
  label,
}: {
  accepts: string[];
  onDrop: (item: DragPayload<T>) => void;
  children?: ReactNode;
  className?: string;
  activeClassName?: string;
  disabled?: boolean;
  label?: string;
}) {
  const { selected, dragging, select } = useDragTap();
  const [over, setOver] = useState(false);
  const candidate = dragging ?? selected;
  const canAccept = !disabled && !!candidate && accepts.includes(candidate.type);

  const handle = useCallback(
    (p: DragPayload) => {
      if (disabled || !accepts.includes(p.type)) return;
      onDrop(p as DragPayload<T>);
      select(null);
    },
    [accepts, disabled, onDrop, select],
  );

  return (
    <div
      aria-label={label}
      role={selected ? "button" : undefined}
      onDragOver={(e) => {
        if (!canAccept) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        try {
          const p = JSON.parse(e.dataTransfer.getData("application/x-dragtap")) as DragPayload;
          handle(p);
        } catch {
          /* ignore */
        }
      }}
      onClick={(e) => {
        if (selected && canAccept) {
          e.stopPropagation();
          handle(selected);
        }
      }}
      className={cx("touch-manipulation transition-colors", canAccept && (activeClassName ?? "dt-target-active"), over && "ring-2 ring-accent", className)}
    >
      {children}
    </div>
  );
}

/** Small helper banner explaining both interaction modes. */
export function DragTapHint({ className }: { className?: string }) {
  const { selected } = useDragTap();
  return (
    <div className={cx("rounded-md border border-line bg-white px-3 py-2 text-xs text-muted", className)}>
      {selected ? (
        <span>
          <b className="text-accent">Selected:</b> {selected.id} — now tap a highlighted target to place it (tap the item again to cancel).
        </span>
      ) : (
        <span>
          <b className="text-ink">PC:</b> drag items onto targets. <b className="text-ink">Touch:</b> tap an item to select it, then tap a target to place it.
        </span>
      )}
    </div>
  );
}
