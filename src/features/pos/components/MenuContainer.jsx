import { useEffect, useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useDispatch, useSelector } from "react-redux";
import { setCustomer } from "../../../redux/slices/customerSlice";
import { getCategories, getMenuItems } from "../api";
import { addItems, addMenuPortion, decreaseItem, setItemQuantity } from "../cartSlice";
import { buildMenuCatalog } from "../utils/menuCatalog";
import {
  buildBundleSlots,
  isBundleChoiceLineOf,
  nextBundleLineId,
  pickedBundleChoices,
} from "../utils/bundleChoices";
import { buildCartItem, getCartItemId, getMenuCardPrice } from "../utils/menuPricing";
import { hideLoyaltyRewardMenus } from "../utils/loyaltyReward";
import CategorySelector from "./CategorySelector";
import MenuItemCard from "./MenuItemCard";

const MAX_QUANTITY = 999;

const MenuContainer = () => {
  const [selected, setSelected] = useState(null);
  const cartData = useSelector((state) => state.cart);
  const orderType = useSelector((state) => state.customer.orderType || "Offline");
  const dispatch = useDispatch();
  const isOnlineOrder = orderType === "Online";

  const { data: categoriesRes } = useQuery({
    queryKey: ["categories"],
    queryFn: getCategories,
    placeholderData: keepPreviousData,
  });

  const { data: menuItemsRes } = useQuery({
    queryKey: ["menu-items"],
    queryFn: () => getMenuItems(),
    placeholderData: keepPreviousData,
  });

  // Reward promos (Hadiah loyalty) are given by Tukar, not from the grid.
  const menuData = useMemo(
    () =>
      hideLoyaltyRewardMenus(
        buildMenuCatalog(
          categoriesRes?.data?.data || [],
          menuItemsRes?.data?.data || [],
          isOnlineOrder
        )
      ),
    [categoriesRes, isOnlineOrder, menuItemsRes]
  );

  // Keep the selected category when the catalog refreshes; default to the first.
  useEffect(() => {
    if (!menuData.length) return;

    setSelected((current) => {
      return menuData.find((menu) => menu.id === current?.id) || menuData[0];
    });
  }, [menuData]);

  useEffect(() => {
    if (!selected?.name) return;

    dispatch(setCustomer({ selectedCategoryName: selected.name }));
  }, [dispatch, selected?.name]);

  const getItemQuantity = (id) =>
    cartData.find((item) => item.id === id)?.quantity || 0;

  const toCartItem = (item) =>
    buildCartItem(item, { category: selected, isOnlineOrder });

  // A package with choices gets a cart line per package; its menus are
  // picked in the order details.
  const choiceLines = (cartItemId) =>
    cartData.filter((line) => isBundleChoiceLineOf(line.id, cartItemId));

  const addChoicePackage = (item, cartItemId) => {
    const bundleSlots = buildBundleSlots(item, menuData);
    dispatch(
      addItems({
        ...toCartItem(item),
        id: nextBundleLineId(cartData, cartItemId),
        bundleSlots,
        // A choice of one menu starts picked.
        bundleChoices: pickedBundleChoices(bundleSlots),
        quantity: 1,
      })
    );
  };

  return (
    <>
      <CategorySelector categories={menuData} selected={selected} onSelect={setSelected} />

      <hr className="border-[#2a2a2a] border-t-2 mt-4" />

      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3 sm:gap-4 px-4 md:px-10 py-4 w-full">
        {selected?.items.map((item) => {
          const cartItemId = getCartItemId(item, selected);
          const cardPrice = getMenuCardPrice(item, isOnlineOrder);

          if (item.bundleChoices?.length > 0) {
            const lines = choiceLines(cartItemId);

            return (
              <MenuItemCard
                key={item.id}
                item={item}
                price={cardPrice}
                quantity={lines.reduce((total, line) => total + line.quantity, 0)}
                quantityReadOnly
                onIncrement={() => addChoicePackage(item, cartItemId)}
                onDecrement={() => {
                  const lastLine = lines[lines.length - 1];
                  if (lastLine) dispatch(decreaseItem(lastLine.id));
                }}
              />
            );
          }

          // Portions with a swapped bahan olahan (Nasi Daun Jeruk) or split
          // off for a catatan of their own (Pisah) are lines of their own: the
          // card counts them too, + adds to the line without a catatan, and -
          // takes plain portions first.
          const otherLines = cartData.filter((line) => String(line.id).startsWith(`${cartItemId}~`));
          if (otherLines.length) {
            const menuLines = cartData.filter(
              (line) => line.id === cartItemId || String(line.id).startsWith(`${cartItemId}~`)
            );
            const isPlain = (line) => !String(line.note || "").trim() && !(line.ingredientSwaps || []).length;
            const nextToTake =
              [...menuLines].reverse().find(isPlain) ||
              menuLines.find((line) => line.id === cartItemId) ||
              menuLines[menuLines.length - 1];
            return (
              <MenuItemCard
                key={item.id}
                item={item}
                price={cardPrice}
                quantity={menuLines.reduce((total, line) => total + line.quantity, 0)}
                quantityReadOnly
                onIncrement={() => dispatch(addMenuPortion({ ...toCartItem(item), quantity: 1 }))}
                onDecrement={() => dispatch(decreaseItem(nextToTake.id))}
              />
            );
          }

          return (
            <MenuItemCard
              key={item.id}
              item={item}
              price={cardPrice}
              quantity={getItemQuantity(cartItemId)}
              onIncrement={() => dispatch(addMenuPortion({ ...toCartItem(item), quantity: 1 }))}
              onDecrement={() => dispatch(decreaseItem(cartItemId))}
              onQuantityChange={(value) =>
                dispatch(
                  setItemQuantity({
                    item: toCartItem(item),
                    quantity: Math.min(Math.max(Number(value) || 0, 0), MAX_QUANTITY),
                  })
                )
              }
            />
          );
        })}
        {selected && selected.items.length === 0 && (
          <div className="col-span-full rounded-lg border border-[#333] bg-[#1a1a1a] p-6 text-center text-sm font-semibold text-[#ababab]">
            Belum ada menu tersedia di category ini.
          </div>
        )}
      </div>
    </>
  );
};

export default MenuContainer;
