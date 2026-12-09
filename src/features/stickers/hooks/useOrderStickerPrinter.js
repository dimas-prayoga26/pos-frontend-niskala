import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getMenuItems, markOrderStickersPrinted } from "../../../https";
import { buildOrderStickers } from "../utils/orderStickers";
import { printStickers } from "../utils/printStickers";

// Every menu, unavailable ones too, to know which categories get a sticker
// (and what a package holds). "menu-items" so menu changes refetch it.
export const useStickerMenuItems = () => {
  const query = useQuery({
    queryKey: ["menu-items", "stickers"],
    queryFn: () => getMenuItems({ includeUnavailable: true }),
    staleTime: 60000,
  });
  return { ...query, menuItems: query.data?.data?.data || [] };
};

// Prints an order's stickers on this device and marks them printed.
// Resolves { printed, count, error }: printed false when there was nothing to
// print or it did not print (error: why, when known).
export const useOrderStickerPrinter = () => {
  const queryClient = useQueryClient();
  const { menuItems, isPending, isError } = useStickerMenuItems();

  const stickersOf = useCallback((order) => buildOrderStickers(order, menuItems), [menuItems]);

  const printOrder = useCallback(
    async (order, { size, stickers = buildOrderStickers(order, menuItems) } = {}) => {
      if (!stickers.length) return { printed: false, count: 0 };
      let printed;
      try {
        printed = await printStickers(stickers, { size, orderId: order.id ?? order._id });
      } catch (error) {
        return { printed: false, count: stickers.length, error: error?.response?.data?.message || error?.message };
      }
      if (printed) {
        await markOrderStickersPrinted(order.id ?? order._id);
        queryClient.invalidateQueries({ queryKey: ["orders"] });
      }
      return { printed, count: stickers.length };
    },
    [menuItems, queryClient]
  );

  return { stickersOf, printOrder, isReady: !isPending && !isError, isError };
};
