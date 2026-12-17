import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MdErrorOutline } from "react-icons/md";

const GAP = 8;
const MARGIN = 8;

// The "ⓘ" of the Metrik cards, for places that clip a tooltip (a scrolling
// table): it shows on hover, focus or tap, on document.body, under the icon
// (above it when there is no room below), kept inside the window.
const InfoTip = ({ label, children, size = 16, width = 256 }) => {
  const button = useRef(null);
  const tip = useRef(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(null);

  useLayoutEffect(() => {
    if (!open || !button.current || !tip.current) {
      setPosition(null);
      return;
    }
    const anchor = button.current.getBoundingClientRect();
    const height = tip.current.offsetHeight;
    const left = Math.max(
      MARGIN,
      Math.min(anchor.left + anchor.width / 2 - width / 2, window.innerWidth - width - MARGIN)
    );
    const below = anchor.bottom + GAP;
    const above = anchor.top - GAP - height;
    const top = below + height > window.innerHeight - MARGIN && above > MARGIN ? above : below;
    setPosition({ left, top });
  }, [open, width]);

  // A scroll moves the icon away from the tooltip, so it closes.
  useEffect(() => {
    if (!open) return undefined;
    const close = () => setOpen(false);
    window.addEventListener("scroll", close, true);
    return () => window.removeEventListener("scroll", close, true);
  }, [open]);

  return (
    <span className="inline-flex shrink-0" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        ref={button}
        type="button"
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen((current) => !current)}
        aria-label={`Keterangan ${label}`}
        aria-expanded={open}
        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[#ababab] outline-none transition hover:text-[#f5f5f5] focus-visible:text-[#f5f5f5]"
      >
        <MdErrorOutline size={size} />
      </button>
      {open &&
        createPortal(
          <div
            ref={tip}
            role="tooltip"
            style={{
              position: "fixed",
              left: position?.left ?? 0,
              top: position?.top ?? 0,
              width,
              visibility: position ? "visible" : "hidden",
            }}
            className="pointer-events-none z-[60] rounded-lg border border-[#444] bg-[#151515] px-3 py-2 text-xs font-semibold leading-relaxed text-[#f5f5f5] shadow-xl"
          >
            {children}
          </div>,
          document.body
        )}
    </span>
  );
};

export default InfoTip;
