import InfoTip from "../../../../shared/ui/InfoTip";

// More names than this go in two columns, in a wider tooltip.
const LONG_LIST = 8;

const UsageList = ({ title, names }) => (
  <div className="mt-1 first:mt-0">
    <p className="text-[#ababab]">
      {title} ({names.length})
    </p>
    <ul className={`mt-1 list-disc pl-4 ${names.length > LONG_LIST ? "columns-2 gap-x-6" : ""}`}>
      {names.map((name) => (
        <li key={name}>{name}</li>
      ))}
    </ul>
  </div>
);

// The ⓘ by a bahan's name: the menus and bahan olahan whose recipe uses it and,
// for a bahan olahan, the menus that offer it as a pengganti (swapMenus).
// usage is undefined while the list loads.
const UsageInfo = ({ name, usage, isLoading }) => {
  const menus = usage?.menus || [];
  const semiItems = usage?.semiItems || [];
  const swapMenus = usage?.swapMenus || [];
  const isLong = Math.max(menus.length, semiItems.length, swapMenus.length) > LONG_LIST;
  const isUnused = !menus.length && !semiItems.length && !swapMenus.length;

  return (
    <InfoTip label={name} width={isLong ? 384 : 256}>
      {isLoading ? "Memuat..." : isUnused && "Belum dipakai di menu."}
      {menus.length > 0 && <UsageList title="Dipakai di menu" names={menus} />}
      {semiItems.length > 0 && <UsageList title="Dipakai di bahan olahan" names={semiItems} />}
      {swapMenus.length > 0 && <UsageList title="Jadi pilihan pengganti di menu" names={swapMenus} />}
    </InfoTip>
  );
};

export default UsageInfo;
