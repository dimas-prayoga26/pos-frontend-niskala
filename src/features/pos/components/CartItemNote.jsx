import { useState } from "react";
import { FaPlus } from "react-icons/fa6";
import { useDispatch } from "react-redux";
import { ITEM_NOTE_MAX_LENGTH, setItemNote } from "../cartSlice";

// Catatan of one menu in the cart: "+ Catatan" opens a field; a field left
// empty closes again.
const CartItemNote = ({ item }) => {
  const dispatch = useDispatch();
  const [isOpen, setIsOpen] = useState(false);
  const note = item.note || "";

  if (!isOpen && !note) {
    return (
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#a79981] transition hover:text-[#d6c7ae]"
        aria-label={`Tambah catatan ${item.name}`}
      >
        <FaPlus size={10} />
        Catatan
      </button>
    );
  }

  return (
    <input
      type="text"
      value={note}
      autoFocus={isOpen && !note}
      maxLength={ITEM_NOTE_MAX_LENGTH}
      onChange={(event) => dispatch(setItemNote({ id: item.id, note: event.target.value }))}
      onBlur={() => {
        if (note.trim()) return;
        dispatch(setItemNote({ id: item.id, note: "" }));
        setIsOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === "Escape") event.currentTarget.blur();
      }}
      placeholder="Contoh: less sugar, tanpa es"
      aria-label={`Catatan ${item.name}`}
      className="mt-2 w-full rounded-lg border border-transparent bg-[#262626] px-3 py-2 text-sm text-[#f5f5f5] outline-none placeholder:text-[#777] focus:border-[#a79981]/50"
    />
  );
};

export default CartItemNote;
