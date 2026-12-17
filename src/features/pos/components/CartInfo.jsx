import { useEffect, useRef } from "react";
import { FaMinus, FaPlus } from "react-icons/fa6";
import { MdClose, MdRedeem } from "react-icons/md";
import { useDispatch, useSelector } from "react-redux";
import { addItems, decreaseItem, pickBundleChoice, removeItem, splitItemPortion, swapIngredient } from "../cartSlice";
import { groupBundleOptions } from "../utils/bundleChoices";
import { isLoyaltyLine } from "../utils/loyaltyReward";
import { formatCurrency } from "../../../shared/lib/format";
import CartItemNote from "./CartItemNote";

const CartInfo = () => {
  const cartData = useSelector((state) => state.cart);
  const scrollRef = useRef();
  const dispatch = useDispatch();

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: "smooth",
      });
    }
  }, [cartData.length]);

  const handleIncreaseQuantity = (item) => {
    dispatch(addItems({ ...item, quantity: 1 }));
  };

  const handleDecreaseQuantity = (itemId) => {
    dispatch(decreaseItem(itemId));
  };

  return (
    <div className="px-4 py-3">
      <h1 className="text-lg text-[#e4e4e4] font-semibold tracking-wide">
        Order Details
      </h1>
      <div
        className="mt-4 max-h-[280px] overflow-y-auto scrollbar-hide"
        ref={scrollRef}
      >
        {cartData.length === 0 ? (
          <p className="text-[#ababab] text-sm flex justify-center items-center min-h-[180px] text-center">
            Your cart is empty. Start adding items!
          </p>
        ) : (
          cartData.map((item) => {
            // A loyalty reward (its promo package): one free portion, its
            // menu picked below like any promo, removed whole (✕).
            const reward = isLoyaltyLine(item) ? item.loyaltyReward?.label || item.variant || "Hadiah loyalty" : "";

            return (
              <div
                key={item.id}
                aria-label={reward ? `${item.name}, ${reward}` : undefined}
                className={`bg-[#1f1f1f] rounded-lg px-4 py-4 mb-2 ${reward ? "border border-[#AFA087]/40" : ""}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h1 className="truncate text-[#ababab] font-semibold tracking-wide text-md">
                      {item.name}
                    </h1>
                    {reward && (
                      <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-[#AFA087]">
                        <MdRedeem size={14} />
                        Hadiah loyalty · {reward}
                      </p>
                    )}
                    {(item.bundleItems?.length > 0 || item.bundleSlots?.length > 0) && (
                      <div className="mt-2 space-y-2">
                        {(item.bundleItems || []).map((line) => (
                          <p
                            key={line.menuItemId}
                            className="rounded-lg border border-transparent bg-[#262626] px-3 py-2 text-sm text-[#f5f5f5]"
                          >
                            {Number(line.quantity) > 1 ? `${line.quantity}× ${line.name}` : line.name}
                          </p>
                        ))}
                        {(item.bundleSlots || []).map((slot, slotIndex) =>
                          slot.picks.map((pick, pickIndex) => (
                            <select
                              key={`${slotIndex}-${pickIndex}`}
                              value={pick ?? ""}
                              onChange={(event) =>
                                dispatch(
                                  pickBundleChoice({
                                    id: item.id,
                                    slotIndex,
                                    pickIndex,
                                    menuItemId: event.target.value,
                                  })
                                )
                              }
                              aria-label={
                                slot.picks.length > 1
                                  ? `Pilih ${slot.categoryName} ${pickIndex + 1}`
                                  : `Pilih ${slot.categoryName}`
                              }
                              className={`w-full rounded-lg bg-[#262626] px-3 py-2 text-sm outline-none ${
                                pick
                                  ? "border border-transparent text-[#f5f5f5]"
                                  : "border border-[#a79981]/50 text-[#a79981]"
                              }`}
                            >
                              <option value="">Pilih {slot.categoryName}</option>
                              {(() => {
                                const groups = groupBundleOptions(slot.options);
                                const optionsOf = (options) =>
                                  options.map((option) => (
                                    <option key={option.id} value={option.id}>
                                      {option.name}
                                    </option>
                                  ));
                                // Per category when the choice spans several.
                                return groups.length > 1
                                  ? groups.map(({ group, options }) => (
                                      <optgroup key={group || "-"} label={group || "-"}>
                                        {optionsOf(options)}
                                      </optgroup>
                                    ))
                                  : optionsOf(slot.options);
                              })()}
                            </select>
                          ))
                        )}
                      </div>
                    )}
                    {(item.ingredientChoices || []).map((choice) => {
                      const swap = (item.ingredientSwaps || []).find(
                        (candidate) => Number(candidate.fromSemiItemId) === Number(choice.semiItemId)
                      );

                      return (
                        <select
                          key={choice.semiItemId}
                          value={swap?.toSemiItemId ?? ""}
                          onChange={(event) =>
                            dispatch(
                              swapIngredient({
                                id: item.id,
                                fromSemiItemId: choice.semiItemId,
                                toSemiItemId: event.target.value,
                              })
                            )
                          }
                          aria-label={`Pilihan ${choice.name}`}
                          className="mt-2 w-full rounded-lg border border-transparent bg-[#262626] px-3 py-2 text-sm text-[#f5f5f5] outline-none"
                        >
                          <option value="">{choice.name}</option>
                          {choice.options.map((option) => (
                            <option key={option.semiItemId} value={option.semiItemId}>
                              {option.extraPrice > 0
                                ? `${option.name} (+${formatCurrency(option.extraPrice)})`
                                : option.name}
                            </option>
                          ))}
                        </select>
                      );
                    })}
                    {item.addOns?.length > 0 && (
                      <p className="mt-1 text-xs text-[#a79981]">
                        {item.addOns.map((addOn) => addOn.name).join(", ")}
                      </p>
                    )}
                    <CartItemNote item={item} />
                  </div>
                  <p className="shrink-0 text-[#ababab] font-semibold">
                    x{item.quantity}
                  </p>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  {reward ? (
                    <button
                      type="button"
                      onClick={() => dispatch(removeItem(item.id))}
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#252525] px-3 text-xs font-semibold text-[#ababab] transition hover:text-[#a79981]"
                      aria-label={`Batalkan ${reward} ${item.name}`}
                    >
                      <MdClose size={14} />
                      Batal tukar
                    </button>
                  ) : (
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        onClick={() => handleIncreaseQuantity(item)}
                        className="grid h-8 w-8 place-items-center rounded-lg bg-[#252525] text-[#ababab] transition hover:text-[#a79981]"
                        aria-label={`Increase ${item.name}`}
                      >
                        <FaPlus size={14} />
                      </button>
                      <button
                        onClick={() => handleDecreaseQuantity(item.id)}
                        className="grid h-8 w-8 place-items-center rounded-lg bg-[#252525] text-[#ababab] transition hover:text-[#a79981]"
                        aria-label={`Decrease ${item.name}`}
                      >
                        <FaMinus size={14} />
                      </button>
                      {item.quantity > 1 && !item.bundleSlots?.length && (
                        <button
                          type="button"
                          onClick={() => dispatch(splitItemPortion(item.id))}
                          title="1 porsi jadi baris sendiri, untuk catatan yang beda"
                          className="h-8 rounded-lg bg-[#252525] px-3 text-xs font-semibold text-[#ababab] transition hover:text-[#a79981]"
                          aria-label={`Pisah 1 ${item.name}`}
                        >
                          Pisah
                        </button>
                      )}
                    </div>
                  )}
                  <div className="ml-auto min-w-0 max-w-full text-right">
                    {item.discountPercent > 0 && item.pricePerQuantity * item.quantity > item.price && (
                      <p className="text-xs text-[#777] line-through">
                        {formatCurrency(item.pricePerQuantity * item.quantity)}
                      </p>
                    )}
                    <p className="text-[#f5f5f5] text-md font-bold [overflow-wrap:anywhere]">
                      {formatCurrency(item.price)}
                    </p>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default CartInfo;
