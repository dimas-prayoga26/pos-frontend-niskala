import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MdMoreVert } from "react-icons/md";

const GAP = 6;
const MENU_WIDTH = 176;

// A row's actions behind one "⋮" button. The menu is drawn on document.body
// (fixed, under the button, or above it near the bottom of the screen) so a
// scrolling table never clips it. It closes on a pick, a click outside,
// Escape, scroll or resize.
// items: [{ label, onClick, danger }]; nothing shows when there are none.
const ActionMenu = ({ label, items }) => {
  const [anchor, setAnchor] = useState(null);
  const [position, setPosition] = useState(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const isOpen = anchor !== null;

  const close = useCallback(() => {
    setAnchor(null);
    setPosition(null);
  }, []);
  const toggle = () => {
    if (isOpen) {
      close();
      return;
    }
    setAnchor(buttonRef.current.getBoundingClientRect());
  };

  useLayoutEffect(() => {
    if (!anchor || !menuRef.current) return;
    const height = menuRef.current.offsetHeight;
    const below = anchor.bottom + GAP;
    const above = anchor.top - GAP - height;
    const fitsBelow = below + height <= window.innerHeight - GAP;
    setPosition({
      top: fitsBelow || above < GAP ? below : above,
      left: Math.max(GAP, anchor.right - MENU_WIDTH),
    });
    // No scrolling to it: a scroll closes the menu.
    menuRef.current.querySelector('[role="menuitem"]')?.focus({ preventScroll: true });
  }, [anchor]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onPointerDown = (event) => {
      if (menuRef.current?.contains(event.target) || buttonRef.current?.contains(event.target)) return;
      close();
    };
    const onKeyDown = (event) => {
      if (event.key !== "Escape") return;
      close();
      buttonRef.current?.focus();
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [isOpen, close]);

  if (!items.length) return null;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#a79981]/50 text-[#a79981] transition hover:bg-[#a79981] hover:text-[#101010]"
      >
        <MdMoreVert size={20} />
      </button>
      {isOpen &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={label}
            className="fixed z-50 overflow-hidden rounded-lg border border-[#333] bg-[#1a1a1a] py-1 shadow-2xl shadow-black/40"
            style={{
              width: MENU_WIDTH,
              top: position?.top ?? anchor.bottom + GAP,
              left: position?.left ?? Math.max(GAP, anchor.right - MENU_WIDTH),
              visibility: position ? "visible" : "hidden",
            }}
          >
            {items.map((item) => (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                onClick={() => {
                  close();
                  item.onClick();
                }}
                className={`block w-full px-3 py-2.5 text-left text-sm font-semibold outline-none ${
                  item.danger
                    ? "text-red-400 hover:bg-red-500/10 focus:bg-red-500/10"
                    : "text-[#f5f5f5] hover:bg-[#262626] focus:bg-[#262626]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>,
          document.body
        )}
    </>
  );
};

export default ActionMenu;
