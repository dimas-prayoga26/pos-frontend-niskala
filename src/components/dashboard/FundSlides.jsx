import { useEffect, useRef, useState } from "react";
import { FiChevronLeft, FiChevronRight } from "react-icons/fi";

// A swipe this wide (px) moves to the next or previous slide.
const SWIPE_DISTANCE = 40;

// Slides inside a metric card (Total Dana: all sumber dana, then each one),
// one at a time: swipe left or right, or use the arrows and dots. slides:
// [{ key, label, value }].
const FundSlides = ({ label, slides }) => {
  const [index, setIndex] = useState(0);
  const startX = useRef(null);
  const count = slides.length;

  // Fewer slides after a refetch: stay on one that exists.
  useEffect(() => {
    if (index > count - 1) setIndex(Math.max(count - 1, 0));
  }, [count, index]);

  const go = (step) => setIndex((current) => (current + step + count) % count);
  const onPointerUp = (event) => {
    if (startX.current == null) return;
    const distance = event.clientX - startX.current;
    startX.current = null;
    if (Math.abs(distance) >= SWIPE_DISTANCE) go(distance < 0 ? 1 : -1);
  };

  if (!count) return null;

  return (
    <div className="mt-3" role="region" aria-roledescription="carousel" aria-label={label}>
      <div
        className="touch-pan-y select-none overflow-hidden"
        onPointerDown={(event) => {
          startX.current = event.clientX;
        }}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          startX.current = null;
        }}
      >
        <div
          className="flex transition-transform duration-300 ease-out"
          style={{ transform: `translateX(-${index * 100}%)` }}
        >
          {slides.map((slide, slideIndex) => (
            <div
              key={slide.key}
              role="group"
              aria-roledescription="slide"
              aria-label={`${slideIndex + 1} dari ${count}: ${slide.label}`}
              aria-hidden={slideIndex !== index}
              className="w-full shrink-0"
            >
              <p className="truncate text-xs font-semibold text-[#ababab]">{slide.label}</p>
              <p className="mt-1 text-2xl font-bold text-[#f5f5f5]">{slide.value}</p>
            </div>
          ))}
        </div>
      </div>

      {count > 1 && (
        <div className="mt-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            {slides.map((slide, slideIndex) => (
              <button
                key={slide.key}
                type="button"
                onClick={() => setIndex(slideIndex)}
                aria-label={`Tampilkan ${slide.label}`}
                aria-current={slideIndex === index}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  slideIndex === index ? "w-5 bg-[#a79981]" : "w-1.5 bg-[#4a4a4a] hover:bg-[#6a6a6a]"
                }`}
              />
            ))}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label="Sumber sebelumnya"
              className="flex h-7 w-7 items-center justify-center rounded-md text-[#ababab] transition hover:bg-[#1f1f1f] hover:text-[#f5f5f5]"
            >
              <FiChevronLeft />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              aria-label="Sumber berikutnya"
              className="flex h-7 w-7 items-center justify-center rounded-md text-[#ababab] transition hover:bg-[#1f1f1f] hover:text-[#f5f5f5]"
            >
              <FiChevronRight />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default FundSlides;
