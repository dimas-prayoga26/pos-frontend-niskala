import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { enqueueSnackbar } from "notistack";
import { useNavigate } from "react-router-dom";
import { getCategories, updateStickerCategories } from "../../../https";

// Pengaturan → Stiker: the categories whose menus get a cup sticker each. A
// Kategori Promo is not listed: a package's menus decide.
export default function StickerCategorySettings() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // Changes not saved yet: category id → printSticker.
  const [draft, setDraft] = useState({});
  const categoriesQuery = useQuery({
    queryKey: ["categories", "stickers"],
    queryFn: () => getCategories({ includeInactive: true }),
  });
  const categories = (categoriesQuery.data?.data?.data || []).filter((category) => !category.isBundle);
  const isOn = (category) =>
    Object.prototype.hasOwnProperty.call(draft, category.id) ? draft[category.id] : Boolean(category.printSticker);
  const isChanged = (category) => isOn(category) !== Boolean(category.printSticker);
  const isDirty = categories.some(isChanged);

  const saveMutation = useMutation({
    mutationFn: updateStickerCategories,
    onSuccess: async () => {
      enqueueSnackbar("Kategori stiker disimpan.", { variant: "success" });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["categories"] }),
        queryClient.invalidateQueries({ queryKey: ["menu-items"] }),
      ]);
      setDraft({});
    },
    onError: (error) =>
      enqueueSnackbar(error?.response?.data?.message || "Gagal menyimpan kategori stiker.", { variant: "error" }),
  });

  const save = () => {
    if (!isDirty || saveMutation.isPending) return;
    saveMutation.mutate(categories.filter(isOn).map((category) => category.id));
  };

  return (
    <div className="rounded-lg bg-[#1f1f1f] p-4">
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="text-lg font-bold text-[#f5f5f5]">Kategori Stiker</h3>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => navigate("/stiker")}
            className="rounded-lg bg-[#333] px-4 py-2 text-sm font-bold text-[#f5f5f5] hover:bg-[#3a3a3a]"
          >
            Buka Halaman Stiker
          </button>
          {isDirty && (
            <button
              type="button"
              onClick={() => setDraft({})}
              disabled={saveMutation.isPending}
              className="rounded-lg bg-[#333] px-4 py-2 text-sm font-bold text-[#f5f5f5] disabled:opacity-60"
            >
              Batal
            </button>
          )}
          <button
            type="button"
            onClick={save}
            disabled={!isDirty || saveMutation.isPending}
            className="rounded-lg bg-[#a79981] px-4 py-2 text-sm font-bold text-[#101010] disabled:opacity-50"
          >
            {saveMutation.isPending ? "Menyimpan..." : "Simpan"}
          </button>
        </div>
      </div>

      {categoriesQuery.isError ? (
        <p role="alert" className="py-4 text-red-300">
          Kategori gagal dimuat.{" "}
          <button type="button" onClick={() => categoriesQuery.refetch()} className="underline">
            Coba lagi
          </button>
        </p>
      ) : categoriesQuery.isPending ? (
        <p className="py-5 text-center text-sm text-[#ababab]">Memuat kategori...</p>
      ) : (
        <ul aria-label="Kategori stiker" className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {categories.map((category) => (
            <li key={category.id}>
              <label
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-md bg-[#262626] px-3 py-2 text-sm font-semibold text-[#f5f5f5] ${
                  isChanged(category) ? "ring-1 ring-[#a79981]" : ""
                }`.trim()}
              >
                <span className="min-w-0 break-words">
                  {category.name}
                  {!category.isActive && (
                    <span className="ml-2 rounded bg-red-900/60 px-1.5 py-0.5 text-[10px] font-bold text-red-300">
                      Nonaktif
                    </span>
                  )}
                </span>
                <input
                  type="checkbox"
                  checked={isOn(category)}
                  onChange={(event) => setDraft((previous) => ({ ...previous, [category.id]: event.target.checked }))}
                  disabled={saveMutation.isPending}
                  aria-label={`Cetak stiker ${category.name}`}
                  className="h-4 w-4 shrink-0 accent-[#a79981]"
                />
              </label>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
